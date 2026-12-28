"use strict";

const SPECIAL_TOKENS = ["<pad>", "<bos>", "<eos>", "<unk>"];
const ALPHABET = [
  ..."abcdefghijklmnopqrstuvwxyz",
  ..."ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  ..."аәбвгғдеёжзийкқлмнңоөпрстуұүфхһцчшщъыіьэюя",
  ..."АӘБВГҒДЕЁЖЗИЙКҚЛМНҢОӨПРСТУҰҮФХҺЦЧШЩЪЫІЬЭЮЯ"
];
const DIGITS = [..."0123456789"];
const PUNCTUATION = [..." .,!?;:-—–()[]{}«»„“”'\u0022/\\@#$%^&*+=_<>|~"];
const WHITESPACE = [" ", "\n", "\r", "\t"];
const VOCAB = [...new Set([...SPECIAL_TOKENS, ...ALPHABET, ...DIGITS, ...PUNCTUATION, ...WHITESPACE])];
const TO_ID = new Map(VOCAB.map((token, id) => [token, id]));
const UNK_ID = TO_ID.get("<unk>");

function encode(text) {
  if (typeof text !== "string") throw new TypeError("text must be a string");
  return [...text].map(char => TO_ID.has(char) ? TO_ID.get(char) : UNK_ID);
}

function decode(ids) {
  if (!Array.isArray(ids)) throw new TypeError("ids must be an array");
  return ids.map(id => {
    if (!Number.isInteger(id) || id < 0 || id >= VOCAB.length) return "�";
    const token = VOCAB[id];
    return SPECIAL_TOKENS.includes(token) ? "" : token;
  }).join("");
}

module.exports = {
  version: "char-v0",
  specialTokens: SPECIAL_TOKENS,
  vocab: VOCAB,
  vocabSize: VOCAB.length,
  encode,
  decode
};
