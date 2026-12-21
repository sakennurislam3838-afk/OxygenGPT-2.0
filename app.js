const MODEL_ID = "Qwen3-0.6B-q4f16_1-MLC";
const $ = (id) => document.getElementById(id);
let engine = null;
let enginePromise = null;
let nativeLlama = null;
let deferredInstall = null;
let generating = false;
let stopRequested = false;
let recognition = null;
let voiceEnabled = false;
let preferredVoiceLanguage = "auto";
const history = [];
let manualUNI=(()=>{try{return localStorage.getItem("oxygen-active-uni-v1")||"";}catch{return "";}})();
const CHAT_STORAGE_KEY = "oxygen-chat-state-v2";
const DRAFT_STORAGE_KEY = "oxygen-chat-draft-v1";
const SESSIONS_KEY="oxygen-chat-sessions-v1";
let chatSessions=[];
let activeChatId="";
function readMessages(){return [...$("messages").querySelectorAll(".message")].map(node=>({role:node.classList.contains("user")?"user":"assistant",content:node.textContent||""})).slice(-80);}
function saveConversation(){
  try{
    const messages=readMessages();
    if(!activeChatId)activeChatId="chat-"+Date.now();
    let session=chatSessions.find(item=>item.id===activeChatId);
    if(!session){session={id:activeChatId,title:"Новый чат",createdAt:Date.now()};chatSessions.unshift(session);}
    session.messages=messages;session.history=history.slice(-40);session.updatedAt=Date.now();
    const firstUser=messages.find(item=>item.role==="user");
    if(firstUser)session.title=firstUser.content.slice(0,42)+(firstUser.content.length>42?"…":"");
    chatSessions=chatSessions.slice(0,40);
    localStorage.setItem(SESSIONS_KEY,JSON.stringify(chatSessions));
    localStorage.setItem(CHAT_STORAGE_KEY,JSON.stringify({history:session.history,messages,savedAt:Date.now()}));
    localStorage.setItem("oxygen-history",JSON.stringify(session.history));
    renderChatSessions();
  }catch(error){console.warn("Conversation autosave failed",error);}
}
function renderChatSessions(){
  const list=$("historyList");if(!list)return;list.replaceChildren();
  chatSessions.slice().sort((a,b)=>(b.updatedAt||b.createdAt||0)-(a.updatedAt||a.createdAt||0)).forEach(session=>{
    const row=document.createElement("div");row.className="history-row"+(session.id===activeChatId?" active":"");
    const open=document.createElement("button");open.className="history-open";open.type="button";open.textContent=session.title||"Новый чат";open.addEventListener("click",()=>openChatSession(session.id));
    const remove=document.createElement("button");remove.className="history-delete";remove.type="button";remove.textContent="×";remove.setAttribute("aria-label","Удалить чат");remove.addEventListener("click",()=>deleteChatSession(session.id));
    row.append(open,remove);list.append(row);
  });
}
function openHistory(){ $("historySidebar").classList.add("visible");$("historySidebar").setAttribute("aria-hidden","false");$("historyScrim").hidden=false;$("historyToggle").setAttribute("aria-expanded","true");renderChatSessions();}
function closeHistory(){ $("historySidebar").classList.remove("visible");$("historySidebar").setAttribute("aria-hidden","true");$("historyScrim").hidden=true;$("historyToggle").setAttribute("aria-expanded","false");}
function openChatSession(id){
  saveConversation();const session=chatSessions.find(item=>item.id===id);if(!session)return;
  activeChatId=id;history.length=0;history.push(...(session.history||[]));$("messages").replaceChildren();
  (session.messages||[]).forEach(item=>{const el=document.createElement("div");el.className="message "+item.role;el.textContent=item.content||"";$("messages").append(el);});
  closeHistory();renderChatSessions();saveConversation();
}
function createNewChat(){
  saveConversation();activeChatId="chat-"+Date.now()+"-"+Math.random().toString(36).slice(2,7);history.length=0;$("messages").replaceChildren();
  addMessage("assistant","Привет! Я Карим. Чем займёмся?");closeHistory();renderChatSessions();$("prompt").focus();
}
function deleteChatSession(id){
  chatSessions=chatSessions.filter(item=>item.id!==id);
  if(activeChatId===id){activeChatId="";history.length=0;$("messages").replaceChildren();createNewChat();}
  try{localStorage.setItem(SESSIONS_KEY,JSON.stringify(chatSessions));}catch{}renderChatSessions();
}
function restoreConversation(){
  try{
    chatSessions=JSON.parse(localStorage.getItem(SESSIONS_KEY)||"[]");
    if(!Array.isArray(chatSessions))chatSessions=[];
    if(!chatSessions.length){
      const old=JSON.parse(localStorage.getItem(CHAT_STORAGE_KEY)||"null");
      const legacy=JSON.parse(localStorage.getItem("oxygen-history")||"[]");
      if(old&&Array.isArray(old.messages))chatSessions=[{id:"legacy-"+Date.now(),title:"Предыдущий чат",messages:old.messages,history:old.history||[],createdAt:old.savedAt||Date.now(),updatedAt:old.savedAt||Date.now()}];
      else if(Array.isArray(legacy)&&legacy.length)chatSessions=[{id:"legacy-"+Date.now(),title:"Предыдущий чат",messages:legacy,history:legacy,createdAt:Date.now(),updatedAt:Date.now()}];
    }
    const current=chatSessions.slice().sort((a,b)=>(b.updatedAt||0)-(a.updatedAt||0))[0];
    if(current){activeChatId=current.id;history.push(...(current.history||[]));$("messages").replaceChildren();(current.messages||[]).forEach(item=>{const el=document.createElement("div");el.className="message "+item.role;el.textContent=item.content||"";$("messages").append(el);});}
    else{activeChatId="chat-"+Date.now();const el=document.createElement("div");el.className="message assistant";el.textContent="Привет! Я Карим — главный ИИ OxygenGPT. Запускаю локальную модель. Первый запуск может занять время и потребовать интернет.";$("messages").append(el);}
    renderChatSessions();
  }catch(error){console.warn("Conversation restore failed",error);}
}
const MEMORY_KEY = "oxygen-karim-memory-v1";
let memories = loadMemories();
function loadMemories(){try{return JSON.parse(localStorage.getItem(MEMORY_KEY)||"[]");}catch{return [];}}
function saveMemories(){try{localStorage.setItem(MEMORY_KEY,JSON.stringify(memories));}catch{}}
function renderMemories(){const wrap=$("memoryItems");if(!wrap)return;wrap.replaceChildren();if(!memories.length){const p=document.createElement("p");p.className="memory-empty";p.textContent="Пока ничего не сохранено.";wrap.append(p);return;}memories.forEach((item,index)=>{const row=document.createElement("div");row.className="memory-item";const content=document.createElement("span");content.textContent=item.text;const remove=document.createElement("button");remove.type="button";remove.textContent="Удалить";remove.addEventListener("click",()=>{memories.splice(index,1);saveMemories();renderMemories();});row.append(content,remove);wrap.append(row);});}
function showMemoryPanel(show=true){$("memoryPanel").hidden=!show;if(show)renderMemories();}
function memoryTokens(text){return text.toLowerCase().replace(/[^\p{L}\p{N} ]/gu," ").split(/\s+/).filter(w=>w.length>2&&!/[ьъ]/.test(w));}
function findMemory(query){const q=memoryTokens(query).filter(w=>!/(помнишь|вспомни|вспомнил|память|помни|говорил|обсуждали|такое|это|что|когда|где|как)/.test(w));if(!q.length)return null;let best=null,score=0;for(const item of memories){const words=new Set(memoryTokens(item.text));const hits=q.filter(w=>words.has(w)).length;const ratio=hits/q.length;if(hits>score&&ratio>=0.25){score=hits;best=item;}}return best;}
function animateMemorySearch(){const chat=$("chat");chat.classList.add("memory-searching");$("memoryPanel").hidden=true;}
function finishMemorySearch(){ $("chat").classList.remove("memory-searching"); }
const state = $("engineState");
const OXYGEN_QUOTES=[
  {text:"Большие открытия начинаются с правильного вопроса.",author:"OxygenGPT"},
  {text:"Знание становится силой, когда его применяют.",author:"Научная мысль"},
  {text:"Не бойся сложных вопросов — разбирай их по шагам.",author:"Карим"},
  {text:"Любопытство — начало каждого открытия.",author:"OxygenGPT"},
  {text:"Точность важнее поспешности.",author:"Принцип исследования"},
  {text:"Каждая новая идея начинается с попытки понять.",author:"Карим"}
];
let quoteIndex=Math.floor(Math.random()*OXYGEN_QUOTES.length);
function showQuote(){const q=OXYGEN_QUOTES[quoteIndex];const text=$("quoteText"),author=$("quoteAuthor");if(text&&author){text.textContent="“"+q.text+"”";author.textContent="— "+q.author;}}
showQuote();
setInterval(()=>{quoteIndex=(quoteIndex+1)%OXYGEN_QUOTES.length;showQuote();},12000);


