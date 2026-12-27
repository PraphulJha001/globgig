import json
import os
import threading
from datetime import datetime

from dotenv import load_dotenv

load_dotenv()

USAGE_FILE = "data/usage.json"
_lock = threading.Lock()


class BudgetExceeded(Exception):
    pass


def _today():
    return datetime.now().date().isoformat()


def _load():
    if not os.path.exists(USAGE_FILE):
        return {}
    try:
        with open(USAGE_FILE, encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return {}


def _cap():
    return int(os.getenv("SARVAM_DAILY_CAP", "300"))


def check_budget():
    with _lock:
        used = _load().get(_today(), {}).get("total", 0)
    if used >= _cap():
        raise BudgetExceeded("Daily Sarvam budget reached (" + str(_cap()) + " calls). Try again tomorrow.")


def log_call(product, purpose, chars=0):
    with _lock:
        data = _load()
        day = data.setdefault(_today(), {"total": 0, "chars": 0, "by_product": {}, "by_purpose": {}})
        day["total"] += 1
        day["chars"] += chars
        day["by_product"][product] = day["by_product"].get(product, 0) + 1
        day["by_purpose"][purpose] = day["by_purpose"].get(purpose, 0) + 1
        with open(USAGE_FILE, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2)


def summary():
    data = _load()
    today = data.get(_today(), {"total": 0, "chars": 0, "by_product": {}, "by_purpose": {}})
    return {
        "today": today,
        "all_time_calls": sum(v.get("total", 0) for v in data.values()),
        "daily_cap": _cap(),
    }
