// LUNA winter companion: local UI animation only; no claim of real emotions or observation.
(()=>{const boot=()=>{
 const welcome=document.getElementById("welcome");
 if(welcome&&!document.querySelector(".luna-stage")){
  const stage=document.createElement("div");stage.className="luna-stage";stage.setAttribute("aria-label","LUNA — анимированная эмблема");
  const emblem=document.createElement("div");emblem.className="luna-emblem";
  const img=document.createElement("img");img.src="/emblem.png";img.alt="Эмблема";
  const eyes=document.createElement("span");eyes.className="luna-eyes";eyes.innerHTML='<i class="luna-eye"></i><i class="luna-eye"></i>';
  const hat=document.createElement("span");hat.className="luna-hat";hat.textContent="🎅";
  emblem.append(img,eyes,hat);
  const caption=document.createElement("div");caption.className="luna-caption";caption.textContent="LUNA · слушает";
  stage.append(emblem,caption);welcome.prepend(stage);
  const prompt=document.getElementById("prompt");
  if(prompt){const update=()=>{const active=!!prompt.value.trim();stage.classList.toggle("is-thinking",active);caption.textContent=active?"Смотрит, как ты печатаешь…":"LUNA · слушает"};prompt.addEventListener("input",update);update();}
 }
 const decorateBook=node=>{
  if(node.dataset.memoryAnimated)return;node.dataset.memoryAnimated="1";
  node.classList.add("memory-found");
  const banner=document.createElement("div");banner.className="memory-found-banner";banner.textContent="АААААА! ВСПОМНИЛА! 💡";
  const head=node.querySelector(".memory-notice-head");if(head)head.after(banner);else node.prepend(banner);
 };
 document.querySelectorAll(".memory-notice").forEach(decorateBook);
 const prompt=document.getElementById("prompt"),chatMark=document.querySelector(".composer-chatgpt");
 if(prompt&&chatMark){
  const updateSquint=()=>chatMark.classList.toggle("is-squinting",!!prompt.value.trim());
  prompt.addEventListener("input",updateSquint);
  updateSquint();
 }
 const messages=document.getElementById("messages");
 if(messages)new MutationObserver(records=>records.forEach(record=>record.addedNodes.forEach(node=>{
  if(node.nodeType!==1)return;if(node.matches?.(".memory-notice"))decorateBook(node);node.querySelectorAll?.(".memory-notice").forEach(decorateBook);
 }))).observe(messages,{childList:true,subtree:true});
};
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",boot,{once:true});else boot();
  window.BloomLuna={
   waking(){stage.classList.remove("is-awake","is-asleep");stage.classList.add("is-waking");caption.textContent="LUNA · пробуждение…";},
   awake(){stage.classList.remove("is-waking","is-asleep");stage.classList.add("is-awake");caption.textContent="LUNA · проснулась";},
   sleep(){stage.classList.remove("is-waking","is-awake","is-error");stage.classList.add("is-asleep");caption.textContent="LUNA · спит";},
   sleepError(label){stage.classList.remove("is-waking","is-awake","is-asleep");stage.classList.add("is-error");caption.textContent=label||"Error 504 · Сервер спит";},
   listening(){if(stage.classList.contains("is-awake"))caption.textContent="LUNA · слушает";}
  };
  if(localStorage.getItem("bloom-model")==="gpt-6-luna"){stage.classList.add("is-asleep");caption.textContent="LUNA · ждёт вызова";}
 })();

// Registration LUNA: blinking emblem that gently follows pointer/touch movement.
(()=>{const init=()=>{
 const panel=document.getElementById("registrationPanel");
 if(!panel||panel.querySelector(".registration-luna"))return;
 const card=panel.querySelector(".auth-card");
 if(!card)return;
 const stage=document.createElement("div");
 stage.className="registration-luna luna-stage";
 stage.setAttribute("role","img");
 stage.setAttribute("aria-label","Анимированная эмблема LUNA");
 const emblem=document.createElement("div");emblem.className="luna-emblem";
 const img=document.createElement("img");img.src="/emblem.png";img.alt="";
 const eyes=document.createElement("span");eyes.className="luna-eyes";
 eyes.innerHTML='<i class="luna-eye"></i><i class="luna-eye"></i>';
 emblem.append(img,eyes);
 const caption=document.createElement("div");caption.className="luna-caption";caption.textContent="LUNA · приветствует тебя";
 stage.append(emblem,caption);card.before(stage);
 const move=(event)=>{
  const r=emblem.getBoundingClientRect();
  const dx=(event.clientX-(r.left+r.width/2))/(r.width/2);
  const dy=(event.clientY-(r.top+r.height/2))/(r.height/2);
  stage.style.setProperty("--look-x",(Math.max(-1,Math.min(1,dx))*5).toFixed(1)+"px");
  stage.style.setProperty("--look-y",(Math.max(-1,Math.min(1,dy))*4).toFixed(1)+"px");
 };
 const reset=()=>{stage.style.setProperty("--look-x","0px");stage.style.setProperty("--look-y","0px");};
 panel.addEventListener("pointermove",move,{passive:true});
 panel.addEventListener("pointerleave",reset,{passive:true});
 panel.addEventListener("pointercancel",reset,{passive:true});
 };
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();
