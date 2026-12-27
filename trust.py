import ipaddress
import json
import os
import re
import socket
import uuid
from datetime import date, datetime
from difflib import SequenceMatcher
from urllib.parse import urljoin, urlparse

import requests
from bs4 import BeautifulSoup

from extractor import extract_opportunity
from sarvam_more import embed_texts, prism_decide, vision_read

DATA_FILE = "data/opportunities.json"
SUB_FILE = "data/submissions.json"
HEADERS = {"User-Agent": "GlobGigBot/0.1 (student hackathon project)"}

EDU = (".edu", ".ac.in", ".ac.uk", ".edu.au", ".ac.jp", ".edu.cn", ".ac.za", ".gov", ".gov.in", ".nic.in", ".ac.nz", ".ac.kr", ".edu.sg", ".ac.il")
RISKY = ("bit.ly", "tinyurl.com", "wa.me", "t.me", "whatsapp.com", "instagram.com", "facebook.com", "linktr.ee", "forms.gle", "docs.google.com")
SCAM = [
    r"registration fee", r"processing fee", r"pay (a|the)? ?(fee|amount)", r"send (us )?money",
    r"guaranteed (job|placement|selection)", r"100% (placement|job|selection)",
    r"whatsapp (us|only|number)", r"telegram", r"lottery", r"bank account", r"\botp\b",
    r"limited seats.{0,40}(hurry|act now)",
]
QUESTIONS = {
    "legit": {
        "type": "noul",
        "instructions": "Is this a genuine course, workshop, research internship or contest offered by a real institution or organisation, judging by the evidence given?",
    },
    "scam": {
        "type": "noul",
        "instructions": "Does this look like a scam, spam or misleading advertisement, for example asking students for fees, personal documents, or contact through unofficial channels?",
    },
}


def norm(u):
    return (u or "").strip().rstrip("/").lower()


def load_json(path, default):
    if not os.path.exists(path):
        return default
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return default


def save_json(path, data):
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)


def load_subs():
    return load_json(SUB_FILE, [])


def public_host(host):
    try:
        infos = socket.getaddrinfo(host, None)
    except Exception:
        return False
    for info in infos:
        ip = ipaddress.ip_address(info[4][0])
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast:
            return False
    return True


def safe_fetch(url, max_redirects=3):
    cur = url
    for _ in range(max_redirects + 1):
        p = urlparse(cur)
        if p.scheme not in ("http", "https") or not p.hostname:
            return {"ok": False, "error": "The link must start with http or https"}
        if not public_host(p.hostname):
            return {"ok": False, "error": "The link points to a private or unknown address"}
        try:
            r = requests.get(cur, headers=HEADERS, timeout=15, allow_redirects=False, stream=True)
        except Exception:
            return {"ok": False, "error": "Could not connect to the link"}
        if r.status_code in (301, 302, 303, 307, 308):
            loc = r.headers.get("Location")
            r.close()
            if not loc:
                return {"ok": False, "error": "Bad redirect"}
            cur = urljoin(cur, loc)
            continue
        size, parts = 0, []
        for chunk in r.iter_content(65536):
            parts.append(chunk)
            size += len(chunk)
            if size > 1500000:
                break
        status = r.status_code
        r.close()
        return {"ok": status == 200, "status": status, "final_url": cur, "html": b"".join(parts).decode("utf-8", "ignore")}
    return {"ok": False, "error": "Too many redirects"}


def page_text(html):
    soup = BeautifulSoup(html, "html.parser")
    for t in soup(["script", "style", "nav", "footer", "header", "noscript", "svg"]):
        t.decompose()
    return " ".join(soup.get_text(" ", strip=True).split())


def domain_kind(host):
    h = (host or "").lower()
    if any(h == r or h.endswith("." + r) for r in RISKY):
        return "risky"
    if any(h.endswith(e) for e in EDU):
        return "edu"
    if h.endswith(".org") or h.endswith(".int"):
        return "org"
    return "other"


