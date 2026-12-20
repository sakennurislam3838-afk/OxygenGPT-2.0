const $ = (id) => document.getElementById(id);
const form=$("chat-form"),input=$("message"),messages=$("messages"),welcome=$("welcome"),thinking=$("thinking");
const modelSelect=$("model-select"),sidebar=$("sidebar"),historyNav=$("chat-history"),screen=$("voice-screen");
let busy=false,recognition=null,listening=false,voiceEnabled=true;
const MODEL_INFO={
 k:{name:"UNI K",color:"#45c8ff",role:"Ты UNI K — универсальный помощник Oxygen. Отвечай ясно, логично и по делу."},
 y:{name:"UNI Y",color:"#a855f7",role:"Ты UNI Y — помощник Oxygen. Разбивай сложные задачи на понятные шаги."},
 c:{name:"UNI C",color:"#00e676",role:"Ты UNI C — помощник Oxygen. Помогай с техническими и структурными задачами."},
 l:{name:"UNI L",color:"#ffb300",role:"Ты UNI L — творческий помощник Oxygen. Предлагай ясные идеи и варианты."},
 j:{name:"JARVIS",color:"#ff334f",role:"Ты JARVIS — голосовой помощник Oxygen. Отвечай естественно и кратко."},
 s:{name:"UNI S",color:"#f4faff",role:"Ты UNI S — интеллектуальный помощник Oxygen. Анализируй запрос и давай продуманные ответы."}
};
function activeModel(){return MODEL_INFO[modelSelect?.value||"k"]||MODEL_INFO.k;}
// OXYGEN CORE: select one of the six UNI identities for each request.
function routeModel(message){
 const text=String(message||"").toLowerCase();
 if(/(jarvis|джарвис)|голосов(ая|ой) команд|включи|выключи|открой|поставь таймер|позвони/.test(text)) return "j";
 if(/(code|coding|python|javascript|kotlin|java|html|css|sql|код|программ|скрипт|алгоритм|ошибк[аи] в коде)/.test(text)) return "c";
 if(/(математ|математика|реши|уравнен|вычисл|посчитай|сколько будет|корень|дроб|геометр|алгебр|math|equation|calculate|solve|homework|задач[уа] по)/.test(text)) return "y";
 if(/(напиши рассказ|истори[яю]|стих|сценари|придумай|креатив|слоган|пост|эссе|write a story|poem|creative|brainstorm)/.test(text)) return "l";
 if(/(сравни|проанализируй|анализ|плюсы и минусы|оцени|суммируй|сделай вывод|compare|analy[sz]e|pros and cons|summari[sz]e)/.test(text)) return "s";
 return "k";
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
function runLocalAI(message){
 return new Promise((resolve,reject)=>{
  if(!window.OxygenNative||!window.OxygenNative.isReady()){reject(new Error("Локальная модель ещё загружается."));return;}
  const id=++nativeRequestId;
  nativePending.set(id,resolve);
  window.OxygenNative.chat(activeModel().role+"\n\nСообщение пользователя: "+message,id);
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
 const message=String(text||"").trim();if(!message||busy)return;
 if(modelSelect){modelSelect.value=routeModel(message);syncModelUI();}
 ensureChat();welcome.hidden=true;addMessage(message,"user");input.value="";input.style.height="auto";busy=true;thinking.hidden=false;syncModelUI();const thinkingAtom=thinking.querySelector(".thinking-atom");runAtomIntro(thinkingAtom);thinkingAtom?.classList.add("sending");
 try{
  let answer;
  if(window.OxygenNative){
   answer=await runLocalAI(message);
  }else{
   const response=await fetch("/api/chat",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({message:activeModel().role+"\n\n"+message,model:modelSelect?.value||"k"})});
   const data=await response.json();if(!response.ok)throw new Error(data.error||"Ошибка запроса");
   answer=data.reply||data.response||data.message||"Я получил запрос, но ядро пока не вернуло текстовый ответ.";
  }
  addMessage(answer,"bot");
  if(voiceEnabled&&screen.hidden===false)speak(answer);
 }catch(error){addMessage("Не удалось связаться с ядром: "+error.message,"bot");}
 finally{thinking.hidden=true;busy=false;thinking.querySelector(".thinking-atom")?.classList.remove("sending");}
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
