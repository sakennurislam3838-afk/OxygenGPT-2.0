# Gemini setup for Oxygen UNI

The browser build can use Gemini through the Express server. The API key is read only by the server and is never sent to browser JavaScript.

## Render environment variables

Add these variables to the Render web service:

- `GEMINI_API_KEY` — API key created in Google AI Studio. Keep it private; do not commit it to GitHub or paste it into chat.
- `GEMINI_MODEL` — optional default model. Defaults to `gemini-3.8-flash`; the website also has a model selector with four supported IDs: `gemini-3.8-flash`, `gemini-3.6-flash`, `gemini-3.5-flash-lite`, and `gemini-3.1-flash-lite`.

After saving the variables, redeploy/restart the Render service.

## Endpoints

- `GET /api/gemini/status` — reports whether the server has a key and which model is configured. It never returns the key.
- `POST /api/gemini` — accepts `{ "systemInstruction": "...", "messages": [{ "role": "user", "content": "..." }] }` and returns `{ "text": "...", "model": "..." }`.

The browser app checks this status automatically. Choose one of the four Gemini models from the selector in the chat header; the choice is saved in this browser and sent to the server for each request. The server validates the model against an allowlist. Model access and free-tier quotas depend on the Google AI Studio project and may vary. The server applies a basic in-memory limit of 15 Gemini requests per minute per client IP. When running as a browser site with no native Android llama.cpp plugin, it uses Gemini if configured. The Android build continues to use its bundled local Qwen3 engine.

## Security and usage

Never put the API key in `app.js`, `index.html`, a public repository file, or a browser local-storage setting. Keep the key in Render environment variables. API availability and quotas depend on the Google AI Studio project and model; do not assume unlimited requests. Check usage and quota in Google AI Studio. Do not enable paid billing without the account holder's informed approval.
