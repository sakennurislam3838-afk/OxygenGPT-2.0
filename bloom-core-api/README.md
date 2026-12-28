# Bloom Core API

Independent API service for the Bloom Core language model.

## Current state

The API includes a starter character tokenizer for English, Russian and Kazakh letters, digits, common punctuation and whitespace. This is a character-level starter vocabulary, not a complete word dictionary or a trained subword tokenizer.

The Bloom Core 10M neural model has **not** been trained or connected. Chat requests intentionally return HTTP 503 `model_not_ready`; the server does not fabricate answers.

## Endpoints

- `GET /health` — public health check.
- `GET /v1/models` — authenticated model registry.
- `GET /v1/tokenizer` — authenticated tokenizer vocabulary and metadata.
- `POST /v1/tokenize` — convert text into character token IDs.
- `POST /v1/detokenize` — convert token IDs back into text.
- `POST /v1/chat/completions` — authenticated chat endpoint; unavailable until real model training and inference are complete.

## Authentication

Set the Render environment variable `BLOOM_API_KEY` to a long, random secret before using protected endpoints. Send it as:

```
Authorization: Bearer YOUR_BLOOM_API_KEY
```

Never commit the key to Git or place it in browser-side code.

## Model training status

The tokenizer vocabulary is only a preprocessing component. It does not contain learned knowledge and does not make the model trained. A real Bloom Core 10M training run must initialize model weights, train on licensed text data, save checkpoints, evaluate them, and connect the resulting weights to an inference runtime.

## Example tokenize request

```json
{
  "text": "Сәлем! Hello!"
}
```

Until training and inference are connected, chat completion requests return HTTP 503 with `model_not_ready`.
