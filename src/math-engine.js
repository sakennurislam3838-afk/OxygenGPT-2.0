function tokenize(input) {
  const normalized = input.toLowerCase().replaceAll(",", ".");
  const tokens = normalized.match(/sqrt|\d+(?:\.\d+)?|[()+\-*/^]/g);
  if (!tokens) throw new Error("Не удалось распознать выражение.");
  const residue = normalized.replace(/sqrt|\d+(?:\.\d+)?|[()+\-*/^]|\s/g, "");
  if (residue) throw new Error("В выражении есть неподдерживаемые символы.");
  return tokens;
}
export function calculate(input) {
  const tokens = tokenize(input);
  let index = 0;
  function expression() {
    let value = term();
    while (tokens[index] === "+" || tokens[index] === "-") {
      const op = tokens[index++], right = term();
      value = op === "+" ? value + right : value - right;
    }
    return value;
  }
  function term() {
    let value = power();
    while (tokens[index] === "*" || tokens[index] === "/") {
      const op = tokens[index++], right = power();
      if (op === "/" && right === 0) throw new Error("Деление на ноль невозможно.");
      value = op === "*" ? value * right : value / right;
    }
    return value;
  }
  function power() {
    let value = unary();
    if (tokens[index] === "^") { index++; value = value ** power(); }
    return value;
  }
  function unary() {
    if (tokens[index] === "+") { index++; return unary(); }
    if (tokens[index] === "-") { index++; return -unary(); }
    if (tokens[index] === "sqrt") {
      index++;
      const value = unary();
      if (value < 0) throw new Error("Корень из отрицательного числа не является действительным числом.");
      return Math.sqrt(value);
    }
    if (tokens[index] === "(") {
      index++;
      const value = expression();
      if (tokens[index] !== ")") throw new Error("Не хватает закрывающей скобки.");
      index++;
      return value;
    }
    const token = tokens[index++];
    if (!token || !/^\d+(?:\.\d+)?$/.test(token)) throw new Error("Ожидалось число.");
    return Number(token);
  }
  const result = expression();
  if (index !== tokens.length) throw new Error("Проверьте запись выражения.");
  if (!Number.isFinite(result)) throw new Error("Результат вне допустимого диапазона.");
  return Number(result.toPrecision(12));
}
