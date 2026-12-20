const $ = (id) => document.getElementById(id);
const form=$("chat-form"),input=$("message"),messages=$("messages"),welcome=$("welcome"),thinking=$("thinking");
const modelSelect=$("model-select"),sidebar=$("sidebar"),historyNav=$("chat-history"),screen=$("voice-screen");
let activeTasks=0,recognition=null,listening=false,voiceEnabled=true;
const MODEL_INFO={
 k:{name:"UNI K",color:"#45c8ff",role:"Ты UNI K — универсальный помощник Oxygen. Отвечай ясно, логично и по делу."},
 y:{name:"UNI Y",color:"#a855f7",role:"Ты UNI Y — помощник Oxygen. Разбивай сложные задачи на понятные шаги."},
 c:{name:"UNI C",color:"#00e676",role:"Ты UNI C — помощник Oxygen. Помогай с техническими и структурными задачами."},
 l:{name:"UNI L",color:"#ffb300",role:"Ты UNI L — творческий помощник Oxygen. Предлагай ясные идеи и варианты."},
 j:{name:"JARVIS",color:"#ff334f",role:"Ты JARVIS — голосовой помощник Oxygen. Отвечай естественно и кратко."},
 s:{name:"UNI S",color:"#f4faff",role:"Ты UNI S — интеллектуальный помощник Oxygen. Анализируй запрос и давай продуманные ответы."}
};
function activeModel(){return MODEL_INFO[modelSelect?.value||"k"]||MODEL_INFO.k;}
// OXYGEN AUTO ROUTER: score the intent, then select the best specialist.
function routeModel(message){
 const text=String(message||"").toLowerCase().replace(/ё/g,"е");
 const rules=[
  ["j",[/\\bjarvis\\b|джарвис|голосов(ая|ой) команд|включи|выключи|открой приложение|поставь таймер|напомни|создай напоминан|управляй|запусти/gi]],
  ["c",[/\\b(code|coding|python|javascript|kotlin|java|html|css|sql|api)\\b|код|программирован|напиши скрипт|отлад|исправь ошибк|функци[яию]|компонент|разработ|собери apk/gi]],
  ["y",[/математ|уравнен|вычисл|посчитай|сколько будет|кор(ень|ня)|дроб|геометр|алгебр|\\b(math|equation|calculate|solve)\\b|реши пример|найди значение/gi]],
  ["l",[/напиши рассказ|истори[яю]|стих|сценари|придумай|креатив|слоган|пост для|эссе|\\b(poem|creative|brainstorm)\\b|название бренда|иде[яи] для/gi]],
  ["s",[/сравни|проанализируй|анализ|плюсы и минусы|оцени|суммируй|сделай вывод|\\b(compare|analy[sz]e|pros and cons|summari[sz]e)\\b|исследован|разбер[иь] подробно|стратеги[яю]/gi]]
 ];
 const scores={k:0,y:0,c:0,l:0,j:0,s:0};
 for(const [key,patterns] of rules){
  for(const pattern of patterns){
   const matches=text.match(pattern);
   if(matches)scores[key]+=matches.length*2;
  }
 }
 // Multi-intent technical + analytical requests lean toward analysis only when analysis is explicit.
 if(scores.c&&scores.s)scores.s+=1;
 const specialist=Object.entries(scores).filter(([key])=>key!=="k").sort((a,b)=>b[1]-a[1])[0];
 return specialist&&specialist[1]>0?specialist[0]:"k";
}
function syncModelUI(){
 const model=activeModel(),key=modelSelect?.value||"k";
 document.querySelectorAll(".model-chip").forEach(chip=>chip.classList.toggle("active",chip.dataset.model===key));
 document.querySelectorAll(".atom-wrap").forEach(atom=>{atom.style.setProperty("--model-color",model.color);atom.dataset.model=key;});
 const brandAtom=document.querySelector(".brand-atom");if(brandAtom)brandAtom.style.setProperty("--model-color",model.color);
 if(thinking){const label=thinking.querySelector("em");if(label)label.textContent=model.name+" думает...";}
}
function runAtomIntro(atom){
 if(!atom)return;
 atom.classList.remove("rainbow-intro");
 void atom.offsetWidth;
 atom.classList.add("rainbow-intro");
 window.setTimeout(()=>atom.classList.remove("rainbow-intro"),1900);
}
modelSelect?.addEventListener("change",syncModelUI);
document.querySelectorAll(".model-chip").forEach(chip=>chip.addEventListener("click",()=>{if(modelSelect){modelSelect.value=chip.dataset.model;syncModelUI();}}));
syncModelUI();
runAtomIntro(document.querySelector('.welcome .atom-wrap'));

