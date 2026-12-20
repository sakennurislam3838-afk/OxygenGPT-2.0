const MODEL_ID = "Qwen3-1.7B-q4f16_1-MLC";
const $ = (id) => document.getElementById(id);
let engine = null;
let enginePromise = null;
let deferredInstall = null;
let generating = false;
let stopRequested = false;
let recognition = null;
let speakReplies = true;
let voiceEnabled = false;
let preferredVoiceLanguage = "auto";
let preferredOutputVoice = "auto";
const history = [];
const UNI = window.OxygenUNI;
let activeTeam = UNI?.getSavedTeam?.() || "K";
const state = $("engineState");

function setState(label, ready=false){state.innerHTML='<i></i> '+label;state.classList.toggle("ready",ready);}
function addMessage(role,content){const el=document.createElement("div");el.className="message "+role;el.textContent=content;$("messages").append(el);$("messages").scrollTop=$("messages").scrollHeight;return el;}
function setGenerating(value){generating=value;$("sendBtn").disabled=value;$("stopBtn").hidden=!value;$("prompt").disabled=value;}
function setOrbMode(mode){$("miniOrb").classList.remove("listening","speaking");if(mode)$("miniOrb").classList.add(mode);}
function detectSpeechLanguage(text){
  if(preferredVoiceLanguage!=="auto")return preferredVoiceLanguage;
  if(/[әғқңөұүі]/i.test(text))return "kk-KZ";
  if(/[а-яё]/i.test(text))return "ru-RU";
  if(/[\u0600-\u06FF]/.test(text))return "ar-SA";
  if(/[\u0900-\u097F]/.test(text))return "hi-IN";
  if(/[\u4E00-\u9FFF]/.test(text))return "zh-CN";
  if(/[áéíóúñ¿¡]/i.test(text))return "es-ES";
  if(/[àâçéèêëîïôûùüÿœ]/i.test(text))return "fr-FR";
  if(/[äöüß]/i.test(text))return "de-DE";
  if(/[ğışçöü]/i.test(text))return "tr-TR";
  return "en-GB";
}
function getOutputVoice(lang){
  const voices=window.speechSynthesis.getVoices();
  if(preferredOutputVoice!=="auto"){
    const selected=voices.find(v=>v.voiceURI===preferredOutputVoice);
    if(selected)return selected;
  }
  const prefix=lang.toLowerCase().slice(0,2);
  const candidates=voices.filter(v=>v.lang.toLowerCase().startsWith(prefix));
  return (prefix==="en"?candidates.find(v=>v.lang.toLowerCase().startsWith("en-gb")):null)
    ||candidates.find(v=>/natural|premium|enhanced/i.test(v.name))
    ||candidates.find(v=>/daniel|george|arthur|oliver|male/i.test(v.name))
    ||candidates.find(v=>v.localService)||candidates[0]||null;
}
function refreshOutputVoices(){
  if(!("speechSynthesis" in window))return;
  const select=$("outputVoice");if(!select)return;
  const current=preferredOutputVoice;
  const voices=window.speechSynthesis.getVoices();
  select.replaceChildren(new Option("Автовыбор · стиль JARVIS","auto"));
  voices.forEach(v=>select.add(new Option(v.name+" · "+v.lang,v.voiceURI)));
  select.value=voices.some(v=>v.voiceURI===current)?current:"auto";
}
function speakText(text){
  if(!speakReplies||!("speechSynthesis" in window)||!text)return;
  window.speechSynthesis.cancel();
  const utterance=new SpeechSynthesisUtterance(text);
  utterance.lang=detectSpeechLanguage(text);
  // Original JARVIS-inspired delivery: measured pace and a restrained, lower pitch.
  utterance.rate=0.88;utterance.pitch=0.72;utterance.volume=0.92;
  const voice=getOutputVoice(utterance.lang);if(voice)utterance.voice=voice;
  utterance.onstart=()=>setOrbMode("speaking");
  utterance.onend=()=>setOrbMode("");
  utterance.onerror=()=>setOrbMode("");
  window.speechSynthesis.speak(utterance);
}
if("speechSynthesis" in window){
  refreshOutputVoices();
  window.speechSynthesis.onvoiceschanged=refreshOutputVoices;
}
$("outputVoice").addEventListener("change",e=>{preferredOutputVoice=e.target.value;});
$("voiceTest").addEventListener("click",()=>{
  const sample=preferredVoiceLanguage==="kk-KZ"?"Сәлем. Мен OxygenGPT. Қалай көмектесе аламын?":preferredVoiceLanguage==="en-US"?"Good day. Oxygen systems are ready. How may I assist?":"Здравствуйте. Я OxygenGPT. Системы готовы. Чем могу помочь?";
  speakText(sample);
});
function setupRecognition(){
  const SpeechRecognition=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!SpeechRecognition){$("micBtn").disabled=true;$("voiceStatus").textContent="Распознавание не поддерживается";return;}
  recognition=new SpeechRecognition();recognition.lang=preferredVoiceLanguage==="auto"?"ru-RU":preferredVoiceLanguage;recognition.continuous=false;recognition.interimResults=true;
  recognition.onstart=()=>{recognition.lang=preferredVoiceLanguage==="auto"?"ru-RU":preferredVoiceLanguage;$("voiceStatus").textContent=preferredVoiceLanguage==="auto"?"Слушаю… (авто — базовый язык русский)":"Слушаю…";$("micBtn").classList.add("active");setOrbMode("listening");};
  recognition.onresult=e=>{let finalText="";let interim="";for(let i=e.resultIndex;i<e.results.length;i++){const t=e.results[i][0].transcript;if(e.results[i].isFinal)finalText+=t;else interim+=t;}$("prompt").value=(finalText||interim).trim();};
  recognition.onerror=e=>{$("voiceStatus").textContent=e.error==="not-allowed"?"Разреши доступ к микрофону":"Ошибка микрофона: "+e.error;};
  recognition.onend=()=>{$("micBtn").classList.remove("active");setOrbMode("");if($("voiceStatus").textContent==="Слушаю…")$("voiceStatus").textContent="Голос готов";};
}
setupRecognition();
$("voiceLanguage").addEventListener("change",e=>{preferredVoiceLanguage=e.target.value;if(recognition)recognition.lang=preferredVoiceLanguage==="auto"?"ru-RU":preferredVoiceLanguage;$("voiceStatus").textContent=preferredVoiceLanguage==="auto"?"Авто: язык ответа определяется по тексту":"Язык речи: "+e.target.options[e.target.selectedIndex].text;});

