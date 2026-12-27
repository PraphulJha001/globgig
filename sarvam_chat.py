import os
from dotenv import load_dotenv
from sarvamai import SarvamAI
from usage import check_budget, log_call

load_dotenv()
client = SarvamAI(api_subscription_key=os.getenv("SARVAM_API_KEY"))


def chat(messages, temperature=0.1, max_tokens=4000, purpose="extract_or_tag"):
    check_budget()
    kwargs = dict(
        model="sarvam-105b",
        messages=messages,
        temperature=temperature,
        max_tokens=max_tokens,
    )
    try:
        resp = client.chat.completions(reasoning_effort=None, **kwargs)
    except Exception:
        resp = client.chat.completions(reasoning_effort="low", **kwargs)
    log_call("sarvam-105b", purpose, sum(len(m["content"]) for m in messages))
    return resp
