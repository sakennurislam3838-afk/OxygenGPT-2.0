const $=id=>document.getElementById(id);
const messages=$("messages");
const conversation=$("conversation");
function scrollChatToBottom(){conversation.scrollTop=conversation.scrollHeight;}
let busy=false,recognition=null,sessions=[],activeId=null,voiceMode=false,voiceTranscript="";
let useOpenAI=localStorage.getItem("bloom-model")==="gpt-6-luna";
const OPENAI_MARK="https://upload.wikimedia.org/wikipedia/commons/6/66/OpenAI_logo_2025_%28symbol%29.svg";
function syncModelBrand(){
 const mark=document.querySelector(".composer-chatgpt>img");
 if(mark)mark.src=OPENAI_MARK;
}
const quotes=["«Большие идеи начинаются с одного вопроса.»","«Любопытство открывает новые возможности.»","«Каждый путь начинается с первого шага.»"];
let quoteIndex=0,quoteTimer=null;
let selectedVoice=localStorage.getItem("bloom-voice")||"Kore";
function animateQuote(){
 const el=$("quote"),author=$("quoteAuthor"),isFirst=quoteIndex===0,value=quotes[quoteIndex%quotes.length];quoteIndex++;el.classList.toggle("ios-style",isFirst);el.classList.toggle("windows-style",!isFirst);author.textContent="";el.textContent="";
 let n=0;quoteTimer=setInterval(()=>{el.textContent=value.slice(0,++n);if(n>=value.length){clearInterval(quoteTimer);setTimeout(()=>{let k=value.length;quoteTimer=setInterval(()=>{el.textContent=value.slice(0,--k);if(k<=0){clearInterval(quoteTimer);setTimeout(animateQuote,450)}},26)},2300)}},45);
}

function syncWelcome(){document.body.classList.toggle("has-started",messages.querySelector(".message.user")!==null)}
function addQuotaIndicator(node,usage){
 if(!node||!usage||!Number.isFinite(Number(usage.percent)))return;
 const percent=Math.max(0,Math.min(100,Number(usage.percent)));
 let label="ⓘ Использовано "+percent+"% дневной квоты";
 if(percent>=100&&usage.resetAt){
  try{const zone=Intl.DateTimeFormat().resolvedOptions().timeZone||"UTC";const time=new Intl.DateTimeFormat("ru-RU",{timeZone:zone,hour:"2-digit",minute:"2-digit"}).format(new Date(usage.resetAt));label="ⓘ Лимит достигнут · сброс "+time}catch{label="ⓘ Лимит достигнут"}
 }
 node.dataset.quotaIndicator=label;node.classList.add("has-quota-indicator");
}
function add(role,text){const node=document.createElement("article");node.className="message "+role;node.textContent=text;messages.append(node);scrollChatToBottom();syncWelcome();if(role==="user"){$("greeting").hidden=true;$("quote").hidden=true;$("quoteAuthor").hidden=true}return node}
let activeAudio=null;
function pcmToWav(base64){
 const raw=atob(base64),pcm=new Uint8Array(raw.length);
 for(let i=0;i<raw.length;i++)pcm[i]=raw.charCodeAt(i);
 const rate=24000,buffer=new ArrayBuffer(44+pcm.length),view=new DataView(buffer);
 const write=(offset,value)=>{for(let i=0;i<value.length;i++)view.setUint8(offset+i,value.charCodeAt(i))};
 write(0,"RIFF");view.setUint32(4,36+pcm.length,true);write(8,"WAVE");write(12,"fmt ");view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,rate,true);view.setUint32(28,rate*2,true);view.setUint16(32,2,true);view.setUint16(34,16,true);write(36,"data");view.setUint32(40,pcm.length,true);new Uint8Array(buffer,44).set(pcm);
 return new Blob([buffer],{type:"audio/wav"});
}
async function playGeminiVoice(text){
 const caption=$("voiceCaption");
 if(activeAudio){activeAudio.pause();URL.revokeObjectURL(activeAudio.src);activeAudio=null}
 caption.textContent="Готовлю голос…";
 try{
  const response=await fetch("/api/tts",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({text,voice:selectedVoice}),cache:"no-store"});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(data.error||("Ошибка озвучивания: "+response.status));
  if(!data.audio)throw new Error("Сервис не вернул аудио");
  const url=URL.createObjectURL(pcmToWav(data.audio));
  const audio=new Audio(url);activeAudio=audio;
  audio.onplay=()=>{$("voiceCloud").classList.add("voice-speaking");caption.textContent="Отвечаю"};
  audio.onended=()=>{URL.revokeObjectURL(url);if(activeAudio===audio)activeAudio=null;$("voiceCloud").classList.remove("voice-speaking");if(voiceMode)caption.textContent="Слушаю"};
  audio.onerror=()=>{URL.revokeObjectURL(url);if(activeAudio===audio)activeAudio=null;$("voiceCloud").classList.remove("voice-speaking");caption.textContent="Не удалось воспроизвести голос"};
  await audio.play();
 }catch(err){$("voiceCloud").classList.remove("voice-speaking");caption.textContent=(err.message||"Ошибка голоса").slice(0,120)}
}
function speakReply(text){if(voiceMode)playGeminiVoice(text)}
async function previewVoice(){const wasMode=voiceMode;voiceMode=true;await playGeminiVoice("Привет! Это пример выбранного голоса.");voiceMode=wasMode}

