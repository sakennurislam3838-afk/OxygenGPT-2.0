"use strict";

const express = require("express");
const crypto = require("crypto");
const tokenizer = require("./tokenizer");

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const MODEL_ID = "bloom-core-10m";

app.disable("x-powered-by");
app.use(express.json({ limit: "1mb" }));

function apiKeyIsValid(req) {
  const expected = String(process.env.BLOOM_API_KEY || "").trim();
  if (!expected) return false;
  const header = String(req.headers.authorization || "");
  const supplied = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!supplied || supplied.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(supplied), Buffer.from(expected));
}

function requireApiKey(req, res, next) {
  if (!process.env.BLOOM_API_KEY) {
    return res.status(503).json({
      error: {
        type: "configuration_error",
        code: "api_key_not_configured",
        message: "Bloom API is not configured yet."
      }
    });
  }
  if (!apiKeyIsValid(req)) {
    return res.status(401).json({
      error: {
        type: "authentication_error",
        code: "invalid_api_key",
        message: "A valid Bearer API key is required."
      }
    });
  }
  next();
}

function invalidRequest(res, code, message) {
  return res.status(400).json({
    error: { type: "invalid_request_error", code, message }
  });
}

app.get("/health", (_req, res) => {
  res.set("Cache-Control", "no-store");
  res.json({
    status: "ok",
    service: "bloom-core-api",
    model_ready: false,
    tokenizer_ready: true,
    tokenizer_version: tokenizer.version
  });
});

app.get("/v1/models", requireApiKey, (_req, res) => {
  res.json({
    object: "list",
    data: [{
      id: MODEL_ID,
      object: "model",
      owned_by: "bloom",
      status: "training_not_started",
      ready: false,
      tokenizer: tokenizer.version,
      vocab_size: tokenizer.vocabSize
    }]
  });
});

app.get("/v1/tokenizer", requireApiKey, (_req, res) => {
  res.json({
    object: "tokenizer",
    version: tokenizer.version,
    vocab_size: tokenizer.vocabSize,
    special_tokens: tokenizer.specialTokens,
    vocab: tokenizer.vocab
  });
});

app.post("/v1/tokenize", requireApiKey, (req, res) => {
  if (typeof req.body?.text !== "string") {
    return invalidRequest(res, "invalid_text", "text must be a string.");
  }
  if (req.body.text.length > 20000) {
    return res.status(413).json({
      error: { type: "invalid_request_error", code: "text_too_large", message: "text exceeds 20000 characters." }
    });
  }
  const tokenIds = tokenizer.encode(req.body.text);
  return res.json({
    tokenizer: tokenizer.version,
    token_count: tokenIds.length,
    token_ids: tokenIds
  });
});

app.post("/v1/detokenize", requireApiKey, (req, res) => {
  if (!Array.isArray(req.body?.token_ids) ||
      !req.body.token_ids.every(id => Number.isInteger(id))) {
    return invalidRequest(res, "invalid_token_ids", "token_ids must be an array of integers.");
  }
  return res.json({
    tokenizer: tokenizer.version,
    text: tokenizer.decode(req.body.token_ids)
  });
});

app.post("/v1/chat/completions", requireApiKey, (req, res) => {
  const model = String(req.body?.model || MODEL_ID);
  const messages = req.body?.messages;
  if (model !== MODEL_ID) {
    return res.status(404).json({
      error: { type: "invalid_request_error", code: "model_not_found", message: "Unknown Bloom model." }
    });
  }
  if (!Array.isArray(messages) || messages.length === 0 ||
      !messages.every(m => m && typeof m.role === "string" && typeof m.content === "string")) {
    return invalidRequest(res, "invalid_messages", "messages must be a non-empty array of { role, content } objects.");
  }

  return res.status(503).json({
    error: {
      type: "model_unavailable_error",
      code: "model_not_ready",
      message: "Bloom Core 10M has not been trained and connected yet."
    }
  });
});

app.use((err, _req, res, _next) => {
  if (err instanceof SyntaxError && "body" in err) {
    return res.status(400).json({
      error: { type: "invalid_request_error", code: "invalid_json", message: "Request body must be valid JSON." }
    });
  }
  console.error("Bloom API error:", err?.message || "unknown");
  return res.status(500).json({
    error: { type: "server_error", code: "internal_error", message: "Internal server error." }
  });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log("Bloom Core API listening on port", PORT);
});
