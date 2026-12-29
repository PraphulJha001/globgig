# 🌍 GlobGig

**Every opportunity on Earth, matched to you.**

**Live demo: https://globgig.onrender.com** (the free server sleeps when idle, so the first load can take up to a minute)

![GlobGig](docs/globe.png)

GlobGig is a career companion built around a 3D globe. A student uploads a resume, picks a career, gets a skill-gap analysis and a six-month roadmap, and finds matching courses, internships and contests on the globe, in Indian languages and English. Sarvam AI finds, tags, matches, translates, speaks, vets and plans.

Built for the **Indus AI Year-End Hackathon by Sarvam** by Praphul Chandra Jha.

## The problem

Students miss opportunities because they are scattered across hundreds of college and organiser sites, in different formats, and never matched to the student's skills, goals or exam calendar. GlobGig collects them in one place and shows each student a path from where they are to the career they want.

## The student journey

| # | Step | Status |
|---|---|---|
| 1 | Upload a resume (PDF, image or text) and get a skills profile | Live |
| 2 | Choose a desired career | Live |
| 3 | Personalised skill-gap analysis with a readiness score | Live |
| 4 | Six-month learning roadmap, week by week, one click into the Planner | Live |
| 5 | Matching internships and programmes highlighted on the globe | Live |
| 6 | Help preparing applications | Live |
| 7 | Application and deadline tracker | Live |
| 8 | Recommendations that adapt to your progress | Live |

The skill gap and roadmap are AI estimates based on the resume and general knowledge of the role. The app labels them that way.

## What else you can do

- **Explore the globe:** 50+ opportunities (STEM and non-STEM, India first, then Europe, the US, Asia, Africa and more). Pins show the type, hovering shows a card, clicking shows details, a match score and the official link.
- **Profile and My Space:** set your country, year, field, branch, interests and language. Save, mark interested or participated. Everything stays in your browser.
- **Find my opportunities:** Sarvam picks your top 5 with a personal reason each.
- **Voice and language:** voice search in Indian languages, listen to any opportunity read aloud, translate summaries into 8 Indian languages.
- **AI guides:** choose Aarav, Meera or Phobia the Scholar. They roam the page, peek in from the screen edges, search opportunities by meaning, answer in your language and highlight matches on the globe.
- **Planner:** add exams by typing, speaking (Sarvam Dictate) or a timetable photo (Sarvam Vision). Add a course schedule and it becomes dated tasks. A Today view shows what to do, warns about clashes with exams and exports a calendar file.
- **Suggest an opportunity:** paste a link, text or a poster. Sarvam extracts it and runs a trust check before it reaches the globe.
- **Auto-feed:** a script reads real college pages and adds opportunities, calling Sarvam only when a page has changed.

## Screenshots

**The globe, filtered to a student's profile**

