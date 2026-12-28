import json
import os
import re
import tempfile
from datetime import date, datetime
from typing import Any, Dict, List

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from pydantic import BaseModel

from agent import PERSONAS
from extractor import _parse_json
from sarvam_chat import chat, client
from sarvam_more import vision_read
from sarvam_tools import LANGS, transcribe_audio
from usage import BudgetExceeded, check_budget, log_call

router = APIRouter()
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
TIME_RE = re.compile(r"^\d{2}:\d{2}$")


def _day(s):
    try:
        return datetime.strptime(s, "%Y-%m-%d").date()
    except Exception:
        return date.today()


def _valid_date(s):
    if not (isinstance(s, str) and DATE_RE.match(s)):
        return None
    try:
        datetime.strptime(s, "%Y-%m-%d")
        return s
    except Exception:
        return None


def clean_items(raw):
    out = []
    for it in raw or []:
        if not isinstance(it, dict):
            continue
        title = str(it.get("title") or "").strip()
        if not title:
            continue
        t = it.get("time")
        t = t if isinstance(t, str) and TIME_RE.match(t) else None
        out.append({"title": title[:140], "date": _valid_date(it.get("date")), "time": t})
    return out[:40]


def parse_items(text, kind, today, start=""):
    d = _day(today)
    if kind == "exams":
        what = 'exams. Each item: {"title": exam or subject name, "date": "YYYY-MM-DD", "time": "HH:MM" in 24-hour time or null}'
    elif kind == "course":
        what = (
            'study steps from a course schedule or syllabus. Each item: {"title": a short task such as "Week 2: Classification, watch lectures 3 and 4", "date": "YYYY-MM-DD"}. '
            "The course starts on " + (start or d.isoformat()) + "; turn week and day numbers into real dates counted from that start date"
        )
    else:
        what = 'to-do tasks. Each item: {"title": task, "date": "YYYY-MM-DD", "time": "HH:MM" in 24-hour time or null}'
    system = (
        "You read a student's text, which may be in any Indian language or English, and extract " + what + ". "
        "Today is " + d.isoformat() + " (" + d.strftime("%A") + "). Resolve words like tomorrow or next Monday from today. "
        "If the year is missing, use the next upcoming occurrence of that date. If a date is unknown use null. Write titles in English. "
        'Return ONLY one JSON object with no markdown fences: {"items": [...]}. At most 40 items.'
    )
    resp = chat(
        [{"role": "system", "content": system}, {"role": "user", "content": text[:6000]}],
        temperature=0.1, max_tokens=3000, purpose="plan_parse",
    )
    content = resp.choices[0].message.content or ""
    return clean_items(_parse_json(content).get("items"))


def _suffix(name):
    s = os.path.splitext(name or "")[1].lower()
    return s if s in (".webm", ".m4a", ".mp4", ".wav", ".mp3", ".ogg", ".aac", ".flac") else ".webm"


class ParseReq(BaseModel):
    text: str
    kind: str = "tasks"
    today: str = ""
    start: str = ""


@router.post("/plan/parse")
def plan_parse(req: ParseReq):
    try:
        return {"items": parse_items(req.text, req.kind, req.today, req.start)}
    except BudgetExceeded as e:
        raise HTTPException(status_code=429, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=502, detail="Sarvam could not read that: " + str(e))


