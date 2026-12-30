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
 return /\b(найди|поищи|поиск|найти|что сейчас|сегодня|последние новости|актуальн|в интернете|источники|ссылки|проверь в сети|узнай в сети)\b/i.test(text);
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
  const values=[...states.values()],count=values.some(x=>x.status==="active")?values.filter(x=>x.status!=="failed").length:values.filter(x=>x.status==="found").length;
  node.querySelector(".search-count").textContent=count?("Поиск в "+count+" "+(count===1?"источнике":"источниках")):"Источники не ответили";
 }
 return {
  start(labels){for(const src of labels||[])states.set(src.id,{label:src.label,status:"active"});render()},
  complete(sources){
   const actual=new Map((sources||[]).map(src=>[src.id,src]));
   for(const [id,state] of states)state.status=actual.has(id)?"found":"failed";
   for(const src of actual.values())if(!states.has(src.id))states.set(src.id,{label:src.label,status:"found"});
   render();node.classList.add("search-done");
   node.querySelector(".search-label").textContent="Поиск завершён";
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
 const waiting=add("assistant","Обдумывание…");waiting.classList.add("thinking");waiting.hidden=true;let thinkingNode=null;const thinkingStage=$("thinkingStage");save();
 try{
  let searchContext="",searchData={sources:[],results:[],images:[]},panel=null;
  const searchRequested=shouldSearch(message);
  if(searchRequested){
   panel=addSearchActivity();panel.start([{id:"SearXNG",label:"SearXNG.com"},{id:"Wikipedia",label:"Wikipedia.com"}]);
   try{
    const sr=await fetch("/api/search",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({query:message}),cache:"no-store"});
    const sd=await sr.json().catch(()=>({}));
    if(sr.ok){
     searchData=sd;panel.start([...(sd.sources||[]),{id:"Google",label:"Google.com"}]);
     if(sd.results?.length){
      renderSearchResults(sd);
      searchContext="\n\nКонтекст веб-поиска (используй только эти сведения, не выдумывай):\n"+sd.results.map((x,i)=>(i+1)+". "+x.title+"\n"+x.content+"\nИсточник: "+x.url).join("\n\n");
     }
     if(sd.images?.length)renderSearchImages(sd.images);
    }else{panel.fail(sd.error||("HTTP "+sr.status))}
   }catch(searchError){panel.fail(searchError.message||"Сервис поиска недоступен")}
  }
  waiting.remove();if(thinkingStage){thinkingStage.hidden=false;thinkingStage.classList.remove("ornament-active");void thinkingStage.offsetWidth;thinkingStage.classList.add("ornament-active")}thinkingNode=add("assistant","Обдумывание…");thinkingNode.classList.add("thinking");
  const r=await fetch("/api/chat",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({message:message+(searchContext?"\n\n"+searchContext:""),useSearch:searchRequested}),cache:"no-store"});
  const raw=await r.text();let d={};try{d=JSON.parse(raw)}catch{}
  if(!r.ok)throw new Error(d.error||("Ошибка сервера ("+r.status+")."));
  if(panel){
   const combined=[...(searchData.sources||[]),...(d.sources||[])];
   const unique=[...new Map(combined.map(x=>[x.id,x])).values()];
   panel.complete(unique);
   const googleResults=(d.sources||[]).flatMap(src=>(src.results||[]).map(x=>({title:x.title,url:x.url,content:"",image:""})));
   if(googleResults.length)renderSearchResults({sources:d.sources,results:googleResults});
  }
  if(thinkingStage)thinkingStage.hidden=true;if(thinkingNode)thinkingNode.remove();if(d.answer){const answerNode=add("assistant","");await typeAnswer(answerNode,d.answer);if(voiceMode)speakReply(d.answer)}else add("assistant","Сервер получил запрос, но ответ пустой.");
 }catch(err){
  if(panel)panel.fail(err.message||"поиск или ответ не завершён");
  if(thinkingStage)thinkingStage.hidden=true;if(thinkingNode)thinkingNode.remove();waiting.hidden=false;waiting.classList.remove("thinking");waiting.textContent="Не удалось получить ответ: "+(err.message||"проверь подключение и настройки API.");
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

let typingAudioContext=null,lastPencilSound=0,pencilNoiseBuffer=null;
function playPencilScratch(){
 try{
  const AudioCtx=window.AudioContext||window.webkitAudioContext;if(!AudioCtx)return;
  if(!typingAudioContext)typingAudioContext=new AudioCtx();const ctx=typingAudioContext;if(ctx.state==="suspended")ctx.resume();
  const now=ctx.currentTime;if(now-lastPencilSound<.075)return;lastPencilSound=now;
  if(!pencilNoiseBuffer){const length=Math.floor(ctx.sampleRate*.16),buffer=ctx.createBuffer(1,length,ctx.sampleRate),data=buffer.getChannelData(0);let last=0;for(let i=0;i<length;i++){const white=Math.random()*2-1;last=last*.72+white*.28;data[i]=last*(.7+Math.random()*.3)}pencilNoiseBuffer=buffer}
  const source=ctx.createBufferSource();source.buffer=pencilNoiseBuffer;const band=ctx.createBiquadFilter();band.type="bandpass";band.frequency.value=1900+Math.random()*1100;band.Q.value=1.15;const high=ctx.createBiquadFilter();high.type="highpass";high.frequency.value=650;const gain=ctx.createGain();const duration=.055+Math.random()*.045;
  gain.gain.setValueAtTime(.0001,now);gain.gain.exponentialRampToValueAtTime(.035+Math.random()*.018,now+.009);gain.gain.exponentialRampToValueAtTime(.0001,now+duration);source.connect(band);band.connect(high);high.connect(gain);gain.connect(ctx.destination);source.start(now);source.stop(now+duration+.01);
 }catch{}
}

async function typeAnswer(node,text){
 node.classList.add("typing");
 const cloud=$("voiceCloud"),animateCloud=voiceMode&&cloud;
 if(animateCloud)cloud.classList.add("voice-typing");
 const speed=22;let i=0;
 await new Promise(resolve=>{const tick=()=>{const step=Math.random()<0.76?1:2;i=Math.min(text.length,i+step);if(i>0&&!/[\s.,!?;:—]$/.test(text.slice(0,i)))playPencilScratch();node.textContent=text.slice(0,i);scrollChatToBottom();if(i<text.length)setTimeout(tick,/[.!?;:]$/.test(text.slice(0,i))?260:/[,—]$/.test(text.slice(0,i))?130:speed);else resolve()};tick()});
 node.classList.remove("typing");
 if(animateCloud)cloud.classList.remove("voice-typing");
}
