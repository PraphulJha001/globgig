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
