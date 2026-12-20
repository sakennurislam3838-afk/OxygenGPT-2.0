import { calculate } from "./math-engine.js";
import { generateLocalReply, getRuntimeStatus } from "./local-runtime.js";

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

export async function handleMessage(message) {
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
  const reply = await generateLocalReply(message);
  return { reply, engine: "oxygen-local-runtime", capability: "language-model" };
}
