# OxygenGPT 2.0 — Blen

OxygenGPT is a **local-first browser AI**. The website is a static PWA; language-model inference runs in the visitor's browser using WebGPU and WebLLM. Chat prompts are not sent to OpenRouter, Gemini, or another hosted AI API.

## Run locally

Serve the repository root over localhost (WebGPU requires a secure context; localhost is allowed):

```bash
python -m http.server 8000
```

Open http://localhost:8000 in a recent Chromium-based browser with WebGPU enabled.

## Deploy the website for free

Deploy the **repository root** as a static site on GitHub Pages or Cloudflare Pages:

- Build command: none
- Output directory: `/` (repository root)
- No environment variables or API keys required

Do not deploy the old `src` Node/Ollama service for this browser-only version.

## Local AI

- Browser runtime: WebLLM (loaded as an ES module)
- Default model: `Qwen3-0.6B-q4f16_1-MLC`
- Inference: WebGPU on the user's device
- Approximate WebGPU memory requirement: 1.4 GB (device-dependent); model files are downloaded on first use and cached by the browser where supported.
- Initial download requires internet. Device/browser support and available memory vary; some phones may not be able to load the model or may run it slowly.

## PWA

The manifest and service worker provide an installable app shell. The AI runtime and model are downloaded separately; the model is not bundled into the Android APK. Offline use is possible only after the required files have been downloaded and cached successfully.

## Important limitations

This is not an infinite computer: the device supplies the RAM, GPU and battery. Static hosting serves the website only; it does not perform AI inference. No cloud AI service or API key is configured.

Never commit private credentials or large model weights to this repository.
