import json
import re
from typing import Any, Dict, List

from fastapi import APIRouter, File, HTTPException, UploadFile
from pydantic import BaseModel

from extractor import _parse_json
from sarvam_chat import chat
from sarvam_more import embed_prefixed
from sarvam_tools import LANGS, speak_text, transcribe_audio
from usage import BudgetExceeded

router = APIRouter()
DATA_FILE = "data/opportunities.json"

PERSONAS = {
    "aarav": "You are Aarav, a cheerful, energetic senior student who helps juniors find opportunities. Casual, upbeat, short sentences, an occasional emoji.",
    "meera": "You are Meera, a calm, organised mentor who is great at plans and schedules. Warm, precise and encouraging.",
    "phobia": "You are Phobia the Scholar, a playful owl-like mascot who loves learning. Witty and curious, and you add one tiny fun fact or study tip when it fits.",
}
VOICES = {"aarav": "shubh", "meera": "priya", "phobia": "kavya"}
_cache = {}
_tts = {}


def _doc(o):
    return "title: none | text: " + o["title"] + ". " + o["organization"] + ". " + o["summary"] + " " + ", ".join(o.get("branches", []) + o.get("interests", []))


def retrieve(query, items, k=8):
    try:
        sig = tuple(o["id"] for o in items)
        if _cache.get("sig") != sig:
            _cache["vecs"] = embed_prefixed([_doc(o) for o in items], "semantic_index")
            _cache["sig"] = sig
        qv = embed_prefixed(["task: search result | query: " + query[:500]], "semantic_query")[0]
        scored = sorted(((sum(a * b for a, b in zip(qv, v)), o) for v, o in zip(_cache["vecs"], items)), key=lambda x: -x[0])
        return [o for _, o in scored[:k]]
    except Exception:
        words = set(re.findall(r"[a-z0-9]+", query.lower()))

        def kw(o):
            text = (o["title"] + " " + o["summary"] + " " + " ".join(o.get("branches", []) + o.get("interests", []))).lower()
            return sum(1 for w in words if len(w) > 3 and w in text)

        return sorted(items, key=kw, reverse=True)[:k]


class ChatReq(BaseModel):
    agent: str = "aarav"
    message: str
    history: List[Dict[str, Any]] = []
    profile: Dict[str, Any] = {}
    exams: List[Dict[str, Any]] = []
    tasks: List[Dict[str, Any]] = []


@router.post("/agent/chat")
def agent_chat(req: ChatReq):
    persona = PERSONAS.get(req.agent, PERSONAS["aarav"])
    with open(DATA_FILE, encoding="utf-8") as f:
        items = json.load(f)
    prof = req.profile or {}
    lang = prof.get("language") or "English"
    past = [str(m.get("content", "")) for m in req.history if m.get("role") == "user"][-2:]
    query = " ".join(past + [req.message] + list(prof.get("interests") or []) + list(prof.get("branches") or []))
    cands = retrieve(query, items, 8)
    view = [
        {"id": o["id"], "title": o["title"], "type": o["type"], "organization": o["organization"],
         "where": o["city"] + ", " + o["country"], "deadline": o.get("deadline"), "about": o["summary"][:140]}
        for o in cands
    ]
    student = {k: prof.get(k) for k in ("country", "year", "field", "branches", "interests", "looking_for")}
    system = (
        persona + " You are the in-app guide of GlobGig, a 3D globe of courses, workshops, research internships and contests. "
        "Recommend ONLY opportunities from the candidates list and never invent programmes, dates, fees or links. "
        "If nothing fits, say so honestly and suggest the student use the Suggest button to add one. "
        "If the student asks about exams, tasks or their plan, use the exams and tasks given; if none are given, say you do not have their schedule yet. "
        "Keep the reply under 80 words, friendly, and written in " + lang + ". "
        'Return ONLY one JSON object with no markdown fences: {"reply": "...", "show_ids": [ids from candidates to highlight, at most 5, or an empty list]}.'
    )
    user = json.dumps(
        {"student": student, "exams": req.exams[:10], "tasks_today": req.tasks[:15], "candidates": view, "message": req.message},
        ensure_ascii=False,
    )
    msgs = [{"role": "system", "content": system}]
    for m in req.history[-6:]:
        if m.get("role") in ("user", "assistant") and m.get("content"):
            msgs.append({"role": m["role"], "content": str(m["content"])[:600]})
    msgs.append({"role": "user", "content": user})
    try:
        resp = chat(msgs, temperature=0.4, max_tokens=2000, purpose="agent_chat")
    except BudgetExceeded as e:
        raise HTTPException(status_code=429, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=502, detail="Sarvam chat failed: " + str(e))
    content = resp.choices[0].message.content or ""
    reply, ids = "", []
    try:
        parsed = _parse_json(content)
        reply = str(parsed.get("reply", "")).strip()
        ids = [int(i) for i in parsed.get("show_ids", []) if str(i).lstrip("-").isdigit()]
    except Exception:
        reply = re.sub(r"<think>.*?</think>", "", content, flags=re.DOTALL).strip()
    if not reply:
        reply = "Sorry, I could not think of an answer. Could you ask that another way?"
    by_id = {o["id"]: o for o in cands}
    show = [by_id[i] for i in ids if i in by_id][:5]
    return {"reply": reply, "show": show}


class AgentSpeak(BaseModel):
    agent: str = "aarav"
    text: str
    language: str = "English"


@router.post("/agent/speak")
def agent_speak(req: AgentSpeak):
    code = "en-IN" if req.language == "English" else LANGS.get(req.language)
    if not code:
        raise HTTPException(status_code=400, detail="Unsupported language")
    text = re.sub(r"\s+", " ", req.text).strip()[:900]
    if not text:
        raise HTTPException(status_code=400, detail="Nothing to read")
    voice = VOICES.get(req.agent, "shubh")
    key = (text, code, voice)
    if key not in _tts:
        try:
            try:
                _tts[key] = speak_text(text, code, voice)
            except BudgetExceeded:
                raise
            except Exception:
                _tts[key] = speak_text(text, code, "shubh")
        except BudgetExceeded as e:
            raise HTTPException(status_code=429, detail=str(e))
        except Exception as e:
            raise HTTPException(status_code=502, detail="Sarvam speech failed: " + str(e))
    return {"audio_b64": _tts[key], "mime": "audio/wav"}


@router.post("/agent/transcribe")
def agent_transcribe(audio: UploadFile = File(...)):
    data = audio.file.read()
    if len(data) < 800:
        raise HTTPException(status_code=400, detail="Recording too short. Try again.")
    try:
        transcript, lang = transcribe_audio(data, audio.filename or "voice.webm")
    except BudgetExceeded as e:
        raise HTTPException(status_code=429, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=502, detail="Sarvam voice failed: " + str(e))
    return {"transcript": transcript, "language": lang}
