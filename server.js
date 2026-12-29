const express = require("express");
const path = require("path");

const app = express();
const PORT = Number(process.env.PORT) || 3000;
// Public no-key SearXNG instance; can be overridden by the hosting environment.
const SEARXNG_URL = String(process.env.SEARXNG_URL || "https://searx.be").trim().replace(/\/+$/, "");

app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(express.json({ limit: "1mb" }));

app.get("/health", (_req, res) => {
  res.status(200).json({
    status: "ok",
    service: "BLOOM",
    search: SEARXNG_URL ? "searxng-configured" : "wikipedia-fallback"
  });
});

// Gemini is called only from this server. Never expose GEMINI_API_KEY to browser code.
const GEMINI_API_KEY = String(
  process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEY_1 || process.env.GEMINI_API_KEY_2 ||
  process.env.GEMINI_API_KEY_3 || process.env.GEMINI_API_KEY_4 || ""
).trim();
const GEMINI_MODELS = Object.freeze([
  "gemini-helium",
  "gemini-3.8-flash",
  "gemini-3.6-flash",
  "gemini-3.5-flash-lite"
]);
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
  res.json({ configured: Boolean(GEMINI_API_KEY), model: GEMINI_MODEL, models: GEMINI_MODELS });
});

app.post("/api/gemini", async (req, res) => {
  if (!allowGeminiRequest(req)) {
    return res.status(429).json({ error: "Слишком много запросов. Подожди минуту и попробуй снова." });
  }
  if (!GEMINI_API_KEY) {
    return res.status(503).json({ error: "Gemini не настроен на сервере. Добавьте GEMINI_API_KEY в переменные окружения Render." });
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

  const contents = messages.map(item => ({
    role: item.role === "assistant" ? "model" : "user",
    parts: [{ text: item.content.slice(0, 8000) }]
  }));

  const fallbackOrder = [requestedModel, ...GEMINI_MODELS.filter(model => model !== requestedModel)];
  const quotaFailures = [];

  for (const model of fallbackOrder) {
    try {
      const upstream = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent",
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": GEMINI_API_KEY },
          body: JSON.stringify({
            systemInstruction: systemInstruction ? { parts: [{ text: systemInstruction }] } : undefined,
            contents,
            generationConfig: { temperature: 0.7, maxOutputTokens: 1400 }
          }),
          signal: AbortSignal.timeout(60000)
        }
      );
      const payload = await upstream.json().catch(() => ({}));
      if (!upstream.ok) {
        const upstreamMessage = String(payload?.error?.message || "");
        const isQuota = upstream.status === 429 || String(payload?.error?.status || "").toUpperCase() === "RESOURCE_EXHAUSTED";
        console.error("Gemini API error:", model, upstream.status, upstreamMessage.slice(0, 300));
        if (isQuota) { quotaFailures.push(model); continue; }
        const message = upstream.status === 401 || upstream.status === 403
          ? "Gemini отклонил API key. Проверьте GEMINI_API_KEY в Render."
          : upstream.status === 404 ? "Модель " + model + " недоступна для этого API-проекта."
          : "Gemini вернул ошибку HTTP " + upstream.status + ".";
        return res.status(upstream.status === 401 || upstream.status === 403 ? 502 : upstream.status === 404 ? 400 : 502)
          .json({ error: message, model });
      }
      const answer = (payload?.candidates?.[0]?.content?.parts || []).map(part => typeof part.text === "string" ? part.text : "").join("").trim();
      if (!answer) return res.status(502).json({ error: "Gemini не вернул текстовый ответ.", model });
      res.set("Cache-Control", "no-store");
      return res.json({ text: answer, model, fallbackFrom: model !== requestedModel ? requestedModel : null, quotaLimitedModels: quotaFailures });
    } catch (error) {
      console.error("Gemini request failed:", model, error?.message || error);
      return res.status(504).json({ error: "Не удалось связаться с Gemini. Проверьте соединение и повторите попытку.", model });
    }
  }
  return res.status(429).json({ error: "У всех четырёх настроенных моделей Gemini сейчас исчерпана квота. Попробуйте позже.", quotaLimitedModels: quotaFailures });
});


