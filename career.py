import json
import os
from datetime import date, datetime, timedelta
from typing import Any, Dict, Optional

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from pydantic import BaseModel

from agent import retrieve
from extractor import ALL_BRANCHES, _keep, _parse_json
from sarvam_chat import chat
from sarvam_more import prism_decide, vision_read
from taxonomy import INTERESTS
from usage import BudgetExceeded

router = APIRouter()
DATA_FILE = "data/opportunities.json"
YEARS = ["School", "1st year", "2nd year", "3rd year", "4th year", "Postgraduate", "Working professional"]
IMPORTANCE = {"core": 0, "important": 1, "nice": 2}


def _items():
    with open(DATA_FILE, encoding="utf-8") as f:
        return json.load(f)


def _err(e):
    if isinstance(e, BudgetExceeded):
        return HTTPException(status_code=429, detail=str(e))
    if isinstance(e, ValueError):
        return HTTPException(status_code=400, detail=str(e))
    return HTTPException(status_code=502, detail="Sarvam failed: " + str(e))


def _ask_json(system, user, purpose, max_tokens=3500):
    last = None
    for _ in range(2):
        resp = chat(
            [{"role": "system", "content": system}, {"role": "user", "content": user}],
            temperature=0.2, max_tokens=max_tokens, purpose=purpose,
        )
        content = resp.choices[0].message.content or ""
        if not content:
            last = ValueError("Empty reply from model")
            continue
        try:
            return _parse_json(content)
        except Exception as e:
            last = e
    raise last or ValueError("No answer from model")


def _strs(x, n, w=60):
    return [str(i).strip()[:w] for i in (x or []) if str(i).strip()][:n]


def _clean_profile(d):
    sug = d.get("suggested") or {}
    raw = str(sug.get("field") or "").lower().replace("-", "").replace(" ", "")
    field = "Non-STEM" if raw == "nonstem" else ("STEM" if raw == "stem" else None)
    year = sug.get("year") if sug.get("year") in YEARS else ""
    edu = [{"degree": str(e.get("degree", ""))[:100], "institution": str(e.get("institution", ""))[:100], "year": str(e.get("year", ""))[:20]}
           for e in (d.get("education") or []) if isinstance(e, dict)][:4]
    proj = [{"title": str(p.get("title", ""))[:100], "summary": str(p.get("summary", ""))[:200], "tech": _strs(p.get("tech"), 8, 30)}
            for p in (d.get("projects") or []) if isinstance(p, dict)][:6]
    exp = [{"role": str(e.get("role", ""))[:100], "org": str(e.get("org", ""))[:100], "summary": str(e.get("summary", ""))[:200]}
           for e in (d.get("experience") or []) if isinstance(e, dict)][:6]
    return {
        "summary": str(d.get("summary", ""))[:400],
        "education": edu,
        "skills": _strs(d.get("skills"), 25, 40),
        "projects": proj,
        "experience": exp,
        "achievements": _strs(d.get("achievements"), 6, 120),
        "suggested": {
            "field": field,
            "branches": _keep(sug.get("branches"), ALL_BRANCHES),
            "interests": _keep(sug.get("interests"), INTERESTS),
            "year": year,
        },
    }