def find_duplicate(opp, items, subs):
    nurl = norm(opp.url)
    if nurl:
        for o in items:
            if norm(o.get("url")) == nurl:
                return o["title"]
        for s in subs:
            if norm(s.get("url")) == nurl and s.get("status") in ("verified", "pending", "approved"):
                return s["title"]
    new_text = opp.title + ". " + opp.summary
    cands = [(o["title"], o["title"] + ". " + o["summary"]) for o in items]
    try:
        vecs = embed_texts([new_text] + [c[1] for c in cands], "sentence similarity")
        nv = vecs[0]
        best_sim, best_title = 0.0, None
        for (title, _), v in zip(cands, vecs[1:]):
            sim = sum(a * b for a, b in zip(nv, v))
            if sim > best_sim:
                best_sim, best_title = sim, title
        return best_title if best_sim >= 0.92 else None
    except Exception:
        for title, _ in cands:
            if SequenceMatcher(None, opp.title.lower(), title.lower()).ratio() >= 0.85:
                return title
        return None


def run_submission(url, text, fbytes, fname, fmime):
    if not (url or text or fbytes):
        raise ValueError("Add a link, some text or a poster.")
    if url and not re.match(r"^https?://", url, re.I):
        url = "https://" + url
    checks = []

    def add(label, status, detail=""):
        checks.append({"label": label, "status": status, "detail": detail})

    heur = 0
    page = ""
    if url:
        host = urlparse(url).hostname or ""
        fetched = safe_fetch(url)
        if fetched.get("ok"):
            page = page_text(fetched["html"])
            if len(page) >= 300:
                heur += 25
                add("Official page opens and has real content", "pass")
            else:
                add("Page opens but has very little readable text", "warn", "It may load its content with JavaScript")
        else:
            add("Link could not be opened", "fail", fetched.get("error") or ("HTTP " + str(fetched.get("status"))))
        if url.lower().startswith("https://"):
            heur += 10
            add("Uses a secure https link", "pass")
        else:
            add("Not an https link", "warn")
        kind = domain_kind(host)
        if kind == "edu":
            heur += 25
            add("University or government domain", "pass", host)
        elif kind == "org":
            heur += 12
            add("Organisation domain", "pass", host)
        elif kind == "risky":
            add("Link is a shortener, chat or social link", "warn", host)
        else:
            add("Commercial or unknown domain", "warn", host)
    else:
        add("No official link was given", "warn", "Without a link it can only be sent for review")

    poster = ""
    if fbytes:
        ext = os.path.splitext(fname or "")[1].lower()
        mime = {".pdf": "application/pdf", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg"}.get(ext, fmime or "image/png")
        try:
            poster = vision_read(fbytes, fname, mime)
            add("Poster read by Sarvam Vision", "pass")
        except Exception as e:
            add("Could not read the poster", "warn", str(e)[:120])

    combined = "\n".join(x for x in [poster[:2500], page[:3500], (text or "")[:2000]] if x).strip()[:6000]
    if len(combined) < 80:
        raise ValueError("Not enough readable information to check. Add the announcement text or a clearer link.")

    items = load_json(DATA_FILE, [])
    subs = load_subs()
    next_id = max([o["id"] for o in items], default=0) + 1
    try:
        opp = extract_opportunity(combined, next_id, url)
    except Exception:
        raise ValueError("Sarvam could not find an opportunity in this content.")

    hard = []
    if page:
        toks = [w for w in re.findall(r"[a-z0-9]+", opp.title.lower()) if len(w) > 3]
        found = sum(1 for w in toks if w in page.lower())
        if toks and found / len(toks) >= 0.6:
            heur += 15
            add("Title matches the page", "pass")
        else:
            add("Title is not clearly on the page", "warn")

    blob = combined.lower()
    if any(re.search(p, blob) for p in SCAM):
        add("Warning phrases found (fees, WhatsApp-only, guarantees)", "fail")
        hard.append("scam phrases")
    else:
        heur += 15
        add("No scam-style phrases", "pass")

    if opp.deadline:
        try:
            d = datetime.strptime(opp.deadline, "%Y-%m-%d").date()
            if d < date.today():
                add("Deadline has already passed", "warn", opp.deadline)
            else:
                heur += 10
                add("Deadline is in the future", "pass", opp.deadline)
        except Exception:
            add("Deadline format unclear", "warn")
    else:
        heur += 5
        add("No deadline listed", "warn", "Students will be told to check the website")

    dup = find_duplicate(opp, items, subs)
    if dup:
        add("Already on GlobGig", "fail", dup)
        hard.append("duplicate")
    else:
        add("Not a duplicate (checked with embeddings)", "pass")

    state = {
        "title": opp.title, "organization": opp.organization, "type": opp.type.value,
        "location": opp.city + ", " + opp.country, "deadline": opp.deadline,
        "link_domain": urlparse(url).hostname if url else None,
        "summary": opp.summary, "evidence_excerpt": combined[:1200],
        "automatic_checks": [c["label"] + ": " + c["status"] for c in checks],
    }
    p_legit = p_scam = None
    try:
        answers = prism_decide(state, QUESTIONS)
        p_legit = float(answers["legit"].noul)
        p_scam = float(answers["scam"].noul)
        verdict = "pass" if (p_legit >= 0.7 and p_scam < 0.4) else ("warn" if p_legit >= 0.4 else "fail")
        add("Sarvam Prism: " + str(round(p_legit * 100)) + "% likely genuine, " + str(round(p_scam * 100)) + "% scam risk", verdict)
        if p_legit < 0.35:
            hard.append("looks fake")
    except Exception as e:
        add("Prism check unavailable", "warn", str(e)[:120])

    legit = p_legit if p_legit is not None else 0.5
    final = round(0.55 * legit * 100 + 0.45 * heur - (20 if (p_scam or 0) > 0.6 else 0))
    final = max(0, min(100, final))

    if hard or final < 40:
        status = "rejected"
        message = "Not accepted: " + (", ".join(hard) if hard else "low trust score") + "."
    elif final >= 75 and url:
        status = "verified"
        message = "Published on the globe with an AI-verified badge."
    else:
        status = "pending"
        message = "Sent for review. It will appear once approved."

    data = opp.model_dump(mode="json")
    sub = {
        "id": uuid.uuid4().hex[:8], "status": status, "score": final, "title": opp.title,
        "organization": opp.organization, "url": url,
        "created": datetime.now().isoformat(timespec="seconds"),
        "opportunity": data, "checks": checks, "prism": {"legit": p_legit, "scam": p_scam},
    }
    subs.append(sub)
    save_json(SUB_FILE, subs)
    if status == "verified":
        items.append(dict(data, trust=final, community=True))
        save_json(DATA_FILE, items)
    return {
        "id": sub["id"], "status": status, "score": final, "message": message,
        "opportunity": data, "checks": checks, "prism": sub["prism"],
    }


def decide_submission(sub_id, action):
    subs = load_subs()
    sub = next((s for s in subs if s["id"] == sub_id), None)
    if not sub:
        raise ValueError("Submission not found")
    if sub["status"] != "pending":
        raise ValueError("Already decided")
    if action == "approve":
        items = load_json(DATA_FILE, [])
        data = dict(sub["opportunity"])
        data["id"] = max([o["id"] for o in items], default=0) + 1
        data["trust"] = sub["score"]
        data["community"] = True
        items.append(data)
        save_json(DATA_FILE, items)
        sub["status"] = "approved"
    elif action == "reject":
        sub["status"] = "rejected"
    else:
        raise ValueError("Unknown action")
    save_json(SUB_FILE, subs)
    return {"ok": True, "status": sub["status"]}
