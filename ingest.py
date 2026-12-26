import json
import os
import time
import hashlib
from datetime import datetime, timezone
from urllib import robotparser
from urllib.parse import urlparse

import requests
from bs4 import BeautifulSoup

from extractor import extract_opportunity

DATA_FILE = "data/opportunities.json"
SOURCES_FILE = "data/sources.json"
STATE_FILE = "data/ingest_state.json"
HEADERS = {"User-Agent": "GlobGigBot/0.1 (student hackathon project)"}
MAX_CHARS = 6000
MIN_CHARS = 300
KEYWORDS = [
    "intern", "fellowship", "workshop", "course", "contest", "hackathon",
    "competition", "challenge", "apply", "application", "deadline", "program",
]


def load_json(path, default):
    if not os.path.exists(path):
        return default
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def save_json(path, data):
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)


def norm(url):
    return url.strip().rstrip("/").lower()


def allowed_by_robots(url):
    parts = urlparse(url)
    rp = robotparser.RobotFileParser()
    rp.set_url(f"{parts.scheme}://{parts.netloc}/robots.txt")
    try:
        rp.read()
        return rp.can_fetch(HEADERS["User-Agent"], url)
    except Exception:
        return True


def fetch_text(url):
    if not allowed_by_robots(url):
        print("SKIP (robots.txt disallows)", url)
        return None
    resp = requests.get(url, headers=HEADERS, timeout=20)
    resp.raise_for_status()
    soup = BeautifulSoup(resp.text, "html.parser")
    for tag in soup(["script", "style", "nav", "footer", "header", "noscript", "svg"]):
        tag.decompose()
    text = " ".join(soup.get_text(" ", strip=True).split())
    if len(text) < MIN_CHARS:
        print("SKIP (too little text, maybe a JavaScript page)", url)
        return None
    lowered = text.lower()
    if not any(k in lowered for k in KEYWORDS):
        print("SKIP (no opportunity keywords)", url)
        return None
    return text[:MAX_CHARS]


def run(max_calls=10):
    sources = load_json(SOURCES_FILE, [])
    items = load_json(DATA_FILE, [])
    state = load_json(STATE_FILE, {})
    by_url = {norm(o["url"]): i for i, o in enumerate(items)}
    next_id = max((o["id"] for o in items), default=0) + 1
    calls = added = updated = 0

    for url in sources:
        if not str(url).startswith("http"):
            continue
        if calls >= max_calls:
            print("Call limit reached, stopping this run.")
            break
        key = norm(url)
        try:
            text = fetch_text(url)
        except Exception as e:
            print("SKIP (fetch error)", url, "->", e)
            continue
        if text is None:
            continue

        digest = hashlib.sha256(text.encode("utf-8")).hexdigest()
        if state.get(key, {}).get("hash") == digest:
            print("UNCHANGED", url)
            continue

        idx = by_url.get(key)
        use_id = items[idx]["id"] if idx is not None else next_id
        calls += 1
        try:
            opp = extract_opportunity(text, use_id, url)
        except Exception as e:
            print("FAIL (Sarvam)", url, "->", e)
            continue

        data = opp.model_dump(mode="json")
        if idx is not None:
            items[idx] = data
            updated += 1
            label = "UPDATED"
        else:
            items.append(data)
            by_url[key] = len(items) - 1
            next_id += 1
            added += 1
            label = "ADDED"
        state[key] = {
            "hash": digest,
            "checked": datetime.now(timezone.utc).isoformat(),
        }
        print(label, "|", data["title"], "|", data["city"], data["country"], "|", data["interests"])
        time.sleep(1)

    save_json(DATA_FILE, items)
    save_json(STATE_FILE, state)
    summary = {"added": added, "updated": updated, "sarvam_calls": calls, "total": len(items)}
    print("Run finished:", summary)
    return summary


if __name__ == "__main__":
    run()