async function checkDevice(){
  const supported=!!navigator.gpu;
  const memory=navigator.deviceMemory||0;
  const cores=navigator.hardwareConcurrency||0;
  let note=supported?"WebGPU доступен. Вычисления будут выполняться на устройстве.":"WebGPU не обнаружен. Попробуй актуальный Chrome; поддержка зависит от телефона.";
  if(memory&&memory<6) note+=" У браузера мало доступной памяти — модель может не загрузиться.";
  else if(cores&&cores<=4) note+=" Устройство может генерировать медленно.";
  $("capability").textContent=note;
  $("loadBtn").disabled=!supported;
  if(!supported)$("loadStatus").textContent="Без WebGPU эта локальная модель в браузере не запустится. Серверный AI API не используется.";
}
checkDevice().then(()=>{ if(navigator.gpu) $("loadBtn").click(); });

$("loadBtn").addEventListener("click",async()=>{
  if(engine||enginePromise)return;
  $("loadBtn").disabled=true;$("loadStatus").textContent="Загружаем локальный движок и модель. Первая загрузка может занять время и потребовать много памяти.";setState("Загрузка модели…");
  enginePromise=(async()=>{
    try{
      const {CreateMLCEngine}=await import("https://esm.run/@mlc-ai/web-llm");
      engine=await CreateMLCEngine(MODEL_ID,{initProgressCallback:p=>{$("loadStatus").textContent=p.text||("Загрузка модели: "+Math.round((p.progress||0)*100)+"%");}});
      setState("Karim готов · локальный ИИ",true);$("loadStatus").textContent="Karim готов. Остальные UNI-профили доступны через переключатель.";
      $("welcome").hidden=true;$("chat").hidden=false;$("prompt").focus();
      addMessage("assistant","Привет! Я Karim — основная универсальная команда Oxygen. Остальные UNI-профили можно выбрать сверху.");
    }catch(err){
      console.error(err);setState("Модель не запущена");$("loadStatus").textContent="Не удалось запустить модель: "+(err?.message||"ошибка WebGPU")+". Проверь поддержку WebGPU и свободную память.";
      $("loadBtn").disabled=false;enginePromise=null;
    }
  })();
  await enginePromise;
});

