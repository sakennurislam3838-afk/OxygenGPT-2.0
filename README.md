# OXYGEN UNI — Project 2.0

**OXYGEN UNI by BLEN** is the public product identity for this independent AI project. The GitHub repository keeps its existing name, `OxygenGPT-2.0`, as an internal project identifier.

## Model family

- **UNI K** — first/free model target; current interface prototype.
- **UNI V** — planned premium model.
- **UNI Z** — planned premium model.
- **UNI Y** — planned premium model.

The interface uses a consistent atom mark with a distinct color for each model: green, blue, purple, and yellow. Only UNI K is currently selectable in the prototype. The other versions are displayed as planned and are not represented as trained or available models.

## Current status

This repository contains an early software foundation, not a finished trained language model.

Working now:
- Node.js HTTP server and chat API.
- Local math engine.
- OXYGEN UNI dark chat interface, animated atom identity, model-family display, and browser speech controls.
- A local-runtime adapter using the llama.cpp-compatible chat-completions protocol.
- Experimental from-scratch training scaffold in `training/`.

Not yet included:
- Oxygen's own capable trained language model weights.
- An Android native runtime that packages model weights inside the APK.
- On-device inference on iOS.
- Long-term memory and agent tools.
- Distinct trained UNI V, UNI Z, or UNI Y models.

## Local model runtime

The adapter expects a local llama.cpp-compatible server at `http://127.0.0.1:8080`. Configure `OXYGEN_RUNTIME_URL` only to a local runtime endpoint. No API key is used and no cloud AI provider is called.

**Important:** the hosted Render service cannot reach a model running on the user's phone through its own `127.0.0.1`. A real phone-only build needs a native Android app and an on-device inference runtime, with model weights packaged in the app or installed as part of the app setup. That native integration and Oxygen model weights are not in this commit yet. The current web app therefore remains a prototype.

## Run

Requires Node.js 20+:

```sh
npm install
npm test
npm start
```

## API

- `GET /health` reports server and local-runtime configuration.
- `POST /api/chat` accepts `{"message":"..."}`.

## Security and licensing

Do not commit API keys or model credentials. The local runtime adapter intentionally has no cloud provider fallback. Any third-party model or dataset must be used according to its license and attribution requirements.
