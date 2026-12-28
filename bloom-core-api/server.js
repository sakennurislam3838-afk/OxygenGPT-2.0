"use strict";

const express = require("express");
const crypto = require("crypto");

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

app.get("/health", (_req, res) => {
  res.set("Cache-Control", "no-store");
  res.json({ status: "ok", service: "bloom-core-api", model_ready: false });
});

app.get("/v1/models", requireApiKey, (_req, res) => {
  res.json({
    object: "list",
    data: [{
      id: MODEL_ID,
      object: "model",
      owned_by: "bloom",
      status: "training_not_started",
      ready: false
    }]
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
    return res.status(400).json({
      error: { type: "invalid_request_error", code: "invalid_messages", message: "messages must be a non-empty array of { role, content } objects." }
    });
  }

  // Deliberately do not fabricate model output. This endpoint becomes active
  // only after the Bloom Core 10M weights and inference runtime are ready.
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
