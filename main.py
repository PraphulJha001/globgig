import json
from typing import List, Optional

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from models import Opportunity
from taxonomy import FIELDS, BRANCHES, INTERESTS
from extractor import extract_opportunity
from sarvam_tools import translate_text, why_match, LANGS

DATA_FILE = "data/opportunities.json"

app = FastAPI(
    title="GlobGig API",
    description="Opportunities from around the world, matched to you. Powered by Sarvam AI.",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

_tr_cache = {}
_why_cache = {}


def load_items():
    with open(DATA_FILE, encoding="utf-8") as f:
        return [Opportunity(**o) for o in json.load(f)]


def match_score(opp, branches, interests):
    if not branches and not interests:
        return None
    b = 1.0 if branches and set(branches) & set(opp.branches) else 0.0
    overlap = len(set(interests) & set(opp.interests))
    i = min(1.0, overlap / min(len(interests), 2)) if interests else 0.0
    if branches and interests:
        score = 40 * b + 60 * i
    elif branches:
        score = 100 * b
    else:
        score = 100 * i
    return round(score)


@app.get("/", include_in_schema=False)
def root():
    return RedirectResponse("/app/")


@app.get("/meta")
def meta():
    return {"fields": FIELDS, "branches": BRANCHES, "interests": INTERESTS, "languages": list(LANGS.keys())}


@app.get("/opportunities")
def list_opportunities(
    field: Optional[str] = None,
    branch: List[str] = Query(default=[]),
    interest: List[str] = Query(default=[]),
    type: Optional[str] = None,
    country: Optional[str] = None,
    q: Optional[str] = None,
):
    results = []
    for o in load_items():
        if field and (o.field or "").lower() != field.lower():
            continue
        if type and o.type.value != type.lower():
            continue
        if country and o.country.lower() != country.lower():
            continue
        if q and q.lower() not in f"{o.title} {o.summary} {o.organization}".lower():
            continue
        score = match_score(o, branch, interest)
        if (branch or interest) and not score:
            continue
        item = o.model_dump(mode="json")
        item["match"] = score
        results.append(item)
    if branch or interest:
        results.sort(key=lambda x: x["match"] or 0, reverse=True)
    return results


@app.get("/opportunities/{opp_id}")
def get_opportunity(opp_id: int):
    for o in load_items():
        if o.id == opp_id:
            return o.model_dump(mode="json")
    raise HTTPException(status_code=404, detail="Opportunity not found")


class ExtractRequest(BaseModel):
    text: str
    url: str = ""
    save: bool = False


@app.post("/extract")
def extract(req: ExtractRequest):
    with open(DATA_FILE, encoding="utf-8") as f:
        items = json.load(f)
    next_id = max((o["id"] for o in items), default=0) + 1
    try:
        opp = extract_opportunity(req.text, next_id, req.url)
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Sarvam extraction failed: {e}")
    data = opp.model_dump(mode="json")
    if req.save:
        items.append(data)
        with open(DATA_FILE, "w", encoding="utf-8") as f:
            json.dump(items, f, indent=2, ensure_ascii=False)
    return data


class TranslateRequest(BaseModel):
    text: str
    language: str = "Hindi"


@app.post("/translate")
def translate(req: TranslateRequest):
    code = LANGS.get(req.language)
    if not code:
        raise HTTPException(status_code=400, detail="Unsupported language")
    key = (req.text, code)
    if key not in _tr_cache:
        try:
            _tr_cache[key] = translate_text(req.text, code)
        except Exception as e:
            raise HTTPException(status_code=502, detail=f"Sarvam translation failed: {e}")
    return {"language": req.language, "translated_text": _tr_cache[key]}


class WhyRequest(BaseModel):
    opp_id: int
    branches: List[str] = []
    interests: List[str] = []


@app.post("/why")
def why(req: WhyRequest):
    opp = next((o for o in load_items() if o.id == req.opp_id), None)
    if not opp:
        raise HTTPException(status_code=404, detail="Opportunity not found")
    key = (req.opp_id, tuple(req.branches), tuple(req.interests))
    if key not in _why_cache:
        try:
            _why_cache[key] = why_match(opp, req.branches, req.interests)
        except Exception as e:
            raise HTTPException(status_code=502, detail=f"Sarvam explanation failed: {e}")
    return {"reason": _why_cache[key]}


app.mount("/app", StaticFiles(directory="static", html=True), name="app")


from usage import summary as usage_summary


@app.get("/usage")
def usage():
    return usage_summary()


from extractor import _parse_json
from sarvam_chat import chat as sarvam_chat_call
from usage import BudgetExceeded

_rec_cache = {}


class Profile(BaseModel):
    name: str = ""
    country: str = ""
    city: str = ""
    college: str = ""
    year: str = ""
    field: str = ""
    branches: List[str] = []
    interests: List[str] = []
    looking_for: List[str] = []
    language: str = "English"


class RecommendRequest(BaseModel):
    profile: Profile


def _fit_score(o, p):
    s = 0
    if p.field and (o.field or "") == p.field:
        s += 2
    s += 3 * len(set(p.branches) & set(o.branches))
    s += 2 * len(set(p.interests) & set(o.interests))
    if p.looking_for and o.type.value in [x.lower() for x in p.looking_for]:
        s += 2
    if p.country and o.country.lower() == p.country.lower():
        s += 1
    return s


@app.post("/recommend")
def recommend(req: RecommendRequest):
    p = req.profile
    key = json.dumps(p.model_dump(), sort_keys=True)
    if key in _rec_cache:
        return _rec_cache[key]

    items = load_items()
    ranked = sorted(items, key=lambda o: _fit_score(o, p), reverse=True)[:15]
    by_id = {o.id: o for o in ranked}
    candidates = [
        {
            "id": o.id,
            "title": o.title,
            "type": o.type.value,
            "organization": o.organization,
            "where": o.city + ", " + o.country,
            "about": o.summary[:160],
            "tags": o.branches + o.interests,
        }
        for o in ranked
    ]

    lang_note = ""
    if p.language and p.language != "English":
        lang_note = " Write every reason in " + p.language + "."
    system = (
        "You are a friendly study and career advisor helping a student find opportunities. "
        "Return ONLY one JSON object, with no explanation and no markdown fences, in this shape: "
        '{"picks": [{"id": 1, "reason": "..."}]}. '
        "Choose the 5 best opportunities (fewer if fewer fit) ONLY from the candidate list, best first. "
        "Each reason is one sentence of at most 25 words, specific to this student." + lang_note
    )
    user = (
        "Student: country " + (p.country or "not given") + "; year " + (p.year or "not given")
        + "; studying " + (p.field or "any field") + " (" + (", ".join(p.branches) or "any branch") + ")"
        + "; interests: " + (", ".join(p.interests) or "open")
        + "; looking for: " + (", ".join(p.looking_for) or "anything")
        + ".\nCandidates: " + json.dumps(candidates, ensure_ascii=False)
    )

    picks = []
    try:
        for _ in range(2):
            resp = sarvam_chat_call(
                [{"role": "system", "content": system}, {"role": "user", "content": user}],
                temperature=0.3,
                max_tokens=3000,
                purpose="recommend",
            )
            content = resp.choices[0].message.content or ""
            if not content:
                continue
            try:
                parsed = _parse_json(content)
            except Exception:
                continue
            seen = set()
            for pk in parsed.get("picks", []):
                try:
                    oid = int(pk.get("id"))
                except Exception:
                    continue
                if oid in by_id and oid not in seen:
                    seen.add(oid)
                    item = by_id[oid].model_dump(mode="json")
                    item["match"] = match_score(by_id[oid], p.branches, p.interests)
                    picks.append({"opportunity": item, "reason": str(pk.get("reason", ""))})
            if picks:
                break
    except BudgetExceeded as e:
        raise HTTPException(status_code=429, detail=str(e))
    except Exception:
        picks = []

    fallback = False
    if not picks:
        fallback = True
        for o in ranked[:5]:
            item = o.model_dump(mode="json")
            item["match"] = match_score(o, p.branches, p.interests)
            picks.append({"opportunity": item, "reason": "A close match for your branch, interests and preferences."})

    result = {"picks": picks, "fallback": fallback}
    if not fallback:
        _rec_cache[key] = result
    return result


from fastapi import UploadFile, File
from sarvam_tools import transcribe_audio, voice_to_filters, speak_text

_tts_cache = {}


class SpeakRequest(BaseModel):
    text: str
    language: str = "English"


@app.post("/speak")
def speak(req: SpeakRequest):
    code = "en-IN" if req.language == "English" else LANGS.get(req.language)
    if not code:
        raise HTTPException(status_code=400, detail="Unsupported language")
    text = req.text.strip()[:1200]
    if not text:
        raise HTTPException(status_code=400, detail="Nothing to read")
    key = (text, code)
    if key not in _tts_cache:
        try:
            _tts_cache[key] = speak_text(text, code)
        except BudgetExceeded as e:
            raise HTTPException(status_code=429, detail=str(e))
        except Exception as e:
            raise HTTPException(status_code=502, detail="Sarvam speech failed: " + str(e))
    return {"audio_b64": _tts_cache[key], "mime": "audio/wav"}


@app.post("/voice/search")
def voice_search(audio: UploadFile = File(...)):
    data = audio.file.read()
    if len(data) < 800:
        raise HTTPException(status_code=400, detail="Recording too short. Try again.")
    try:
        transcript, lang = transcribe_audio(data, audio.filename or "voice.webm")
        if not transcript:
            return {"transcript": "", "language": lang, "filters": None}
        filters = voice_to_filters(transcript)
    except BudgetExceeded as e:
        raise HTTPException(status_code=429, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=502, detail="Sarvam voice failed: " + str(e))
    return {"transcript": transcript, "language": lang, "filters": filters}


import os
import time
from fastapi import Request, Form
from trust import run_submission, load_subs, decide_submission

_rate = {}


@app.post("/submit")
def submit(request: Request, url: str = Form(""), text: str = Form(""), file: Optional[UploadFile] = File(None)):
    ip = request.client.host if request.client else "unknown"
    now = time.time()
    recent = [t for t in _rate.get(ip, []) if now - t < 3600]
    if len(recent) >= 6:
        raise HTTPException(status_code=429, detail="Too many submissions. Please try again later.")
    recent.append(now)
    _rate[ip] = recent
    fbytes, fname, fmime = None, "", ""
    if file is not None and file.filename:
        fbytes = file.file.read(8000001)
        if len(fbytes) > 8000000:
            raise HTTPException(status_code=413, detail="File too large (8 MB max)")
        fname, fmime = file.filename, file.content_type or ""
    try:
        return run_submission(url.strip(), text.strip(), fbytes, fname, fmime)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except BudgetExceeded as e:
        raise HTTPException(status_code=429, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=502, detail="Check failed: " + str(e))


def _admin_ok(key):
    k = os.getenv("ADMIN_KEY", "")
    return bool(k) and key == k


@app.get("/admin/submissions")
def admin_list(key: str = ""):
    if not _admin_ok(key):
        raise HTTPException(status_code=403, detail="Wrong or missing admin key")
    return [s for s in load_subs() if s["status"] == "pending"]


class DecideRequest(BaseModel):
    key: str
    id: str
    action: str


@app.post("/admin/decide")
def admin_decide(req: DecideRequest):
    if not _admin_ok(req.key):
        raise HTTPException(status_code=403, detail="Wrong or missing admin key")
    try:
        return decide_submission(req.id, req.action)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


from agent import router as agent_router
app.include_router(agent_router)




from career import router as career_router
app.include_router(career_router)
