import json
from extractor import tag_opportunity

DATA_FILE = "data/opportunities.json"

with open(DATA_FILE, encoding="utf-8") as f:
    items = json.load(f)

for item in items:
    if item.get("field") and item.get("interests"):
        continue
    try:
        tags = tag_opportunity(item)
    except Exception as e:
        print("Skipped", item["id"], item["title"], "->", e)
        continue
    item.update(tags)
    print(item["id"], item["title"], "->", tags["field"], tags["branches"], tags["interests"])

with open(DATA_FILE, "w", encoding="utf-8") as f:
    json.dump(items, f, indent=2, ensure_ascii=False)
print("Done.")
