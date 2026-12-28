import io
import os
import tempfile
import time
import zipfile

import requests
from dotenv import load_dotenv

from sarvam_chat import client
from usage import check_budget, log_call

load_dotenv()
API_KEY = os.getenv("SARVAM_API_KEY", "")


def embed_texts(texts, task="sentence similarity"):
    check_budget()
    inputs = ["task: " + task + " | query: " + t[:1500] for t in texts]
    r = requests.post(
        "https://api.sarvam.ai/v2/embeddings",
        headers={"api-subscription-key": API_KEY, "Content-Type": "application/json"},
        json={"model": "embeddinggemma-2", "input": inputs},
        timeout=40,
    )
    r.raise_for_status()
    rows = sorted(r.json()["data"], key=lambda d: d.get("index", 0))
    log_call("embeddinggemma-2", "duplicate_check", sum(len(t) for t in inputs))
    return [d["embedding"] for d in rows]


def prism_decide(state, questions):
    check_budget()
    resp = client.decisions.create(model="sarvam-prism", state=state, questions=questions)
    log_call("sarvam-prism", "trust_check", len(str(state)))
    return resp.answers


def vision_read(data, filename, mime):
    check_budget()
    suffix = os.path.splitext(filename or "")[1].lower() or ".png"
    with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as tmp:
        tmp.write(data)
        path = tmp.name
    try:
        with open(path, "rb") as f:
            job = client.doc_ai.parse(
                file=[(os.path.basename(filename or "poster" + suffix), f, mime)],
                language="en-IN",
                output_format="md",
            )
    finally:
        try:
            os.remove(path)
        except OSError:
            pass
    terminal = {"completed", "partially_completed", "failed", "rejected"}
    status = ""
    for _ in range(25):
        st = client.doc_ai.get_status(job_id=job.job_id)
        status = str(st.status).lower()
        if status in terminal:
            break
        time.sleep(3)
    if status not in ("completed", "partially_completed"):
        raise ValueError("Poster reading did not finish (" + status + ")")
    dl = client.doc_ai.get_download_url(job_id=job.job_id)
    resp = requests.get(dl.url, timeout=60)
    resp.raise_for_status()
    z = zipfile.ZipFile(io.BytesIO(resp.content))
    text = "\n".join(z.read(n).decode("utf-8", "ignore") for n in z.namelist() if n.lower().endswith(".md"))
    log_call("sarvam-vision", "read_poster", len(data))
    return text


def embed_prefixed(inputs, purpose="semantic_search"):
    check_budget()
    r = requests.post(
        "https://api.sarvam.ai/v2/embeddings",
        headers={"api-subscription-key": API_KEY, "Content-Type": "application/json"},
        json={"model": "embeddinggemma-2", "input": inputs},
        timeout=40,
    )
    r.raise_for_status()
    rows = sorted(r.json()["data"], key=lambda d: d.get("index", 0))
    log_call("embeddinggemma-2", purpose, sum(len(t) for t in inputs))
    return [d["embedding"] for d in rows]


def embed_prefixed(inputs, purpose="semantic_search"):
    check_budget()
    r = requests.post(
        "https://api.sarvam.ai/v2/embeddings",
        headers={"api-subscription-key": API_KEY, "Content-Type": "application/json"},
        json={"model": "embeddinggemma-2", "input": inputs},
        timeout=40,
    )
    r.raise_for_status()
    rows = sorted(r.json()["data"], key=lambda d: d.get("index", 0))
    log_call("embeddinggemma-2", purpose, sum(len(t) for t in inputs))
    return [d["embedding"] for d in rows]
