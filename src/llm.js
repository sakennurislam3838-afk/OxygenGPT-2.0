const DEFAULT_MODEL = "gemini-3.8-flash";
const API_BASE = "https://generativelanguage.googleapis.com/v1beta/models/";

export function isGeminiConfigured() {
  return Boolean(process.env.GEMINI_API_KEY);
}

export async function generateReply(message) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    const error = new Error("Модель не настроена на сервере.");
    error.status = 503;
    throw error;
  }

  const model = process.env.GEMINI_MODEL || DEFAULT_MODEL;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45000);

  try {
    const response = await fetch(
      `${API_BASE}${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-goog-api-key": apiKey
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{
              text: "Ты OxygenGPT 2.0 — полезный, честный и дружелюбный ИИ-ассистент от BLEN. Отвечай на языке пользователя. Если не знаешь — скажи прямо. Не утверждай, что выполнял действия, которых не выполнял."
            }]
          },
          contents: [{ role: "user", parts: [{ text: message }] }],
          generationConfig: { maxOutputTokens: 1200 }
        }),
        signal: controller.signal
      }
    );

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(
        response.status === 429
          ? "Лимит запросов Gemini исчерпан. Попробуйте позже."
          : response.status >= 500
            ? "Сервис Gemini временно недоступен. Попробуйте ещё раз."
            : "Gemini отклонил запрос. Проверьте настройки модели и API-ключа на сервере."
      );
      error.status = response.status === 429 ? 429 : response.status >= 500 ? 502 : 502;
      throw error;
    }

    const text = data.candidates?.[0]?.content?.parts
      ?.map(part => part.text || "")
      .join("")
      .trim();

    if (!text) {
      const error = new Error("Gemini не вернул текстовый ответ. Попробуйте переформулировать запрос.");
      error.status = 502;
      throw error;
    }
    return text;
  } catch (error) {
    if (error.name === "AbortError") {
      const timeoutError = new Error("Gemini отвечает слишком долго. Попробуйте ещё раз.");
      timeoutError.status = 504;
      throw timeoutError;
    }
    if (error.status) throw error;
    const networkError = new Error("Не удалось связаться с Gemini. Проверьте доступ сервера к API.");
    networkError.status = 502;
    throw networkError;
  } finally {
    clearTimeout(timeout);
  }
}