// Bloom Google authentication. Configure GOOGLE_CLIENT_ID and BLOOM_SESSION_SECRET.
const { OAuth2Client } = require("google-auth-library");
const jwt = require("jsonwebtoken");
const googleOAuthClient = new OAuth2Client();
const GOOGLE_CLIENT_ID = String(process.env.GOOGLE_CLIENT_ID || "").trim();
const BLOOM_SESSION_SECRET = String(process.env.BLOOM_SESSION_SECRET || "").trim();
function readCookie(req,name){
  const raw=String(req.headers.cookie||"");
  for(const part of raw.split(";")){
    const index=part.indexOf("=");
    if(index<0)continue;
    if(part.slice(0,index).trim()===name)return decodeURIComponent(part.slice(index+1).trim());
  }
  return "";
}
function setBloomSession(res,token){
  const secure=process.env.NODE_ENV==="production"?"; Secure":"";
  res.setHeader("Set-Cookie","bloom_session="+encodeURIComponent(token)+"; HttpOnly; SameSite=Lax; Path=/; Max-Age=604800"+secure);
}
function clearBloomSession(res){
  const secure=process.env.NODE_ENV==="production"?"; Secure":"";
  res.setHeader("Set-Cookie","bloom_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0"+secure);
}
function getBloomUser(req){
  if(!BLOOM_SESSION_SECRET)return null;
  try{return jwt.verify(readCookie(req,"bloom_session"),BLOOM_SESSION_SECRET,{algorithms:["HS256"]});}
  catch{return null;}
}
app.get("/api/auth/config",(_req,res)=>{
  res.set("Cache-Control","no-store");
  res.json({clientId:GOOGLE_CLIENT_ID});
});
app.get("/api/auth/me",(req,res)=>{
  res.set("Cache-Control","no-store");
  const user=getBloomUser(req);
  if(!user)return res.status(401).json({authenticated:false});
  res.json({authenticated:true,user:{sub:user.sub,name:user.name,email:user.email,picture:user.picture}});
});
app.post("/api/auth/google",async(req,res)=>{
  res.set("Cache-Control","no-store");
  if(!GOOGLE_CLIENT_ID||!BLOOM_SESSION_SECRET)return res.status(503).json({error:"Google OAuth не настроен на сервере."});
  if(req.body?.termsAccepted!==true)return res.status(400).json({error:"Сначала прими условия использования и политику конфиденциальности."});
  const credential=String(req.body?.credential||"");
  if(!credential)return res.status(400).json({error:"Google не передал токен входа."});
  try{
    const ticket=await googleOAuthClient.verifyIdToken({idToken:credential,audience:GOOGLE_CLIENT_ID});
    const payload=ticket.getPayload();
    if(!payload?.sub||!payload.email||payload.email_verified!==true)throw new Error("Google account is not verified.");
    const session=jwt.sign({
      sub:payload.sub,
      email:payload.email,
      name:String(payload.name||"Bloom user").slice(0,120),
      picture:String(payload.picture||"").slice(0,1000)
    },BLOOM_SESSION_SECRET,{algorithm:"HS256",expiresIn:"7d",issuer:"bloom-core",audience:"bloom-app"});
    setBloomSession(res,session);
    return res.json({authenticated:true,user:{name:payload.name||"",email:payload.email,picture:payload.picture||""}});
  }catch(error){
    console.error("Google sign-in verification failed:",error?.message||error);
    return res.status(401).json({error:"Google не подтвердил вход. Проверь OAuth Client ID и попробуй снова."});
  }
});
app.post("/api/auth/logout",(req,res)=>{clearBloomSession(res);res.json({ok:true});});

// Search through SearXNG. No API key is used.
app.get("/api/search", async (req, res) => {
  const query = String(req.query.q || "").trim().slice(0, 300);
  if (query.length < 2) {
    return res.status(400).json({ error: "Введите запрос длиной не менее 2 символов." });
  }
  if (!SEARXNG_URL) {
    return res.status(503).json({
      error: "SearXNG ещё не подключён. Укажите SearXNG_URL в настройках сервера BLOOM."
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
      headers: { Accept: "application/json", "User-Agent": "BLOOM/2.0 (SearXNG search)" },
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
  res.status(404).send("BLOOM: page not found");
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`BLOOM 2.0 listening on port ${PORT}`);
});
