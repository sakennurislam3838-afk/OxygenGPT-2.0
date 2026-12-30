const express = require("express");
const path = require("path");
const app = express();
const PORT = Number(process.env.PORT) || 3000;
app.disable("x-powered-by");
app.use(express.json({limit:"12mb"}));\napp.use(require("cookie-parser")());\n
// Bloom account registration: email OTP for users, verified email + password for developer.
const crypto=require("crypto");
const bcrypt=require("bcryptjs");
const nodemailer=require("nodemailer");
const {Pool}=require("pg");
const DEVELOPER_EMAIL="sakennurislam3838@gmail.com";
const authPool=process.env.DATABASE_URL?new Pool({connectionString:process.env.DATABASE_URL,ssl:process.env.DATABASE_SSL==="false"?false:{rejectUnauthorized:false}}):null;
let authReady=null;
async function ensureAuth(){
 if(!authPool)throw new Error("DATABASE_URL is not configured");
 if(!authReady)authReady=authPool.query(`
 CREATE TABLE IF NOT EXISTS bloom_accounts(
  id BIGSERIAL PRIMARY KEY,email TEXT UNIQUE NOT NULL,role TEXT NOT NULL DEFAULT 'user',
  password_hash TEXT,verified_at TIMESTAMPTZ,created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
 );
 CREATE TABLE IF NOT EXISTS bloom_email_codes(
  email TEXT PRIMARY KEY,code_hash TEXT NOT NULL,expires_at TIMESTAMPTZ NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
 );
 CREATE TABLE IF NOT EXISTS bloom_sessions(
  token_hash TEXT PRIMARY KEY,account_id BIGINT NOT NULL REFERENCES bloom_accounts(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
 );`).catch(err=>{authReady=null;throw err});
 await authReady;
}
const mailer=()=>{if(!process.env.SMTP_HOST||!process.env.SMTP_USER||!process.env.SMTP_PASS)throw new Error("SMTP settings are not configured");return nodemailer.createTransport({host:process.env.SMTP_HOST,port:Number(process.env.SMTP_PORT)||587,secure:String(process.env.SMTP_SECURE)==="true",auth:{user:process.env.SMTP_USER,pass:process.env.SMTP_PASS}})};
const codeHash=(email,code)=>crypto.createHmac("sha256",String(process.env.AUTH_CODE_SECRET||"")).update(email+":"+code).digest("hex");
const tokenHash=token=>crypto.createHash("sha256").update(token).digest("hex");
const authLimiter=new Map();
function rateLimitAuth(req,res,next){const key=(req.ip||"unknown")+":"+String(req.body?.email||"").toLowerCase();const now=Date.now(),entry=authLimiter.get(key)||{count:0,until:now+10*60*1000};if(now>entry.until){entry.count=0;entry.until=now+10*60*1000}entry.count++;authLimiter.set(key,entry);if(entry.count>8)return res.status(429).json({error:"Слишком много попыток. Попробуйте позже."});next()}
function validEmail(email){return /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)&&email.length<=254}
async function createSession(account,res){const token=crypto.randomBytes(32).toString("base64url"),expires=new Date(Date.now()+30*86400000);await authPool.query("INSERT INTO bloom_sessions(token_hash,account_id,expires_at) VALUES($1,$2,$3)",[tokenHash(token),account.id,expires]);res.cookie("bloom_session",token,{httpOnly:true,secure:true,sameSite:"lax",path:"/",maxAge:30*86400000});}
app.post("/api/auth/request-code",rateLimitAuth,async(req,res)=>{
 try{await ensureAuth();if(!process.env.AUTH_CODE_SECRET||process.env.AUTH_CODE_SECRET.length<32)return res.status(503).json({error:"Регистрация не настроена: отсутствует секрет подтверждения."});const email=String(req.body?.email||"").trim().toLowerCase();if(!validEmail(email))return res.status(400).json({error:"Введите корректный email."});
  const code=String(crypto.randomInt(0,1000000)).padStart(6,"0"),expires=new Date(Date.now()+10*60*1000);
  await authPool.query("INSERT INTO bloom_email_codes(email,code_hash,expires_at,attempts) VALUES($1,$2,$3,0) ON CONFLICT(email) DO UPDATE SET code_hash=EXCLUDED.code_hash,expires_at=EXCLUDED.expires_at,attempts=0,created_at=NOW()",[email,codeHash(email,code),expires]);
  await mailer().sendMail({from:process.env.SMTP_FROM||process.env.SMTP_USER,to:email,subject:"Код подтверждения Bloom",text:"Ваш одноразовый код Bloom: "+code+"\\nКод действует 10 минут. Никому его не сообщайте."});
  return res.json({sent:true,developer:email===DEVELOPER_EMAIL,expiresIn:600});
 }catch(err){console.error("Auth request-code:",err.message);return res.status(503).json({error:"Не удалось отправить код. Сервис регистрации ещё не настроен."})}
});
app.post("/api/auth/verify-code",rateLimitAuth,async(req,res)=>{
 try{await ensureAuth();const email=String(req.body?.email||"").trim().toLowerCase(),code=String(req.body?.code||"").trim();if(!validEmail(email)||!/^\\d{6}$/.test(code))return res.status(400).json({error:"Проверьте email и шестизначный код."});
  const found=await authPool.query("SELECT * FROM bloom_email_codes WHERE email=$1",[email]);const row=found.rows[0];if(!row||new Date(row.expires_at)<new Date()||row.attempts>=5||row.code_hash!==codeHash(email,code)){if(row)await authPool.query("UPDATE bloom_email_codes SET attempts=attempts+1 WHERE email=$1",[email]);return res.status(400).json({error:"Код неверный или срок его действия истёк."})}
  await authPool.query("DELETE FROM bloom_email_codes WHERE email=$1",[email]);
  if(email===DEVELOPER_EMAIL){const dev=await authPool.query("SELECT password_hash FROM bloom_accounts WHERE email=$1",[DEVELOPER_EMAIL]);return res.json({verified:true,needsDeveloperPassword:!dev.rows[0]?.password_hash,needsDeveloperLogin:Boolean(dev.rows[0]?.password_hash)})}
  const result=await authPool.query("INSERT INTO bloom_accounts(email,role,verified_at) VALUES($1,'user',NOW()) ON CONFLICT(email) DO UPDATE SET verified_at=COALESCE(bloom_accounts.verified_at,NOW()) RETURNING id,email,role",[email]);
  await createSession(result.rows[0],res);return res.json({verified:true,account:{email,role:"user"}});
 }catch(err){console.error("Auth verify-code:",err.message);return res.status(503).json({error:"Проверка сейчас недоступна."})}
});
app.post("/api/auth/set-developer-password",rateLimitAuth,async(req,res)=>{
 try{await ensureAuth();const email=String(req.body?.email||"").trim().toLowerCase(),password=String(req.body?.password||"");if(email!==DEVELOPER_EMAIL)return res.status(403).json({error:"Этот адрес не имеет права назначать статус разработчика."});if(password.length<12||password.length>128)return res.status(400).json({error:"Пароль должен содержать от 12 до 128 символов."});
  const existing=await authPool.query("SELECT id,password_hash FROM bloom_accounts WHERE email=$1",[DEVELOPER_EMAIL]);if(existing.rows[0]?.password_hash)return res.status(409).json({error:"Пароль разработчика уже создан. Используйте вход и восстановление пароля."});
  const hash=await bcrypt.hash(password,12);const saved=await authPool.query("INSERT INTO bloom_accounts(email,role,password_hash,verified_at) VALUES($1,'developer',$2,NOW()) ON CONFLICT(email) DO UPDATE SET role='developer',password_hash=EXCLUDED.password_hash,verified_at=NOW() RETURNING id,email,role",[DEVELOPER_EMAIL,hash]);
  await createSession(saved.rows[0],res);return res.json({created:true,account:{email:DEVELOPER_EMAIL,role:"developer"}});
 }catch(err){console.error("Auth set developer password:",err.message);return res.status(503).json({error:"Не удалось создать аккаунт разработчика."})}
});
app.post("/api/auth/developer-login",rateLimitAuth,async(req,res)=>{
 try{await ensureAuth();const email=String(req.body?.email||"").trim().toLowerCase(),password=String(req.body?.password||"");if(email!==DEVELOPER_EMAIL)return res.status(403).json({error:"Нет доступа."});const q=await authPool.query("SELECT id,email,role,password_hash FROM bloom_accounts WHERE email=$1",[DEVELOPER_EMAIL]);if(!q.rows[0]?.password_hash||!await bcrypt.compare(password,q.rows[0].password_hash))return res.status(401).json({error:"Неверный email или пароль."});await createSession(q.rows[0],res);return res.json({authenticated:true,account:{email,role:"developer"}})}catch(err){console.error("Auth developer-login:",err.message);return res.status(503).json({error:"Вход сейчас недоступен."})}
});
app.get("/api/auth/me",async(req,res)=>{try{await ensureAuth();const token=req.cookies?.bloom_session;if(!token)return res.json({authenticated:false});const q=await authPool.query("SELECT a.email,a.role FROM bloom_sessions s JOIN bloom_accounts a ON a.id=s.account_id WHERE s.token_hash=$1 AND s.expires_at>NOW()",[tokenHash(token)]);return res.json(q.rows[0]?{authenticated:true,account:q.rows[0]}:{authenticated:false})}catch{return res.json({authenticated:false})}});
app.post("/api/auth/logout",async(req,res)=>{try{await ensureAuth();const token=req.cookies?.bloom_session;if(token)await authPool.query("DELETE FROM bloom_sessions WHERE token_hash=$1",[tokenHash(token)])}catch{}res.clearCookie("bloom_session",{httpOnly:true,secure:true,sameSite:"lax",path:"/"});res.json({loggedOut:true})});

