// Новогоднее оформление: само включается с 20 декабря по 10 января
(()=>{
 const d=new Date(),m=d.getMonth(),day=d.getDate();
 if(!((m===11&&day>=20)||(m===0&&day<=10)))return;
 const year=m===11?d.getFullYear()+1:d.getFullYear();
 addEventListener("DOMContentLoaded",()=>{
  document.documentElement.classList.add("ny-season");
  startMusic();
  const layer=document.createElement("div");layer.className="ny";layer.setAttribute("aria-hidden","true");
  const garland=document.createElement("div");garland.className="ny-garland";
  for(let i=0;i<14;i++){const bulb=document.createElement("i");bulb.style.animationDelay=(i%4)*.35+"s";garland.append(bulb)}
  layer.append(garland);
  for(let i=0;i<30;i++){const f=document.createElement("b");f.textContent="❄";f.style.cssText=`left:${Math.random()*100}%;font-size:${8+Math.random()*10}px;opacity:${.35+Math.random()*.5};animation-duration:${8+Math.random()*9}s;animation-delay:-${Math.random()*17}s`;layer.append(f)}
  document.body.append(layer);
  const wish=()=>{const p=document.createElement("div");p.className="ny-wish";p.textContent="🎄 С Новым "+year+" годом!";return p};
  document.getElementById("greeting")?.before(wish());
  document.getElementById("registrationHeadline")?.before(wish());
 });
 // «Jingle Bells» (1857, общественное достояние), синтезируется прямо в браузере
 function startMusic(){
  const screen=document.querySelector(".onboarding");
  const Audio=window.AudioContext||window.webkitAudioContext;
  if(!screen||!Audio)return;
  const F={C:523.25,D:587.33,E:659.25,F:698.46,G:783.99};
  const song="E1 E1 E2 E1 E1 E2 E1 G1 C1 D1 E4 F1 F1 F1 F1 F1 E1 E1 E1 E1 D1 D1 E1 D2 G2".split(" ");
  let ctx=null,timer=null,on=false,muted=false;
  try{muted=localStorage.getItem("bloom-music")==="off"}catch{}
  const button=document.createElement("button");button.type="button";button.className="ny-music";screen.append(button);
  const paint=()=>{button.textContent=on?"🔊 Выключить музыку":"🔈 Включить музыку";button.setAttribute("aria-pressed",on)};
  const play=()=>{
   let t=ctx.currentTime+.05;
   for(const n of song){
    const length=Number(n[1])*.26,o=ctx.createOscillator(),g=ctx.createGain();
    o.type="triangle";o.frequency.value=F[n[0]];
    g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.08,t+.02);g.gain.exponentialRampToValueAtTime(.001,t+length*.95);
    o.connect(g).connect(ctx.destination);o.start(t);o.stop(t+length);t+=length;
   }
   timer=setTimeout(start,(t-ctx.currentTime+1.5)*1000);
  };
  const stop=()=>{on=false;clearTimeout(timer);ctx?.close();ctx=null;paint()};
  function start(){if(on&&ctx)play()}
  const begin=()=>{if(on||screen.hidden)return;ctx=new Audio();on=true;ctx.resume();paint();play()};
  button.onclick=e=>{e.stopPropagation();muted=on;try{localStorage.setItem("bloom-music",muted?"off":"on")}catch{}on?stop():begin()};
  // Браузеры разрешают звук только после касания
  screen.addEventListener("click",()=>{if(!muted)begin()},{once:true});
  new MutationObserver(()=>{if(screen.hidden){stop()}}).observe(screen,{attributes:true,attributeFilter:["hidden"]});
  document.addEventListener("visibilitychange",()=>{if(document.hidden&&on)stop()});
  paint();
 }
})();
