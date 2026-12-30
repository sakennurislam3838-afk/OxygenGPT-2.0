// Пословицы на входе: печатаются, стираются и сменяются
addEventListener("DOMContentLoaded",()=>{
 const after=document.querySelector(".registration-subtitle");if(!after)return;
 const list=["Терпение и труд всё перетрут.","Ученье — свет, а неученье — тьма.","Капля камень точит.","Семь раз отмерь, один раз отрежь.","Білім — таусылмас кен.","Дорогу осилит идущий."];
 const line=document.createElement("p");line.className="proverb";line.setAttribute("aria-hidden","true");
 const text=document.createElement("span");line.append(text);after.after(line);
 let i=0,n=0,erasing=false;
 (function tick(){
  const value=list[i];
  n+=erasing?-1:1;text.textContent=value.slice(0,n);
  let wait=erasing?30:65;
  if(!erasing&&n===value.length){erasing=true;wait=2200}
  else if(erasing&&n===0){erasing=false;i=(i+1)%list.length;wait=400}
  setTimeout(tick,wait);
 })();
});
