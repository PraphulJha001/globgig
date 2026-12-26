import json
import requests
from bs4 import BeautifulSoup

HEADERS = {"User-Agent": "GlobGigBot/0.1 (student hackathon project)"}
sources = json.load(open("data/sources.json", encoding="utf-8"))
good, bad = [], []

for url in sources:
    try:
        r = requests.get(url, headers=HEADERS, timeout=15)
        soup = BeautifulSoup(r.text, "html.parser")
        for t in soup(["script", "style", "nav", "footer", "header", "noscript", "svg"]):
            t.decompose()
        n = len(" ".join(soup.get_text(" ", strip=True).split()))
        if r.status_code == 200 and n >= 300:
            print("OK  ", n, url)
            good.append(url)
        else:
            print("BAD ", r.status_code, n, url)
            bad.append(url)
    except Exception as e:
        print("BAD ", type(e).__name__, url)
        bad.append(url)

print(len(good), "good,", len(bad), "bad")
json.dump(good, open("data/sources_good.json", "w", encoding="utf-8"), indent=2)
print("Wrote data/sources_good.json (only the good links)")
