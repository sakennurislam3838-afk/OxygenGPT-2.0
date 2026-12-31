// LUNA winter companion: local UI animation only; no claim of real emotions or observation.
(()=>{const boot=()=>{
 const decorateBook=node=>{
  if(node.dataset.memoryAnimated)return;node.dataset.memoryAnimated="1";
  node.classList.add("memory-found");
  const banner=document.createElement("div");banner.className="memory-found-banner";banner.textContent="АААААА! ВСПОМНИЛА! 💡";
  const head=node.querySelector(".memory-notice-head");if(head)head.after(banner);else node.prepend(banner);
 };
 document.querySelectorAll(".memory-notice").forEach(decorateBook);
 const prompt=document.getElementById("prompt"),chatMark=document.querySelector(".composer-chatgpt");
 if(prompt&&chatMark){
  const mirror=document.createElement("div");
  mirror.setAttribute("aria-hidden","true");
  Object.assign(mirror.style,{position:"fixed",left:"-10000px",top:"0",visibility:"hidden",pointerEvents:"none",whiteSpace:"pre-wrap",overflowWrap:"break-word",wordWrap:"break-word"});
  document.body.append(mirror);
  const updateEyes=()=>{
   const active=!!prompt.value.trim();
   chatMark.classList.toggle("is-squinting",active);
   if(!active){chatMark.style.setProperty("--letter-look-x","0px");return}
   const style=getComputedStyle(prompt),rect=prompt.getBoundingClientRect();
   ["font","fontFamily","fontSize","fontWeight","fontStyle","letterSpacing","textTransform","textIndent","lineHeight","paddingTop","paddingRight","paddingBottom","paddingLeft","borderTopWidth","borderRightWidth","borderBottomWidth","borderLeftWidth","boxSizing","width"].forEach(key=>{mirror.style[key]=style[key]});
   mirror.style.height="auto";mirror.style.minHeight="0";mirror.style.maxHeight="none";
   mirror.textContent=prompt.value.slice(0,prompt.selectionStart||0);
   const marker=document.createElement("span");marker.textContent="|";mirror.append(marker);
   const mr=marker.getBoundingClientRect();
   const x=mr.left-rect.left;
   const shift=Math.max(-3,Math.min(3,(x/Math.max(1,rect.width)-.5)*6));
   chatMark.style.setProperty("--letter-look-x",shift.toFixed(2)+"px");
  };
  let raf=0;const schedule=()=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(updateEyes)};
  ["input","keyup","click","select","focus"].forEach(type=>prompt.addEventListener(type,schedule));
  prompt.addEventListener("scroll",schedule,{passive:true});
  window.addEventListener("resize",schedule,{passive:true});
  updateEyes();
 }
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

// Живой значок сбоку от поля ввода
(()=>{
 const form=document.getElementById("form"),prompt=document.getElementById("prompt");
 if(!form||!prompt)return;
 const face='<span class="buddy-face"><span class="buddy-logo"><img src="/emblem.png" alt=""><span class="buddy-eyes"><i></i><i></i></span></span><svg class="buddy-globe" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="20"/><ellipse cx="24" cy="24" rx="9" ry="20"/><path d="M4 24h40M8 13h32M8 35h32"/></svg><img class="buddy-hat" src="/santa-hat.svg" alt=""></span>';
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
