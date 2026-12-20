const $ = (id) => document.getElementById(id);
const form = $("chat-form"), input = $("message"), messages = $("messages");
const welcome = $("welcome"), thinking = $("thinking");
let busy = false, recognition = null, listening = false, voiceEnabled = true;
function addMessage(text, role) {
  const el = document.createElement("div");
  el.className = "message " + role;
  el.textContent = text;
  messages.append(el);
  el.scrollIntoView({behavior:"smooth",block:"nearest"});
}
async function sendMessage(text) {
  const message = String(text || "").trim();
  if (!message || busy) return;
  welcome.hidden = true;
  addMessage(message,"user");
  input.value = "";
  input.style.height = "auto";
  busy = true; thinking.hidden = false;
  try {
    const response = await fetch("/api/chat",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({message})});
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Ошибка запроса");
    const answer = data.reply || data.response || data.message || "Я получил запрос, но ядро пока не вернуло текстовый ответ.";
    addMessage(answer,"bot");
    if (voiceEnabled && $("voice-screen").hidden === false) speak(answer);
  } catch (error) {
    addMessage("Не удалось связаться с ядром: " + error.message,"bot");
  } finally { thinking.hidden = true; busy = false; }
}
form.addEventListener("submit",e=>{e.preventDefault();sendMessage(input.value)});
input.addEventListener("input",()=>{input.style.height="auto";input.style.height=Math.min(input.scrollHeight,130)+"px"});
document.querySelectorAll("[data-prompt]").forEach(b=>b.addEventListener("click",()=>sendMessage(b.dataset.prompt)));
const screen=$("voice-screen"), orb=$("voice-orb"), state=$("voice-state"), caption=$("voice-caption"), transcript=$("voice-transcript"), toggle=$("voice-toggle"), mute=$("voice-mute");
$("voice-open").addEventListener("click",()=>{screen.hidden=false;state.textContent="Oxygen готов";caption.textContent="Нажми на сферу, чтобы начать разговор";});
$("voice-close").addEventListener("click",stopVoice);
function setListening(on){listening=on;orb.classList.toggle("listening",on);state.textContent=on?"Слушаю тебя":"Oxygen готов";caption.textContent=on?"Говори — я тебя слушаю":"Нажми на сферу, чтобы продолжить";toggle.textContent=on?"ОСТАНОВИТЬ":"НАЧАТЬ РАЗГОВОР";}
function stopVoice(){if(recognition){try{recognition.stop()}catch{}}listening=false;orb.classList.remove("listening","speaking");screen.hidden=true;if("speechSynthesis"in window)window.speechSynthesis.cancel();}
function setupRecognition(){
 const SpeechRecognition=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(!SpeechRecognition){state.textContent="Распознавание недоступно";caption.textContent="В этом браузере нет поддержки распознавания речи. Можно пользоваться обычным чатом.";return false;}
 recognition=new SpeechRecognition();recognition.lang="ru-RU";recognition.interimResults=true;recognition.continuous=false;
 recognition.onstart=()=>setListening(true);
 recognition.onresult=e=>{let finalText="",interim="";for(let i=e.resultIndex;i<e.results.length;i++){if(e.results[i].isFinal)finalText+=e.results[i][0].transcript;else interim+=e.results[i][0].transcript;}transcript.textContent=finalText||interim;if(finalText.trim()){setListening(false);sendMessage(finalText.trim());}};
 recognition.onerror=e=>{setListening(false);caption.textContent=e.error==="not-allowed"?"Разреши доступ к микрофону в браузере.":"Не удалось распознать речь. Попробуй ещё раз.";};
 recognition.onend=()=>{if(listening)setListening(false);};
 return true;
}
function startVoice(){if(!recognition&&!setupRecognition())return;if(!recognition)return;try{recognition.start()}catch{caption.textContent="Подожди секунду и попробуй снова.";}}
function toggleVoice(){if(listening){recognition?.stop();setListening(false)}else startVoice()}
orb.addEventListener("click",toggleVoice);orb.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();toggleVoice()}});
toggle.addEventListener("click",toggleVoice);
function speak(text){if(!voiceEnabled||!("speechSynthesis"in window))return;window.speechSynthesis.cancel();const utterance=new SpeechSynthesisUtterance(text);utterance.lang="ru-RU";utterance.rate=.92;utterance.pitch=.82;utterance.onstart=()=>orb.classList.add("speaking");utterance.onend=()=>orb.classList.remove("speaking");utterance.onerror=()=>orb.classList.remove("speaking");window.speechSynthesis.speak(utterance);}
mute.addEventListener("click",()=>{voiceEnabled=!voiceEnabled;mute.textContent="ГОЛОС: "+(voiceEnabled?"ВКЛ":"ВЫКЛ");if(!voiceEnabled&&"speechSynthesis"in window)window.speechSynthesis.cancel();});

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(console.warn));