@router.post("/plan/dictate")
def plan_dictate(audio: UploadFile = File(...), kind: str = Form("tasks"), today: str = Form(""), language: str = Form("English")):
    data = audio.file.read()
    if len(data) < 800:
        raise HTTPException(status_code=400, detail="Recording too short. Try again.")
    d = _day(today)
    code = "en-IN" if language == "English" else LANGS.get(language, "en-IN")
    label = "exams" if kind == "exams" else "tasks"
    rules = (
        'Return one JSON object {"items": [...]} listing the ' + label + " the speaker mentions. "
        "Each item has title (short, in English), date (YYYY-MM-DD or null) and time (HH:MM in 24-hour time, or null). "
        "Today is " + d.isoformat() + " (" + d.strftime("%A") + "). Resolve words like tomorrow or next Monday from today. "
        "If the year is missing, use the next upcoming occurrence of that date."
    )
    transcript, items, via = "", [], "dictate"
    try:
        check_budget()
        with tempfile.NamedTemporaryFile(suffix=_suffix(audio.filename), delete=False) as tmp:
            tmp.write(data)
            path = tmp.name
        try:
            with open(path, "rb") as f:
                res = client.dictate.transcribe(file=f, language_code=code, style={"preset": "clean"}, output_rules=rules)
        finally:
            try:
                os.remove(path)
            except OSError:
                pass
        log_call("sarvam-dictate", "plan_dictate", len(data))
        transcript = (getattr(res, "text", "") or "").strip()
        out = getattr(res, "output", None)
        jtxt = getattr(out, "text", None) if out is not None else None
        if jtxt:
            try:
                items = clean_items(_parse_json(jtxt).get("items"))
            except Exception:
                items = []
    except BudgetExceeded as e:
        raise HTTPException(status_code=429, detail=str(e))
    except Exception:
        transcript, items, via = "", [], "fallback"
    try:
        if not items:
            if not transcript:
                transcript, _ = transcribe_audio(data, audio.filename or "voice.webm")
                via = "saaras + sarvam-105b"
            else:
                via = "dictate + sarvam-105b"
            if transcript:
                items = parse_items(transcript, kind, today)
    except BudgetExceeded as e:
        raise HTTPException(status_code=429, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=502, detail="Sarvam could not read the recording: " + str(e))
    return {"transcript": transcript, "items": items, "via": via}


@router.post("/plan/timetable")
def plan_timetable(file: UploadFile = File(...), kind: str = Form("exams"), today: str = Form(""), start: str = Form("")):
    data = file.file.read(8000001)
    if len(data) > 8000000:
        raise HTTPException(status_code=413, detail="File too large (8 MB max)")
    ext = os.path.splitext(file.filename or "")[1].lower()
    mime = {".pdf": "application/pdf", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg"}.get(ext, file.content_type or "image/png")
    try:
        text = vision_read(data, file.filename or "timetable" + ext, mime)
        if len(text.strip()) < 20:
            raise ValueError("Nothing readable found in the file")
        items = parse_items(text, kind, today, start)
    except BudgetExceeded as e:
        raise HTTPException(status_code=429, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=502, detail="Could not read the file: " + str(e))
    return {"items": items, "via": "sarvam-vision + sarvam-105b"}


class TodayReq(BaseModel):
    agent: str = "aarav"
    today: str = ""
    exams: List[Dict[str, Any]] = []
    tasks: List[Dict[str, Any]] = []
    warnings: List[str] = []
    profile: Dict[str, Any] = {}


@router.post("/plan/today")
def plan_today(req: TodayReq):
    d = _day(req.today)
    lang = (req.profile or {}).get("language") or "English"
    persona = PERSONAS.get(req.agent, PERSONAS["aarav"])
    system = (
        persona + " You are planning a student's day. Use ONLY the exams, tasks and warnings given and never invent any. "
        "Say clearly what to do today in priority order, mention any exam within 7 days and any clash, and finish with one encouraging line. "
        "If nothing is scheduled, say so and suggest adding exams or a course schedule in the Planner. "
        "Write at most 110 words in " + lang + ". "
        'Return ONLY one JSON object with no markdown fences: {"summary": "...", "focus": ["up to 4 short bullet strings"]}.'
    )
    user = json.dumps(
        {"today": d.isoformat(), "weekday": d.strftime("%A"), "exams": req.exams[:15], "tasks": req.tasks[:30], "warnings": req.warnings[:8]},
        ensure_ascii=False,
    )
    try:
        resp = chat([{"role": "system", "content": system}, {"role": "user", "content": user}], temperature=0.4, max_tokens=2000, purpose="plan_today")
    except BudgetExceeded as e:
        raise HTTPException(status_code=429, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=502, detail="Sarvam failed: " + str(e))
    content = resp.choices[0].message.content or ""
    try:
        parsed = _parse_json(content)
        summary = str(parsed.get("summary", "")).strip()
        focus = [str(x) for x in parsed.get("focus", [])][:4]
    except Exception:
        summary = re.sub(r"<think>.*?</think>", "", content, flags=re.DOTALL).strip()
        focus = []
    return {"summary": summary or "I could not plan your day. Please try again.", "focus": focus}