function shouldSearch(text){
 const q=String(text||"").trim().toLowerCase();
 if(!q)return false;
 const explicit=/(^|[^\p{L}\p{N}_])(найди|поищи|найти|проверь в интернете|покажи сайт\p{L}*|покажи фото|проверь в сети|узнай в сети|посмотри в интернете|источники|ссылки|официальный сайт|официальная документация|открой сайт)(?=$|[^\p{L}\p{N}_])/iu.test(q);
 if(explicit)return true;
 if(/(покажи|покажите|скинь|кинь|пришли)[^.?!]{0,40}(картинк|фото|изображени)/i.test(q))return true;
 const current=/(сегодня|сейчас|на данный момент|последн\p{L}*|актуальн\p{L}*|свеж\p{L}*|в этом году|в 202[6-9]|202[6-9]|новост\p{L}*|курс валют|погода|расписани\p{L}*|результат\p{L}* матча|счёт матча|обновлени\p{L}*|релиз\p{L}*)/iu.test(q);
 if(current)return true;
 const shoppingOrChoice=/(цен\p{L}*|сколько стоит|стоимость|купить|где заказать|наличи\p{L}*|доставк\p{L}*|сравни|сравнение|лучши\p{L}*|топ\s*\d*|рейтинг|отзывы|обзор\p{L}*|рекоменд\p{L}*)/iu.test(q)
  &&/(телефон|смартфон|планшет|ноутбук|компьютер|видеокарт\p{L}*|процессор|наушник\p{L}*|машин\p{L}*|автомобил\p{L}*|товар\p{L}*|магазин\p{L}*|сервис\p{L}*|приложени\p{L}*|модель\p{L}*|бренд\p{L}*|игр\p{L}*|телевизор\p{L}*|камера\p{L}*|косметик\p{L}*|средств\p{L}*|отел\p{L}*|ресторан\p{L}*|мест\p{L}*)/iu.test(q);
 if(shoppingOrChoice)return true;
 const task=/(рецепт\p{L}*|подбери|посоветуй|где находится|как добраться|адрес\p{L}*|контакт\p{L}*|телефон организации|событи\p{L}*|мероприят\p{L}*|афиша|билет\p{L}*|ваканси\p{L}*|закон\p{L}*|правил\p{L}*|тариф\p{L}*|документаци\p{L}*)/iu.test(q);
 return task;
}
const thinkingArt=label=>'<span class="bloom-mark gpt6-mark" aria-hidden="true"><img src="'+OPENAI_MARK+'" alt=""></span><span>'+label+'</span>';
function addSearchActivity(){
 const node=document.createElement("div");node.className="search-activity";
 const globe=document.createElement("span");globe.className="source-globe-art";globe.setAttribute("aria-hidden","true");
 const label=document.createElement("span");label.className="search-label";label.textContent="Поиск в интернете…";
 const list=document.createElement("div");list.className="site-list";node.append(globe,label,list);messages.append(node);scrollChatToBottom();
 const seen=new Set(),domainOf=item=>{if(item.domain)return item.domain;try{return new URL(item.url).hostname.toLowerCase().replace(/^www\\./,"")}catch{return ""}};
 return {
  source(item){const domain=domainOf(item);if(!domain||seen.has(domain))return;seen.add(domain);const row=document.createElement("div");row.className="site-row";const icon=document.createElement("img");icon.className="site-favicon";icon.src="https://www.google.com/s2/favicons?domain="+encodeURIComponent(domain)+"&sz=64";icon.alt="";icon.width=20;icon.height=20;icon.referrerPolicy="no-referrer";icon.onerror=()=>{icon.remove();row.prepend(globe.cloneNode())};const text=document.createElement("span");text.textContent=domain;row.append(icon,text);list.append(row);label.textContent="Найдено сайтов: "+seen.size;scrollChatToBottom()},
  stage(value){if(value==="thinking"){label.textContent=seen.size?"Найдено сайтов: "+seen.size+" · анализирую":"Ищу и анализирую…"}},
  complete(){node.classList.add("search-done");if(!seen.size)label.textContent="Источники не получены"},
  fail(){label.textContent="Поиск не удался";node.classList.add("search-done")}
 };
}

