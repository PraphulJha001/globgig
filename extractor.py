import re
import json
from models import Opportunity
from taxonomy import FIELDS, BRANCHES, INTERESTS
from sarvam_chat import chat

ALL_BRANCHES = BRANCHES["STEM"] + BRANCHES["Non-STEM"]

TAG_RULES = (
    "- field: exactly one of " + json.dumps(FIELDS) + "\n"
    "- branches: list of 1 to 3 items, chosen ONLY from " + json.dumps(ALL_BRANCHES) + "\n"
    "- interests: list of 1 to 4 items, chosen ONLY from " + json.dumps(INTERESTS) + "\n"
)

EXTRACT_SYSTEM = (
    "You extract opportunities (courses, workshops, internships, contests) from raw webpage text.\n"
    "Return ONLY one JSON object, with no explanation and no markdown fences.\n"
    "Fields:\n"
    '- title: string\n'
    '- type: exactly one of "course", "workshop", "internship", "contest"\n'
    "- organization: string\n"
    "- country: string\n"
    "- city: string (where it is held or the organizer is based; online-only: organizer's city)\n"
    "- lat: number (latitude of that city)\n"
    "- lng: number (longitude of that city)\n"
    "- summary: string, one or two sentences, in your own words\n"
    '- deadline: "YYYY-MM-DD" if the text clearly gives an application deadline, otherwise null\n'
    '- url: the link if it appears in the text, otherwise ""\n'
    + TAG_RULES +
    "Never invent a deadline. Use null if unsure."
)

TAG_SYSTEM = (
    "You tag an opportunity so students can filter it.\n"
    "Return ONLY one JSON object, with no explanation and no markdown fences.\n"
    "Fields:\n" + TAG_RULES
)


def _parse_json(text):
    text = re.sub(r"<think>.*?</think>", "", text, flags=re.DOTALL)
    start, end = text.find("{"), text.rfind("}")
    if start == -1 or end == -1:
        raise ValueError("No JSON found in model reply:\n" + text)
    return json.loads(text[start:end + 1])


def _ask(system, user, tries=3):
    last_error = None
    for _ in range(tries):
        try:
            response = chat([
                {"role": "system", "content": system},
                {"role": "user", "content": user},
            ])
            choice = response.choices[0]
            content = choice.message.content
            if not content:
                reason = getattr(choice, "finish_reason", "unknown")
                raise ValueError("Empty reply from model (finish_reason=" + str(reason) + ").")
            return _parse_json(content)
        except Exception as e:
            last_error = e
    raise last_error


def _keep(values, allowed):
    lookup = {a.lower(): a for a in allowed}
    out = []
    for v in values or []:
        match = lookup.get(str(v).strip().lower())
        if match and match not in out:
            out.append(match)
    return out


def clean_tags(data):
    f = str(data.get("field", "")).strip().lower().replace("-", "").replace(" ", "")
    data["field"] = "Non-STEM" if f == "nonstem" else "STEM"
    data["branches"] = _keep(data.get("branches"), ALL_BRANCHES)
    data["interests"] = _keep(data.get("interests"), INTERESTS)
    return data


def extract_opportunity(raw_text, next_id, url=""):
    data = _ask(EXTRACT_SYSTEM, raw_text)
    data["id"] = next_id
    if url:
        data["url"] = url
    data = clean_tags(data)
    return Opportunity(**data)


def tag_opportunity(item):
    text = f"{item['title']} by {item['organization']}. {item['summary']}"
    data = clean_tags(_ask(TAG_SYSTEM, text))
    return {
        "field": data["field"],
        "branches": data["branches"],
        "interests": data["interests"],
    }