function setState(label, ready=false){state.innerHTML='<i></i> '+label;state.classList.toggle("ready",ready);}
function addMessage(role,content){const el=document.createElement("div");el.className="message "+role;el.textContent=content;$("messages").append(el);$("messages").scrollTop=$("messages").scrollHeight;saveConversation();return el;}
restoreConversation();
try{$("prompt").value=localStorage.getItem(DRAFT_STORAGE_KEY)||"";}catch{}
function setGenerating(value){generating=value;$("sendBtn").disabled=value;$("stopBtn").hidden=!value;$("prompt").disabled=value;$("chat").classList.toggle("thinking",value);if(value)setOrbMode("thinking");else if(!$("micBtn").classList.contains("active"))setOrbMode("");}
function setOrbMode(mode){$("miniOrb").classList.remove("listening","thinking");if(mode)$("miniOrb").classList.add(mode);}
function setupRecognition(){
  const SpeechRecognition=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!SpeechRecognition){$("micBtn").disabled=true;$("voiceStatus").textContent="Распознавание не поддерживается";return;}
  recognition=new SpeechRecognition();recognition.lang=preferredVoiceLanguage==="auto"?"ru-RU":preferredVoiceLanguage;recognition.continuous=false;recognition.interimResults=true;
  recognition.onstart=()=>{recognition.lang=preferredVoiceLanguage==="auto"?"ru-RU":preferredVoiceLanguage;$("voiceStatus").textContent="Слушаю…";$("voiceScreenStatus").textContent="UNI J слушает…";$("chat").classList.add("voice-active");$("micBtn").classList.add("active");setOrbMode("listening");};
  recognition.onresult=e=>{let finalText="";let interim="";for(let i=e.resultIndex;i<e.results.length;i++){const t=e.results[i][0].transcript;if(e.results[i].isFinal)finalText+=t;else interim+=t;}const value=(finalText||interim).trim();$("prompt").value=value;if(finalText.trim()){recognition.stop();$("chatForm").requestSubmit();}};
  recognition.onerror=e=>{$("chat").classList.remove("voice-active");$("voiceStatus").textContent=e.error==="not-allowed"?"Разреши доступ к микрофону":"Ошибка микрофона: "+e.error;};
  recognition.onend=()=>{$("micBtn").classList.remove("active");$("chat").classList.remove("voice-active");setOrbMode("");$("voiceScreenStatus").textContent="Распознавание завершено. Можешь начать снова.";};
}
setupRecognition();

