import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const html = read("index.html");
const app = read("app.js");
const uni = read("uni.js");
const css = read("styles.css");
const sw = read("sw.js");

for (const token of ['data-uni="K"', 'data-uni="C"', 'data-uni="S"', 'data-uni="V"', 'data-uni="J"']) {
  assert.ok(html.includes(token), "Missing UNI selector: " + token);
}
for (const name of ["Karim", "Civic", "Shon", "VAC", "JARVIS"]) {
  assert.ok(uni.includes(name), "Missing UNI team name: " + name);
}
assert.ok(app.includes('checkDevice().then(()=>{ if(navigator.gpu) $("loadBtn").click(); })'), "Automatic model startup is not enabled");
assert.ok(app.includes("UNI.searchWeb(content)"), "Chat is not connected to web search");
assert.ok(uni.includes("https://ru.wikipedia.org/w/api.php"), "Wikipedia search adapter is missing");
assert.ok(css.includes("@keyframes orbitSpin"), "Atom orbit animation is missing");
assert.ok(sw.includes("./uni.js"), "Service worker does not cache the UNI module");
console.log("Oxygen UNI smoke checks passed.");
