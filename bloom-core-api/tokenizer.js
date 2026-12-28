"use strict";
const fs = require("fs");
const path = require("path");
const data = JSON.parse(fs.readFileSync(path.join(__dirname, "vocab.json"), "utf8"));
const toId = new Map(data.tokens.map((token, id) => [token, id]));
function encode(text) {
  if (typeof text !== "string") throw new TypeError("text must be a string");
  return Array.from(text, ch => toId.has(ch) ? toId.get(ch) : data.special_tokens.unk);
}
function decode(ids) {
  if (!Array.isArray(ids)) throw new TypeError("ids must be an array");
  return ids.map(id => {
    if (!Number.isInteger(id) || id < 0 || id >= data.tokens.length) return "�";
    return id < 4 ? "" : data.tokens[id];
  }).join("");
}
module.exports = {
  version: data.version,
  vocabSize: data.vocab_size,
  specialTokens: data.special_tokens,
  vocab: data.tokens,
  encode,
  decode
};
