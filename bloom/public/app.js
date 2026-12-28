const $=id=>document.getElementById(id);
const messages=$("messages");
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
function add(role,text){const node=document.createElement("article");node.className="message "+role;node.textContent=text;messages.append(node);messages.scrollTop=messages.scrollHeight;syncWelcome();if(role==="user"){$("greeting").hidden=true;$("quote").hidden=true;$("quoteAuthor").hidden=true}return node}
function speakReply(text){
 if(!voiceMode||!("speechSynthesis" in window))return;
 window.speechSynthesis.cancel();
 const utterance=new SpeechSynthesisUtterance(text);
 utterance.lang="ru-RU";utterance.rate=1;utterance.pitch=1;
 const voices=window.speechSynthesis.getVoices();
 const russian=voices.find(v=>/^ru(-|_)/i.test(v.lang))||voices.find(v=>/russian|рус/i.test(v.name));
 if(russian)utterance.voice=russian;
 $("voiceCaption").textContent="Отвечаю";
 utterance.onend=()=>{if(voiceMode)$("voiceCaption").textContent="Слушаю"};
 window.speechSynthesis.speak(utterance);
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
$("newChat").onclick=()=>{save();activeId=null;messages.replaceChildren();syncWelcome();$("greeting").hidden=false;$("quote").hidden=false;$("quoteAuthor").hidden=false;closeHistory();$("prompt").focus()};
$("plusBtn").onclick=()=>{$("attachMenu").hidden=!$("attachMenu").hidden};
document.querySelectorAll("[data-file]").forEach(b=>b.onclick=()=>{$("attachMenu").hidden=true;const map={camera:"cameraInput",gallery:"galleryInput",files:"filesInput"};$(map[b.dataset.file]).click()});
["cameraInput","galleryInput","filesInput"].forEach(id=>$(id).onchange=()=>{const f=$(id).files[0];if(f){add("user","Выбран файл: "+f.name+" (передача файла модели пока не подключена).");save()}});
$("form").addEventListener("submit",async e=>{
 e.preventDefault();if(busy)return;
 const prompt=$("prompt"),message=prompt.value.trim();if(!message)return;
 prompt.value="";add("user",message);save();busy=true;
 const send=$("sendBtn");send.disabled=true;send.textContent="…";
 const waiting=add("assistant","Bloom думает…");waiting.classList.add("thinking");save();
 try{
  const r=await fetch("/api/chat",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({message}),cache:"no-store"});
  const raw=await r.text();let d={};try{d=JSON.parse(raw)}catch{}
  if(!r.ok)throw new Error(d.error||("Ошибка сервера ("+r.status+")."));
  waiting.classList.remove("thinking");waiting.textContent="";if(d.answer){await typeAnswer(waiting,d.answer);if(voiceMode)speakReply(d.answer)}else waiting.textContent="Сервер получил запрос, но ответ пустой.";
 }catch(err){
  waiting.classList.remove("thinking");waiting.textContent="Не удалось получить ответ: "+(err.message||"проверь подключение и настройки API.");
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
function closeVoice(){voiceMode=false;if(recognition){recognition.stop();recognition=null}if(activeAudio){activeAudio.pause();URL.revokeObjectURL(activeAudio.src);activeAudio=null}$("voiceCloud").classList.remove("voice-speaking")$("voiceScreen").hidden=true}
$("voiceSelect").value=selectedVoice;
$("voiceSelect").onchange=()=>{selectedVoice=$("voiceSelect").value;localStorage.setItem("bloom-voice",selectedVoice);$("voiceCloud").dataset.voice=selectedVoice;previewVoice()};
$("voicePreview").onclick=previewVoice;
$("voiceEnd").onclick=closeVoice;$("voiceClose").onclick=closeVoice;
async function typeAnswer(node,text){
 node.classList.add("typing");
 const speed=12;let i=0;
 await new Promise(resolve=>{const tick=()=>{i=Math.min(text.length,i+Math.max(1,Math.floor(Math.random()*4)+1));node.textContent=text.slice(0,i);messages.scrollTop=messages.scrollHeight;if(i<text.length)setTimeout(tick,speed);else resolve()};tick()});
 node.classList.remove("typing");
}