const UNI_CONFIG={
  C:{name:"Code",color:"#55c8ff",terms:/\b(код|программ|техник|компьют|ошибк|разработ|сайт|приложен)\b/i},
  S:{name:"Science",color:"#36d6b0",terms:/\b(учеб|школ|хими|физик|математ|биолог|истори|наук|задач|домашн|экзамен)\b/i},
  V:{name:"Visual",color:"#a78bfa",terms:/\b(дизайн|изображ|картин|визуал|цвет|логотип|анимац|интерфейс)\b/i},
  M:{name:"Memory",color:"#f5b85b",terms:/\b(помнишь|вспомни|организ|план|список|сохрани|памят|структур)\b/i},
  J:{name:"Voice",color:"#ff9b57",terms:/^\s*(голос|скажи|произнеси)\b/i}
};
function chooseUNI(text){
  if(manualUNI&&UNI_CONFIG[manualUNI])return {id:manualUNI,...UNI_CONFIG[manualUNI]};
  for(const [id,unit] of Object.entries(UNI_CONFIG))if(unit.terms.test(text))return {id,...unit};
  return {id:"K",name:"Karim",color:"#f5b82e"};
}
function setActiveUNI(unit){
  const orb=$("miniOrb");if(orb){orb.style.setProperty("--uni-color",unit.color);orb.title=unit.id==="K"?"Karim":"UNI "+unit.id+" · "+unit.name;}
  const label=$("chatModel");if(label)label.textContent=unit.id==="K"?"Главный координатор · Karim":"Активен UNI "+unit.id+" · "+unit.name;
}
$("uniSelectorBtn").addEventListener("click",e=>{e.stopPropagation();const menu=$("uniSelectorMenu");menu.hidden=!menu.hidden;$("uniSelectorBtn").setAttribute("aria-expanded",String(!menu.hidden));});
$("uniSelectorMenu").addEventListener("click",e=>{
 const button=e.target.closest("button[data-uni]");if(!button)return;
 const id=button.dataset.uni;manualUNI=id==="AUTO"?"":id;try{localStorage.setItem("oxygen-active-uni-v1",manualUNI);}catch{}
 const unit=id==="AUTO"?{id:"K",name:"Karim",color:"#55c8ff"}:id==="K"?{id:"K",name:"Karim",color:"#55c8ff"}:{id,...UNI_CONFIG[id]};
 setActiveUNI(unit);$("uniSelectorMenu").hidden=true;$("uniSelectorBtn").setAttribute("aria-expanded","false");
});
document.addEventListener("click",e=>{if(!$("uniSelectorMenu").contains(e.target)&&!$("uniSelectorBtn").contains(e.target)){$("uniSelectorMenu").hidden=true;$("uniSelectorBtn").setAttribute("aria-expanded","false");}});
$("atomHubToggle")?.addEventListener("click",()=>{
  const panel=$("atomHubPanel"),open=panel.hidden;
  panel.hidden=!open;$("atomHubToggle").setAttribute("aria-expanded",String(open));
  $("atomHubToggle").classList.toggle("active",open);
});
$("atomHubPanel")?.addEventListener("click",e=>{
  const button=e.target.closest("button[data-hub-uni]");if(!button)return;
  const id=button.dataset.hubUni;
  manualUNI=id==="AUTO"?"":id;try{localStorage.setItem("oxygen-active-uni-v1",manualUNI);}catch{}
  const unit=id==="AUTO"?{id:"K",name:"Karim",color:"#55c8ff"}:id==="K"?{id:"K",name:"Karim",color:"#55c8ff"}:{id,...UNI_CONFIG[id]};
  setActiveUNI(unit);
  $("uniSelectorMenu").hidden=true;$("uniSelectorBtn").setAttribute("aria-expanded","false");
  $("atomHubPanel").hidden=true;$("atomHubToggle").setAttribute("aria-expanded","false");$("atomHubToggle").classList.remove("active");
  closeHistory();
});

