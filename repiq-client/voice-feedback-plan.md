Problem
- Add per-rep voice feedback using Murf Falcon streaming while keeping the API key secret.
- Generate helpful corrective cues after incorrect reps and brief positive cues after correct reps.

Approach
- Keep Murf credentials server-side via a Next.js Route Handler (app/api) that streams audio to the client.
- Extend /predict to return a per-rep suggestion so the frontend can speak it immediately.
- Add an audio queue in SessionView to avoid overlapping clips.

Detailed plan
1) Backend suggestion helper + /predict response
   - Create a lightweight helper module (e.g. repiq-api/services/suggestions.py) that exports:
     - generate_suggestion(exercise, prediction, features) — moved from analyzer.py.
   - Update services/analyzer.py to import from the new helper (no behavior change).
   - Update routes/predict.py:
     - Extend PredictResponse to include `suggestion: str | null`.
     - After predictor.predict(), call generate_suggestion() with the same features.
     - Return prediction, confidence, and suggestion.
   - Reason: we need low-latency, per-rep text to feed voice.

2) Next.js /api/tts streaming proxy (server-side)
   - Add app/api/tts/route.ts in repiq-client.
   - Read MURF_API_KEY (per Murf API docs: https://murf.ai/api/docs) from Next.js server env (never expose to browser).
   - Accept text + optional voice params via GET (querystring) or POST (JSON).
     - If Murf requires POST, return a streamed response from the upstream HTTP stream.
     - If GET is acceptable, encode the text and stream from upstream to response.
   - Response content-type should match Murf audio type (e.g., audio/mpeg).
   - Handle upstream errors with a clear JSON error response and status code.

3) Frontend: per-rep voice playback
   - In SessionView.tsx:
     - After each rep completes, build a text string:
       - If prediction is correct: short positive cue (e.g., “Great rep. Keep it up.”).
       - If incorrect: use suggestion from /predict; fallback to a generic correction.
     - Add an audio queue with useRef:
       - queueRef: string[] for pending text.
       - isPlayingRef: boolean to avoid overlapping.
       - audioRef: HTMLAudioElement.
     - Implement playNext():
       - Dequeue text → build /api/tts URL → set audioRef.src → play().
       - On `ended`/`error`, call playNext() to continue.
     - Trigger queueing on each rep completion.

4) Configuration + documentation
   - Add MURF_API_KEY to repiq-client .env.example or README.
   - Document that /api/tts is required for voice feedback.

Notes / assumptions
- Voice feedback should play for every rep: short positive cue for correct reps, corrective cue for incorrect reps.
- Murf Falcon is a streaming TTS model suitable for low-latency feedback (see https://murf.ai/api/docs).
- Murf key is stored only in Next.js server env; the browser calls /api/tts.
