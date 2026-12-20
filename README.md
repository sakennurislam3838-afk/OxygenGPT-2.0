# OxygenGPT 2.0 — Oxygen 1.1 UNI system

Oxygen is a local-first browser AI. The language model runs on the visitor's device through WebGPU and WebLLM.

## Start

Serve the repository root on localhost or deploy it as a static site:

```bash
python -m http.server 8000
```

Open `http://localhost:8000` in a recent Chromium browser with WebGPU support.

## AI runtime

- Local model: `Qwen3-1.7B-q4f16_1-MLC`
- Runtime: WebLLM, loaded from the public ESM CDN.
- Inference runs on the user's device; prompts are not sent to a hosted AI model API.
- Oxygen begins model initialization automatically when the app opens. The interface appears immediately, but the model cannot answer until the first model download and WebGPU initialization finish.
- Model files may be cached by the browser after a successful download. Offline startup depends on the browser cache and previously downloaded runtime/model files.

## UNI team selector

- UNI K — Karim (purple), default universal fallback
- UNI C — Civic (blue)
- UNI S — Shon (red)
- UNI V — VAC (green)
- UNI J — JARVIS (yellow)

All five profiles currently share the same local Qwen model and use different system instructions/team state. They are not five separate trained models yet. Team-specific task routing can be refined when specializations are defined.

## Online search

The first web-search adapter uses the public Russian Wikipedia MediaWiki API. It returns up to five article snippets and source links when the user explicitly asks to search. Internet access is required. This is not yet a full-web search engine; see [WEB_SEARCH.md](./WEB_SEARCH.md).

## PWA

The manifest and service worker provide an installable app shell. The model is downloaded separately and is not bundled into the APK.

## Limitations

- WebGPU support and available device memory vary; some phones may fail to load a 1.7B model or may generate slowly.
- The first-time model download can be large and cannot be skipped while still claiming the model is ready.
- Never commit private credentials or large model weights to this repository.
