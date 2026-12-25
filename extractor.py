import os
import re
import json
from dotenv import load_dotenv
from sarvamai import SarvamAI
from models import Opportunity

load_dotenv()
client = SarvamAI(api_subscription_key=os.getenv("SARVAM_API_KEY"))

SYSTEM_PROMPT = """You extract engineering opportunities from raw webpage text.
Return ONLY one JSON object, with no explanation and no markdown fences.
Fields:
- title: string
- type: exactly one of "course", "workshop", "internship", "contest"
- organization: string
- country: string
- city: string (main city where it is held or the organizer is based; for online-only use the organizer's city)
- lat: number (latitude of that city)
- lng: number (longitude of that city)
- summary: string, one or two sentences, in your own words
- deadline: "YYYY-MM-DD" if the text clearly gives an application deadline, otherwise null
- url: the link if it appears in the text, otherwise ""
Never invent a deadline. Use null if unsure."""


def _parse_json(text):
    text = re.sub(r"<think>.*?</think>", "", text, flags=re.DOTALL)
    start, end = text.find("{"), text.rfind("}")
    if start == -1 or end == -1:
        raise ValueError("No JSON found in model reply:\n" + text)
    return json.loads(text[start:end + 1])


def extract_opportunity(raw_text, next_id, url=""):
    response = client.chat.completions(
        model="sarvam-105b",
        messages=[
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": raw_text},
        ],
        temperature=0.1,
    )
    content = response.choices[0].message.content
    if not content:
        raise ValueError("Empty reply from model, try again.")
    data = _parse_json(content)
    data["id"] = next_id
    if url:
        data["url"] = url
    return Opportunity(**data)
