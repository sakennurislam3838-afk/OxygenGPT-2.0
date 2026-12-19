import { createServer } from "node:http";
import { handleMessage } from "./src/core.js";
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || "0.0.0.0";
const MAX_BODY = 32 * 1024;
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
const server = createServer(async (req,res) => {
  if (req.method === "OPTIONS") return send(res,204,{});
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  if (req.method === "GET" && url.pathname === "/health") return send(res,200,{ok:true,name:"OxygenGPT",version:"2.0.0",mode:"local-core"});
  if (req.method === "POST" && url.pathname === "/api/chat") {
    try {
      const body = await readBody(req);
      if (typeof body.message !== "string" || !body.message.trim()) return send(res,400,{error:"Поле message обязательно."});
      if (body.message.length > 6000) return send(res,413,{error:"Сообщение слишком длинное (максимум 6000 символов)."});
      return send(res,200,{ok:true,...handleMessage(body.message.trim())});
    } catch (error) {
      const status = error.message === "BODY_TOO_LARGE" ? 413 : 400;
      return send(res,status,{error:status === 413 ? "Запрос слишком большой." : "Не удалось обработать запрос."});
    }
  }
  return send(res,404,{error:"Маршрут не найден."});
});
server.listen(PORT,HOST,() => console.log(`OxygenGPT 2.0 listening on ${HOST}:${PORT}`));