$("chatForm").addEventListener("submit",async e=>{
  e.preventDefault();const input=$("prompt");const content=input.value.trim();if(!content||!engine||generating)return;
  input.value="";input.style.height="auto";history.push({role:"user",content});addMessage("user",content);
  const bubble=addMessage("assistant","");setGenerating(true);stopRequested=false;
  let answer="";
  let sourceResults=[];
  try{
    if(UNI?.shouldSearch?.(content)){
      $("webStatus").textContent="Ищу в Wikipedia…";
      try{ sourceResults=await UNI.searchWeb(content); }
      catch(searchError){ console.warn("Web search unavailable",searchError); $("webStatus").textContent="Поиск временно недоступен"; }
    }
    const webContext=sourceResults.map((item,i)=>(i+1)+". "+item.title+" — "+item.snippet+" ("+item.url+")").join("\n");
    const systemPrompt=UNI?.buildSystemPrompt?.(activeTeam,webContext) || "Ты Oxygen, честный ИИ-помощник.";
    const stream=await engine.chat.completions.create({
      messages:[{role:"system",content:systemPrompt},...history.slice(-12)],
      temperature:0.65,max_tokens:256,stream:true
    });
    for await(const chunk of stream){
      const piece=chunk.choices?.[0]?.delta?.content||"";
      if(piece){answer+=piece;bubble.textContent=answer;$("messages").scrollTop=$("messages").scrollHeight;}
      if(stopRequested)break;
    }
    if(answer){
      if(sourceResults.length){ answer+="\n\nИсточники:\n"+sourceResults.map((item,i)=>(i+1)+". "+item.title+" — "+item.url).join("\n"); bubble.textContent=answer; }
      history.push({role:"assistant",content:answer});speakText(answer);
    } else bubble.textContent=stopRequested?"Генерация остановлена.":"Модель не вернула ответ.";
    $("webStatus").textContent=sourceResults.length?"Найдено источников: "+sourceResults.length:"Веб-поиск: Wikipedia";
    try{localStorage.setItem("oxygen-history",JSON.stringify(history.slice(-30)));}catch{}
  }catch(err){
    $("webStatus").textContent="Веб-поиск: Wikipedia";
    bubble.textContent=answer?answer+"\n\n[Генерация остановлена]":"Ошибка локальной генерации: "+(err?.message||"неизвестная ошибка");
  }finally{setGenerating(false);$("prompt").disabled=false;$("prompt").focus();}
});

$("stopBtn").addEventListener("click",()=>{
  if(!generating)return;stopRequested=true;
  try{engine?.interruptGenerate?.();}catch(err){console.warn("Interrupt not available",err);}
  $("stopBtn").disabled=true;$("stopBtn").textContent="Остановка…";
  setTimeout(()=>{$("stopBtn").disabled=false;$("stopBtn").textContent="Стоп";},700);
});
$("prompt").addEventListener("input",e=>{e.target.style.height="auto";e.target.style.height=Math.min(e.target.scrollHeight,130)+"px";});
$("clearBtn").addEventListener("click",()=>{$("messages").replaceChildren();history.length=0;try{localStorage.removeItem("oxygen-history");}catch{}});
if("serviceWorker"in navigator&&location.protocol.startsWith("http"))window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(console.warn));
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();deferredInstall=e;$("installBtn").hidden=false;});
$("installBtn").addEventListener("click",async()=>{if(!deferredInstall)return;deferredInstall.prompt();await deferredInstall.userChoice;deferredInstall=null;$("installBtn").hidden=true;});
document.addEventListener("visibilitychange",()=>{
  if(document.hidden&&generating){stopRequested=true;try{engine?.interruptGenerate?.();}catch{}}
});

