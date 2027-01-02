// LUNA winter companion: local UI animation only; no claim of real emotions or observation.
(()=>{const boot=()=>{
 const decorateBook=node=>{
  if(node.dataset.memoryAnimated)return;node.dataset.memoryAnimated="1";
  node.classList.add("memory-found");
  const banner=document.createElement("div");banner.className="memory-found-banner";banner.textContent="АААААА! ВСПОМНИЛА! 💡";
  const head=node.querySelector(".memory-notice-head");if(head)head.after(banner);else node.prepend(banner);
 };
 document.querySelectorAll(".memory-notice").forEach(decorateBook);
 const messages=document.getElementById("messages");
 if(messages)new MutationObserver(records=>records.forEach(record=>record.addedNodes.forEach(node=>{
  if(node.nodeType!==1)return;if(node.matches?.(".memory-notice"))decorateBook(node);node.querySelectorAll?.(".memory-notice").forEach(decorateBook);
 }))).observe(messages,{childList:true,subtree:true});
};
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",boot,{once:true});else boot();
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
 const img=document.createElement("img");img.src="/emblem.svg?v=draw";img.alt="";
 emblem.append(img);
 const caption=document.createElement("div");caption.className="luna-caption";caption.textContent="LUNA · приветствует тебя";
 stage.append(emblem,caption);card.before(stage);
 };

 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();

// Живой персонаж убран; пустые функции оставлены, чтобы app.js не падал
window.BloomLuna={busy(){},done(){},oops(){},waking(){},awake(){},sleep(){},sleepError(){},listening(){},summon(){},writing(){},finishWriting(){}};
