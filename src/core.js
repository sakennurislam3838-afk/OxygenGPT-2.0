import { calculate } from "./math-engine.js";
import { generateReply, isGeminiConfigured } from "./llm.js";

function tryMath(message) {
  const normalized = message.trim().toLowerCase();
  if (!/\d|sqrt|корень|посчитай|вычисли|умнож|раздели/.test(normalized)) return null;
  const expression = normalized
    .replace(/^(посчитай|вычисли|сколько будет)\s*/i, "")
    .replace(/умножить на/g, "*")
    .replace(/разделить на/g, "/")
    .replace(/плюс/g, "+")
    .replace(/минус/g, "-")
    .replace(/корень из/g, "sqrt ");
  try {
    const result = calculate(expression);
    return { reply: `Результат: ${result}`, engine: "math-engine", capability: "calculation", result };
  } catch (error) {
    return { reply: `Не получилось вычислить выражение: ${error.message}`, engine: "math-engine", capability: "calculation" };
  }
}

export async function handleMessage(message) {
  const math = tryMath(message);
  if (math) return math;

  if (!isGeminiConfigured()) {
    return {
      reply: "Языковая модель пока не настроена на сервере. Добавьте GEMINI_API_KEY в переменные окружения хостинга. Математическое ядро уже работает локально.",
      engine: "oxygen-core",
      capability: "model-not-configured"
    };
  }

  const reply = await generateReply(message);
  return { reply, engine: "gemini", model: process.env.GEMINI_MODEL || "gemini-3.8-flash", capability: "language-model" };
}
