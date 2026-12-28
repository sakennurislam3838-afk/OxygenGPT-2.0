const express = require("express");
const path = require("path");
const app = express();
const PORT = Number(process.env.PORT) || 3000;
app.disable("x-powered-by");
app.use(express.json({limit:"12mb"}));
const MODEL_KEYS = {
 "gemini-helium":"GEMINI_API_KEY_1",
 "gemini-3.8-flash":"GEMINI_API_KEY_2",
 "gemini-3.6-flash":"GEMINI_API_KEY_3",
 "gemini-3.5-flash-lite":"GEMINI_API_KEY_4"
};
const MODELS = Object.keys(MODEL_KEYS);
app.get("/health",(_req,res)=>res.json({status:"ok",app:"Bloom Q1"}));
app.get("/api/status",(_req,res)=>res.json({configured:MODELS.some(m=>Boolean(process.env[MODEL_KEYS[m]]||process.env.GEMINI_API_KEY)),models:MODELS.map(m=>({id:m,configured:Boolean(process.env[MODEL_KEYS[m]]||process.env.GEMINI_API_KEY)}))}));
app.post("/api/chat",async(req,res)=>{
 const model=String(req.body?.model||MODELS[0]);
 const message=String(req.body?.message||"").trim().slice(0,12000);
 if(!MODELS.includes(model))return res.status(400).json({error:"Unsupported model"});
 if(!message)return res.status(400).json({error:"Введите сообщение"});
 const key=String(process.env[MODEL_KEYS[model]]||process.env.GEMINI_API_KEY||"").trim();
 if(!key)return res.status(503).json({error:"Для выбранной модели ещё не добавлен API-ключ в настройках сервиса Bloom Q1."});
 try{
  const upstream=await fetch("https://generativelanguage.googleapis.com/v1beta/models/"+encodeURIComponent(model)+":generateContent",{method:"POST",headers:{"Content-Type":"application/json","x-goog-api-key":key},body:JSON.stringify({contents:[{role:"user",parts:[{text:message}]}],generationConfig:{temperature:0.7,maxOutputTokens:1600}}),signal:AbortSignal.timeout(30000)});
  const data=await upstream.json().catch(()=>({}));
  if(!upstream.ok){
   const apiMessage=String(data?.error?.message||"").replace(/[\\r\\n]+/g," ").slice(0,260);
   console.error("Model upstream status",upstream.status,apiMessage);
   return res.status(upstream.status===429?429:502).json({error:apiMessage||("Ошибка модели: HTTP "+upstream.status)});
  }
  const answer=(data.candidates?.[0]?.content?.parts||[]).map(p=>p.text||"").join("").trim();
  if(!answer)return res.status(502).json({error:"Модель вернула пустой ответ."});
  res.set("Cache-Control","no-store");res.json({answer,model});
 }catch(err){console.error("Bloom model request failed",err?.name||"Error");res.status(504).json({error:"Истекло время ожидания ответа. Попробуйте ещё раз."});}
});
app.use(express.static(path.join(__dirname,"public")));
app.get("*",(_req,res)=>res.sendFile(path.join(__dirname,"public","index.html")));
app.listen(PORT,"0.0.0.0",()=>console.log("Bloom Q1 listening on",PORT));
