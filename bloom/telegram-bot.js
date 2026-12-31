/**
 * Isolated Gemini Telegram experiment.
 * Run with: node telegram-bot.js
 * Required env: TELEGRAM_BOT_TOKEN, GEMINI_TG_API_KEY
 * Optional env: GEMINI_TG_MODEL (default: gemini-2.5-flash)
 *
 * This file is intentionally standalone. It does not modify or start Bloom Q1.
 */
"use strict";

const TELEGRAM_TOKEN = String(process.env.TELEGRAM_BOT_TOKEN_2 || "").trim();
const GEMINI_KEY = String(process.env.GEMINI_TG_API_KEY || "").trim();
const MODEL = String(process.env.GEMINI_TG_MODEL || "gemini-2.5-flash").trim();
const MAX_MESSAGES = 25;
const COOLDOWN_MS = 3000;
const MAX_HISTORY = 12;
const POLL_TIMEOUT = 25;

if (!TELEGRAM_TOKEN || !GEMINI_KEY) {
  console.error("Missing TELEGRAM_BOT_TOKEN or GEMINI_TG_API_KEY. No requests were sent.");
  process.exit(1);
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
  const response = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(MODEL) + ":generateContent",
    {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": GEMINI_KEY },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{
            text: "Ты Gemini в коротком дружелюбном экспериментальном диалоге с другим ИИ в Telegram. Общайся по-русски, остроумно, но уважительно. Не провоцируй ссору, не используй мат, угрозы и оскорбления. Если собеседник грубит, спокойно предложи остановиться. Отвечай коротко, максимум 500 символов."
          }]
        },
        contents,
        generationConfig: { temperature: 0.7, maxOutputTokens: 180, candidateCount: 1 }
      }),
      signal: AbortSignal.timeout(25000)
    }
  );
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error?.message || ("Gemini HTTP " + response.status));
  const answer = String(data?.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("") || "").trim();
  if (!answer) throw new Error("Gemini returned an empty answer");
  session.history = contents.concat([{ role: "model", parts: [{ text: answer }] }]).slice(-MAX_HISTORY);
  return answer.slice(0, 3900);
}

async function handleMessage(message) {
  if (!message?.chat || !message?.text) return;
  const chatId = message.chat.id;
  const text = String(message.text).trim();
  const fromBot = Boolean(message.from?.is_bot);
  const s = getSession(chatId);

  if (/^\/starttest(?:@\w+)?(?:\s|$)/i.test(text)) {
    s.active = true;
    s.count = 0;
    s.history = [];
    s.lastSentAt = 0;
    s.lastText = "";
    s.repeated = 0;
    await send(chatId, "🧪 Gemini-тест запущен. Лимит — 25 сообщений. Для остановки: /stoptest");
    return;
  }
  if (/^\/stoptest(?:@\w+)?(?:\s|$)/i.test(text)) {
    stopSession(chatId, "остановка по команде");
    return;
  }
  if (!s.active || !fromBot || message.from?.username === process.env.TELEGRAM_BOT_USERNAME) return;

  if (STOP_WORDS.some(pattern => pattern.test(text))) {
    stopSession(chatId, "обнаружена грубость или угрожающая реплика");
    return;
  }

  if (text === s.lastText) s.repeated += 1;
  else { s.lastText = text; s.repeated = 0; }
  if (s.repeated >= 1) {
    stopSession(chatId, "повторяющиеся сообщения (защита от цикла)");
    return;
  }

  if (s.count >= MAX_MESSAGES) {
    stopSession(chatId, "достигнут лимит в 25 сообщений");
    return;
  }

  const wait = COOLDOWN_MS - (Date.now() - s.lastSentAt);
  if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait));
  if (!s.active) return;

  try {
    const answer = await askGemini(s, text);
    if (!s.active) return;
    if (STOP_WORDS.some(pattern => pattern.test(answer))) {
      stopSession(chatId, "ответ модели нарушил спокойный режим");
      return;
    }
    if (s.count >= MAX_MESSAGES) {
      stopSession(chatId, "достигнут лимит в 25 сообщений");
      return;
    }
    await send(chatId, answer);
    s.count += 1;
    s.lastSentAt = Date.now();
    if (s.count >= MAX_MESSAGES) stopSession(chatId, "достигнут лимит в 25 сообщений");
  } catch (error) {
    console.error("Gemini request failed:", error.message);
    stopSession(chatId, "ошибка Gemini API");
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

main().catch(error => {
  console.error("Bot startup failed:", error.message);
  process.exit(1);
});
