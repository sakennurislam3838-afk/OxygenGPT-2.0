(()=>{
 const root=document.documentElement;
 let theme=null;try{theme=localStorage.getItem("bloom-theme")}catch{}
 if(theme!=="light"&&theme!=="dark")theme=matchMedia("(prefers-color-scheme: light)").matches?"light":"dark";
 const button=document.createElement("button");button.type="button";button.className="theme-toggle";
 const apply=()=>{root.dataset.theme=theme;button.textContent=theme==="light"?"☾":"☀";button.setAttribute("aria-label",theme==="light"?"Включить чёрную тему":"Включить белую тему");document.querySelector('meta[name="theme-color"]')?.setAttribute("content",theme==="light"?"#ffffff":"#07110d")};
 button.onclick=()=>{theme=theme==="light"?"dark":"light";try{localStorage.setItem("bloom-theme",theme)}catch{}apply()};
 apply();
 addEventListener("DOMContentLoaded",()=>document.body.append(button));
})();
