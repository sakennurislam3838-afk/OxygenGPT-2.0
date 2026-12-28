# Bloom Core API

Independent API service for the Bloom Core language model.

## Current state

The API scaffold is live-capable, but the Bloom Core 10M model has not been trained or connected. Chat requests intentionally return `503 model_not_ready`; the server never invents model answers.

## Endpoints

- `GET /health` — public health check.
- `GET /v1/models` — authenticated model registry.
- `POST /v1/chat/completions` — authenticated chat endpoint (OpenAI-style request shape).

## Authentication

Set the Render environment variable `BLOOM_API_KEY` to a long, random secret before using protected endpoints. Send it as:

```
Authorization: Bearer YOUR_BLOOM_API_KEY
```

Never commit the key to Git or place it in browser-side code.

## Example request

```json
{
  "model": "bloom-core-10m",
  "messages": [
    { "role": "user", "content": "Hello" }
  ]
}
```

Until model training and inference are connected, this returns HTTP 503 with `model_not_ready`.
