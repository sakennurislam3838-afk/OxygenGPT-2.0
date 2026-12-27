const express = require("express");
const path = require("path");

const app = express();
const PORT = Number(process.env.PORT) || 3000;
// Public no-key SearXNG instance; can be overridden by the hosting environment.
const SEARXNG_URL = String(process.env.SEARXNG_URL || "https://searx.be").trim().replace(/\/+$/, "");

app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(express.json({ limit: "18mb" }));

app.get("/health", (_req, res) => {
  res.status(200).json({
    status: "ok",
    service: "OxygenGPT",
    search: SEARXNG_URL ? "searxng-configured" : "wikipedia-fallback"
  });
});

// Gemini is called only from this server. Never expose GEMINI_API_KEY to browser code.
// Each model has its own key. GEMINI_API_KEY is only a fallback for an empty slot.
const GEMINI_KEY_NAMES = Object.freeze({
  "gemini-helium": "GEMINI_API_KEY_1",
  "gemini-3.8-flash": "GEMINI_API_KEY_2",
  "gemini-3.6-flash": "GEMINI_API_KEY_3",
  "gemini-3.5-flash-lite": "GEMINI_API_KEY_4"
});
const GEMINI_MODELS = Object.freeze(Object.keys(GEMINI_KEY_NAMES));
const geminiKey = model =>
  String(process.env[GEMINI_KEY_NAMES[model]] || process.env.GEMINI_API_KEY || "").trim();
const geminiConfigured = () => GEMINI_MODELS.some(model => geminiKey(model));
const configuredGeminiModel = String(process.env.GEMINI_MODEL || "gemini-helium").trim();
const GEMINI_MODEL = GEMINI_MODELS.includes(configuredGeminiModel) ? configuredGeminiModel : GEMINI_MODELS[0];
const geminiRequestWindows = new Map();
function allowGeminiRequest(req) {
  const key = req.ip || req.socket?.remoteAddress || "unknown";
  const now = Date.now();
  const windowMs = 60_000;
  const limit = 15;
  let entry = geminiRequestWindows.get(key);
  if (!entry || now - entry.startedAt >= windowMs) {
    entry = { startedAt: now, count: 0 };
    geminiRequestWindows.set(key, entry);
  }
  entry.count += 1;
  if (geminiRequestWindows.size > 1000) {
    for (const [ip, value] of geminiRequestWindows) {
      if (now - value.startedAt >= windowMs) geminiRequestWindows.delete(ip);
    }
  }
  return entry.count <= limit;
}

app.get("/api/gemini/status", (_req, res) => {
  res.set("Cache-Control", "no-store");
  res.json({ configured: geminiConfigured(), model: GEMINI_MODEL, models: GEMINI_MODELS });
});

app.post("/api/gemini", async (req, res) => {
  if (!allowGeminiRequest(req)) {
    return res.status(429).json({ error: "Слишком много запросов. Подожди минуту и попробуй снова." });
  }
  if (!geminiConfigured()) {
    return res.status(503).json({ error: "Gemini не настроен на сервере. Добавьте GEMINI_API_KEY_1–GEMINI_API_KEY_4 в переменные окружения Render." });
  }

  const messages = Array.isArray(req.body?.messages) ? req.body.messages.slice(-16) : [];
  const systemInstruction = String(req.body?.systemInstruction || "").slice(0, 6000);
  if (!messages.length || messages.some(item =>
    !item || !["user", "assistant"].includes(item.role) ||
    typeof item.content !== "string" || !item.content.trim()
  )) {
    return res.status(400).json({ error: "Передайте историю сообщений с ролями user и assistant." });
  }

  const totalChars = messages.reduce((sum, item) => sum + item.content.length, 0);
  if (totalChars > 24000) {
    return res.status(413).json({ error: "История слишком большая. Сократите сообщение или начните новый чат." });
  }

  const requestedModel = String(req.body?.model || GEMINI_MODEL);
  if (!GEMINI_MODELS.includes(requestedModel)) {
    return res.status(400).json({ error: "Выбрана неподдерживаемая модель Gemini." });
  }

  const images = Array.isArray(req.body?.images) ? req.body.images : [];
  if (images.length > 5) return res.status(400).json({ error: "Можно отправить не больше пяти изображений за раз." });
  const allowedImageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
  let imageBytesApprox = 0;
  for (const image of images) {
    if (!image || !allowedImageTypes.has(image.mimeType) || typeof image.data !== "string" ||
        !/^[A-Za-z0-9+/]+={0,2}$/.test(image.data) || image.data.length > 5_600_000) {
      return res.status(400).json({ error: "Формат изображения не поддерживается или файл слишком большой. Используйте JPEG, PNG или WEBP до 4 МБ." });
    }
    imageBytesApprox += image.data.length;
  }
  if (imageBytesApprox > 16_800_000) return res.status(413).json({ error: "Общий размер изображений слишком большой. Максимум — 12 МБ." });
  if (images.length && messages[messages.length - 1]?.role !== "user") {
    return res.status(400).json({ error: "Изображения должны быть прикреплены к последнему сообщению пользователя." });
  }

  const contents = messages.map((item, index) => ({
    role: item.role === "assistant" ? "model" : "user",
    parts: [
      { text: item.content.slice(0, 8000) },
      ...(index === messages.length - 1 ? images.map(image => ({
        inlineData: { mimeType: image.mimeType, data: image.data }
      })) : [])
    ]
  }));

  const fallbackOrder = [requestedModel, ...GEMINI_MODELS.filter(model => model !== requestedModel)]
    .filter(model => geminiKey(model));
  const quotaFailures = [];
  const upstreamFailures = [];
  let timedOut = 0;

  for (const model of fallbackOrder) {
    try {
      const upstream = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent",
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": geminiKey(model) },
          body: JSON.stringify({
            systemInstruction: systemInstruction ? { parts: [{ text: systemInstruction }] } : undefined,
            contents,
            generationConfig: { temperature: 0.7, maxOutputTokens: 1400 }
          }),
          signal: AbortSignal.timeout(Number(process.env.GEMINI_TIMEOUT_MS) || 25000)
        }
      );
      const payload = await upstream.json().catch(() => ({}));
      if (!upstream.ok) {
        const upstreamMessage = String(payload?.error?.message || "");
        const isQuota = upstream.status === 429 || String(payload?.error?.status || "").toUpperCase() === "RESOURCE_EXHAUSTED";
        console.error("Gemini API error:", model, upstream.status, String(payload?.error?.status || ""));
        if (isQuota) { quotaFailures.push(model); continue; }
        if (upstream.status === 401 || upstream.status === 403 || upstream.status === 404 || upstream.status >= 500) {
          upstreamFailures.push({ model, status: upstream.status });
          continue;
        }
        return res.status(400).json({ error: "Gemini отклонил запрос: " + (upstreamMessage || "проверьте формат запроса и выбранную модель."), model });
      }
      const answer = (payload?.candidates?.[0]?.content?.parts || []).map(part => typeof part.text === "string" ? part.text : "").join("").trim();
      if (!answer) return res.status(502).json({ error: "Gemini не вернул текстовый ответ.", model });
      res.set("Cache-Control", "no-store");
      return res.json({ text: answer, model, fallbackFrom: model !== requestedModel ? requestedModel : null, quotaLimitedModels: quotaFailures });
    } catch (error) {
      console.error("Gemini request failed:", model, error?.name || "Error");
      // A silent model must not block the chat: try the next one.
      if (error?.name === "TimeoutError") { timedOut += 1; continue; }
      return res.status(504).json({ error: "Не удалось связаться с Gemini. Проверьте соединение и повторите попытку.", model });
    }
  }
  if (timedOut && !upstreamFailures.length) return res.status(504).json({ error: "Модели Gemini не ответили вовремя. Попробуйте ещё раз.", quotaLimitedModels: quotaFailures });
  if (upstreamFailures.length) {
    const last = upstreamFailures[upstreamFailures.length - 1];
    return res.status(502).json({
      error: "Gemini временно недоступен: все доступные модели завершились ошибкой. Последняя ошибка HTTP " + last.status + " (" + last.model + "). Повторите попытку позже.",
      model: last.model,
      failedModels: upstreamFailures,
      quotaLimitedModels: quotaFailures
    });
  }
  return res.status(429).json({ error: "У всех настроенных моделей Gemini сейчас исчерпана квота. Попробуйте позже.", quotaLimitedModels: quotaFailures });
});

