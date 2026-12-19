const MODEL_ID = "Qwen2.5-0.5B-Instruct-q4f16_1-MLC";
const $ = (id) => document.getElementById(id);
let engine = null;
let enginePromise = null;
let deferredInstall = null;
const history = [];
const state = $("engineState");

function setState(label, ready=false){state.innerHTML = '<i></i> ' + label;state.classList.toggle("ready",ready);}
function addMessage(role, content){const el=document.createElement("div");el.className="message "+role;el.textContent=content;$("messages").append(el);$("messages").scrollTop=$("messages").scrollHeight;return el;}

async function checkDevice(){
  const supported = !!navigator.gpu;
  $("capability").textContent = supported
    ? "WebGPU доступен. Модель сможет считать ответы на устройстве."
    : "WebGPU не обнаружен в этом браузере. Попробуй актуальный Chrome; совместимость зависит от телефона.";
  $("loadBtn").disabled = !supported;
  if(!supported) $("loadStatus").textContent="Без WebGPU локальная модель в этом браузере не запустится. Серверный AI API не используется.";
}
checkDevice();

$("loadBtn").addEventListener("click", async()=>{
  if(engine) return;
  if(enginePromise) return enginePromise;
  $("loadBtn").disabled=true;
  $("loadStatus").textContent="Подключаем локальный движок и загружаем файлы модели. Первая загрузка может быть большой.";
  setState("Загрузка модели…");
  enginePromise=(async()=>{
    try{
      const {CreateMLCEngine}=await import("https://esm.run/@mlc-ai/web-llm");
      engine=await CreateMLCEngine(MODEL_ID,{initProgressCallback:(p)=>{
        const pct=Math.round((p.progress||0)*100);
        $("loadStatus").textContent=p.text||("Загрузка модели: "+pct+"%");
      }});
      setState("Локальный ИИ готов",true);
      $("loadStatus").textContent="Модель готова. Запросы обрабатываются прямо на этом устройстве.";
      $("welcome").hidden=true;$("chat").hidden=false;
      $("prompt").focus();
      addMessage("assistant","Привет! Я OxygenGPT. Сейчас я работаю локально в браузере — без внешнего AI API.");
    }catch(err){
      console.error(err);setState("Модель не запущена");
      $("loadStatus").textContent="Не удалось запустить модель: "+(err?.message||"ошибка WebGPU")+". Проверь поддержку WebGPU и свободную память.";
      $("loadBtn").disabled=false;enginePromise=null;
    }
  })();
  return enginePromise;
});

$("chatForm").addEventListener("submit",async(e)=>{
  e.preventDefault();const input=$("prompt");const content=input.value.trim();if(!content||!engine)return;
  input.value="";input.style.height="auto";history.push({role:"user",content});addMessage("user",content);
  const bubble=addMessage("assistant","Думаю…");$("chatForm").querySelector("button").disabled=true;
  try{
    const result=await engine.chat.completions.create({messages:[{role:"system",content:"Ты OxygenGPT — полезный, честный и дружелюбный ИИ-помощник. Отвечай на языке пользователя. Не утверждай, что умеешь выполнять действия, которых не выполнял."},...history.slice(-16)],temperature:0.7,max_tokens:700});
    const answer=result.choices?.[0]?.message?.content||"Не удалось получить ответ.";
    bubble.textContent=answer;history.push({role:"assistant",content:answer});
    try{localStorage.setItem("oxygen-history",JSON.stringify(history.slice(-40)));}catch{}
  }catch(err){bubble.textContent="Ошибка локальной генерации: "+(err?.message||"неизвестная ошибка");}
  $("chatForm").querySelector("button").disabled=false;$("prompt").focus();
});
$("prompt").addEventListener("input",e=>{e.target.style.height="auto";e.target.style.height=Math.min(e.target.scrollHeight,130)+"px";});
$("clearBtn").addEventListener("click",()=>{$("messages").replaceChildren();history.length=0;try{localStorage.removeItem("oxygen-history");}catch{};});
if("serviceWorker" in navigator && location.protocol.startsWith("http")) window.addEventListener("load",()=>navigator.serviceWorker.register("/sw.js").catch(console.warn));
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();deferredInstall=e;$("installBtn").hidden=false;});
$("installBtn").addEventListener("click",async()=>{if(!deferredInstall)return;deferredInstall.prompt();await deferredInstall.userChoice;deferredInstall=null;$("installBtn").hidden=true;});
