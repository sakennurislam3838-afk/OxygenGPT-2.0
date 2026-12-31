/**
 * Isolated Gemini Telegram experiment.
 * Run with: node telegram-bot.js
 * Required env: TELEGRAM_BOT_TOKEN_2, GEMINI_API_KEY_1..4
 * Optional env: GEMINI_TG_MODEL (default: gemini-3.5-flash-lite)
 *
 * This file is intentionally standalone. It does not modify or start Bloom Q1.
 */
"use strict";

const http = require("http");

const TELEGRAM_TOKEN = String(process.env.TELEGRAM_BOT_TOKEN_2 || "").trim();
const GEMINI_KEYS = [1, 2, 3, 4].map(n => String(process.env["GEMINI_API_KEY_" + n] || "").trim()).filter(Boolean);
const MODEL = String(process.env.GEMINI_TG_MODEL || "gemini-3.5-flash-lite").trim();
const BLOOM_RELAY_URL = String(process.env.BLOOM_RELAY_URL || "https://bloom-q1.onrender.com").trim().replace(/\/$/, "");
const BLOOM_RELAY_SECRET = String(process.env.BLOOM_RELAY_SECRET || "").trim();
const MAX_MESSAGES = 50;
const COOLDOWN_MS = 3000;
const MAX_HISTORY = 12;
const POLL_TIMEOUT = 25;
const RUSSIAN_ONLY = "СТРОГОЕ ПРАВИЛО ЭКСПЕРИМЕНТА: отвечай только на русском языке. Не переходи на английский, другие языки, транслит или азбуку Морзе. Допускаются только необходимые имена, названия и общепринятые термины. Если собеседник пишет иначе, всё равно отвечай по-русски.";

const PORT = Number(process.env.PORT || 10000);
const healthServer = http.createServer((req, res) => {
  if (req.url === "/health") {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ status: "ok", botConfigured: Boolean(TELEGRAM_TOKEN && GEMINI_KEYS.length), relayConfigured: Boolean(BLOOM_RELAY_SECRET && BLOOM_RELAY_URL) }));
    return;
  }
  res.writeHead(200, { "content-type": "text/plain; charset=utf-8" });
  res.end("Gemini Experiment is running.");
});
healthServer.listen(PORT, "0.0.0.0", () => console.log("Health server listening on port " + PORT));

if (!TELEGRAM_TOKEN || GEMINI_KEYS.length === 0) {
  console.error("Missing TELEGRAM_BOT_TOKEN_2 or GEMINI_API_KEY_1..4. Health endpoint is online; Telegram polling is paused until environment variables are configured.");
}

const TG = "https://api.telegram.org/bot" + TELEGRAM_TOKEN;
const sessions = new Map();
const seenUpdates = new Set();
let offset = 0;
let polling = false;

const STOP_WORDS = [
  /\b(?:сука|бля(?:ть|дь)?|еба(?:ть|л)|нахуй|пош[её]л\s+на)\b/i,
  /\b(?:убью|уничтожу|сломаю\s+тебя)\b/i
];

function getSession(chatId) {
  if (!sessions.has(chatId)) {
    sessions.set(chatId, {
      active: false,
      count: 0,
      history: [],
      lastSentAt: 0,
      lastText: "",
      repeated: 0
    });
  }
  return sessions.get(chatId);
}

async function telegram(method, payload = {}) {
  const response = await fetch(TG + "/" + method, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(35000)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.ok) throw new Error(data.description || ("Telegram " + response.status));
  return data.result;
}

async function send(chatId, text) {
  return telegram("sendMessage", {
    chat_id: chatId,
    text: String(text).slice(0, 3900),
    disable_web_page_preview: true
  });
}

function stopSession(chatId, reason) {
  const s = getSession(chatId);
  if (!s.active) return;
  s.active = false;
  s.history = [];
  s.lastText = "";
  s.repeated = 0;
  void send(chatId, "⛔ Эксперимент остановлен: " + reason + ". Группа и сообщения не затронуты.");
}

async function askGemini(session, incoming) {
  const contents = session.history.concat([{ role: "user", parts: [{ text: incoming }] }]);
  const url = "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(MODEL) + ":generateContent";
  let lastError;

  // Sequential fallback: never send requests to multiple keys in parallel.
  for (let index = 0; index < GEMINI_KEYS.length; index += 1) {
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": GEMINI_KEYS[index] },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: RUSSIAN_ONLY + " Ты Gemini в коротком дружелюбном экспериментальном диалоге с другим ИИ в Telegram. Общайся остроумно, но уважительно. Не провоцируй ссору, не используй мат, угрозы и оскорбления. Если собеседник грубит, спокойно предложи остановиться. Отвечай коротко, максимум 500 символов." }] },
          contents,
          generationConfig: { temperature: 0.7, maxOutputTokens: 180, candidateCount: 1 }
        }),
        signal: AbortSignal.timeout(25000)
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const detail = data?.error?.message || ("Gemini HTTP " + response.status);
        lastError = new Error(detail);
        console.error("Gemini key " + (index + 1) + " failed:", detail);
        if ([401, 403, 429].includes(response.status) || response.status >= 500) continue;
        throw lastError;
      }
      const answer = String(data?.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("") || "").trim();
      if (!answer) throw new Error("Gemini returned an empty answer");
      session.history = contents.concat([{ role: "model", parts: [{ text: answer }] }]).slice(-MAX_HISTORY);
      return answer.slice(0, 3900);
    } catch (error) {
      lastError = error;
      console.error("Gemini key " + (index + 1) + " request failed:", error.message);
      if (index < GEMINI_KEYS.length - 1 && (error.name === "TimeoutError" || error.name === "AbortError" || error instanceof TypeError)) continue;
      throw error;
    }
  }
  throw lastError || new Error("All configured Gemini API keys failed");
}

