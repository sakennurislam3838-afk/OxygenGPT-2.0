const express = require("express");
const path = require("path");

const app = express();
const PORT = Number(process.env.PORT) || 3000;
// Public no-key SearXNG instance; can be overridden by the hosting environment.
const SEARXNG_URL = String(process.env.SEARXNG_URL || "https://searx.be").trim().replace(/\/+$/, "");

app.disable("x-powered-by");
app.use(express.json({ limit: "1mb" }));

app.get("/health", (_req, res) => {
  res.status(200).json({
    status: "ok",
    service: "OxygenGPT",
    search: SEARXNG_URL ? "searxng-configured" : "wikipedia-fallback"
  });
});

// Search through SearXNG. No API key is used.
app.get("/api/search", async (req, res) => {
  const query = String(req.query.q || "").trim().slice(0, 300);
  if (query.length < 2) {
    return res.status(400).json({ error: "Введите запрос длиной не менее 2 символов." });
  }
  if (!SEARXNG_URL) {
    return res.status(503).json({
      error: "SearXNG ещё не подключён. Укажите SearXNG_URL в настройках сервера OxygenGPT."
    });
  }

  let endpoint;
  try {
    endpoint = new URL("/search", SEARXNG_URL);
    if (!["http:", "https:"].includes(endpoint.protocol)) throw new Error("Unsupported protocol");
  } catch {
    return res.status(500).json({ error: "Некорректный адрес SearXNG на сервере." });
  }

  endpoint.searchParams.set("q", query);
  endpoint.searchParams.set("format", "json");
  endpoint.searchParams.set("language", "all");
  endpoint.searchParams.set("safesearch", "1");
  try {
    const upstream = await fetch(endpoint, {
      headers: { Accept: "application/json", "User-Agent": "OxygenGPT/2.0 (SearXNG search)" },
      signal: AbortSignal.timeout(10000)
    });
    if (!upstream.ok) {
      const status = upstream.status === 403
        ? "SearXNG отклонил JSON-формат. Включите json в search.formats или выберите другой узел."
        : "SearXNG вернул HTTP " + upstream.status + ".";
      return res.status(502).json({ error: status });
    }
    const payload = await upstream.json();
    const results = (Array.isArray(payload.results) ? payload.results : [])
      .slice(0, 6)
      .map(item => ({
        source: "SearXNG",
        title: String(item.title || "").slice(0, 180),
        snippet: String(item.content || item.description || "").slice(0, 1000),
        url: String(item.url || "")
      }))
      .filter(item => item.title && /^https?:\/\//i.test(item.url));
    res.set("Cache-Control", "no-store");
    return res.json({ results, number_of_results: Number(payload.number_of_results) || results.length });
  } catch (error) {
    console.error("SearXNG search failed:", error?.message || error);
    return res.status(502).json({ error: "Не удалось связаться с SearXNG. Проверьте адрес и доступность узла." });
  }
});

app.get("/", (_req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

const publicAssets = new Set([
  "app.js",
  "styles.css",
  "sw.js",
  "manifest.webmanifest",
  "icon.svg"
]);

app.get("/:asset", (req, res, next) => {
  if (!publicAssets.has(req.params.asset)) return next();
  res.sendFile(path.join(__dirname, req.params.asset));
});

app.use((_req, res) => {
  res.status(404).send("OxygenGPT: page not found");
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`OxygenGPT 2.0 listening on port ${PORT}`);
});
