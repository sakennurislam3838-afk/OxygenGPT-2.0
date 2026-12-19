# OxygenGPT 2.0 — Blen

OxygenGPT 2.0 is configured to run inference using a **self-hosted local model**. The API does not call OpenRouter, Gemini, or another hosted model provider.

## Architecture

- Node.js API: `POST /api/chat`
- Local inference runtime: Ollama
- Default local model: `qwen2.5:0.5b`
- Model weights are downloaded into the server environment at startup.

## Deploy on Render

This project must be deployed as a **Docker** web service, not as a Node web service.

- Root Directory: `src`
- Runtime: Docker
- Dockerfile Path: `./Dockerfile`
- Health Check Path: `/health`

Optional environment variables:

- `OLLAMA_MODEL` — local Ollama model tag (default `qwen2.5:0.5b`)
- `ALLOWED_ORIGIN` — frontend origin (default `*`)

No external AI API key is required.

## API

`GET /` or `GET /health` reports server and local-engine status.

Send:

```json
{"message":"Привет, OxygenGPT"}
```

to `POST /api/chat`.

Or send conversation history:

```json
{"messages":[{"role":"user","content":"Привет"}]}
```

The response contains `reply`, `model`, and `engine: "local"`.

## Important hosting note

A local model needs RAM, CPU, and persistent storage. Small/free Render instances may not have enough memory or compute to run inference reliably. For production, use a machine with sufficient RAM and attach a persistent disk for Ollama model files. The model is downloaded on first startup; this is not model training.

Never put private credentials in the repository.