![The globe, filtered to a student's profile](docs/globe.png)

**A guide answering and highlighting matches**

![A guide answering and highlighting matches](docs/guide.png)

**Skill-gap analysis with a readiness score**

![Skill-gap analysis with a readiness score](docs/career-gap.png)

**Six-month roadmap**

<img src="docs/roadmap.png" width="31%" alt="Six-month roadmap"> <img src="docs/roadmap2.png" width="31%" alt="Six-month roadmap"> <img src="docs/roadmap3.png" width="31%" alt="Six-month roadmap">

**Planner: Today view**

![Planner: Today view](docs/planner.png)

**Applications: prepare, track and plan next steps**

<img src="docs/applications.png" width="30%" alt="Applications: prepare, track and plan next steps"> <img src="docs/applications2.png" width="30%" alt="Applications: prepare, track and plan next steps"> <img src="docs/applications3.png" width="30%" alt="Applications: prepare, track and plan next steps"> <img src="docs/applications4.png" width="30%" alt="Applications: prepare, track and plan next steps">

**Sarvam usage by product (/usage)**

![Sarvam usage by product (/usage)](docs/usage.png)

## Sarvam products used

| Sarvam product | Model or API | Where in the code | What it does |
|---|---|---|---|
| Sarvam-105B (via Token Factory) | `sarvam-105b` chat completions | `extractor.py`, `ingest.py`, `career.py`, `agent.py`, `planner.py`, `main.py`, `sarvam_tools.py` | Extracts and tags opportunities, structures resumes, analyses skill gaps, builds roadmaps, picks matches, powers the guides, turns speech and text into filters, exams and tasks |
| Mayura | `mayura:v1` translation | `sarvam_tools.py`, `/translate` | Translates summaries into Hindi, Kannada, Tamil, Telugu, Malayalam, Bengali, Marathi and Gujarati |
| Bulbul v3 | `bulbul:v3` text to speech | `sarvam_tools.py`, `/speak`, `/agent/speak` | Reads opportunities, guide replies and plans aloud, in the user's language |
| Saaras v3 | `saaras:v3` speech to text | `sarvam_tools.py`, `/voice/search`, `/agent/transcribe` | Voice search and voice chat in Indian languages |
| Sarvam Vision (Document AI) | `doc_ai.parse` | `sarvam_more.py` (used by `career.py`, `planner.py`, `trust.py`) | Reads resumes, timetables and posters |
| Sarvam Prism | Decisions API | `trust.py`, `career.py` | Scores whether a suggested opportunity is genuine, and blends a readiness probability into the skill-gap score |
| EmbeddingGemma 2 (Token Factory) | `/v2/embeddings` | `agent.py`, `trust.py`, `career.py` | Searches opportunities by meaning, finds duplicates, feeds the roadmap and match steps |
| Sarvam Dictate | `dictate.transcribe` | `planner.py`, `/plan/dictate` | Turns a spoken list of exams or tasks into structured JSON (falls back to Saaras plus Sarvam-105B if Dictate rejects the audio) |

Every Sarvam call is logged by product and purpose (see `/usage`) and capped per day by `SARVAM_DAILY_CAP`.

## How it works

```
Browser (globe.gl + plain JavaScript)           FastAPI backend                          Sarvam
 - profile, My Space, plan, career in     ──►   main.py, agent.py, planner.py,    ──►   105B, Mayura, Bulbul,
   localStorage                                 career.py, trust.py, extractor.py        Saaras, Vision, Prism,
 - guides, planner, career, suggest, voice      data/opportunities.json                  EmbeddingGemma, Dictate
                                                data/usage.json (call log and cap)
```

**Trust check for suggestions** (`trust.py`): a safe page fetch (blocks private addresses), a secure-link check, domain type, title-matches-page, scam-phrase scan, deadline check, duplicate check with embeddings, and two Prism questions. These combine into a 0 to 100 score. At 75 or more with an official link it is published as AI-verified. From 40 to 74 it goes to an admin review queue. Below 40, or with scam phrases or a duplicate, it is rejected with reasons shown. It is a trust score, not proof, which is why the middle band needs a human.

**Career path** (`career.py`): Vision reads the resume and 105B extracts a profile with no contact details. 105B rates 10 to 14 key skills for the chosen career, allowing "have" or "partial" only with resume evidence. Prism contributes a readiness probability that is blended with the model's own estimate. The roadmap uses only candidate courses from the globe, retrieved with embeddings, and never invents providers or links.

**Credit saving:** page hashes mean Sarvam is called only for new or changed pages, answers are cached, thinking mode is off for structured output, and a daily cap and a per-visitor rate limit protect the account.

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
| `POST /career/resume`, `/career/gap`, `/career/roadmap`, `/career/matches` | Career path |
| `POST /career/apply-kit`, `/career/feedback`, `/career/next` | Application kit, interview feedback, progress-based next steps |
| `GET /usage` | Sarvam usage by product |

Interactive docs are at `/docs`.

## Run it locally

1. Python 3.10 or newer. Create a virtual environment and run `pip install -r requirements.txt`
2. Copy `.env.example` to `.env` and fill in `SARVAM_API_KEY` and `ADMIN_KEY`
3. `uvicorn main:app --reload`
4. Open http://127.0.0.1:8000/
5. Optional: add program pages to `data/sources.json`, then run `python ingest.py`

## Project structure

```
main.py        API routes, recommendations, translate, speak, voice search, suggestions, rate limit
agent.py       Guide chat, semantic retrieval, guide voices
planner.py     Exams, course flow, Today plan, Dictate and Vision parsing
career.py      Resume, skill gap, roadmap, matching opportunities
trust.py       Trust check for suggested opportunities
extractor.py   Sarvam-105B extraction and tagging
ingest.py      Auto-feed from real pages, with change detection
sarvam_chat.py, sarvam_tools.py, sarvam_more.py   Sarvam wrappers
usage.py       Call log and daily cap
data/          opportunities.json, sources.json
static/        index.html and the front-end scripts
```

## Privacy and safety

- The API key stays on the server and is never sent to the browser.
- Resumes are sent to Sarvam only when you click the button. The server does not store them, and the browser keeps only the structured summary (no name, email, phone or links).
- Profile, My Space, plan and career path live only in your browser. For recommendations, only country, year, field, branches, interests, preferences and language are sent to Sarvam. Name, city and college are not.
- User-submitted links are fetched with protection against private addresses, size limits and rate limits.

## Known limitations

- Profiles, plans and career paths are per browser, so there are no accounts yet.
- Suggestions and the usage log reset when the free server restarts. The 50+ opportunities in the repo remain.
- The auto-feed reads one opportunity per page and skips pages that need JavaScript.
- AI extraction can get a location or tag wrong, so the data was spot-checked by hand.
- Skill-gap and roadmap results are estimates, not guarantees.
- Bulbul offers English in an Indian accent only. The American voices for English guide replies use the browser's built-in voices, and a toggle switches back to Sarvam Bulbul. Indian-language speech always uses Bulbul.

## Roadmap

A Sarvam Voice Agents widget, a notification bell with browser alerts, real accounts, and a scheduled auto-feed.

See `FEEDBACK.md` for our notes on the Sarvam APIs.