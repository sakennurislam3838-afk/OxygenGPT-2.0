import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { handleMessage } from "./src/core.js";
import { isGeminiConfigured } from "./src/llm.js";

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || "0.0.0.0";
const MAX_BODY = 32 * 1024;
const PUBLIC_DIR = resolve(process.cwd(), "public");
const MIME = { ".html":"text/html; charset=utf-8", ".css":"text/css; charset=utf-8", ".js":"text/javascript; charset=utf-8", ".svg":"image/svg+xml", ".png":"image/png", ".jpg":"image/jpeg", ".webp":"image/webp", ".ico":"image/x-icon", ".webmanifest":"application/manifest+json" };

function send(res, status, payload) {
  res.writeHead(status, {"content-type":"application/json; charset=utf-8","cache-control":"no-store","access-control-allow-origin":process.env.CORS_ORIGIN || "*","access-control-allow-methods":"GET, POST, OPTIONS","access-control-allow-headers":"content-type"});
  res.end(JSON.stringify(payload));
}
async function readBody(req) {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (Buffer.byteLength(raw) > MAX_BODY) throw new Error("BODY_TOO_LARGE");
  }
  return raw ? JSON.parse(raw) : {};
}
async function serveStatic(pathname, res) {
  let decoded;
  try { decoded = decodeURIComponent(pathname); } catch { res.writeHead(400); return res.end("Bad request"); }
  const relative = decoded === "/" ? "index.html" : decoded.replace(/^\/+/, "");
  const filePath = resolve(PUBLIC_DIR, relative);
  if (filePath !== PUBLIC_DIR && !filePath.startsWith(PUBLIC_DIR + sep)) {
    res.writeHead(403); return res.end("Forbidden");
  }
  try {
    const data = await readFile(filePath);
    res.writeHead(200, {"content-type":MIME[extname(filePath)] || "application/octet-stream","cache-control":extname(filePath)===".html"?"no-cache":"public, max-age=3600","x-content-type-options":"nosniff"});
    res.end(data);
  } catch {
    res.writeHead(404, {"content-type":"text/plain; charset=utf-8"});
    res.end("Not found");
  }
}
const server = createServer(async (req,res) => {
  if (req.method === "OPTIONS") return send(res,204,{});
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  if (req.method === "GET" && url.pathname === "/health") {
    return send(res,200,{ok:true,name:"OxygenGPT",version:"2.0.0",mode:isGeminiConfigured()?"gemini+local-core":"local-core",modelConfigured:isGeminiConfigured()});
  }
  if (req.method === "POST" && url.pathname === "/api/chat") {
    try {
      const body = await readBody(req);
      if (typeof body.message !== "string" || !body.message.trim()) return send(res,400,{error:"Поле message обязательно."});
      if (body.message.length > 6000) return send(res,413,{error:"Сообщение слишком длинное (максимум 6000 символов)."});
      const result = await handleMessage(body.message.trim());
      return send(res,200,{ok:true,...result});
    } catch (error) {
      const status = error.message === "BODY_TOO_LARGE" ? 413 : error instanceof SyntaxError ? 400 : error.status || 400;
      const message = status === 413 ? "Запрос слишком большой." : error instanceof SyntaxError ? "Некорректный JSON." : error.message || "Не удалось обработать запрос.";
      return send(res,status,{error:message});
    }
  }
  if (req.method === "GET" && !url.pathname.startsWith("/api/")) return serveStatic(url.pathname,res);
  return send(res,404,{error:"Маршрут не найден."});
});
server.listen(PORT,HOST,() => console.log(`OxygenGPT 2.0 listening on ${HOST}:${PORT}`));
