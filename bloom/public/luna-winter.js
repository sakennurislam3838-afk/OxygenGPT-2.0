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
 const img=document.createElement("img");img.src="https://upload.wikimedia.org/wikipedia/commons/6/66/OpenAI_logo_2025_%28symbol%29.svg";img.alt="";
 emblem.append(img);
 const caption=document.createElement("div");caption.className="luna-caption";caption.textContent="LUNA · приветствует тебя";
 stage.append(emblem,caption);card.before(stage);

 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();

// Живой значок сбоку от поля ввода
(()=>{
 const form=document.getElementById("form"),prompt=document.getElementById("prompt");
 if(!form||!prompt)return;
 const face='<span class="buddy-face"><span class="buddy-logo"><img src="https://upload.wikimedia.org/wikipedia/commons/6/66/OpenAI_logo_2025_%28symbol%29.svg" alt=""></span><svg class="buddy-globe" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="20"/><ellipse cx="24" cy="24" rx="9" ry="20"/><path d="M4 24h40M8 13h32M8 35h32"/></svg><img class="buddy-hat" src="/santa-hat.svg" alt=""></span>';
 const buddy=document.createElement("div");buddy.className="buddy";buddy.setAttribute("aria-live","polite");
 buddy.innerHTML='<span class="buddy-label"></span>'+face;
 const messages=document.getElementById("messages");
 if(!messages)return;
 messages.after(buddy);
 const label=buddy.querySelector(".buddy-label");
 let mode="idle",asleep=localStorage.getItem("bloom-model")==="gpt-6-luna"?false:null,timer,searchTimer;
 const texts={typing:"Смотрит, как ты печатаешь…",search:"Поиск в интернете…",think:"Думает…",happy:"Готово!",sad:"Ой, не получилось",wake:"Просыпается…",sleep:"Спит"};
 const set=(next,text,back)=>{clearTimeout(timer);mode=next;buddy.dataset.mood=next;label.textContent=text||texts[next]||"";if(next!=="idle")requestAnimationFrame(()=>window.scrollChatToBottom?.());if(back)timer=setTimeout(rest,back)};
 const rest=()=>set(prompt.value.trim()?"typing":"idle");
 const makeFace=()=>{const el=document.createElement("div");el.className="buddy buddy-inline";el.dataset.mood="typing";el.innerHTML=face;return el;};
 form.addEventListener("submit",()=>setTimeout(()=>{if(mode==="typing"&&!prompt.value.trim())rest()}));
 prompt.addEventListener("input",()=>{if(!["search","think","wake"].includes(mode))rest()});
 window.BloomLuna={
  busy(search){clearTimeout(searchTimer);set("think");if(search)searchTimer=setTimeout(()=>{if(mode==="think")set("search")},650)},
  done(){clearTimeout(searchTimer);if(mode!=="sad")rest()},
  oops(){set("sad","",4000)},
  waking(){set("wake")},
  awake(){rest()},
  sleep(){set("sleep","",2500)},
  sleepError(text){set("sad",text,5000)},
  listening(){rest()},
  writing(node){let text=node.querySelector(".luna-answer-text");if(!text){const mini=makeFace();node.prepend(mini);text=document.createElement("span");text.className="luna-answer-text";node.append(text)}return text;},
  finishWriting(node){const mini=node.querySelector(".buddy-inline");if(mini)mini.dataset.mood="idle";},
  summon(node){const mini=makeFace();mini.dataset.mood=node.classList.contains("luna-wakeup-error")?"sad":"happy";node.prepend(mini);setTimeout(()=>{if(mini.dataset.mood==="happy")mini.dataset.mood="idle"},2500)}
 };
 set("idle");
})();
