import os
from dotenv import load_dotenv
from sarvamai import SarvamAI

load_dotenv()
client = SarvamAI(api_subscription_key=os.getenv("SARVAM_API_KEY"))


def chat(messages, temperature=0.1, max_tokens=4000):
    kwargs = dict(
        model="sarvam-105b",
        messages=messages,
        temperature=temperature,
        max_tokens=max_tokens,
    )
    try:
        return client.chat.completions(reasoning_effort=None, **kwargs)
    except Exception:
        return client.chat.completions(reasoning_effort="low", **kwargs)
