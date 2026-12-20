const SEARCH_URL = "https://html.duckduckgo.com/html/";
const TIMEOUT_MS = 10000;
const MAX_PAGE_BYTES = 180_000;

function cleanText(html) {
  return html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&").replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/\s+/g, " ").trim();
}
function safeExternalUrl(value) {
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol)) return null;
    const host = url.hostname.toLowerCase();
    if (!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") ||
        /^(127\.|10\.|192\.168\.|169\.254\.|0\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host) ||
        host === "::1" || host.startsWith("fc") || host.startsWith("fd") || host.startsWith("fe80:")) return null;
    url.username = ""; url.password = "";
    return url;
  } catch { return null; }
}
async function fetchText(url, limit = MAX_PAGE_BYTES) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      redirect: "manual",
      signal: controller.signal,
      headers: { "user-agent": "OxygenSmartNet/1.0 (web research)", "accept": "text/html,application/xhtml+xml" }
    });
    if (response.status >= 300 && response.status < 400) {
      const next = safeExternalUrl(response.headers.get("location") || "");
      if (!next) return "";
      return fetchText(next.href, limit);
    }
    if (!response.ok) return "";
    const type = response.headers.get("content-type") || "";
    if (!type.includes("text/html") && !type.includes("text/plain")) return "";
    const reader = response.body?.getReader();
    if (!reader) return "";
    const chunks = []; let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) { await reader.cancel(); break; }
      chunks.push(value);
    }
    return new TextDecoder().decode(Buffer.concat(chunks));
  } catch { return ""; }
  finally { clearTimeout(timer); }
}
export async function searchWeb(query) {
  const url = new URL(SEARCH_URL);
  url.searchParams.set("q", query.slice(0, 240));
  const html = await fetchText(url.href, 220_000);
  if (!html) {
    const error = new Error("Не удалось подключиться к поиску. Проверь интернет и попробуй ещё раз.");
    error.status = 503; throw error;
  }
  const results = [];
  const blocks = html.split(/class="result[^"]*"/i).slice(1);
  for (const block of blocks) {
    const match = block.match(/<a[^>]+class="result__a"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
    if (!match) continue;
    let target = match[1].replace(/&amp;/g, "&");
    try {
      const parsed = new URL(target);
      if (parsed.hostname.includes("duckduckgo.com") && parsed.searchParams.has("uddg")) target = decodeURIComponent(parsed.searchParams.get("uddg"));
    } catch {}
    const safe = safeExternalUrl(target);
    if (!safe || results.some(item => item.url === safe.href)) continue;
    const title = cleanText(match[2]);
    const snippetMatch = block.match(/class="result__snippet"[^>]*>([\s\S]*?)<\/[^>]+>/i);
    results.push({ title, url: safe.href, snippet: snippetMatch ? cleanText(snippetMatch[1]) : "" });
    if (results.length === 4) break;
  }
  const pages = await Promise.all(results.slice(0, 3).map(async item => {
    const page = await fetchText(item.url);
    return { ...item, content: cleanText(page).slice(0, 5000) };
  }));
  return pages.filter(item => item.title || item.snippet || item.content);
}