function updateConnectionState(){
  const el=$("connectionState");if(!el)return;
  const online=navigator.onLine;
  el.textContent=online?"ONLINE · источники доступны":"OFFLINE · локальный режим";
  el.classList.toggle("online",online);el.classList.toggle("offline",!online);
}
window.addEventListener("online",updateConnectionState);
window.addEventListener("offline",updateConnectionState);
updateConnectionState();
const SEARCH_SERVER_KEY="oxygen-search-server-v1";
function loadSearchServer(){try{return localStorage.getItem(SEARCH_SERVER_KEY)||"";}catch{return "";}}
let searchServer=loadSearchServer();
function searchStatus(message){const el=$("webSearchStatus");if(el)el.textContent=message;}
function getSearchEndpoint(query){
  const base=searchServer.trim()||((location.protocol==="http:"||location.protocol==="https:")?location.origin:"");
  if(!base)throw new Error("Укажи адрес сервера OxygenGPT в настройках поиска.");
  const root=new URL(base);
  if(!["http:","https:"].includes(root.protocol))throw new Error("Адрес сервера должен начинаться с http:// или https://.");
  return new URL("/api/search?q="+encodeURIComponent(query.slice(0,300)),root).toString();
}
async function searchSearxng(query){
  if(!navigator.onLine||query.trim().length<2)return [];
  try{
    const response=await fetch(getSearchEndpoint(query),{headers:{Accept:"application/json"},signal:AbortSignal.timeout(12000)});
    const data=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(data.error||("HTTP "+response.status));
    return Array.isArray(data.results)?data.results:[];
  }catch(error){
    console.warn("SearXNG unavailable",error);
    searchStatus("Поиск SearXNG недоступен: "+(error.message||"ошибка соединения"));
    return [];
  }
}
async function searchWikipedia(query){
 if(!navigator.onLine||query.trim().length<3)return [];
 const url="https://ru.wikipedia.org/w/api.php?action=query&list=search&srsearch="+encodeURIComponent(query.slice(0,180))+"&format=json&origin=*&srlimit=4";
 const response=await fetch(url,{signal:AbortSignal.timeout(8000)});
 if(!response.ok)throw new Error("Wikipedia: HTTP "+response.status);
 const data=await response.json();
 return (data?.query?.search||[]).slice(0,4).map(item=>({source:"Wikipedia",title:String(item.title||"").slice(0,140),snippet:String(item.snippet||"").replace(/<[^>]*>/g," ").replace(/&amp;/g,"&").slice(0,650),url:"https://ru.wikipedia.org/?curid="+encodeURIComponent(item.pageid)}));
}
async function gatherWebSources(query){
 if(!navigator.onLine)return [];
 const results=await Promise.allSettled([searchSearxng(query),searchWikipedia(query)]);
 return results.flatMap(r=>r.status==="fulfilled"?r.value:[]).slice(0,8);
}
async function searchWikipedia(query){
  if(!navigator.onLine||query.trim().length<4)return [];
  try{
    const base="https://ru.wikipedia.org/w/api.php?origin=*&format=json&";
    const searchUrl=base+"action=query&list=search&srsearch="+encodeURIComponent(query.slice(0,180))+"&srlimit=3";
    const response=await fetch(searchUrl,{signal:AbortSignal.timeout(7000)});
    if(!response.ok)return [];
    const data=await response.json();
    const matches=(data?.query?.search||[]).slice(0,3);
    if(!matches.length)return [];
    const ids=matches.map(item=>item.pageid).join("|");
    const extractUrl=base+"action=query&prop=extracts&exintro=1&explaintext=1&exchars=1200&pageids="+encodeURIComponent(ids);
    const extractResponse=await fetch(extractUrl,{signal:AbortSignal.timeout(7000)});
    const extractData=extractResponse.ok?await extractResponse.json():null;
    return matches.map(item=>{
      const page=extractData?.query?.pages?.[item.pageid];
      const extract=String(page?.extract||"").trim();
      const snippet=String(item.snippet||"").replace(/<[^>]*>/g," ").replace(/&amp;/g,"&").trim();
      return {
        source:"Wikipedia",
        title:String(item.title||"").slice(0,140),
        snippet:(extract||snippet).slice(0,1200),
        url:"https://ru.wikipedia.org/?curid="+encodeURIComponent(item.pageid)
      };
    });
  }catch(error){console.warn("Wikipedia unavailable",error);return [];}
}

