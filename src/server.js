import http from "node:http";

const PORT = Number(process.env.PORT || 10000);
const API_KEY = process.env.AI_API_KEY || process.env.OPENROUTER_API_KEY || "";
const AI_BASE_URL = (process.env.AI_BASE_URL || "https://openrouter.ai/api/v1").replace(/\/$/, "");
const AI_MODEL = process.env.AI_MODEL || "openrouter/auto";
const APP_URL = process.env.APP_URL || "https://oxygengpt-2-0-1.onrender.com";

const headers = {
  "Access-Control-Allow-Origin": process.env.ALLOWED_ORIGIN || "*",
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

  if (req.method === "GET" && (url.pathname === "/" || url.pathname === "/health")) {
    return send(res, 200, {
      name: "OxygenGPT",
      version: "2.0.0",
      status: "online",
      engine: API_KEY ? "configured" : "not_configured",
      model: AI_MODEL
    });
  }

  if (req.method === "POST" && url.pathname === "/api/chat") {
    if (!API_KEY) {
      return send(res, 503, {
        error: "AI engine is not configured",
        hint: "Add AI_API_KEY (or OPENROUTER_API_KEY) in Render Environment."
      });
    }

    try {
      const body = await readBody(req);
      const messages = Array.isArray(body.messages)
        ? body.messages
        : typeof body.message === "string"
          ? [{ role: "user", content: body.message }]
          : null;

      if (!messages || messages.length === 0) {
        return send(res, 400, { error: "Send message or messages[]" });
      }

      const safeMessages = messages
        .filter(m => m && ["system", "user", "assistant"].includes(m.role) && typeof m.content === "string")
        .slice(-30);

      if (!safeMessages.length || !safeMessages.some(m => m.role === "user")) {
        return send(res, 400, { error: "A user message is required" });
      }

      const upstream = await fetch(`${AI_BASE_URL}/chat/completions`, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${API_KEY}`,
          "Content-Type": "application/json",
          "HTTP-Referer": APP_URL,
          "X-Title": "OxygenGPT 2.0"
        },
        body: JSON.stringify({
          model: AI_MODEL,
          messages: safeMessages,
          temperature: 0.7,
          stream: false
        }),
        signal: AbortSignal.timeout(60000)
      });

      const result = await upstream.json().catch(() => ({}));
      if (!upstream.ok) {
        return send(res, upstream.status, {
          error: result?.error?.message || result?.message || "AI provider request failed"
        });
      }

      const reply = result?.choices?.[0]?.message?.content;
      if (typeof reply !== "string") {
        return send(res, 502, { error: "AI provider returned an empty response" });
      }

      return send(res, 200, {
        reply,
        model: result.model || AI_MODEL,
        usage: result.usage || null
      });
    } catch (error) {
      const status = error.message === "Request body too large" ? 413 : 500;
      return send(res, status, { error: error.name === "TimeoutError" ? "AI provider timed out" : error.message || "Internal server error" });
    }
  }

  return send(res, 404, { error: "Route not found" });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`OxygenGPT 2.0 listening on port ${PORT}`);
});