function renderSearchImages(images){
 if(!Array.isArray(images)||!images.length)return;
 const wrap=document.createElement("section");wrap.className="search-images";const heading=document.createElement("div");heading.className="search-results-title";heading.textContent="Найденные изображения";wrap.append(heading);const grid=document.createElement("div");grid.className="search-image-grid";
 for(const item of images.slice(0,12)){if(!item.image)continue;const link=document.createElement("a");link.className="search-image-card";link.href=item.url||item.image;link.target="_blank";link.rel="noopener noreferrer";const img=document.createElement("img");img.src=item.image;img.alt=item.title||"Найденное изображение";img.loading="lazy";img.referrerPolicy="no-referrer";img.onerror=()=>link.remove();link.append(img);const label=document.createElement("span");label.textContent=item.title||"Открыть изображение";link.append(label);grid.append(link)}if(!grid.children.length)return;wrap.append(grid);messages.append(wrap);scrollChatToBottom();
}
function renderSearchResults(data){
 const wrap=document.createElement("section");wrap.className="search-results";
 const heading=document.createElement("div");heading.className="search-results-title";heading.textContent="Найдено в интернете";wrap.append(heading);
 const source=document.createElement("div");source.className="search-provider";source.textContent="Источники: "+(data.sources||[]).map(x=>x.label).join(" · ");wrap.append(source);
 data.results.forEach(item=>{
  const card=document.createElement("a");card.className="search-result";card.href=item.url;card.target="_blank";card.rel="noopener noreferrer";
  if(item.image){const img=document.createElement("img");img.src=item.image;img.alt="";img.loading="lazy";img.referrerPolicy="no-referrer";card.append(img)}
  const body=document.createElement("span");body.className="search-result-body";
  const title=document.createElement("strong");title.textContent=item.title;body.append(title);
  const snippet=document.createElement("span");snippet.textContent=item.content;body.append(snippet);
  const domain=document.createElement("small");try{domain.textContent=new URL(item.url).hostname}catch{domain.textContent=item.url}body.append(domain);
  card.append(body);wrap.append(card);
 });
 messages.append(wrap);scrollChatToBottom();
}
function renderMemoryNotice(node,text){
 const lines=String(text||"").split("\n").map(x=>x.trim()).filter(Boolean);
 const heading=lines.findIndex(x=>/^память обновлена[.!]?$/i.test(x));
 const pinned=lines.findIndex((x,i)=>i>heading&&/^закрепил[.!:]?$/i.test(x));
 if(heading<0||pinned<0)return false;
 const items=lines.slice(pinned+1).map(x=>x.replace(/^\d+[.)]\s*/,"").trim()).filter(Boolean).slice(0,8);
 if(!items.length)return false;
 node.classList.add("memory-notice");
 node.replaceChildren();
 const head=document.createElement("div");head.className="memory-notice-head";
 const book=document.createElement("span");book.className="memory-book";book.setAttribute("aria-hidden","true");
 book.innerHTML='<svg viewBox="0 0 24 24"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21V5.5Z"/><path d="M4 5.5V21M8 7h8M8 11h7"/></svg>';
 const title=document.createElement("strong");title.textContent="Память обновлена";
 head.append(book,title);node.append(head);
 const caption=document.createElement("div");caption.className="memory-notice-caption";caption.textContent="Закрепил";node.append(caption);
 const list=document.createElement("ol");items.forEach(value=>{const li=document.createElement("li");li.textContent=value;list.append(li)});node.append(list);
 try{const saved=JSON.parse(localStorage.getItem("bloom-memory-notices")||"[]");saved.unshift({items,createdAt:Date.now()});localStorage.setItem("bloom-memory-notices",JSON.stringify(saved.slice(0,30)))}catch{}
 return true;
}
function readStore(){try{const data=JSON.parse(localStorage.getItem("bloom-chats-v2")||"[]");sessions=Array.isArray(data)?data:[]}catch{sessions=[]}}
function save(){try{const items=[...messages.children].map(n=>({role:n.classList.contains("user")?"user":"assistant",text:n.textContent}));if(!items.length)return;if(!activeId)activeId=String(Date.now())+"-"+Math.random().toString(36).slice(2,7);let s=sessions.find(x=>x.id===activeId);if(!s){s={id:activeId,title:"Новый чат",items:[]};sessions.unshift(s)}s.items=items;s.title=items.find(x=>x.role==="user")?.text.slice(0,55)||"Новый чат";sessions=sessions.filter(x=>x.id!==activeId).slice(0,29);sessions.unshift(s);localStorage.setItem("bloom-chats-v2",JSON.stringify(sessions));renderHistory()}catch(err){console.warn("Не удалось сохранить историю",err)}}
function renderHistory(){const box=$("historyItems");box.replaceChildren();if(!sessions.length){box.textContent="Здесь появятся недавние чаты.";return}sessions.forEach(s=>{const b=document.createElement("button");b.type="button";b.className="history-item";b.textContent=s.title;b.onclick=()=>{activeId=s.id;messages.replaceChildren();(s.items||[]).forEach(m=>add(m.role,m.text));closeHistory()};box.append(b)})}
readStore();renderHistory();syncModelBrand();
try{
 const timezone=Intl.DateTimeFormat().resolvedOptions().timeZone||"UTC";
 fetch("/api/account/timezone",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({timezone}),cache:"no-store"}).catch(()=>{});
}catch{}
activeId=null;
messages.replaceChildren();
syncWelcome();
$("historyToggle").onclick=()=>{$("historyPanel").classList.add("open");$("scrim").hidden=false};
$("closeHistory").onclick=closeHistory;$("scrim").onclick=closeHistory;
function closeHistory(){$("historyPanel").classList.remove("open");$("scrim").hidden=true}
$("logoutBtn").addEventListener("click",async()=>{const button=$("logoutBtn");button.disabled=true;button.textContent="Выходим…";try{const response=await fetch("/api/auth/logout",{method:"POST",credentials:"same-origin",cache:"no-store"});if(!response.ok)throw new Error("Не удалось выйти. Попробуй ещё раз.");location.reload()}catch(error){button.disabled=false;button.textContent="Выйти из аккаунта";alert(error.message||"Ошибка выхода")}});

