# Feedback on Sarvam products

Notes from building GlobGig with Sarvam's APIs.

## What worked well
- One API key and one SDK covered chat, translation, speech, documents, decisions and embeddings.
- Mayura translation and Saaras transcription were quick to wire up.
- Prism's probability output was a good fit for a trust check, and the Decisions API is simple.

## Friction we hit
1. **Empty replies from Sarvam-105B.** Thinking mode is on by default and shares `max_tokens` with the answer, so long inputs returned an empty message with no clear error. We fixed it with `reasoning_effort=None` and a larger `max_tokens`. A clearer error or a warning when the budget is used up while thinking would help.
2. **Text-to-speech parameter names differ across the docs** (`language_code` in newer pages, `target_language_code` in older ones). We had to try both. One consistent name, or a deprecation note on the old pages, would save time.
3. **SDK version per product.** Dictate, Prism and Document AI each need a different minimum `sarvamai` version. A single table of "product to minimum SDK version" would help.
4. **English voices are en-IN only.** For a global audience we also wanted an American English option, so we used browser voices for that. More English accents in Bulbul would help.
5. **Translation wording.** The Hindi rendering of "reinforcement learning" looked unusual to us. We'd like a Hindi speaker to check common technical terms.

## Suggestions
- Document AI jobs need create, upload, poll and download-a-zip. A synchronous option for small single images would simplify posters and timetables.
- A per-key usage-by-product view in the dashboard would help teams track credits. We built our own log (`/usage`) to do it.
## More notes from the Planner, Career Path and deployment
6. **Dictate audio formats.** It was not obvious from the docs which browser audio formats Dictate accepts (browsers record WebM or MP4). A short compatibility table would help.
7. **Document AI needs several steps** (create job, upload, poll, download a zip) even for a one-page resume or image. A synchronous option for small files would simplify resume and timetable reading.
8. **Prism is a great fit for scoring** a suggestion or a readiness check. More examples of writing good `noul` questions, and of how to mix several answers into one score, would help.
9. **Concurrent features and credits.** With many features calling the API we added a per-product usage log and a daily cap. A per-key usage-by-product view in the dashboard would make this unnecessary.