$("micBtn").addEventListener("click",()=>{
  if(!recognition)return;
  try{if($("micBtn").classList.contains("active"))recognition.stop();else recognition.start();}
  catch(err){$("voiceStatus").textContent="Микрофон сейчас занят";}
});
$("speakToggle").addEventListener("click",()=>{
  speakReplies=!speakReplies;$("speakToggle").classList.toggle("active",speakReplies);
  $("speakToggle").innerHTML=speakReplies?"<span>◖</span> Озвучивать ответы":"<span>◖</span> Без озвучки";
  if(!speakReplies&&"speechSynthesis"in window)window.speechSynthesis.cancel();
});

 
// Orbital attachment picker: files remain local in this browser session.
const atomLauncher=$("atomLauncher");
const selectedAttachments=[];
function closeAtom(){atomLauncher.classList.remove("open");$("atomBtn").setAttribute("aria-expanded","false");}
$("atomBtn").addEventListener("click",()=>{const open=atomLauncher.classList.toggle("open");$("atomBtn").setAttribute("aria-expanded",String(open));$("attachmentHint").textContent=open?"Выбери фото или файл":"Атом вложений · нажми на центр";});
$("photoBtn").addEventListener("click",()=>{$("photoInput").click();closeAtom();});
$("fileBtn").addEventListener("click",()=>{$("fileInput").click();closeAtom();});
function renderAttachments(){
 const wrap=$("attachmentPreview");wrap.replaceChildren();wrap.hidden=selectedAttachments.length===0;
 selectedAttachments.forEach((file,index)=>{
  const chip=document.createElement("div");chip.className="attachment-chip";
  if(file.type.startsWith("image/")){const img=document.createElement("img");img.alt="Предпросмотр "+file.name;const reader=new FileReader();reader.onload=()=>{img.src=reader.result;};reader.readAsDataURL(file);chip.append(img);}
  const name=document.createElement("span");name.textContent=file.name;chip.append(name);
  const remove=document.createElement("button");remove.type="button";remove.textContent="×";remove.setAttribute("aria-label","Удалить "+file.name);remove.addEventListener("click",()=>{selectedAttachments.splice(index,1);renderAttachments();});chip.append(remove);wrap.append(chip);
 });
 if(selectedAttachments.length){const note=document.createElement("div");note.className="attachment-note";note.textContent="Фото и файлы можно выбрать и просмотреть; текущая текстовая модель пока не анализирует их содержимое.";wrap.append(note);}
}
function addSelectedFiles(files){for(const file of Array.from(files||[])){if(selectedAttachments.length>=5)break;selectedAttachments.push(file);}renderAttachments();$("attachmentHint").textContent=selectedAttachments.length?"Выбрано: "+selectedAttachments.length+" · до 5 файлов":"Атом вложений · нажми на центр";}
$("photoInput").addEventListener("change",e=>{addSelectedFiles(e.target.files);e.target.value="";});
$("fileInput").addEventListener("change",e=>{addSelectedFiles(e.target.files);e.target.value="";});
\nwindow.addEventListener("oxygen:teamchange", event => {\n  activeTeam = event.detail.key;\n  const modelLabel = $("chatModel");\n  if (modelLabel) modelLabel.textContent = "UNI " + event.detail.key + " · " + event.detail.name + " · общий локальный движок";\n});\n
window.addEventListener("oxygen:teamchange", event => {
  activeTeam = event.detail.key;
  const modelLabel = $("chatModel");
  if (modelLabel) modelLabel.textContent = "UNI " + event.detail.key + " · " + event.detail.name + " · общий локальный движок";
});
