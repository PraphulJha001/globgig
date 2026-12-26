import json
from models import Opportunity

with open("data/opportunities.json", encoding="utf-8") as f:
    items = [Opportunity(**o) for o in json.load(f)]

print(f"Loaded {len(items)} opportunities")
for o in items:
    print(o.id, o.title, "-", o.city, o.country)
    print("   ", o.field, "|", o.branches, "|", o.interests)
