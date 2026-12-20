import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, "public");
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json", ".json": "application/json; charset=utf-8" };

const PORT = Number(process.env.PORT || 10000);
const OLLAMA_URL = (process.env.OLLAMA_URL || "http://127.0.0.1:11434").replace(/\/$/, "");
const MODEL = process.env.OLLAMA_MODEL || "qwen2.5:1.5b";
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || "*";

const headers = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Content-Type": "application/json; charset=utf-8"
};

function send(res, status, data) {
  res.writeHead(status, headers);
  res.end(JSON.stringify(data));
}

async function readBody(req) {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 1_000_000) throw new Error("Request body too large");
  }
  return raw ? JSON.parse(raw) : {};
}

const server = http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") {
    res.writeHead(204, headers);
    return res.end();
  }

  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);

  if (req.method === "GET" && url.pathname === "/health") {
    return send(res, 200, { status: "ok", service: "OxygenGPT" });
  }

  // Serve the PWA from this Render service's own build context.
  if (req.method === "GET") {
    const requested = url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname.slice(1));
    const safePath = path.resolve(PUBLIC_DIR, requested);
    if (safePath.startsWith(PUBLIC_DIR + path.sep) || safePath === path.join(PUBLIC_DIR, "index.html")) {
      try {
        const data = await fs.promises.readFile(safePath);
        res.writeHead(200, { "Content-Type": MIME[path.extname(safePath)] || "application/octet-stream", "Cache-Control": safePath.endsWith("index.html") ? "no-cache" : "public, max-age=3600" });
        return res.end(data);
      } catch {}
    }
  }

  if (req.method === "POST" && url.pathname === "/api/chat") {
    try {
      const body = await readBody(req);
      const messages = Array.isArray(body.messages)
        ? body.messages
        : typeof body.message === "string"
          ? [{ role: "user", content: body.message }]
          : null;

      if (!messages?.length) return send(res, 400, { error: "Send message or messages[]" });

      const safeMessages = messages
        .filter(m => m && ["system", "user", "assistant"].includes(m.role) && typeof m.content === "string")
        .slice(-24);

      if (!safeMessages.some(m => m.role === "user")) {
        return send(res, 400, { error: "A user message is required" });
      }

      const upstream = await fetch(`${OLLAMA_URL}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: MODEL,
          messages: safeMessages,
          stream: false,
          options: { temperature: 0.7 }
        }),
        signal: AbortSignal.timeout(180000)
      });

      const result = await upstream.json().catch(() => ({}));
      if (!upstream.ok) {
        return send(res, 503, {
          error: result.error || "Local model is not ready",
          hint: "Check that Ollama is running and the model has been downloaded."
        });
      }

      const reply = result?.message?.content;
      if (typeof reply !== "string" || !reply.trim()) {
        return send(res, 502, { error: "Local model returned an empty response" });
      }

      return send(res, 200, {
        reply,
        model: result.model || MODEL,
        engine: "local"
      });
    } catch (error) {
      const status = error.message === "Request body too large" ? 413 : 500;
      return send(res, status, {
        error: error.name === "TimeoutError" ? "Local model timed out" : error.message || "Internal server error"
      });
    }
  }

  return send(res, 404, { error: "Route not found" });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`OxygenGPT 2.0 API listening on port ${PORT}; local model: ${MODEL}`);
});