// Natural voice for UNI J. Keys stay on the server and are never logged.
const TTS_MODELS = Object.freeze(["gemini-3.8-flash-lite-tts", "gemini-3.8-flash-tts"]);
const TTS_VOICE = "Charon";

app.post("/api/tts", async (req, res) => {
  if (!allowGeminiRequest(req)) return res.status(429).json({ error: "Слишком много запросов." });
  const text = String(req.body?.text || "").trim().slice(0, 1200);
  if (!text) return res.status(400).json({ error: "Нет текста для озвучки." });
  const keys = [...new Set([...GEMINI_MODELS].reverse().map(geminiKey).filter(Boolean))];
  if (!keys.length) return res.status(503).json({ error: "Gemini не настроен на сервере." });
  const deadline = AbortSignal.timeout(30000);

  for (const model of TTS_MODELS) {
    for (const key of keys) {
      try {
        const upstream = await fetch(
          "https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent",
          {
            method: "POST",
            headers: { "Content-Type": "application/json", "x-goog-api-key": key },
            body: JSON.stringify({
              contents: [{ role: "user", parts: [{ text, speech_metadata: { style: "calm, precise, polite AI butler, low and measured" } }] }],
              generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { voice: TTS_VOICE } } }
            }),
            signal: deadline
          }
        );
        const payload = await upstream.json().catch(() => ({}));
        if (!upstream.ok) {
          console.error("Gemini TTS error:", model, upstream.status, String(payload?.error?.status || ""));
          if (upstream.status === 400 || upstream.status === 404) break; // this model will not work with another key
          continue;
        }
        const data = payload?.candidates?.[0]?.content?.parts?.find(part => part.inlineData)?.inlineData?.data;
        if (!data) { console.error("Gemini TTS returned no audio:", model); break; }
        res.set("Cache-Control", "no-store");
        return res.type("audio/wav").send(Buffer.from(data, "base64"));
      } catch (error) {
        console.error("Gemini TTS request failed:", model, error?.name || "Error");
        if (deadline.aborted) return res.status(504).json({ error: "Озвучка не ответила вовремя." });
      }
    }
  }
  return res.status(502).json({ error: "Голос Gemini сейчас недоступен." });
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
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

const publicAssets = new Set([
  "app.js",
  "styles.css",
  "sw.js",
  "manifest.webmanifest",
  "icon.svg",
  "bloom-mark.svg"
]);

app.get("/:asset", (req, res, next) => {
  if (!publicAssets.has(req.params.asset)) return next();
  res.sendFile(path.join(__dirname, "public", req.params.asset));
});

app.use((_req, res) => {
  res.status(404).send("OxygenGPT: page not found");
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`OxygenGPT 2.0 listening on port ${PORT}`);
});