/* Secure Telegram linking from an authenticated Bloom account. */
(()=>{
 const button=$("telegramLinkBtn"),panel=$("telegramLinkPanel"),copy=$("telegramCopyBtn"),command=$("telegramLinkCommand"),status=$("telegramLinkStatus"),description=$("telegramLinkText");
 if(!button||!panel||!copy||!command||!status||!description)return;
 let poll=null,currentCommand="";
 function stopPoll(){if(poll){clearInterval(poll);poll=null}}
 async function checkStatus(){
  const response=await fetch("/api/telegram/link/status",{credentials:"same-origin",cache:"no-store"});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(data.error||"Не удалось проверить подключение.");
  if(data.linked){
   stopPoll();currentCommand="";command.textContent="";copy.hidden=true;
   description.textContent="Telegram подключён к твоему аккаунту Bloom.";
   status.textContent="Подключение подтверждено.";
   button.textContent="Telegram подключён";button.disabled=true;
   return true;
  }
  return false;
 }
 button.addEventListener("click",async()=>{
  panel.hidden=false;button.disabled=true;button.textContent="Создаём код…";
  status.textContent="Код действует 10 минут.";
  try{
   const response=await fetch("/api/telegram/link/start",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:"{}",cache:"no-store"});
   const data=await response.json().catch(()=>({}));
   if(!response.ok)throw new Error(data.error||"Не удалось создать код.");
   if(data.linked){await checkStatus();return}
   currentCommand=data.command;
   description.textContent="Открой чат с Bloom в Telegram и отправь эту команду:";
   command.textContent=currentCommand;copy.hidden=false;
   status.textContent="После отправки команды вернись сюда — подключение подтвердится автоматически.";
   button.textContent="Создать новый код";button.disabled=false;
   stopPoll();
   poll=setInterval(async()=>{try{if(await checkStatus())stopPoll()}catch(err){status.textContent=err.message}},3000);
  }catch(error){
   status.textContent=error.message||"Ошибка подключения.";
   button.textContent="Повторить";button.disabled=false;
  }
 });
 copy.addEventListener("click",async()=>{
  if(!currentCommand)return;
  try{await navigator.clipboard.writeText(currentCommand);status.textContent="Команда скопирована. Отправь её боту в Telegram."}
  catch{status.textContent="Выдели команду выше и скопируй её вручную."}
 });
})();
$("newChat").onclick=()=>{save();activeId=null;messages.replaceChildren();scrollChatToBottom();syncWelcome();$("greeting").hidden=false;$("quote").hidden=false;$("quoteAuthor").hidden=false;closeHistory();$("prompt").focus()};
$("plusBtn").onclick=()=>{$("attachMenu").hidden=!$("attachMenu").hidden};
document.querySelectorAll("[data-file]").forEach(b=>b.onclick=()=>{$("attachMenu").hidden=true;const map={camera:"cameraInput",gallery:"galleryInput",files:"filesInput"};$(map[b.dataset.file]).click()});
["cameraInput","galleryInput","filesInput"].forEach(id=>$(id).onchange=()=>{const f=$(id).files[0];if(f){add("user","Выбран файл: "+f.name+" (передача файла модели пока не подключена).");save()}});
async function readBloomEventStream(response,onEvent){
 if(!response.ok)throw new Error("Ошибка сервера ("+response.status+").");if(!response.body)throw new Error("Потоковая передача не поддерживается браузером.");
 const reader=response.body.getReader(),decoder=new TextDecoder();let buffer="",finalEvent=null;
 const consume=block=>{for(const line of block.split(/\r?\n/)){if(!line.startsWith("data:"))continue;const raw=line.slice(5).trim();if(!raw)continue;let event;try{event=JSON.parse(raw)}catch{continue}onEvent(event);if(event.type==="done")finalEvent=event;if(event.type==="error")throw new Error(event.error||"Ошибка потока")}};
 while(true){const {value,done}=await reader.read();if(done)break;buffer+=decoder.decode(value,{stream:true});const blocks=buffer.split(/\r?\n\r?\n/);buffer=blocks.pop()||"";for(const block of blocks)consume(block)}
 buffer+=decoder.decode();if(buffer.trim())consume(buffer);if(!finalEvent)throw new Error("Поток завершился без готового ответа.");return finalEvent;
}
$("form").addEventListener("submit",async e=>{
 e.preventDefault();if(busy){queueDraft();return}const prompt=$("prompt"),message=prompt.value.trim();if(!message)return;
 const command=message.toLowerCase();
 if(command==="/gpt-6"){prompt.value="";add("user",message);const status=add("assistant","LUNA проверяет подключение…");status.classList.add("luna-wakeup-status");if(window.BloomLuna)window.BloomLuna.waking();try{const response=await fetch("/api/openai-test",{method:"GET",cache:"no-store"});const result=await response.json().catch(()=>({}));if(!response.ok||!result.ok)throw new Error(result.error||("Проверка не пройдена (HTTP "+response.status+")."));useOpenAI=true;localStorage.setItem("bloom-model","gpt-6-luna");syncModelBrand();status.textContent="LUNA проснулась. GPT-6 подключена и готова отвечать. Чтобы вернуться к Gemini, отправь /gemini.";status.classList.add("luna-wakeup-success");window.BloomLuna?.summon(status);if(window.BloomLuna)window.BloomLuna.awake();}catch(error){useOpenAI=false;localStorage.setItem("bloom-model","gemini");syncModelBrand();const timedOut=error?.name==="AbortError"||/timeout|timed out|fetch failed|networkerror|failed to fetch/i.test(String(error?.message||""));status.textContent=timedOut?"Error 504 — Сервер спит. LUNA недоступна, переключение на GPT-6 не выполнено.":("LUNA недоступна · "+String(error.message||"ошибка подключения").slice(0,180));status.classList.add("luna-wakeup-error");window.BloomLuna?.summon(status);if(window.BloomLuna)window.BloomLuna.sleepError(timedOut?"Error 504 · Сервер спит":"Ошибка подключения");}save();return;}if(command==="/gemini"){prompt.value="";useOpenAI=false;localStorage.setItem("bloom-model","gemini");syncModelBrand();if(window.BloomLuna)window.BloomLuna.sleep();add("user",message);add("assistant","Режим Gemini включён. Чтобы снова вызвать LUNA, отправь /gpt-6.");save();return;}
 prompt.value="";add("user",message);save();busy=true;const send=$("sendBtn"),searchRequested=shouldSearch(message);window.BloomLuna?.busy(searchRequested);
 const waiting=add("assistant",searchRequested?"":"Bloom думает…");if(!searchRequested){waiting.classList.add("thinking","bloom-thinking");waiting.innerHTML=thinkingArt("Bloom думает…")}
 let thinkingNode=null,panel=null;save();
 try{
  const payload={message,forceOpenAI:useOpenAI,history:[...messages.querySelectorAll(".message.user,.message.assistant:not(.thinking):not(.bloom-thinking)")].slice(-14).map(node=>({role:node.classList.contains("user")?"user":"model",text:node.textContent})).filter(item=>item.text.trim()).map(item=>({role:item.role,parts:[{text:item.text.slice(0,12000)}]})),memory:JSON.parse(localStorage.getItem("bloom-memory-notices")||"[]").flatMap(x=>x.items||[]).slice(0,40),useSearch:searchRequested,stream:true};let d;
  if(searchRequested){
   panel=addSearchActivity();waiting.remove();
   if(needsPlace(message)){const place=await userCity();if(place)payload.location=place}
  }
  const r=await fetch("/api/chat",{method:"POST",headers:{"Content-Type":"application/json","Accept":"text/event-stream"},body:JSON.stringify(payload),cache:"no-store"});
  let streamNode=null;
  d=await readBloomEventStream(r,event=>{
   if(event.type==="source"&&panel)panel.source(event.source);
   if(event.type==="stage"&&event.stage==="thinking"){
    if(panel)panel.stage("thinking");
    if(!searchRequested&&!streamNode){waiting.remove();streamNode=add("assistant","");streamNode.classList.add("streaming-answer")}
    if(searchRequested&&!thinkingNode){thinkingNode=add("assistant","");thinkingNode.classList.add("thinking");thinkingNode.innerHTML=thinkingArt("Обдумывание…")}
   }
   if(event.type==="delta"&&!searchRequested){if(!streamNode){waiting.remove();streamNode=add("assistant","")}streamNode.textContent+=event.text;scrollChatToBottom()}
  });
  if(panel){panel.complete();const results=(d.sources||[]).map(x=>({title:x.title,url:x.url,content:"",image:""}));if(results.length)renderSearchResults({sources:[{label:"Источники"}],results,images:d.images||[]});if(d.images&&d.images.length)renderSearchImages(d.images)}
  let answerNode=null;
  if(streamNode){answerNode=streamNode;answerNode.textContent=d.answer;answerNode.classList.remove("streaming-answer")}
  if(thinkingNode)thinkingNode.remove();else waiting.remove();
  if(d.answer){
   if(!answerNode){answerNode=add("assistant","");await typeAnswer(answerNode,d.answer)}
   if(d.provider==="openai")answerNode.dataset.provider="openai";
   renderMemoryNotice(answerNode,d.answer);
   addQuotaIndicator(answerNode,d.usage);
   if(voiceMode)speakReply(d.answer);
  }else add("assistant","Сервер получил запрос, но ответ пустой.");
 }catch(err){window.BloomLuna?.oops();if(panel)panel.fail(err.message||"поиск или ответ не завершён");if(thinkingNode)thinkingNode.remove();waiting.classList.remove("thinking","bloom-thinking");waiting.textContent="Не удалось получить ответ: "+(err.message||"проверь подключение и настройки API.")}
 finally{window.BloomLuna?.done();busy=false;save();prompt.focus();sendQueued()}
});
$("prompt").addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();$("form").requestSubmit()}});
$("micBtn").onclick=()=>{
 const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
 $("voiceScreen").hidden=false;voiceMode=true;voiceTranscript="";
 if(!SR){$("voiceCaption").textContent="Голосовой ввод недоступен в этом браузере";return}
 if(recognition){recognition.stop();recognition=null;return}
 recognition=new SR();recognition.lang="ru-RU";recognition.interimResults=true;recognition.continuous=false;
 $("voiceCaption").textContent="Слушаю";
 recognition.onresult=e=>{voiceTranscript="";for(let i=0;i<e.results.length;i++)voiceTranscript+=e.results[i][0].transcript;$("prompt").value=voiceTranscript};
 recognition.onerror=()=>{$("voiceCaption").textContent="Не удалось включить микрофон";recognition=null};
 recognition.onend=()=>{recognition=null;if(voiceMode&&voiceTranscript.trim()){$("voiceCaption").textContent="Обрабатываю";$("form").requestSubmit()}};
 try{recognition.start()}catch{$("voiceCaption").textContent="Не удалось включить микрофон";recognition=null}
};
function closeVoice(){voiceMode=false;if(recognition){recognition.stop();recognition=null}if(activeAudio){activeAudio.pause();URL.revokeObjectURL(activeAudio.src);activeAudio=null}$("voiceCloud").classList.remove("voice-speaking","voice-typing");$("voiceScreen").hidden=true}
$("voiceSelect").value=selectedVoice;$("voiceCloud").dataset.voice=selectedVoice;
$("voiceSelect").onchange=()=>{selectedVoice=$("voiceSelect").value;localStorage.setItem("bloom-voice",selectedVoice);$("voiceCloud").dataset.voice=selectedVoice;previewVoice()};
$("voicePreview").onclick=previewVoice;
$("voiceEnd").onclick=closeVoice;$("voiceClose").onclick=closeVoice;

