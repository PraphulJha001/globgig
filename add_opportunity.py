import json
import sys
from extractor import extract_opportunity

DATA_FILE = "data/opportunities.json"

if len(sys.argv) < 2:
    print("Usage: python add_opportunity.py <textfile> [url]")
    sys.exit(1)

raw_text = open(sys.argv[1], encoding="utf-8").read()
url = sys.argv[2] if len(sys.argv) > 2 else ""

with open(DATA_FILE, encoding="utf-8") as f:
    items = json.load(f)

next_id = max(o["id"] for o in items) + 1
opp = extract_opportunity(raw_text, next_id, url)

print(json.dumps(opp.model_dump(mode="json"), indent=2, ensure_ascii=False))

if input("\nSave this to the database? (y/n): ").strip().lower() == "y":
    items.append(opp.model_dump(mode="json"))
    with open(DATA_FILE, "w", encoding="utf-8") as f:
        json.dump(items, f, indent=2, ensure_ascii=False)
    print("Saved. Total:", len(items))
else:
    print("Not saved.")
