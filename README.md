# GlobGig

Explore courses, workshops, research internships and contests on a 3D globe, filtered by your branch and interests. Built for the Indus AI hackathon by Sarvam.

## Where Sarvam is used

| Sarvam product | File | What it does |
|---|---|---|
| Sarvam-105B (chat) | extractor.py, POST /extract | Reads raw webpage text and returns a structured opportunity with type, location, coordinates and deadline |
| Sarvam-105B (chat) | extractor.py, retag_seeds.py | Tags every opportunity with field, branches and interests from fixed lists |
| Sarvam-105B (chat) | sarvam_tools.py, POST /why | Explains in one sentence why an opportunity fits the student |
| Sarvam Mayura (translation) | sarvam_tools.py, POST /translate | Translates opportunity summaries into Hindi, Kannada, Tamil and more |
| Sarvam-105B (chat) | ingest.py, scheduler_run.py | Auto-feed every 12 hours; Sarvam is called only for new or changed pages, which saves credits |

## How it works

1. Pick STEM or Non-STEM, your branch and your interests.
2. The globe shows matching opportunities as pins with short names.
3. Click a pin for details, a match score, an AI explanation of why it fits you, translation, and the official link.

## Run it

1. Create a .env file with SARVAM_API_KEY=your_key
2. pip install sarvamai python-dotenv fastapi uvicorn requests beautifulsoup4 apscheduler
3. uvicorn main:app --reload
4. Open http://127.0.0.1:8000/ (API docs at /docs)
5. Run python ingest.py to pull in new opportunities from data/sources.json