// Recorded pencil-on-paper sound effect (CC0 / public domain).
let pencilAudio=null;
function getPencilAudio(){
 if(!pencilAudio){pencilAudio=new Audio("https://gfxsounds.com/wp-content/uploads/2021/03/Pencil-scribbling-on-paper-short-and-steady.mp3");pencilAudio.loop=true;pencilAudio.preload="auto";pencilAudio.volume=.16}
 return pencilAudio;
}
function playPencilScratch(){const audio=getPencilAudio();if(audio.paused)audio.play().catch(()=>{});}
function pausePencilScratch(){if(pencilAudio&&!pencilAudio.paused)pencilAudio.pause();}
function stopPencilScratch(){if(pencilAudio){pencilAudio.pause();try{pencilAudio.currentTime=0}catch{}}}

async function typeAnswer(node,text){
 node.classList.add("typing");
 const textTarget=window.BloomLuna?.writing(node)||node;
 const cloud=$("voiceCloud"),animateCloud=voiceMode&&cloud;
 if(animateCloud)cloud.classList.add("voice-typing");
 const speed=5;let i=0;
 await new Promise(resolve=>{const tick=()=>{const step=Math.random()<0.76?1:2;i=Math.min(text.length,i+step);if(i>0&&/[.!?;:]$/.test(text.slice(0,i)))pausePencilScratch();else playPencilScratch();textTarget.textContent=text.slice(0,i);scrollChatToBottom();if(i<text.length)setTimeout(tick,/[.!?;:]$/.test(text.slice(0,i))?65:/[,—]$/.test(text.slice(0,i))?35:speed);else{stopPencilScratch();resolve()}};tick()});
 node.classList.remove("typing");
 window.BloomLuna?.finishWriting(node);
 if(animateCloud)cloud.classList.remove("voice-typing");
}

