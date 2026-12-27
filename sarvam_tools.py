import re
from sarvam_chat import client, chat
from usage import check_budget, log_call

LANGS = {
    "Hindi": "hi-IN",
    "Kannada": "kn-IN",
    "Tamil": "ta-IN",
    "Telugu": "te-IN",
    "Malayalam": "ml-IN",
    "Bengali": "bn-IN",
    "Marathi": "mr-IN",
    "Gujarati": "gu-IN",
}


def translate_text(text, lang_code):
    check_budget()
    text = text[:900]
    resp = client.text.translate(
        input=text,
        source_language_code="en-IN",
        target_language_code=lang_code,
        model="mayura:v1",
    )
    log_call("mayura:v1", "translate", len(text))
    return resp.translated_text


def why_match(opp, branches, interests):
    who = ", ".join(branches) if branches else "any branch"
    likes = ", ".join(interests) if interests else "a wide range of topics"
    prompt = (
        f"A student studying {who}, interested in {likes}, is looking at this opportunity: "
        f"{opp.title} by {opp.organization}. {opp.summary} "
        "In one friendly sentence of at most 30 words, explain why it fits this student. "
        "If it only partly fits, say so honestly. Reply with only that sentence."
    )
    for _ in range(3):
        resp = chat([{"role": "user", "content": prompt}], temperature=0.3, max_tokens=1500, purpose="why_match")
        text = resp.choices[0].message.content or ""
        text = re.sub(r"<think>.*?</think>", "", text, flags=re.DOTALL).strip()
        if text:
            return text
    raise ValueError("Empty reply from model")


import os
import json
import tempfile
from extractor import _parse_json, _keep, ALL_BRANCHES
from taxonomy import INTERESTS

TYPES = ["internship", "course", "contest", "workshop"]


def speak_text(text, lang_code, speaker="shubh"):
    check_budget()
    text = text[:1200]
    kwargs = dict(text=text, model="bulbul:v3", speaker=speaker)
    try:
        resp = client.text_to_speech.convert(language_code=lang_code, **kwargs)
    except TypeError:
        resp = client.text_to_speech.convert(target_language_code=lang_code, **kwargs)
    log_call("bulbul:v3", "speak", len(text))
    return resp.audios[0]


def transcribe_audio(data, filename="voice.webm"):
    check_budget()
    suffix = os.path.splitext(filename or "")[1].lower()
    if suffix not in (".webm", ".m4a", ".mp4", ".wav", ".mp3", ".ogg", ".aac", ".flac"):
        suffix = ".webm"
    with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as tmp:
        tmp.write(data)
        path = tmp.name
    try:
        with open(path, "rb") as f:
            resp = client.speech_to_text.transcribe(file=f, model="saaras:v3", mode="transcribe")
    finally:
        try:
            os.remove(path)
        except OSError:
            pass
    log_call("saaras:v3", "voice_transcribe", len(data))
    return (resp.transcript or "").strip(), getattr(resp, "language_code", None)


def voice_to_filters(transcript):
    system = (
        "You turn a student's spoken request into search filters for an opportunities map. "
        "The request may be in any Indian language or English. "
        "Return ONLY one JSON object, with no explanation and no markdown fences, in this shape: "
        '{"field": "STEM" or "Non-STEM" or null, "branches": [], "interests": [], "types": [], "country": null, "reply": ""}. '
        "branches must be chosen ONLY from " + json.dumps(ALL_BRANCHES) + ". "
        "interests must be chosen ONLY from " + json.dumps(INTERESTS) + ". "
        'types must be chosen ONLY from ["internship", "course", "contest", "workshop"]. '
        "country is the English name of a country if one is mentioned, otherwise null. "
        "reply is one short friendly English sentence saying what you are showing."
    )
    empty = {"field": None, "branches": [], "interests": [], "types": [], "country": None, "reply": ""}
    for _ in range(2):
        resp = chat(
            [{"role": "system", "content": system}, {"role": "user", "content": transcript}],
            temperature=0.1, max_tokens=1500, purpose="voice_filters",
        )
        content = resp.choices[0].message.content or ""
        if not content:
            continue
        try:
            d = _parse_json(content)
        except Exception:
            continue
        raw = str(d.get("field") or "").lower().replace("-", "").replace(" ", "")
        field = "Non-STEM" if raw == "nonstem" else ("STEM" if raw == "stem" else None)
        return {
            "field": field,
            "branches": _keep(d.get("branches"), ALL_BRANCHES),
            "interests": _keep(d.get("interests"), INTERESTS),
            "types": _keep(d.get("types"), TYPES),
            "country": d.get("country") or None,
            "reply": str(d.get("reply", ""))[:200],
        }
    return empty
