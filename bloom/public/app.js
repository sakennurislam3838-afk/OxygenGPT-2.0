const $=id=>document.getElementById(id);
const messages=$("messages");
const conversation=$("conversation");
function scrollChatToBottom(){conversation.scrollTop=conversation.scrollHeight;}
let busy=false,recognition=null,sessions=[],activeId=null,voiceMode=false,voiceTranscript="";
const quotes=["«Большие идеи начинаются с одного вопроса.»","«Любопытство открывает новые возможности.»","«Каждый путь начинается с первого шага.»"];
let quoteIndex=0,quoteTimer=null;
let selectedVoice=localStorage.getItem("bloom-voice")||"Kore";
function animateQuote(){
 const el=$("quote"),author=$("quoteAuthor"),isFirst=quoteIndex===0,value=quotes[quoteIndex%quotes.length];quoteIndex++;el.classList.toggle("ios-style",isFirst);el.classList.toggle("windows-style",!isFirst);author.textContent="";el.textContent="";
 let n=0;quoteTimer=setInterval(()=>{el.textContent=value.slice(0,++n);if(n>=value.length){clearInterval(quoteTimer);setTimeout(()=>{let k=value.length;quoteTimer=setInterval(()=>{el.textContent=value.slice(0,--k);if(k<=0){clearInterval(quoteTimer);setTimeout(animateQuote,450)}},26)},2300)}},45);
}
animateQuote();
function syncWelcome(){document.body.classList.toggle("has-started",messages.querySelector(".message.user")!==null)}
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
 return /(^|[^\p{L}\p{N}_])(найди|поищи|поиск|найти|что сейчас|сегодня|последние новости|актуальн\p{L}*|в интернете|источники|ссылки|проверь в сети|узнай в сети)(?=$|[^\p{L}\p{N}_])/iu.test(text);
}
function addSearchActivity(){
 const node=document.createElement("div");node.className="search-activity";
 node.innerHTML='<div class="search-activity-head"><span class="search-label">Поиск в интернете…</span><span class="search-count">Поиск источников</span></div><div class="search-sources"></div>';
 messages.append(node);scrollChatToBottom();
 const list=node.querySelector(".search-sources"),states=new Map();
 const emblems={Google:"G",SearXNG:"⌕",Wikipedia:"W",Kaspi:"K"};
 function render(){
  list.replaceChildren();
  for(const [id,state] of states){
   const item=document.createElement("div");item.className="search-source "+state.status+" brand-"+id.toLowerCase();
   const mark=document.createElement("span");mark.className="source-mark";mark.setAttribute("aria-hidden","true");
   const globe=document.createElement("span");globe.className="source-globe-art";globe.textContent="◎";
   const emblem=document.createElement("span");emblem.className="source-emblem";emblem.textContent=emblems[id]||"•";
   mark.append(globe,emblem);
   const label=document.createElement("span");label.className="source-name";label.textContent=state.label;
   const status=document.createElement("span");status.className="source-state";status.textContent=state.status==="active"?"Ищем…":state.status==="found"?"Найдено":"Недоступен";
   item.append(mark,label,status);list.append(item);
  }
  const values=[...states.values()],active=values.some(x=>x.status==="active"),found=values.some(x=>x.status==="found");
  node.querySelector(".search-count").textContent=active?"Ищем сайты…":found?"Получаем результаты…":"Источники не ответили";
 }
 return {
  start(labels){for(const src of labels||[])states.set(src.id,{label:src.label,status:"active"});render()},
  complete(sources,siteCount){
   const actual=new Map((sources||[]).map(src=>[src.id,src]));
   for(const [id,state] of states)state.status=actual.has(id)?"found":"failed";
   for(const src of actual.values())if(!states.has(src.id))states.set(src.id,{label:src.label,status:"found"});
   render();node.classList.add("search-done");
   node.querySelector(".search-label").textContent="Поиск выполнен";
   node.querySelector(".search-count").textContent="Найдено "+(Number(siteCount)||0)+" сайтов";
  },
  fail(message){node.classList.add("search-failed");node.querySelector(".search-label").textContent="Поиск не выполнен: "+String(message||"ошибка").slice(0,100);for(const state of states.values())state.status="failed";render()}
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
readStore();renderHistory();
activeId=null;
messages.replaceChildren();
syncWelcome();
$("historyToggle").onclick=()=>{$("historyPanel").classList.add("open");$("scrim").hidden=false};
$("closeHistory").onclick=closeHistory;$("scrim").onclick=closeHistory;
function closeHistory(){$("historyPanel").classList.remove("open");$("scrim").hidden=true}
$("newChat").onclick=()=>{save();activeId=null;messages.replaceChildren();scrollChatToBottom();syncWelcome();$("greeting").hidden=false;$("quote").hidden=false;$("quoteAuthor").hidden=false;closeHistory();$("prompt").focus()};
$("plusBtn").onclick=()=>{$("attachMenu").hidden=!$("attachMenu").hidden};
document.querySelectorAll("[data-file]").forEach(b=>b.onclick=()=>{$("attachMenu").hidden=true;const map={camera:"cameraInput",gallery:"galleryInput",files:"filesInput"};$(map[b.dataset.file]).click()});
["cameraInput","galleryInput","filesInput"].forEach(id=>$(id).onchange=()=>{const f=$(id).files[0];if(f){add("user","Выбран файл: "+f.name+" (передача файла модели пока не подключена).");save()}});
$("form").addEventListener("submit",async e=>{
 e.preventDefault();if(busy)return;
 const prompt=$("prompt"),message=prompt.value.trim();if(!message)return;
 prompt.value="";add("user",message);save();busy=true;
 const send=$("sendBtn");send.disabled=true;send.textContent="…";
 const searchRequested=shouldSearch(message);const waiting=add("assistant",searchRequested?"":"Bloom думает…");if(!searchRequested)waiting.classList.add("bloom-thinking");let thinkingNode=null;save();
 try{
  let searchContext="",searchData={sources:[],results:[],images:[]},panel=null;
  if(searchRequested){
   panel=addSearchActivity();panel.start([{id:"SearXNG",label:"SearXNG.com"},{id:"Wikipedia",label:"Wikipedia.com"}]);
   try{
    const sr=await fetch("/api/search",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({query:message}),cache:"no-store"});
    const sd=await sr.json().catch(()=>({}));
    if(sr.ok){
     searchData=sd;panel.start(sd.sources||[]);
     if(sd.results?.length){
      renderSearchResults(sd);
      searchContext="\n\nКонтекст веб-поиска (используй только эти сведения, не выдумывай):\n"+sd.results.map((x,i)=>(i+1)+". "+x.title+"\n"+x.content+"\nИсточник: "+x.url).join("\n\n");
     }
     if(sd.images?.length)renderSearchImages(sd.images);
    }else{panel.fail(sd.error||("HTTP "+sr.status))}
   }catch(searchError){panel.fail(searchError.message||"Сервис поиска недоступен")}
  }
  if(searchRequested){waiting.remove();thinkingNode=add("assistant","");thinkingNode.classList.add("thinking");thinkingNode.innerHTML='<svg class="thinking-ornament" viewBox="0 0 96 48" aria-hidden="true"><path d="M48 24 C39 24 37 13 27 13 C16 13 14 25 22 31 C29 36 38 31 36 24 C35 19 29 18 26 22 C24 25 27 28 30 27 M48 24 C57 24 59 13 69 13 C80 13 82 25 74 31 C67 36 58 31 60 24 C61 19 67 18 70 22 C72 25 69 28 66 27 M48 24 C42 30 42 37 48 42 C54 37 54 30 48 24 M48 4 C43 8 43 13 48 16 C53 13 53 8 48 4 M48 42 L48 46 M39 24 C34 20 32 15 34 10 M57 24 C62 20 64 15 62 10"/></svg><span>Обдумывание…</span>';}const r=await fetch("/api/chat",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({message:message+(searchContext?"\n\n"+searchContext:""),history:[...messages.querySelectorAll(".message.user,.message.assistant:not(.thinking):not(.bloom-thinking)")].slice(-14).map(node=>({role:node.classList.contains("user")?"user":"model",text:node.textContent})).filter(item=>item.text.trim()).map(item=>({role:item.role,parts:[{text:item.text.slice(0,12000)}]})),memory:JSON.parse(localStorage.getItem("bloom-memory-notices")||"[]").flatMap(x=>x.items||[]).slice(0,40),useSearch:false}),cache:"no-store"});
  const raw=await r.text();let d={};try{d=JSON.parse(raw)}catch{}
  if(!r.ok)throw new Error(d.error||("Ошибка сервера ("+r.status+")."));
  if(panel){
   const combined=[...(searchData.sources||[]),...(d.sources||[])];
   const unique=[...new Map(combined.map(x=>[x.id,x])).values()];
   panel.complete(unique,searchData.siteCount||0);
   const googleResults=(d.sources||[]).flatMap(src=>(src.results||[]).map(x=>({title:x.title,url:x.url,content:"",image:""})));
   if(googleResults.length)renderSearchResults({sources:d.sources,results:googleResults});
  }
  if(thinkingNode)thinkingNode.remove();else waiting.remove();if(d.answer){const answerNode=add("assistant","");await typeAnswer(answerNode,d.answer);renderMemoryNotice(answerNode,d.answer);if(voiceMode)speakReply(d.answer)}else add("assistant","Сервер получил запрос, но ответ пустой.");
 }catch(err){
  if(panel)panel.fail(err.message||"поиск или ответ не завершён");
  if(thinkingNode)thinkingNode.remove();waiting.classList.remove("thinking","bloom-thinking");waiting.textContent="Не удалось получить ответ: "+(err.message||"проверь подключение и настройки API.");
 }finally{
  busy=false;send.disabled=false;send.textContent="↑";save();prompt.focus();
 }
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
 const cloud=$("voiceCloud"),animateCloud=voiceMode&&cloud;
 if(animateCloud)cloud.classList.add("voice-typing");
 const speed=22;let i=0;
 await new Promise(resolve=>{const tick=()=>{const step=Math.random()<0.76?1:2;i=Math.min(text.length,i+step);if(i>0&&/[.!?;:]$/.test(text.slice(0,i)))pausePencilScratch();else playPencilScratch();node.textContent=text.slice(0,i);scrollChatToBottom();if(i<text.length)setTimeout(tick,/[.!?;:]$/.test(text.slice(0,i))?260:/[,—]$/.test(text.slice(0,i))?130:speed);else{stopPencilScratch();resolve()}};tick()});
 node.classList.remove("typing");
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