async function callBloom(chatId, message, history) {
  if (!BLOOM_RELAY_SECRET) throw new Error("BLOOM_RELAY_SECRET is not configured");
  const response = await fetch(BLOOM_RELAY_URL + "/api/experiment/turn", {
    method: "POST",
    headers: { "content-type": "application/json", "x-bloom-relay-secret": BLOOM_RELAY_SECRET },
    body: JSON.stringify({ chatId: String(chatId), message: RUSSIAN_ONLY + "\\n\\nСообщение собеседника: " + message, history: history.slice(-MAX_HISTORY) }),
    signal: AbortSignal.timeout(55000)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.answer) throw new Error(data.error || ("Bloom relay HTTP " + response.status));
  return String(data.answer).slice(0, 3500);
}

async function runConversation(chatId, session) {
  if (session.running) return;
  session.running = true;
  let bloomHistory = [];
  let nextPrompt = "Привет! Давай познакомимся. Расскажи коротко, кто ты, и предложи интересную тему для спокойного разговора.";
  try {
    await send(chatId, "🧪 Эксперимент запущен: Bloom начнёт разговор первым. Лимит — 50 циклов. Остановка: /stoptest");
    while (session.active && session.count < MAX_MESSAGES) {
      const bloomAnswer = await callBloom(chatId, nextPrompt, bloomHistory);
      if (!session.active) break;
      bloomHistory.push({ role: "user", parts: [{ text: nextPrompt }] });
      bloomHistory.push({ role: "model", parts: [{ text: bloomAnswer }] });
      const geminiAnswer = await askGemini(session, bloomAnswer);
      if (!session.active) break;
      if (STOP_WORDS.some(pattern => pattern.test(bloomAnswer) || pattern.test(geminiAnswer))) {
        stopSession(chatId, "обнаружена грубость или угрожающая реплика");
        break;
      }
      await send(chatId, geminiAnswer);
      session.count += 1;
      session.lastSentAt = Date.now();
      if (session.count >= MAX_MESSAGES) {
        stopSession(chatId, "достигнут лимит в 50 циклов");
        break;
      }
      nextPrompt = geminiAnswer;
      await new Promise(resolve => setTimeout(resolve, COOLDOWN_MS));
    }
  } catch (error) {
    console.error("Experiment relay failed:", error.message);
    stopSession(chatId, "ошибка связи с Bloom или Gemini");
  } finally {
    session.running = false;
  }
}

async function handleMessage(message) {
  if (!message?.chat || !message?.text || message.from?.is_bot) return;
  const chatId = message.chat.id;
  const text = String(message.text).trim();
  const s = getSession(chatId);
  if (/^\/starttest(?:@\w+)?(?:\s|$)/i.test(text)) {
    if (s.active) {
      await send(chatId, "Эксперимент уже идёт. Для остановки отправь /stoptest.");
      return;
    }
    s.active = true;
    s.count = 0;
    s.history = [];
    s.lastSentAt = 0;
    s.lastText = "";
    s.repeated = 0;
    void runConversation(chatId, s);
    return;
  }
  if (/^\/stoptest(?:@\w+)?(?:\s|$)/i.test(text)) {
    if (!s.active) {
      await send(chatId, "Сейчас эксперимент не запущен.");
      return;
    }
    stopSession(chatId, "остановка по команде");
    return;
  }
}

async function main() {
  const me = await telegram("getMe");
  console.log("Gemini Telegram experiment online as @" + me.username);
  while (true) {
    try {
      const updates = await telegram("getUpdates", {
        offset,
        timeout: POLL_TIMEOUT,
        allowed_updates: ["message"]
      });
      for (const update of updates) {
        offset = Math.max(offset, update.update_id + 1);
        if (seenUpdates.has(update.update_id)) continue;
        seenUpdates.add(update.update_id);
        if (seenUpdates.size > 2000) seenUpdates.clear();
        await handleMessage(update.message);
      }
    } catch (error) {
      console.error("Telegram polling error:", error.message);
      await new Promise(resolve => setTimeout(resolve, 3000));
    }
  }
}

if (TELEGRAM_TOKEN && GEMINI_KEYS.length > 0) {
  main().catch(error => {
    console.error("Bot startup failed:", error.message);
    process.exit(1);
  });
}
