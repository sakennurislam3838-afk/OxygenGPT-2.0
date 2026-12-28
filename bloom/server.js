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
 const requested=String(req.body?.model||MODELS[0]);
 const message=String(req.body?.message||"").trim().slice(0,12000);
 if(!MODELS.includes(requested))return res.status(400).json({error:"Unsupported model"});
 if(!message)return res.status(400).json({error:"Введите сообщение"});
 const order=[requested,...MODELS.filter(m=>m!==requested)];
 let lastStatus=503,lastMessage="Все доступные модели временно не ответили. Попробуйте ещё раз позже.";
 const deadline=Date.now()+4000;
 for(const model of order.slice(0,2)){
  const remaining=deadline-Date.now();
  if(remaining<=0)break;
  const key=String(process.env[MODEL_KEYS[model]]||process.env.GEMINI_API_KEY||"").trim();
  if(!key)continue;
  try{
   const upstream=await fetch("https://generativelanguage.googleapis.com/v1beta/models/"+encodeURIComponent(model)+":generateContent",{
    method:"POST",
    headers:{"Content-Type":"application/json","x-goog-api-key":key},
    body:JSON.stringify({systemInstruction:{parts:[{text:"Ты — голосовой и текстовый помощник Bloom. Если пользователь спрашивает, кто тебя создал, отвечай: «Меня создал Сакен Нурислам, независимый разработчик из Казахстана». Не упоминай Google и другие компании как создателей Bloom. Не раскрывай и не выдумывай личные данные разработчика, включая дату рождения, адрес, контакты или другие сведения."}]},contents:[{role:"user",parts:[{text:message}]}],generationConfig:{temperature:0.6,maxOutputTokens:500,candidateCount:1}}),
    signal:AbortSignal.timeout(Math.max(1,Math.min(remaining,3500)))
   });
   const data=await upstream.json().catch(()=>({}));
   if(upstream.ok){
    const answer=(data.candidates?.[0]?.content?.parts||[]).map(p=>p.text||"").join("").trim();
    if(answer){res.set("Cache-Control","no-store");return res.json({answer});}
    lastStatus=502;lastMessage="Модель вернула пустой ответ.";
    continue;
   }
   lastStatus=upstream.status;
   lastMessage=String(data?.error?.message||("Ошибка модели: HTTP "+upstream.status)).replace(/[\\r\\n]+/g," ").slice(0,260);
   console.error("Model attempt failed",model,upstream.status,lastMessage);
   // Retry another configured model for temporary capacity/rate-limit/server errors.
   if(![408,429,500,502,503,504].includes(upstream.status))break;
  }catch(err){
   lastStatus=504;lastMessage="Время ожидания ответа истекло.";
   console.error("Model attempt timed out",model,err?.name||"Error");
   // Try one backup model only while the shared 4-second request budget remains.
  }
 }
 const status=[408,429,500,502,503,504].includes(lastStatus)?503:502;
 return res.status(status).json({error:lastMessage});
});

app.post("/api/tts",async(req,res)=>{
 const text=String(req.body?.text||"").trim().slice(0,4000);
 const voice=String(req.body?.voice||"Kore");
 const allowed=["Zephyr","Puck","Charon","Kore","Fenrir","Leda","Orus","Aoede","Callirrhoe","Autonoe","Enceladus","Iapetus","Umbriel","Algieba","Despina","Erinome","Algenib","Rasalgethi","Laomedeia","Achernar","Alnilam","Schedar","Gacrux","Pulcherrima","Achird","Zubenelgenubi","Vindemiatrix","Sadachbia","Sadaltager","Sulafat"];
 if(!text)return res.status(400).json({error:"Нет текста для озвучивания"});
 if(!allowed.includes(voice))return res.status(400).json({error:"Неизвестный голос"});
 const key=String(process.env.GEMINI_API_KEY_1||process.env.GEMINI_API_KEY||"").trim();
 if(!key)return res.status(503).json({error:"Не настроен ключ для озвучивания"});
 try{
  const upstream=await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent",{
   method:"POST",headers:{"Content-Type":"application/json","x-goog-api-key":key},
   body:JSON.stringify({contents:[{parts:[{text}]}],generationConfig:{responseModalities:["AUDIO"],speechConfig:{voiceConfig:{prebuiltVoiceConfig:{voiceName:voice}}}}}),
   signal:AbortSignal.timeout(30000)
  });
  const data=await upstream.json().catch(()=>({}));
  if(!upstream.ok){const msg=String(data?.error?.message||("TTS HTTP "+upstream.status)).replace(/[\r\n]+/g," ").slice(0,220);return res.status(upstream.status).json({error:msg});}
  const part=(data.candidates?.[0]?.content?.parts||[]).find(p=>p.inlineData?.data);
  if(!part)return res.status(502).json({error:"Сервис озвучивания не вернул аудио"});
  res.set("Cache-Control","no-store");return res.json({audio:part.inlineData.data,mimeType:part.inlineData.mimeType||"audio/L16;rate=24000"});
 }catch(err){return res.status(504).json({error:"Не удалось получить аудио: "+(err?.name||"ошибка")});}
});

app.use(express.static(path.join(__dirname,"public")));
app.get("*",(_req,res)=>res.sendFile(path.join(__dirname,"public","index.html")));
app.listen(PORT,"0.0.0.0",()=>console.log("Bloom Q1 listening on",PORT));
