import { calculate } from "./math-engine.js";
import { generateLocalReply, getRuntimeStatus } from "./local-runtime.js";
import { searchWeb } from "./web-search.js";

function tryMath(message) {
  const normalized = message.trim().toLowerCase();
  if (!/\d|sqrt|корень|посчитай|вычисли|умнож|раздели/.test(normalized)) return null;
  const expression = normalized.replace(/^(посчитай|вычисли|сколько будет)\s*/i, "")
    .replace(/умножить на/g, "*").replace(/разделить на/g, "/")
    .replace(/плюс/g, "+").replace(/минус/g, "-").replace(/корень из/g, "sqrt ");
  try {
    const result = calculate(expression);
    return { reply: `Результат: ${result}`, engine: "oxygen-math", capability: "calculation", result };
  } catch (error) {
    return { reply: `Не получилось вычислить выражение: ${error.message}`, engine: "oxygen-math", capability: "calculation" };
  }
}

function needsWebSearch(message) {
  return /\b(сегодня|сейчас|свеж(ие|ая|ую)|последн(ие|яя|юю)|актуальн(ые|ая|ую)|новости|курс|погода|цена|расписание)\b|найди в интернете|поищи в интернете|поиск в интернете|найди источники|найди сайты|что произошло|на данный момент/i.test(message);
}

export async function handleMessage(message) {
  let webContext = "";
  let sources = [];
  if (needsWebSearch(message)) {
    sources = await searchWeb(message);
    webContext = sources.map((item, index) =>
      "[" + (index + 1) + "] " + item.title + "\nURL: " + item.url +
      (item.snippet ? "\nОписание: " + item.snippet : "") +
      (item.content ? "\nМатериал страницы: " + item.content : "")
    ).join("\n\\n");
    if (!webContext) {
      return { reply: "Oxygen SmartNet не нашёл доступных страниц по этому запросу. Попробуй сформулировать его иначе.", engine: "oxygen-smartnet", capability: "web-search", sources: [] };
    }
  }
  const request = webContext
    ? "Ты OxygenGPT — независимый локальный ИИ. Используй найденные ниже материалы, сопоставь сведения, объясни ответ своими словами и укажи источники по номерам. Не выдумывай факты; если источники расходятся или данных мало, скажи об этом.\\n\\nЗапрос пользователя: " + message + "\n\\nНайденные материалы:\\n" + webContext
    : message;

  const math = tryMath(message);
  if (math) return math;
  const status = getRuntimeStatus();
  if (!status.available) {
    return {
      reply: "Я получил сообщение, но локальная языковая модель ещё не установлена и не запущена на этом устройстве. OxygenGPT не отправляет твой запрос в Gemini, OpenRouter или другой облачный ИИ. Сейчас доступны базовое ядро и математический движок.",
      engine: "oxygen-core",
      capability: "local-model-unavailable"
    };
  }
  const reply = await generateLocalReply(request);
  const sourceList = sources.length ? "\n\nИсточники:\n" + sources.map((item, index) => "[" + (index + 1) + "] " + item.title + " — " + item.url).join("\n") : "";
  return { reply: reply + sourceList, engine: sources.length ? "oxygen-smartnet+local-runtime" : "oxygen-local-runtime", capability: sources.length ? "web-research-and-explanation" : "language-model", sources: sources.map(({ title, url }) => ({ title, url })) };
}
