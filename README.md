# GlobGig

Explore courses, workshops, research internships and contests on a 3D globe, matched to your branch, interests and language. Built for the Indus AI hackathon by Sarvam.

## Where Sarvam is used

| Sarvam product | Where | What it does |
|---|---|---|
| Sarvam-105B | extractor.py, ingest.py | Reads live college and organiser pages and returns structured, tagged opportunities |
| Sarvam-105B | main.py /recommend, /why | "Find my opportunities" picks from your profile, and a one-line reason each opportunity fits you |
| Sarvam-105B | sarvam_tools.py voice_to_filters | Turns a spoken request into search filters |
| Mayura (translation) | sarvam_tools.py, /translate | Translates summaries into Hindi, Kannada, Tamil and more |
| Bulbul v3 (text to speech) | sarvam_tools.py, /speak | Reads opportunities aloud, in the translated language |
| Saaras v3 (speech to text) | sarvam_tools.py, /voice/search | Voice search in Indian languages |
| Sarvam Vision (Document AI) | sarvam_more.py | Reads posters and PDFs submitted by students |
| Sarvam Prism (Decisions API) | trust.py | Probability that a suggested opportunity is genuine or a scam |
| EmbeddingGemma 2 | trust.py | Duplicate detection for suggested opportunities |

Usage is logged per product and capped daily (see /usage).

## Features

1. Globe with study-themed pins, hover cards and a match score
2. Profile and My Space (saved, interested, participated), stored in the browser
3. Voice search and listen-aloud
4. Community suggestions with an AI trust score and an admin review queue
5. Auto-feed script that only calls Sarvam when a page has changed

## Run it

1. Create a .env file with SARVAM_API_KEY=your_key and ADMIN_KEY=your_secret
2. pip install -U sarvamai python-dotenv fastapi uvicorn requests beautifulsoup4 python-multipart
3. uvicorn main:app --reload
4. Open http://127.0.0.1:8000/ (API docs at /docs)
5. python ingest.py pulls in new opportunities from data/sources.json