/* Bloom account onboarding */
(()=>{
 const root=$("onboarding");if(!root)return;
 const note=$("oauthNote"),consent=$("termsConsent"),googleButton=$("googleSignin");
 let googleReady=false;
 async function authPost(path,data){const response=await fetch(path,{method:"POST",headers:{"Content-Type":"application/json"},credentials:"same-origin",body:JSON.stringify(data),cache:"no-store"});const result=await response.json().catch(()=>({}));if(!response.ok)throw new Error(result.error||"Ошибка входа");return result}
 function finishOnboarding(){root.hidden=true;document.body.classList.remove("onboarding-active")}
 window.handleBloomGoogleCredential=async response=>{
  if(!consent.checked){note.textContent="Сначала подтверди согласие с условиями и политикой конфиденциальности.";return}
  note.textContent="Проверяем аккаунт Google…";
  try{await authPost("/api/auth/google",{credential:response.credential});note.textContent="Вход выполнен.";finishOnboarding()}
  catch(err){note.textContent=err.message}
 };
 // Registration intro only: glyphs resolve into the welcome headline.
 function runRegistrationIntro(){
  const copy=root.querySelector(".registration-copy");
  const first=$("headlineLineOne"),second=$("headlineLineTwo");
  if(!copy||!first||!second)return;
  const phrases=["Каждая большая идея","начинается здесь."];
  const targets=[first,second];
  const glyphs="A7#ЖЖ(){}<>+=/\\*0БЯ%[]!?";
  let audioContext=null,audioUnlocked=false,started=false;
  function unlockAudio(){
   if(audioUnlocked)return;
   try{
    const AudioCtx=window.AudioContext||window.webkitAudioContext;
    if(!AudioCtx)return;
    audioContext=audioContext||new AudioCtx();
    if(audioContext.state==="suspended")audioContext.resume();
    audioUnlocked=true;
   }catch{}
  }
  function keyTick(){
   if(!audioUnlocked||!audioContext||audioContext.state!=="running")return;
   try{
    const now=audioContext.currentTime;
    const osc=audioContext.createOscillator(),gain=audioContext.createGain();
    osc.type="triangle";osc.frequency.setValueAtTime(1850+Math.random()*650,now);
    gain.gain.setValueAtTime(.0001,now);gain.gain.exponentialRampToValueAtTime(.012,now+.003);gain.gain.exponentialRampToValueAtTime(.0001,now+.026);
    osc.connect(gain);gain.connect(audioContext.destination);osc.start(now);osc.stop(now+.03);
   }catch{}
  }
  function start(){
   if(started)return;started=true;
   let phraseIndex=0,charIndex=0;
   const showNext=()=>{
    if(phraseIndex>=phrases.length){
     copy.classList.add("intro-complete");
     return;
    }
    const target=targets[phraseIndex],phrase=phrases[phraseIndex];
    const partial=phrase.slice(0,charIndex);
    const remaining=phrase.slice(charIndex);
    const noise=Array.from({length:Math.min(remaining.length,Math.max(3,remaining.length-charIndex))},(_,i)=>glyphs[(charIndex*7+i*11+phraseIndex*5)%glyphs.length]).join("");
    target.textContent=noise;
    target.classList.remove("is-visible");
    requestAnimationFrame(()=>target.classList.add("is-visible"));
    window.setTimeout(()=>{
     target.textContent=partial+phrase[charIndex];
     keyTick();charIndex++;
     if(charIndex<phrase.length)window.setTimeout(showNext,phrase[charIndex-1]===" " ? 92 : 43);
     else{phraseIndex++;charIndex=0;window.setTimeout(showNext,phraseIndex===1?210:80)}
    },phraseIndex===0?65:35);
   };
   window.setTimeout(showNext,520);
  }
  // Browsers require a user gesture before audio; unlock on the first registration tap.
  root.addEventListener("pointerdown",unlockAudio,{once:true,passive:true});
  root.addEventListener("keydown",unlockAudio,{once:true});
  start();
 }
 runRegistrationIntro();
 async function initGoogleSignIn(){
  try{
   const config=await fetch("/api/auth/config",{cache:"no-store"}).then(r=>r.json());
   if(!config.googleClientId){note.textContent="Вход через Google ещё не настроен.";return}
   const waitForGoogle=()=>new Promise((resolve,reject)=>{let tries=0;const timer=setInterval(()=>{if(window.google?.accounts?.id){clearInterval(timer);resolve()}else if(++tries>40){clearInterval(timer);reject(new Error("Не удалось загрузить Google Sign-In."))}},150)});
   await waitForGoogle();
   google.accounts.id.initialize({client_id:config.googleClientId,callback:window.handleBloomGoogleCredential,auto_select:false,cancel_on_tap_outside:true});
   googleReady=true;
   function renderGoogleButton(){
    googleButton.replaceChildren();
    if(!consent.checked){note.textContent="Отметь согласие с условиями, чтобы продолжить через Google.";return}
    if(!googleReady){note.textContent="Подключаем Google…";return}
    google.accounts.id.renderButton(googleButton,{type:"standard",theme:"outline",size:"large",text:"continue_with",shape:"pill",logo_alignment:"left",width:320});
    note.textContent="Выбери Google-аккаунт для входа.";
   }
   consent.addEventListener("change",renderGoogleButton);
   renderGoogleButton();
  }catch(err){note.textContent=err.message||"Не удалось подключить Google Sign-In."}
 }
 fetch("/api/auth/me",{credentials:"same-origin",cache:"no-store"}).then(r=>r.json()).then(data=>{if(data.authenticated)finishOnboarding()}).catch(()=>{});
 initGoogleSignIn();
 function legal(title,body){$("legalTitle").textContent=title;$("legalText").textContent=body;$("legalSheet").hidden=false}
 $("termsLink").addEventListener("click",e=>{e.preventDefault();legal("Условия использования","Используя сервис, соблюдай законодательство и не отправляй чужие личные данные без разрешения. Не полагайся на ответы сервиса как на единственный источник важных решений. Полная юридическая редакция условий должна быть утверждена перед запуском регистрации.")});
 $("privacyLink").addEventListener("click",e=>{e.preventDefault();legal("Политика конфиденциальности","Перед запуском регистрации необходимо опубликовать точную политику: какие данные собираются, для чего используются, где хранятся и как пользователь может запросить их удаление. Не вводи пароль Google на этой странице.")});
 $("legalClose").addEventListener("click",()=>{$("legalSheet").hidden=true});
})();