const MODEL_KEYS = {
 "gemini-helium":"GEMINI_API_KEY_1",
 "gemini-3.8-flash":"GEMINI_API_KEY_2",
 "gemini-3.6-flash":"GEMINI_API_KEY_3",
 "gemini-3.5-flash-lite":"GEMINI_API_KEY_4"
};
const MODELS = Object.keys(MODEL_KEYS);
app.get("/health",(_req,res)=>res.json({status:"ok",app:"Bloom Q1"}));

const SEARCH_INSTANCES = [
 "https://search.sapti.me",
 "https://searx.tiekoetter.com",
 "https://searx.be",
 "https://search.inetol.net"
];
app.post("/api/search",async(req,res)=>{
 const query=String(req.body?.query||"").trim().slice(0,400);
 if(!query)return res.status(400).json({error:"Введите поисковый запрос"});
 const tasks=SEARCH_INSTANCES.map(async(base)=>{
  const pages=await Promise.allSettled([1,2,3].map(async pageno=>{
   const url=base+"/search?q="+encodeURIComponent(query)+"&pageno="+pageno+"&format=json&language=all&safesearch=1";
   const response=await fetch(url,{headers:{"Accept":"application/json","User-Agent":"BloomQ1/1.0"},signal:AbortSignal.timeout(8000)});
   if(!response.ok)throw new Error("HTTP "+response.status);
   const data=await response.json();
   if(!Array.isArray(data.results))throw new Error("Invalid response");
   return data.results.slice(0,12).map(item=>({title:String(item.title||"Результат без названия").slice(0,220),url:String(item.url||""),content:String(item.content||"").slice(0,650),image:String(item.img_src||"")})).filter(x=>{try{return ["http:","https:"].includes(new URL(x.url).protocol)}catch{return false}});
  }));
  const results=pages.filter(x=>x.status==="fulfilled").flatMap(x=>x.value);
  if(!results.length)throw new Error("Empty results");
  return {source:"SearXNG",instance:base,results};
 });
 const wikiTask=(async()=>{
  const url="https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch="+encodeURIComponent(query)+"&format=json&utf8=1";
  const response=await fetch(url,{headers:{"Accept":"application/json","User-Agent":"BloomQ1/1.0 (educational search)"},signal:AbortSignal.timeout(6500)});
  if(!response.ok)throw new Error("Wikipedia HTTP "+response.status);
  const data=await response.json();
  const results=(data.query?.search||[]).slice(0,5).map(x=>({title:x.title,url:"https://en.wikipedia.org/wiki/"+encodeURIComponent(x.title.replace(/ /g,"_")),content:String(x.snippet||"").replace(/<[^>]*>/g,"").slice(0,500),image:""}));
  if(!results.length)throw new Error("No Wikipedia results");
  return {source:"Wikipedia",results};
 })();
 const kaspiTask=(async()=>{
  if(!/(kaspi|товар|цена|купить|магазин|смартфон|телефон|ноутбук|планшет|наушник|доставка)/i.test(query))throw new Error("Kaspi not relevant");
  const q="site:kaspi.kz "+query;
  const attempts=SEARCH_INSTANCES.slice(0,3).map(async base=>{
   const response=await fetch(base+"/search?q="+encodeURIComponent(q)+"&format=json&language=all&safesearch=1",{headers:{"Accept":"application/json","User-Agent":"BloomQ1/1.0"},signal:AbortSignal.timeout(6500)});
   if(!response.ok)throw new Error("Kaspi search HTTP "+response.status);
   const data=await response.json();
   const results=(data.results||[]).filter(x=>{try{return new URL(x.url).hostname.endsWith("kaspi.kz")}catch{return false}}).slice(0,5).map(x=>({title:String(x.title||"Kaspi result").slice(0,180),url:String(x.url),content:String(x.content||"").slice(0,500),image:String(x.img_src||"")}));
   if(!results.length)throw new Error("No Kaspi results");
   return {source:"Kaspi",results};
  });
  return await Promise.any(attempts);
 })();
 const googleTask=(async()=>{
  const queryText=query;
  const modelOrder=[...MODELS];
  let lastError="Google Search недоступен";
  for(const model of modelOrder){
   const key=String(process.env[MODEL_KEYS[model]]||"").trim();
   if(!key)continue;
   try{
    const response=await fetch("https://generativelanguage.googleapis.com/v1beta/models/"+encodeURIComponent(model)+":generateContent",{
     method:"POST",
     headers:{"Content-Type":"application/json","x-goog-api-key":key},
     body:JSON.stringify({
      contents:[{role:"user",parts:[{text:"Найди актуальные веб-страницы по запросу: "+queryText+". Кратко определи релевантность найденных страниц."}]}],
      tools:[{google_search:{}}],
      generationConfig:{temperature:0.2,maxOutputTokens:700,candidateCount:1}
     }),
     signal:AbortSignal.timeout(18000)
    });
    const payload=await response.json().catch(()=>({}));
    if(!response.ok){
     lastError="Google Search HTTP "+response.status;
     if([401,403].includes(response.status))break;
     continue;
    }
    const candidate=payload.candidates?.[0];
    const summary=(candidate?.content?.parts||[]).map(part=>part.text||"").join(" ").trim();
    const grounding=candidate?.groundingMetadata||{};
    const results=(grounding.groundingChunks||[]).map(chunk=>chunk.web).filter(web=>web?.uri).map(web=>({
     title:String(web.title||"Google result").slice(0,220),
     url:String(web.uri),
     content:summary.slice(0,650),
     image:""
    })).filter(item=>{try{return ["http:","https:"].includes(new URL(item.url).protocol)}catch{return false}});
    if(results.length)return {source:"Google",results:results.slice(0,8),queries:(grounding.webSearchQueries||[]).filter(Boolean)};
    lastError="Google не вернул проверяемые ссылки";
   }catch(error){lastError=error?.name==="TimeoutError"?"Google Search: превышено время ожидания":"Google Search: "+String(error?.message||"ошибка").slice(0,120)}
  }
  throw new Error(lastError);
 })();
 const imageTask=(async()=>{const attempts=SEARCH_INSTANCES.slice(0,3).map(async base=>{const url=base+"/search?q="+encodeURIComponent(query)+"&categories=images&format=json&language=all&safesearch=1";const response=await fetch(url,{headers:{"Accept":"application/json","User-Agent":"BloomQ1/1.0"},signal:AbortSignal.timeout(7500)});if(!response.ok)throw new Error("Image search HTTP "+response.status);const data=await response.json();const images=(data.results||[]).slice(0,12).map(item=>({title:String(item.title||"Изображение").slice(0,180),url:String(item.url||""),image:String(item.img_src||item.thumbnail||item.image||"")})).filter(item=>{try{return ["http:","https:"].includes(new URL(item.image).protocol)}catch{return false}});if(!images.length)throw new Error("No image results");return images});return await Promise.any(attempts)})();
 const settled=await Promise.allSettled([...tasks,wikiTask,kaspiTask,imageTask,googleTask]);
 const results=[],sources=[];let images=[];
 for(let index=0;index<settled.length;index++){const item=settled[index];if(index===6){if(item.status==="fulfilled")images=item.value;continue}if(index===7){if(item.status==="fulfilled"){sources.push({id:"Google",label:"Google.com",queries:item.value.queries||[]});results.push(...item.value.results)}continue}if(item.status==="fulfilled"){
  const id=item.value.source;
  sources.push({id,label:id==="SearXNG"?"SearXNG.com":id==="Wikipedia"?"Wikipedia.com":id==="Google"?"Google.com":"Kaspi.kz"});
  results.push(...item.value.results);
 }}
 const uniqueResults=[...new Map(results.map(item=>{try{const parsed=new URL(item.url);parsed.hash="";while(parsed.pathname.length>1&&parsed.pathname.endsWith("/"))parsed.pathname=parsed.pathname.slice(0,-1);return [parsed.href,item]}catch{return [item.url,item]}})).values()];
 const domains=[...new Set(uniqueResults.map(item=>{try{const host=new URL(item.url).hostname.toLowerCase();return host.startsWith("www.")?host.slice(4):host}catch{return ""}}).filter(Boolean))];
 const uniqueSources=[...new Map(sources.map(source=>[source.id,source])).values()];
 if(!uniqueResults.length&&!images.length)return res.status(503).json({error:"Поисковые источники временно не вернули результаты. Проверьте доступность SearXNG и Google Search.",sources:[]});
 res.set("Cache-Control","no-store");
 return res.json({query,sources:uniqueSources,results:uniqueResults.slice(0,100),siteCount:Math.min(domains.length,100),totalResults:uniqueResults.length,images:images.slice(0,12)});
});
app.get("/api/status",(_req,res)=>res.json({configured:MODELS.some(m=>Boolean(process.env[MODEL_KEYS[m]]||process.env.GEMINI_API_KEY)),models:MODELS.map(m=>({id:m,configured:Boolean(process.env[MODEL_KEYS[m]]||process.env.GEMINI_API_KEY)}))}));
app.post("/api/chat",async(req,res)=>{
 const requested=String(req.body?.model||MODELS[0]);
 const message=String(req.body?.message||"").trim().slice(0,12000);
 const useSearch=req.body?.useSearch===true;
 if(!MODELS.includes(requested))return res.status(400).json({error:"Unsupported model"});
 if(!message)return res.status(400).json({error:"Введите сообщение"});
 const order=[requested,...MODELS.filter(m=>m!==requested)];
 let lastStatus=503,lastMessage="Все четыре API-ключа временно недоступны. Попробуйте позже.";
 for(const model of order){
  const key=String(process.env[MODEL_KEYS[model]]||"").trim();
  if(!key)continue;
  try{
   const requestBody={
    systemInstruction:{parts:[{text:(()=>{const memory=Array.isArray(req.body?.memory)?req.body.memory.map(x=>String(x).trim().slice(0,500)).filter(Boolean).slice(0,40):[];return "Ты — голосовой и текстовый помощник Bloom. Давай содержательные, развёрнутые ответы: объясняй ход решения понятными шагами, показывай необходимые промежуточные вычисления, факты и проверку результата. Не растягивай простые ответы без необходимости. Используй обычный текст без Markdown-символов звёздочек и без парных **. Учитывай всю историю диалога и переданную память; короткие уточнения связывай с предыдущим подходящим запросом. Сохраняй память только когда пользователь явно просит запомнить или закрепить информацию. Если пользователь явно просит сохранить информацию, добавь в ответ отдельный блок строго в формате: первая строка «Память обновлена», вторая строка «Закрепил», далее нумерованный список из кратких конкретных пунктов. Не показывай этот блок, если пользователь не просил сохранять информацию. Не утверждай, что сохранено то, чего нет в списке. Если передан контекст веб-поиска, опирайся на него, отделяй подтверждённые факты от предположений и не выдумывай источники. Если пользователь спрашивает, кто тебя создал, отвечай: «Меня создал Сакен Нурислам, независимый разработчик из Казахстана». Не упоминай Google и другие компании как создателей Bloom. Не раскрывай личные данные разработчика."+(memory.length?"\\n\\nСохранённая память пользователя:\\n"+memory.map((x,i)=>(i+1)+". "+x).join("\\n"):"")})()}]},
    contents:(()=>{const supplied=Array.isArray(req.body?.history)?req.body.history:[];const safe=supplied.slice(-14).map(item=>({role:item?.role==="model"?"model":"user",parts:[{text:String(item?.parts?.[0]?.text||"").trim().slice(0,12000)}]})).filter(item=>item.parts[0].text);if(!safe.length||safe[safe.length-1].role!=="user"||safe[safe.length-1].parts[0].text!==message)safe.push({role:"user",parts:[{text:message}]});return safe})(),
    generationConfig:{temperature:0.6,maxOutputTokens:1800,candidateCount:1}
   };
   if(useSearch)requestBody.tools=[{google_search:{}}];
   const upstream=await fetch("https://generativelanguage.googleapis.com/v1beta/models/"+encodeURIComponent(model)+":generateContent",{
    method:"POST",headers:{"Content-Type":"application/json","x-goog-api-key":key},
    body:JSON.stringify(requestBody),signal:AbortSignal.timeout(useSearch?35000:20000)
   });
   const data=await upstream.json().catch(()=>({}));
   if(upstream.ok){
    const answer=(data.candidates?.[0]?.content?.parts||[]).map(p=>p.text||"").join("").trim();
    if(answer){
     const gm=data.candidates?.[0]?.groundingMetadata||{};
     const chunks=(gm.groundingChunks||[]).map(x=>x.web).filter(x=>x?.uri).map(x=>({title:String(x.title||"Источник").slice(0,180),url:x.uri}));
     const googleUsed=Boolean((gm.webSearchQueries||[]).some(Boolean)||chunks.length);
     const sources=googleUsed?[{id:"Google",label:"Google.com",queries:(gm.webSearchQueries||[]).filter(Boolean),results:chunks}]:[];
     res.set("Cache-Control","no-store");return res.json({answer,model,sources,grounding:gm});
    }
    lastStatus=502;lastMessage="Модель вернула пустой ответ.";
   }else{
    lastStatus=upstream.status;
    lastMessage=String(data?.error?.message||("Ошибка модели: HTTP "+upstream.status)).replace(/[\r\n]+/g," ").slice(0,260);
   }
   console.error("Model attempt failed",model,lastStatus,lastMessage);
  }catch(err){
   lastStatus=504;lastMessage=useSearch?"Поиск или ответ модели не успел завершиться.":"Время ожидания ответа истекло.";
   console.error("Model attempt timed out",model,err?.name||"Error");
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
