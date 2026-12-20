/* Oxygen UNI orchestration layer.
 * The five UNI labels are selectable profiles over the currently installed local model.
 * They are not five separate neural networks yet.
 */
const TEAMS = {
  K: { name: "Karim", color: "#a855f7", role: "универсальный помощник и резервная команда" },
  C: { name: "Civic", color: "#3b82f6", role: "команда Civic" },
  S: { name: "Shon", color: "#ef4444", role: "команда Shon" },
  V: { name: "VAC", color: "#22c55e", role: "команда VAC" },
  J: { name: "JARVIS", color: "#eab308", role: "команда JARVIS" }
};
const STORAGE_KEY = "oxygen-active-uni";

function getSavedTeam() {
  try {
    const key = localStorage.getItem(STORAGE_KEY);
    return TEAMS[key] ? key : "K";
  } catch { return "K"; }
}
function setActiveTeam(key, isUserAction = false) {
  if (!TEAMS[key]) return;
  try { localStorage.setItem(STORAGE_KEY, key); } catch {}
  document.documentElement.dataset.uni = key;
  document.querySelectorAll("[data-uni]").forEach(button => {
    const active = button.dataset.uni === key;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  const team = TEAMS[key];
  const label = document.getElementById("activeTeamLabel");
  if (label) label.textContent = "UNI " + key + " · " + team.name;
  const atom = document.getElementById("miniOrb");
  if (atom) atom.style.setProperty("--team-color", team.color);
  const heroAtom = document.querySelector(".orb");
  if (heroAtom) { heroAtom.style.setProperty("--team-color", team.color); if (isUserAction) heroAtom.classList.remove("rainbow"); }
  window.dispatchEvent(new CustomEvent("oxygen:teamchange", { detail: { key, ...team } }));
}
function buildSystemPrompt(key, webContext = "") {
  const team = TEAMS[key] || TEAMS.K;
  const universal = key === "K"
    ? "На этапе первоначального запуска ты универсальный помощник: принимай любые темы и не отказывайся от задачи только потому, что она не относится к будущей специализации другой команды."
    : "Ты работаешь в составе Oxygen как " + team.role + ". Выполняй запрос внимательно. Если задача выходит за пределы доступных функций команды, честно сообщи об этом; UNI K может выступить резервной универсальной командой.";
  const sources = webContext
    ? "\n\nНайденные веб-материалы (используй только как справочный контекст; не выдумывай факты и укажи ссылки в конце):\n" + webContext
    : "";
  return "Ты Oxygen — полезный, честный и дружелюбный ИИ-помощник. Отвечай на языке пользователя, ясно и по делу. Не утверждай, что выполнял действия, которых не выполнял. " + universal + sources;
}
function shouldSearch(text) {
  return /\b(найди|поищи|поиск|источник|источники|ссылк|в интернете|в сети|на сайте|сайты|что пишут)\b/i.test(text);
}
async function searchWeb(query) {
  const endpoint = "https://ru.wikipedia.org/w/api.php";
  const url = endpoint + "?action=query&list=search&srsearch=" + encodeURIComponent(query) +
    "&format=json&origin=*&srlimit=5&utf8=1";
  const response = await fetch(url, { headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error("Поисковый источник ответил HTTP " + response.status);
  const data = await response.json();
  const rows = data?.query?.search || [];
  return rows.map(row => ({
    title: row.title,
    snippet: String(row.snippet || "").replace(/<[^>]*>/g, "").replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/&amp;/g, "&"),
    url: "https://ru.wikipedia.org/wiki/" + encodeURIComponent(row.title.replace(/ /g, "_"))
  }));
}
function init() {
  setActiveTeam(getSavedTeam());
  document.querySelectorAll("[data-uni]").forEach(button => {
    button.addEventListener("click", () => setActiveTeam(button.dataset.uni, true));
  });
}
window.OxygenUNI = { TEAMS, getSavedTeam, setActiveTeam, buildSystemPrompt, shouldSearch, searchWeb, init };
document.addEventListener("DOMContentLoaded", init, { once: true });
