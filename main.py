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