$("voiceLanguage").addEventListener("change",e=>{preferredVoiceLanguage=e.target.value;if(recognition)recognition.lang=preferredVoiceLanguage==="auto"?"ru-RU":preferredVoiceLanguage;$("voiceStatus").textContent=preferredVoiceLanguage==="auto"?"Авто: язык ответа определяется по тексту":"Язык речи: "+e.target.options[e.target.selectedIndex].text;});

async function checkDevice(){
  const started=performance.now();
  const native=!!(window.Capacitor?.isNativePlatform?.() && window.Capacitor?.Plugins?.LlamaCpp);
  let adapter=null, webgpuError="";
  if(!native && navigator.gpu){
    try{adapter=await navigator.gpu.requestAdapter();}
    catch(error){webgpuError=error?.message||"ошибка запроса адаптера";}
  }
  const elapsed=((performance.now()-started)/1000).toFixed(1);
  const webgpuAvailable=!!adapter;
  const supported=native||webgpuAvailable;
  const memory=navigator.deviceMemory||0;
  const cores=navigator.hardwareConcurrency||0;
  let note=native
    ?"Android: нативный llama.cpp доступен. WebGPU для этого движка не требуется."
    :webgpuAvailable
      ?"WebGPU: графический адаптер получен и доступен."
      :navigator.gpu
        ?"WebGPU: адаптер не получен"+(webgpuError?" ("+webgpuError+")":".")
        :"WebGPU: браузер не предоставляет navigator.gpu.";
  note+=" Проверка заняла "+elapsed+" с.";
  if(memory&&memory<6)note+=" Доступная браузеру память может ограничить запуск.";
  else if(cores&&cores<=4)note+=" На устройстве может быть невысокая скорость генерации.";
  $("capability").textContent=note;
  $("loadBtn").disabled=!supported;
  const retry=$("modelRetryBtn");
  if(retry)retry.disabled=!supported;
  if(!supported){
    setState("Локальный движок недоступен");
    $("chatModel").textContent="Ожидание локального движка";
    $("loadStatus").textContent="Проверка завершена за "+elapsed+" с. Локальный движок недоступен.";
  }else{
    $("loadStatus").textContent=native
      ?"Проверка Android завершена за "+elapsed+" с. Нативный llama.cpp готов к подготовке Qwen3."
      :"WebGPU проверен за "+elapsed+" с. Адаптер доступен; можно запускать браузерную модель.";
  }
}async function startKarim(){
  if(engine||enginePromise)return enginePromise;
  const native=!!(window.Capacitor?.isNativePlatform?.() && window.Capacitor?.Plugins?.LlamaCpp);
  if(!native&&!navigator.gpu){
    setState("Локальный движок недоступен");
    $("loadStatus").textContent="Локальная модель не может запуститься: нет нативного llama.cpp или поддержки WebGPU.";
    return;
  }
  $("loadBtn").disabled=true;$("modelRetryBtn").disabled=true;
  $("modelRetryBtn").textContent="Подготовка Qwen3…";
  const bar=$("modelProgressFill"),meter=$("modelProgress");
  if(bar)bar.style.width="0%";if(meter)meter.setAttribute("aria-valuenow","0");
  enginePromise=(async()=>{
    try{
      if(native){
        nativeLlama=window.Capacitor.Plugins.LlamaCpp;
        $("loadStatus").textContent="Проверяю локальный файл Qwen3…";
        setState("Подготовка llama.cpp");$("chatModel").textContent="llama.cpp · Qwen3 GGUF";
        let lastProgressAt=0,lastProgressBytes=0,smoothedBytesPerSecond=0;
        await nativeLlama.addListener("downloadProgress",p=>{
          const now=Date.now(),received=Number(p.bytesReceived)||0,total=Number(p.totalBytes)||0;
          const percent=total>0?Math.max(0,Math.min(100,Math.floor(received/total*100))):0;
          if(lastProgressAt&&now>lastProgressAt&&received>=lastProgressBytes){
            const rate=(received-lastProgressBytes)/((now-lastProgressAt)/1000);
            if(rate>0)smoothedBytesPerSecond=smoothedBytesPerSecond?smoothedBytesPerSecond*.65+rate*.35:rate;
          }
          lastProgressAt=now;lastProgressBytes=received;
          if(bar)bar.style.width=percent+"%";if(meter)meter.setAttribute("aria-valuenow",String(percent));
          const mb=n=>Math.max(0,n/1048576).toFixed(1);
          const remaining=total>received&&smoothedBytesPerSecond>0?Math.ceil((total-received)/smoothedBytesPerSecond):null;
          const eta=remaining===null?"Осталось: рассчитываем…":"Осталось примерно: "+(remaining>=60?Math.floor(remaining/60)+" мин "+(remaining%60)+" с":remaining+" с");
          $("loadStatus").textContent="Загрузка Qwen3 · "+percent+"% ("+mb(received)+" / "+(total>0?mb(total):"неизвестно")+" МБ) · "+eta;
        });
        await nativeLlama.addListener("verificationProgress",p=>{
          const percent=Math.max(0,Math.min(100,Number(p.percent)||0));
          $("loadStatus").textContent="Проверка SHA-256 · "+percent+"% ("+(Number(p.bytesChecked||0)/1048576).toFixed(1)+" МБ)";
        });
        const status=await nativeLlama.getStatus();
        if(!status.downloaded){
          $("loadStatus").textContent="Скачиваю Qwen3 GGUF в память приложения…";
          setState("Загрузка Qwen3…");
          await nativeLlama.downloadModel();
        }else{
          if(bar)bar.style.width="100%";if(meter)meter.setAttribute("aria-valuenow","100");
          $("loadStatus").textContent="Qwen3 уже скачан и сохранён. Проверяю модель…";
        }
        $("loadStatus").textContent="Загрузка Qwen3 в llama.cpp…";
        setState("Инициализация llama.cpp");
        await nativeLlama.loadModel({contextSize:2048});
        engine={chat:{completions:{create:async options=>nativeTokenStream(options)}},interruptGenerate:()=>nativeLlama.stop()};
        $("loadStatus").textContent="Qwen3 загружен через llama.cpp. Карим готов.";
      }else{
        $("loadStatus").textContent="Подключаю WebLLM. Затем начнётся загрузка весов Qwen3…";
        setState("Подключение WebLLM…");$("chatModel").textContent="Подключение локальной модели…";
        const {CreateMLCEngine}=await import("https://esm.run/@mlc-ai/web-llm");
        engine=await CreateMLCEngine(MODEL_ID,{initProgressCallback:p=>{
          const percent=Math.max(0,Math.min(100,Math.round((p.progress||0)*100)));
          if(bar)bar.style.width=percent+"%";if(meter)meter.setAttribute("aria-valuenow",String(percent));
          $("loadStatus").textContent=(p.text||"Загрузка модели Qwen3")+" · "+percent+"%";
        }});
        $("loadStatus").textContent="Qwen3 загружен через WebLLM.";
      }
      setState("Карим готов",true);$("modelRetryBtn").hidden=true;
      $("welcome").hidden=true;$("chat").hidden=false;$("prompt").focus();
      if(!$("messages").children.length)addMessage("assistant","Привет! Я Карим — главный ИИ OxygenGPT. Сейчас подготовлю помощников UNI. ⚛️");
    }catch(err){
      console.error(err);engine=null;setState("Qwen3 не запущен");$("chatModel").textContent="Ошибка запуска Qwen3";
      $("loadStatus").textContent="Не удалось запустить Qwen3: "+(err?.message||"неизвестная ошибка")+". Нажми повторить запуск.";
      $("modelRetryBtn").disabled=false;$("modelRetryBtn").textContent="Повторить запуск Qwen3";
      $("loadBtn").disabled=false;enginePromise=null;
    }
  })();
  return enginePromise;
}

