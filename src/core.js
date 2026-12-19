import { calculate } from "./math-engine.js";
export function handleMessage(message) {
  const normalized = message.trim().toLowerCase();
  if (/^(привет|здравствуй|салам|hello|hi)\b/.test(normalized)) {
    return {reply:"Привет! Я OxygenGPT 2.0. Локальное ядро запущено; сейчас доступны базовые математические вычисления.",engine:"oxygen-core",capability:"greeting"};
  }
  if (/\d|sqrt|корень|посчитай|вычисли|умнож|раздели/.test(normalized)) {
    const expression = normalized.replace(/^(посчитай|вычисли|сколько будет)\s*/i,"").replace(/умножить на/g,"*").replace(/разделить на/g,"/").replace(/плюс/g,"+").replace(/минус/g,"-").replace(/корень из/g,"sqrt ");
    try {
      const result = calculate(expression);
      return {reply:`Результат: ${result}`,engine:"math-engine",capability:"calculation",result};
    } catch (error) {
      return {reply:`Математический запрос распознан, но вычислить его не удалось: ${error.message}`,engine:"math-engine",capability:"calculation"};
    }
  }
  return {reply:"Запрос получен. Сейчас работает базовое локальное ядро. Полноценная языковая модель ещё не подключена, поэтому я не буду притворяться, что уже умею рассуждать как большая модель. Следующие этапы — память, планирование и инструменты.",engine:"oxygen-core",capability:"fallback"};
}
