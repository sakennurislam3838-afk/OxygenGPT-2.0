const DEFAULT_URL = "http://127.0.0.1:8080";
const MODEL = "oxygen-local";

function runtimeUrl() {
  return (process.env.OXYGEN_RUNTIME_URL || DEFAULT_URL).replace(/\/+$/, "");
}

export function getRuntimeStatus() {
  return {
    available: Boolean(process.env.OXYGEN_RUNTIME_URL || process.env.OXYGEN_RUNTIME_ENABLED === "true"),
    type: "local-llama-compatible",
    endpoint: runtimeUrl()
  };
}

export async function generateLocalReply(message) {
  const status = getRuntimeStatus();
  if (!status.available) {
    const error = new Error("Локальный движок не настроен.");
    error.status = 503;
    throw error;
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 60000);
  try {
    const response = await fetch(`${runtimeUrl()}/v1/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        model: MODEL,
        messages: [
          { role: "system", content: "Ты OxygenGPT 2.0 — самостоятельный локальный ассистент от BLEN. Отвечай на языке пользователя. Будь полезным, точным и честным." },
          { role: "user", content: message }
        ],
        temperature: 0.7,
        max_tokens: 1200,
        stream: false
      }),
      signal: controller.signal
    });
    if (!response.ok) {
      const error = new Error("Локальная модель вернула ошибку. Проверьте, что runtime запущен и модель загружена.");
      error.status = 502;
      throw error;
    }
    const data = await response.json();
    const answer = data.choices?.[0]?.message?.content?.trim();
    if (!answer) {
      const error = new Error("Локальная модель не вернула текстовый ответ.");
      error.status = 502;
      throw error;
    }
    return answer;
  } catch (error) {
    if (error.status) throw error;
    const wrapped = new Error(error.name === "AbortError"
      ? "Локальная модель не успела ответить за 60 секунд."
      : "Не удалось связаться с локальным движком. Убедитесь, что он запущен на этом устройстве.");
    wrapped.status = error.name === "AbortError" ? 504 : 503;
    throw wrapped;
  } finally {
    clearTimeout(timeout);
  }
}
