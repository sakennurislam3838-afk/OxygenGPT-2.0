// Новогоднее оформление: само включается с 20 декабря по 10 января
(()=>{
 const d=new Date(),m=d.getMonth(),day=d.getDate();
 if(!((m===11&&day>=20)||(m===0&&day<=10)))return;
 const year=m===11?d.getFullYear()+1:d.getFullYear();
 addEventListener("DOMContentLoaded",()=>{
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
})();
