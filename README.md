# 🌍 GlobGig

**Every opportunity on Earth, matched to you.**

**Live demo: https://globgig.onrender.com/app/**

GlobGig puts courses, workshops, research internships and contests from around the world on a 3D globe, then uses Sarvam AI to find, tag, match, translate, read aloud, vet and plan them in Indian languages and English.

Built for the **Indus AI Year-End Hackathon by Sarvam** by Praphul Chandra Jha.

## The problem

Students miss opportunities because they are scattered across hundreds of college and organiser sites, in different formats, and are never matched to a student's branch, interests or exam schedule. GlobGig collects them in one place, explains why each one fits, and plans around your exams.

## What you can do

- **Explore a globe** of 50+ opportunities (STEM and non-STEM, India first, then Europe, the US, Asia, Africa and more). Pins show type, hovering shows a card, clicking shows details, a match score and the official link.
- **Set a profile** (country, year, field, branch, interests, language). The globe filters to you, and **Find my opportunities** asks Sarvam for your top 5 with a personal reason each.
- **Keep a My Space** (saved, interested, participated), stored only in your browser.
- **Talk to it.** Voice search in Indian languages, listen to any opportunity read aloud, and translate summaries into 8 Indian languages.
- **Chat with a guide.** Choose Aarav, Meera or Phobia the Scholar. They roam the page, answer questions, search by meaning and highlight matches on the globe.
- **Plan your days.** Add exams by typing, speaking or uploading a timetable photo. Add a registered course's schedule and it becomes dated tasks. A Today view shows what to do and warns about clashes with exams.
- **Suggest an opportunity.** Paste a link, text or a poster. Sarvam extracts it and runs a trust check before it reaches the globe.
- **Auto-feed.** A script reads real college pages and adds opportunities, calling Sarvam only when a page has changed.

## Sarvam products used

| Sarvam product | Model or API | Where in the code | What it does |
|---|---|---|---|
| Sarvam-105B (via Token Factory) | `sarvam-105b` chat completions | `extractor.py`, `ingest.py`, `main.py` /recommend /why, `agent.py`, `planner.py`, `sarvam_tools.py` | Extracts and tags opportunities from web pages, picks your top matches, explains fit, powers the guides, turns speech and text into filters, exams and tasks |
| Mayura | `mayura:v1` translation | `sarvam_tools.py`, `/translate` | Translates summaries into Hindi, Kannada, Tamil, Telugu, Malayalam, Bengali, Marathi and Gujarati |
| Bulbul v3 | `bulbul:v3` text to speech | `sarvam_tools.py`, `/speak`, `/agent/speak` | Reads opportunities and guide replies aloud, in the user's language |
| Saaras v3 | `saaras:v3` speech to text | `sarvam_tools.py`, `/voice/search`, `/agent/transcribe` | Voice search and voice chat in Indian languages |
| Sarvam Vision (Document AI) | `doc_ai.parse` | `sarvam_more.py` | Reads posters, PDFs and timetables |
| Sarvam Prism | Decisions API | `trust.py` | Gives the probability that a suggested opportunity is genuine or a scam |
| EmbeddingGemma 2 (Token Factory) | `/v2/embeddings` | `trust.py`, `agent.py` | Finds duplicates and searches opportunities by meaning for the guides |
| Sarvam Dictate | `dictate.transcribe` | `planner.py` /plan/dictate | Turns a spoken list of exams or tasks into structured JSON (falls back to Saaras plus Sarvam-105B if Dictate rejects the audio) |

Every Sarvam call is logged by product and purpose in `data/usage.json` (see `/usage`) and capped per day by `SARVAM_DAILY_CAP`.

## How it works

```
Browser (globe.gl + plain JavaScript)          FastAPI backend                         Sarvam
 - profile, My Space, plan in localStorage ──►  main.py + agent.py + planner.py  ──►   105B, Mayura, Bulbul,
 - guides, planner, suggest, voice UI           trust.py, extractor.py                  Saaras, Vision, Prism,
                                                data/opportunities.json                 EmbeddingGemma, Dictate
                                                data/usage.json (call log + cap)
```

**Trust check for suggestions** (`trust.py`): a safe page fetch (blocks private addresses), a secure-link check, domain type, title-matches-page, scam-phrase scan, deadline check, duplicate check with embeddings, and two Prism questions. These combine into a 0 to 100 score. At 75 or more with an official link it is published as AI-verified. From 40 to 74 it goes to an admin review queue. Below 40, or with scam phrases or a duplicate, it is rejected with reasons shown. This is a trust score, not proof, which is why the middle band needs a human.

**Credit saving:** page hashes mean Sarvam is only called for new or changed pages, answers are cached, thinking mode is off for structured output, and a daily cap stops runaway usage.

## API

| Endpoint | Purpose |
|---|---|
| `GET /meta`, `GET /opportunities`, `GET /opportunities/{id}` | Filters, listing with match score, details |
| `POST /extract` | Raw text to a structured, tagged opportunity |
| `POST /recommend`, `POST /why` | Top picks from a profile, one-line reason |
| `POST /translate`, `POST /speak` | Translation, text to speech |
| `POST /voice/search` | Speech to filters |
| `POST /submit`, `GET /admin/submissions`, `POST /admin/decide` | Suggestions, trust check, review queue |
| `POST /agent/chat`, `/agent/speak`, `/agent/transcribe` | Guides |
| `POST /plan/parse`, `/plan/dictate`, `/plan/timetable`, `/plan/today` | Planner |
| `GET /usage` | Sarvam usage by product |

Interactive docs are at `/docs`.

## Run it

1. Python 3.10 or newer. Create a virtual environment and install:
   `pip install -r requirements.txt`
2. Copy `.env.example` to `.env` and fill in `SARVAM_API_KEY` and `ADMIN_KEY`.
3. Start the server: `uvicorn main:app --reload`
4. Open http://127.0.0.1:8000/
5. Optional: add program pages to `data/sources.json`, then run `python ingest.py`.

## Project structure

```
main.py            API routes, recommendations, translate, speak, voice search, suggestions
agent.py           Guide chat, semantic retrieval, guide voices
planner.py         Exams, course flow, Today plan, Dictate and Vision parsing
trust.py           Trust check for suggested opportunities
extractor.py       Sarvam-105B extraction and tagging
ingest.py          Auto-feed from real pages, with change detection
sarvam_chat.py, sarvam_tools.py, sarvam_more.py   Sarvam wrappers
usage.py           Call log and daily cap
data/              opportunities.json, sources.json
static/            index.html and the front-end scripts
```

## Privacy and safety

- The API key stays on the server and is never sent to the browser.
- Profile, My Space and the plan live only in your browser. For recommendations, only country, year, field, branches, interests, preferences and language are sent to Sarvam. Name, city and college are not.
- User-submitted links are fetched with protection against private addresses, size limits and rate limits.

## Known limitations

- It runs locally. Profiles and plans are per browser, so there are no accounts yet.
- The auto-feed reads one opportunity per page and skips pages that need JavaScript.
- AI extraction can get a location or tag wrong, so the data was spot-checked by hand.
- Bulbul offers English in an Indian accent only. The American voices for English replies use the browser's built-in voices, and a toggle switches back to Sarvam Bulbul. Indian-language speech always uses Bulbul.

## Roadmap

Deployment, Sarvam Voice Agents widget, notification bell with browser alerts, real accounts, and a scheduled auto-feed.

See `FEEDBACK.md` for our notes on the Sarvam APIs.