let nativeRequestId=0;
const nativePending=new Map();
window.OxygenNativeResult=(id,answer)=>{
 const resolve=nativePending.get(id);
 if(resolve){nativePending.delete(id);resolve(answer);}
};
function runLocalAI(message,model){
 return new Promise((resolve,reject)=>{
  if(!window.OxygenNative||!window.OxygenNative.isReady()){reject(new Error("Локальная модель ещё загружается."));return;}
  const id=++nativeRequestId;
  nativePending.set(id,resolve);
  window.OxygenNative.chat(model.role+"\n\nСообщение пользователя: "+message,id);
 });
}
const STORAGE_KEY="oxygen-uni-chat-library-v1";
let chats=[];
try{const saved=JSON.parse(localStorage.getItem(STORAGE_KEY)||"[]");if(Array.isArray(saved))chats=saved;}catch{}
let currentId=chats[0]?.id||null;
function persist(){try{localStorage.setItem(STORAGE_KEY,JSON.stringify(chats));}catch{}}
function currentChat(){return chats.find(c=>c.id===currentId);}
function renderHistory(){
 historyNav.replaceChildren();
 chats.forEach(chat=>{
  const row=document.createElement("div");row.className="history-item"+(chat.id===currentId?" active":"");
  const name=document.createElement("span");name.className="history-name";name.textContent=chat.title||"Новый чат";name.title=name.textContent;
  name.addEventListener("click",()=>openChat(chat.id));
  const del=document.createElement("button");del.className="history-delete";del.type="button";del.textContent="×";del.title="Удалить чат";del.setAttribute("aria-label","Удалить чат");
  del.addEventListener("click",e=>{e.stopPropagation();chats=chats.filter(c=>c.id!==chat.id);if(currentId===chat.id)currentId=chats[0]?.id||null;persist();renderHistory();if(currentId)openChat(currentId);else newChat();});
  row.append(name,del);historyNav.append(row);
 });
}
function ensureChat(){if(!currentChat()){const id=crypto.randomUUID?crypto.randomUUID():String(Date.now());chats.unshift({id,title:"Новый чат",messages:[]});currentId=id;persist();}return currentChat();}
function addMessage(text,role,save=true){
 const el=document.createElement("div");el.className="message "+role;el.textContent=text;messages.append(el);el.scrollIntoView({behavior:"smooth",block:"nearest"});
 if(save){const chat=ensureChat();chat.messages.push({text,role});if(role==="user"&&chat.title==="Новый чат")chat.title=text.slice(0,38)+(text.length>38?"…":"");persist();renderHistory();}
}
function openChat(id){const chat=chats.find(c=>c.id===id);if(!chat)return;currentId=id;messages.replaceChildren();chat.messages.forEach(m=>addMessage(m.text,m.role,false));welcome.hidden=chat.messages.length>0;renderHistory();sidebar.classList.remove("open");}
function newChat(){currentId=null;messages.replaceChildren();welcome.hidden=false;thinking.hidden=true;input.value="";renderHistory();sidebar.classList.remove("open");}
async function sendMessage(text){
 const message=String(text||"").trim();if(!message)return;
 const modelKey=routeModel(message),model=MODEL_INFO[modelKey]||MODEL_INFO.k;
 if(modelSelect){modelSelect.value=modelKey;syncModelUI();}
 ensureChat();welcome.hidden=true;addMessage(message,"user");input.value="";input.style.height="auto";
 activeTasks++;thinking.hidden=false;
 const thinkingAtom=thinking.querySelector(".thinking-atom");
 const label=thinking.querySelector("em");
 thinking.dataset.taskCount=String(activeTasks);
 if(label)label.textContent="Переключение на атом...";
 runAtomIntro(thinkingAtom);
 window.setTimeout(()=>{
  if(label)label.textContent=model.name+" подключен · "+model.name+" думает...";
  thinkingAtom?.style.setProperty("--model-color",model.color);
  thinkingAtom?.classList.add("sending");
 },650);
 try{
  let answer;
  if(window.OxygenNative){
   answer=await runLocalAI(message,model);
  }else{
   const response=await fetch("/api/chat",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({message:model.role+"\\n\\n"+message,model:modelKey})});
   const data=await response.json();if(!response.ok)throw new Error(data.error||"Ошибка запроса");
   answer=data.reply||data.response||data.message||"Я получил запрос, но ядро пока не вернуло текстовый ответ.";
  }
  addMessage(answer,"bot");
  if(voiceEnabled&&screen.hidden===false)speak(answer);
 }catch(error){addMessage("Не удалось связаться с ядром: "+error.message,"bot");}
 finally{
  activeTasks=Math.max(0,activeTasks-1);
  thinking.dataset.taskCount=String(activeTasks);
  if(activeTasks===0){thinking.hidden=true;thinkingAtom?.classList.remove("sending","rainbow-intro");}
  else if(label)label.textContent=activeTasks+" задач выполняются параллельно...";
 }
}
form.addEventListener("submit",e=>{e.preventDefault();sendMessage(input.value);});
input.addEventListener("input",()=>{input.style.height="auto";input.style.height=Math.min(input.scrollHeight,130)+"px";});
document.querySelectorAll("[data-prompt]").forEach(b=>b.addEventListener("click",()=>sendMessage(b.dataset.prompt)));
$("new-chat").addEventListener("click",newChat);
$("sidebar-open").addEventListener("click",()=>sidebar.classList.add("open"));
$("sidebar-close").addEventListener("click",()=>sidebar.classList.remove("open"));
const pricing=$("pricing-screen");
$("open-pricing").addEventListener("click",()=>{pricing.hidden=false;sidebar.classList.remove("open");});
$("pricing-close").addEventListener("click",()=>pricing.hidden=true);
pricing.addEventListener("click",e=>{if(e.target===pricing)pricing.hidden=true;});
document.addEventListener("keydown",e=>{if(e.key==="Escape"){pricing.hidden=true;sidebar.classList.remove("open");}});
const orb=$("voice-orb"),state=$("voice-state"),caption=$("voice-caption"),transcript=$("voice-transcript"),toggle=$("voice-toggle"),mute=$("voice-mute");
$("voice-open").addEventListener("click",()=>{screen.hidden=false;state.textContent="OXYGEN UNI готов";caption.textContent="Нажми на сферу, чтобы начать разговор";});
$("voice-close").addEventListener("click",stopVoice);
function setListening(on){listening=on;orb.classList.toggle("listening",on);state.textContent=on?"Слушаю тебя":"OXYGEN UNI готов";caption.textContent=on?"Говори — я тебя слушаю":"Нажми на сферу, чтобы продолжить";toggle.textContent=on?"ОСТАНОВИТЬ":"НАЧАТЬ РАЗГОВОР";}
function stopVoice(){if(recognition){try{recognition.stop();}catch{}}listening=false;orb.classList.remove("listening","speaking");screen.hidden=true;if("speechSynthesis"in window)window.speechSynthesis.cancel();}
function setupRecognition(){const SpeechRecognition=window.SpeechRecognition||window.webkitSpeechRecognition;if(!SpeechRecognition){state.textContent="Распознавание недоступно";caption.textContent="В этом браузере нет поддержки распознавания речи. Можно пользоваться обычным чатом.";return false;}recognition=new SpeechRecognition();recognition.lang="ru-RU";recognition.interimResults=true;recognition.continuous=false;recognition.onstart=()=>setListening(true);recognition.onresult=e=>{let finalText="",interim="";for(let i=e.resultIndex;i<e.results.length;i++){if(e.results[i].isFinal)finalText+=e.results[i][0].transcript;else interim+=e.results[i][0].transcript;}transcript.textContent=finalText||interim;if(finalText.trim()){setListening(false);sendMessage(finalText.trim());}};recognition.onerror=e=>{setListening(false);caption.textContent=e.error==="not-allowed"?"Разреши доступ к микрофону в браузере.":"Не удалось распознать речь. Попробуй ещё раз.";};recognition.onend=()=>{if(listening)setListening(false);};return true;}
function startVoice(){if(!recognition&&!setupRecognition())return;if(!recognition)return;try{recognition.start();}catch{caption.textContent="Подожди секунду и попробуй снова.";}}
function toggleVoice(){if(listening){recognition?.stop();setListening(false);}else startVoice();}
orb.addEventListener("click",toggleVoice);orb.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();toggleVoice();}});
toggle.addEventListener("click",toggleVoice);
function speak(text){if(!voiceEnabled||!("speechSynthesis"in window))return;window.speechSynthesis.cancel();const utterance=new SpeechSynthesisUtterance(text);utterance.lang="ru-RU";utterance.rate=.88;utterance.pitch=.72;utterance.onstart=()=>orb.classList.add("speaking");utterance.onend=()=>orb.classList.remove("speaking");utterance.onerror=()=>orb.classList.remove("speaking");window.speechSynthesis.speak(utterance);}
mute.addEventListener("click",()=>{voiceEnabled=!voiceEnabled;mute.textContent="ГОЛОС: "+(voiceEnabled?"ВКЛ":"ВЫКЛ");if(!voiceEnabled&&"speechSynthesis"in window)window.speechSynthesis.cancel();});
renderHistory();if(currentId)openChat(currentId);