async function* nativeTokenStream(options){
  const queue=[];let finished=false,failure=null,wake=null;
  const listener=await nativeLlama.addListener("token",event=>{if(event.text)queue.push(event.text);if(wake){wake();wake=null;}});
  const messages=options.messages||[];
  const prompt=messages.map(m=>"<|im_start|>"+m.role+"\\n"+m.content+"<|im_end|>\\n").join("")+"<|im_start|>assistant\\n";
  nativeLlama.generate({prompt,maxTokens:options.max_tokens||256,temperature:options.temperature||0.65})
    .then(()=>{finished=true;if(wake){wake();wake=null;}},err=>{failure=err;finished=true;if(wake){wake();wake=null;}});
  try{
    while(!finished||queue.length){
      if(queue.length){const piece=queue.shift();yield {choices:[{delta:{content:piece}}]};continue;}
      await new Promise(resolve=>wake=resolve);
    }
    if(failure)throw failure;
  }finally{listener.remove();}
}


// Проверка запускается автоматически при открытии приложения.
// На Android после успешного обнаружения нативного llama.cpp автоматически
// проверяем наличие GGUF и начинаем первую загрузку Qwen3 без нажатия кнопки.
$("loadStatus").textContent="Проверяю локальный движок OxygenGPT…";
$("loadBtn")?.addEventListener("click",startKarim);
$("modelRetryBtn")?.addEventListener("click",startKarim);
checkDevice().then(async()=>{
  const isAndroidNative=!!(window.Capacitor?.isNativePlatform?.() && window.Capacitor?.Plugins?.LlamaCpp);
  if(!isAndroidNative)return;
  try{
    const plugin=window.Capacitor.Plugins.LlamaCpp;
    const status=await plugin.getStatus();
    if(status.loaded){
      setState("Карим готов",true);
      $("loadStatus").textContent="Qwen3 уже загружен в память. Карим готов.";
      $("modelRetryBtn").hidden=true;
      return;
    }
    $("loadStatus").textContent=status.downloaded
      ?"Qwen3 найден на устройстве. Проверяю SHA-256 и запускаю…"
      :"llama.cpp найден. Автоматически начинаю загрузку Qwen3…";
    await startKarim();
  }catch(error){
    console.error("Автозапуск Qwen3 не удался",error);
    $("loadStatus").textContent="Не удалось автоматически запустить Qwen3: "+(error?.message||"ошибка проверки нативного движка")+". Нажми «Запустить Qwen3».";
  }
}).catch(error=>{
  console.error("Проверка локального движка не завершилась",error);
  $("capability").textContent="Проверка локального движка завершилась ошибкой: "+(error?.message||"неизвестная ошибка");
  $("loadStatus").textContent=$("capability").textContent;
});