@router.post("/career/resume")
def career_resume(file: Optional[UploadFile] = File(None), text: str = Form("")):
    raw = (text or "").strip()
    via = "text"
    try:
        if file is not None and file.filename:
            data = file.file.read(8000001)
            if len(data) > 8000000:
                raise HTTPException(status_code=413, detail="File too large (8 MB max)")
            ext = os.path.splitext(file.filename)[1].lower()
            mime = {".pdf": "application/pdf", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg"}.get(ext, file.content_type or "application/pdf")
            raw = vision_read(data, file.filename, mime)
            via = "sarvam-vision + sarvam-105b"
        else:
            via = "sarvam-105b"
        if len(raw) < 80:
            raise ValueError("Not enough text found. Upload a clearer PDF or image, or paste your resume text.")
        system = (
            "You read a student's resume and return a structured profile. Use ONLY facts that appear in the resume. "
            "Do NOT include the name, email, phone number, address or any links. "
            "Return ONLY one JSON object with no markdown fences, in this shape: "
            '{"summary": "two sentences about the student", "education": [{"degree": "", "institution": "", "year": ""}], '
            '"skills": ["short skill names, at most 25"], "projects": [{"title": "", "summary": "one line", "tech": []}], '
            '"experience": [{"role": "", "org": "", "summary": "one line"}], "achievements": [], '
            '"suggested": {"field": "STEM" or "Non-STEM", "branches": [], "interests": [], "year": ""}}. '
            "suggested.branches must be chosen ONLY from " + json.dumps(ALL_BRANCHES) + ". "
            "suggested.interests must be chosen ONLY from " + json.dumps(INTERESTS) + ". "
            "suggested.year must be one of " + json.dumps(YEARS) + " or empty if unclear."
        )
        profile = _clean_profile(_ask_json(system, raw[:7000], "resume_parse", 3500))
    except HTTPException:
        raise
    except Exception as e:
        raise _err(e)
    return {"profile": profile, "via": via}


class GapReq(BaseModel):
    profile: Dict[str, Any]
    career: str
    language: str = "English"


@router.post("/career/gap")
def career_gap(req: GapReq):
    career = req.career.strip()[:80]
    if not career:
        raise HTTPException(status_code=400, detail="Choose a career first")
    lang = req.language or "English"
    system = (
        "You are a career advisor for students. Given a student's resume profile and a desired career, list the 10 to 14 skills that matter most "
        "for an entry-level role or internship in that career, and judge each against the resume. "
        "Mark a skill have or partial ONLY if the resume shows evidence, and never invent experience. "
        "Return ONLY one JSON object with no markdown fences, in this shape: "
        '{"summary": "two sentences", "readiness": 0 to 100 as an integer, "strengths": ["up to 4 short strings"], '
        '"skills": [{"name": "", "importance": "core" or "important" or "nice", "status": "have" or "partial" or "missing", '
        '"evidence": "a short phrase from the resume, or empty", "why": "one short sentence on why it matters"}]}. '
        "Write summary, strengths and why in " + lang + ". Keep skill names in English."
    )
    user = json.dumps({"career": career, "resume_profile": req.profile}, ensure_ascii=False)[:9000]
    try:
        data = _ask_json(system, user, "skill_gap", 4000)
        skills = []
        for s in data.get("skills") or []:
            if not isinstance(s, dict) or not str(s.get("name", "")).strip():
                continue
            imp = s.get("importance") if s.get("importance") in IMPORTANCE else "important"
            st = s.get("status") if s.get("status") in ("have", "partial", "missing") else "missing"
            skills.append({"name": str(s["name"]).strip()[:60], "importance": imp, "status": st,
                           "evidence": str(s.get("evidence", ""))[:160], "why": str(s.get("why", ""))[:200]})
        skills = skills[:16]
        if not skills:
            raise ValueError("Sarvam did not return a skill list. Please try again.")
        try:
            model_r = max(0, min(100, int(data.get("readiness", 0))))
        except Exception:
            model_r = 0
        readiness, source = model_r, "sarvam-105b"
        try:
            answers = prism_decide(
                {"career": career, "resume_summary": (req.profile or {}).get("summary", ""),
                 "skills_assessed": [{"name": s["name"], "importance": s["importance"], "status": s["status"]} for s in skills]},
                {"ready": {"type": "noul", "instructions": "Is this student already prepared to apply for entry-level roles or internships in the target career, given the skills assessed?"}},
            )
            p = float(answers["ready"].noul)
            readiness = round(0.5 * model_r + 0.5 * p * 100)
            source = "sarvam-105b + sarvam-prism"
        except Exception:
            pass
    except Exception as e:
        raise _err(e)
    gaps = [s for s in skills if s["status"] in ("missing", "partial")]
    gaps.sort(key=lambda s: (IMPORTANCE[s["importance"]], 0 if s["status"] == "missing" else 1))
    return {
        "career": career, "summary": str(data.get("summary", ""))[:400], "readiness": readiness,
        "readiness_source": source, "strengths": _strs(data.get("strengths"), 4, 120),
        "skills": skills, "top_gaps": [s["name"] for s in gaps[:5]],
    }


class RoadmapReq(BaseModel):
    profile: Dict[str, Any]
    career: str
    gap: Dict[str, Any]
    start: str = ""
    language: str = "English"
    hours_per_week: int = 6


@router.post("/career/roadmap")
def career_roadmap(req: RoadmapReq):
    career = req.career.strip()[:80]
    if not career:
        raise HTTPException(status_code=400, detail="Choose a career first")
    try:
        start = datetime.strptime(req.start, "%Y-%m-%d").date()
    except Exception:
        start = date.today()
    gap = req.gap or {}
    gaps = [s for s in gap.get("skills", []) if s.get("status") in ("missing", "partial")]
    gaps.sort(key=lambda s: IMPORTANCE.get(s.get("importance"), 3))
    top = gaps[:8]
    hours = max(2, min(20, int(req.hours_per_week or 6)))
    lang = req.language or "English"
    try:
        cands = retrieve(career + " " + " ".join(s["name"] for s in top), _items(), 12)
        ids = {o["id"] for o in cands}
        view = [{"id": o["id"], "title": o["title"], "type": o["type"], "about": o["summary"][:120]} for o in cands]
        system = (
            "You design a realistic six-month learning roadmap for a student heading to a career, using the skill gaps given. "
            'Return ONLY one JSON object with no markdown fences, in this shape: {"months": [{"month": 1, "theme": "", '
            '"weeks": [{"week": 1, "task": "", "skill": "", "hours": 4, "opp_id": null}], "project": "", "milestone": ""}]} '
            "with exactly 6 months and 4 weeks in each. Every task is concrete (what to learn or build), takes at most " + str(hours) + " hours, and matches a skill gap. "
            "Set opp_id only when one of the CANDIDATES clearly fits that task, using its id, otherwise null. "
            "Do not invent course names, providers or links; describe what to study in general terms or use a candidate. Month 6 prepares applications. "
            "Write themes, tasks, projects and milestones in " + lang + ", and keep skill names in English."
        )
        user = json.dumps({
            "career": career,
            "skill_gaps": [{"name": s["name"], "importance": s.get("importance"), "status": s.get("status")} for s in top],
            "strengths": gap.get("strengths", []),
            "resume_summary": (req.profile or {}).get("summary", ""),
            "CANDIDATES": view,
        }, ensure_ascii=False)
        data = _ask_json(system, user, "career_roadmap", 6000)
        months = []
        for mi, m in enumerate((data.get("months") or [])[:6], start=1):
            weeks = []
            for wi, w in enumerate((m.get("weeks") or [])[:4], start=1):
                idx = (mi - 1) * 4 + (wi - 1)
                oid = w.get("opp_id")
                oid = int(oid) if str(oid).lstrip("-").isdigit() and int(oid) in ids else None
                try:
                    hrs = max(0, min(20, int(w.get("hours") or 0)))
                except Exception:
                    hrs = 0
                if str(w.get("task", "")).strip():
                    weeks.append({"week": wi, "task": str(w["task"])[:200], "skill": str(w.get("skill", ""))[:60], "hours": hrs,
                                  "opp_id": oid, "date": (start + timedelta(days=7 * idx)).isoformat()})
            months.append({"month": mi, "theme": str(m.get("theme", ""))[:100], "weeks": weeks,
                           "project": str(m.get("project", ""))[:200], "milestone": str(m.get("milestone", ""))[:200]})
        if not months:
            raise ValueError("Sarvam did not return a roadmap. Please try again.")
    except Exception as e:
        raise _err(e)
    return {"career": career, "start": start.isoformat(), "months": months}


class MatchReq(BaseModel):
    profile: Dict[str, Any]
    career: str
    gap: Dict[str, Any]
    language: str = "English"


@router.post("/career/matches")
def career_matches(req: MatchReq):
    career = req.career.strip()[:80]
    if not career:
        raise HTTPException(status_code=400, detail="Choose a career first")
    lang = req.language or "English"
    gaps = (req.gap or {}).get("top_gaps", [])
    skills = (req.profile or {}).get("skills", [])[:10]
    try:
        cands = retrieve(career + " internship " + " ".join(gaps) + " " + " ".join(skills), _items(), 14)
    except Exception as e:
        raise _err(e)
    by_id = {o["id"]: o for o in cands}
    view = [{"id": o["id"], "title": o["title"], "type": o["type"], "organization": o["organization"],
             "where": o["city"] + ", " + o["country"], "deadline": o.get("deadline"), "about": o["summary"][:140]} for o in cands]
    system = (
        "You match a student to opportunities for a target career. Choose up to 6 from the CANDIDATES that best move the student toward the career, "
        "preferring internships and research programmes, then contests, workshops and courses that close a skill gap. "
        'Return ONLY one JSON object with no markdown fences: {"matches": [{"id": 1, "fit": "strong" or "good" or "stretch", '
        '"reason": "one sentence", "closes_gap": "skill name or empty"}]}. Use only ids from the candidates. Write reasons in ' + lang + "."
    )
    user = json.dumps({"career": career, "skill_gaps": gaps, "resume_summary": (req.profile or {}).get("summary", ""), "CANDIDATES": view}, ensure_ascii=False)
    matches, seen = [], set()
    try:
        data = _ask_json(system, user, "career_matches", 3000)
        for m in data.get("matches") or []:
            try:
                oid = int(m.get("id"))
            except Exception:
                continue
            if oid in by_id and oid not in seen:
                seen.add(oid)
                fit = m.get("fit") if m.get("fit") in ("strong", "good", "stretch") else "good"
                matches.append(dict(by_id[oid], reason=str(m.get("reason", ""))[:240], fit=fit, closes_gap=str(m.get("closes_gap", ""))[:60]))
    except BudgetExceeded as e:
        raise _err(e)
    except Exception:
        matches = []
    if not matches:
        matches = [dict(o, reason="Relevant to your target career and skill gaps.", fit="good", closes_gap="") for o in cands[:5]]
    return {"matches": matches[:6]}


from typing import List


def _opp(oid):
    for o in _items():
        if o["id"] == oid:
            return o
    return None


class KitReq(BaseModel):
    profile: Dict[str, Any]
    career: str
    opp_id: int
    language: str = "English"


@router.post("/career/apply-kit")
def career_apply_kit(req: KitReq):
    o = _opp(req.opp_id)
    if not o:
        raise HTTPException(status_code=404, detail="Opportunity not found")
    lang = req.language or "English"
    system = (
        "You help a student prepare an application. Use ONLY facts that appear in the resume profile and the opportunity details. "
        "Never invent experience, grades, links, deadlines or requirements. "
        'Return ONLY one JSON object with no markdown fences, in this shape: {"cover_note": "...", "resume_tweaks": ["..."], "checklist": ["..."], '
        '"interview": [{"q": "...", "tip": "..."}], "note": "..."}. '
        "cover_note: a ready-to-send message of at most 170 words, written in English, addressed to the programme team, naming the opportunity and "
        "using two real strengths from the resume, ending with [Your name] as a placeholder. "
        "resume_tweaks: up to 5 specific edits, such as which resume item to move up or rephrase for this opportunity and why. "
        "checklist: 6 to 8 practical steps, starting with reading the official page for eligibility and documents. "
        "interview: exactly 5 likely questions, each with a one-sentence tip. "
        "note: one sentence reminding the student to verify the requirements on the official page. "
        "Write resume_tweaks, checklist, tips and note in " + lang + ", and keep the cover note and interview questions in English."
    )
    user = json.dumps({
        "career": req.career[:80],
        "opportunity": {"title": o["title"], "organization": o["organization"], "type": o["type"], "summary": o["summary"],
                        "deadline": o.get("deadline"), "where": o["city"] + ", " + o["country"]},
        "resume_profile": req.profile,
    }, ensure_ascii=False)[:9000]
    try:
        d = _ask_json(system, user, "apply_kit", 4500)
        interview = []
        for q in d.get("interview") or []:
            if isinstance(q, dict) and str(q.get("q", "")).strip():
                interview.append({"q": str(q["q"])[:240], "tip": str(q.get("tip", ""))[:240]})
        kit = {
            "cover_note": str(d.get("cover_note", "")).strip()[:1800],
            "resume_tweaks": _strs(d.get("resume_tweaks"), 6, 260),
            "checklist": _strs(d.get("checklist"), 9, 200),
            "interview": interview[:6],
            "note": str(d.get("note", ""))[:240],
        }
        if not kit["cover_note"]:
            raise ValueError("Sarvam did not return a cover note. Please try again.")
    except Exception as e:
        raise _err(e)
    return kit


class FeedbackReq(BaseModel):
    profile: Dict[str, Any] = {}
    career: str = ""
    question: str
    answer: str
    language: str = "English"


@router.post("/career/feedback")
def career_feedback(req: FeedbackReq):
    if len(req.answer.strip()) < 15:
        raise HTTPException(status_code=400, detail="Write or say a longer answer first.")
    lang = req.language or "English"
    system = (
        "You are a friendly interview coach. Judge the student's answer to the question. "
        'Return ONLY one JSON object with no markdown fences: {"score": integer from 0 to 10, "strengths": ["two short points"], '
        '"improve": ["two short points"], "outline": "a stronger answer outline in 3 or 4 short steps, using only facts the student gave or the resume shows"}. '
        "Never invent experience. Write strengths, improve and outline in " + lang + "."
    )
    user = json.dumps({"career": req.career[:80], "question": req.question[:300], "answer": req.answer[:1800], "resume_profile": req.profile}, ensure_ascii=False)[:8000]
    try:
        d = _ask_json(system, user, "interview_feedback", 2500)
        try:
            score = max(0, min(10, int(d.get("score", 0))))
        except Exception:
            score = 0
        return {"score": score, "strengths": _strs(d.get("strengths"), 3, 200), "improve": _strs(d.get("improve"), 3, 200), "outline": str(d.get("outline", ""))[:700]}
    except Exception as e:
        raise _err(e)


class NextReq(BaseModel):
    profile: Dict[str, Any]
    career: str
    gap: Dict[str, Any]
    learned: List[str] = []
    roadmap_done: int = 0
    roadmap_total: int = 0
    apps: List[Dict[str, Any]] = []
    today: str = ""
    language: str = "English"


@router.post("/career/next")
def career_next(req: NextReq):
    career = req.career.strip()[:80]
    if not career:
        raise HTTPException(status_code=400, detail="Choose a career first")
    lang = req.language or "English"
    gap = req.gap or {}
    try:
        base = max(0, min(100, int(gap.get("readiness", 0))))
    except Exception:
        base = 0
    learned = set(req.learned)
    skills = []
    for s in gap.get("skills", []):
        st = s.get("status")
        if s.get("name") in learned and st != "have":
            st = "have (self-reported)"
        skills.append({"name": s.get("name"), "importance": s.get("importance"), "status": st})
    remaining = [s["name"] for s in skills if s["status"] in ("missing", "partial")][:6]
    tracked = set()
    for a in req.apps:
        try:
            tracked.add(int(a.get("oppId")))
        except Exception:
            pass
    readiness, source = min(100, base + min(15, 2 * len(learned))), "estimate from your progress"
    try:
        answers = prism_decide(
            {"career": career, "skills_assessed": skills, "roadmap_progress": str(req.roadmap_done) + " of " + str(req.roadmap_total) + " tasks done",
             "applications": [{"status": a.get("status")} for a in req.apps]},
            {"ready": {"type": "noul", "instructions": "Is this student now prepared to apply for entry-level roles or internships in the target career, given their skills and progress?"}},
        )
        readiness = round(0.5 * base + 0.5 * float(answers["ready"].noul) * 100)
        source = "sarvam-prism + your progress"
    except Exception:
        pass
    try:
        cands = [o for o in retrieve(career + " internship " + " ".join(remaining), _items(), 16) if o["id"] not in tracked][:10]
    except Exception as e:
        raise _err(e)
    by_id = {o["id"]: o for o in cands}
    view = [{"id": o["id"], "title": o["title"], "type": o["type"], "deadline": o.get("deadline"), "about": o["summary"][:120]} for o in cands]
    system = (
        "You are a supportive career coach. Using the student's progress, recommend what to do next. "
        'Return ONLY one JSON object with no markdown fences: {"headline": "one encouraging sentence", "actions": [{"title": "", "why": ""}], '
        '"focus_skills": ["up to 3 skills to work on now"], "opps": [{"id": 1, "reason": "one sentence"}]}. '
        "actions: 3 or 4 concrete next steps, using the application list and deadlines relative to today. "
        "opps: up to 4 ids chosen ONLY from the CANDIDATES. Never invent facts. Write in " + lang + ", keeping skill names in English."
    )
    user = json.dumps({
        "today": req.today, "career": career, "skills_learned": sorted(learned), "skills_still_open": remaining,
        "roadmap_tasks_done": req.roadmap_done, "roadmap_tasks_total": req.roadmap_total,
        "applications": [{"title": a.get("title"), "status": a.get("status"), "deadline": a.get("deadline")} for a in req.apps][:15],
        "CANDIDATES": view,
    }, ensure_ascii=False)[:8000]
    try:
        d = _ask_json(system, user, "career_next", 3000)
    except Exception as e:
        raise _err(e)
    actions = []
    for a in d.get("actions") or []:
        if isinstance(a, dict) and str(a.get("title", "")).strip():
            actions.append({"title": str(a["title"])[:140], "why": str(a.get("why", ""))[:220]})
    opps, seen = [], set()
    for m in d.get("opps") or []:
        try:
            oid = int(m.get("id"))
        except Exception:
            continue
        if oid in by_id and oid not in seen:
            seen.add(oid)
            opps.append(dict(by_id[oid], reason=str(m.get("reason", ""))[:240]))
    return {
        "readiness_before": base, "readiness_now": readiness, "readiness_source": source,
        "headline": str(d.get("headline", ""))[:240], "actions": actions[:4],
        "focus_skills": _strs(d.get("focus_skills"), 3, 60), "opps": opps[:4],
    }