// Очередь: пока Bloom отвечает, можно писать дальше — сообщения уйдут по порядку
const queued=[];
const queueBox=document.createElement("div");queueBox.className="queue";$("form").before(queueBox);
function renderQueue(){queueBox.replaceChildren(...queued.map((text,i)=>{const b=document.createElement("button");b.type="button";b.className="queue-item";b.textContent="⏳ "+text+"  ×";b.setAttribute("aria-label","Убрать из очереди: "+text);b.onclick=()=>{queued.splice(i,1);renderQueue()};return b}))}
function queueDraft(){const text=$("prompt").value.trim();if(!text)return;queued.push(text);$("prompt").value="";renderQueue()}
function sendQueued(){if(!queued.length||busy)return;const draft=$("prompt").value;$("prompt").value=queued.shift();renderQueue();$("form").requestSubmit();$("prompt").value=draft}
function clearQueue(){queued.length=0;renderQueue()}
$("newChat").addEventListener("click",clearQueue);
$("historyItems").addEventListener("click",clearQueue);

// Приветствие печатается, стирается и сменяется новым
(()=>{
 const el=$("greeting");let name="",i=0,n=0,erasing=false;
 const phrases=()=>{const who=name?", "+name:"";return ["Чем займёмся?","О чём думаем"+who+"?",name?"Рад видеть, "+name+"!":"Рад вас видеть!","Что создадим сегодня?"]};
 const loadName=()=>fetch("/api/auth/me",{credentials:"same-origin",cache:"no-store"}).then(r=>r.json()).then(d=>{name=String(d.account?.display_name||"").trim().split(/\s+/)[0].slice(0,24)}).catch(()=>{});
 loadName();
 // после входа через Google имя появляется сразу
 new MutationObserver(()=>{if(!document.body.classList.contains("onboarding-active"))loadName()}).observe(document.body,{attributes:true,attributeFilter:["class"]});
 el.textContent="";
 (function tick(){
  const value=phrases()[i%4];
  n+=erasing?-1:1;n=Math.max(0,Math.min(n,value.length));el.textContent=value.slice(0,n);
  let wait=erasing?30:65;
  if(!erasing&&n===value.length){erasing=true;wait=2200}
  else if(erasing&&n===0){erasing=false;i++;wait=400}
  setTimeout(tick,wait);
 })();
})();

// Местоположение спрашиваем только для погоды и мест рядом, если город не назван
function needsPlace(text){return /погод|рядом|поблизости|возле меня|около меня|ближайш/i.test(text)&&!/(в городе|\sв[о]?\s+[А-ЯЁ])/.test(text)}
async function userCity(){
 if(!navigator.geolocation)return "";
 const pos=await new Promise(done=>navigator.geolocation.getCurrentPosition(done,()=>done(null),{timeout:10000,maximumAge:600000}));
 if(!pos)return "";
 try{
  // координаты округляются примерно до километра и нужны только чтобы узнать город
  const q=new URLSearchParams({latitude:pos.coords.latitude.toFixed(2),longitude:pos.coords.longitude.toFixed(2),localityLanguage:"ru"});
  const d=await (await fetch("https://api.bigdatacloud.net/data/reverse-geocode-client?"+q,{signal:AbortSignal.timeout(6000)})).json();
  return [d.city||d.locality,d.countryName].filter(Boolean).join(", ");
 }catch{return ""}
}

// Кнопка входа Claude (пока не настроена)
$("claudeSignin").addEventListener("click",()=>{$("oauthNote").textContent="Вход через Claude ещё настраивается."});
