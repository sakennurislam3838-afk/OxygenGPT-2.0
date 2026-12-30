// Картинки товара: берём главное фото (og:image) со страниц, найденных Gemini
const dns = require("dns").promises;
const net = require("net");
const blocked = new net.BlockList();
[["0.0.0.0",8],["10.0.0.0",8],["100.64.0.0",10],["127.0.0.0",8],["169.254.0.0",16],["172.16.0.0",12],["192.168.0.0",16],["224.0.0.0",3]].forEach(([a,p])=>blocked.addSubnet(a,p,"ipv4"));

// Открываем только публичные https-адреса, чтобы сервер не ходил во внутреннюю сеть
async function isPublic(url){
 if(url.protocol!=="https:")return false;
 const list=await dns.lookup(url.hostname,{all:true,family:0});
 return list.length>0&&list.every(x=>x.family===4?!blocked.check(x.address,"ipv4"):/^[23]/.test(x.address));
}

async function pageImage(start){
 let url=new URL(start);
 const signal=AbortSignal.timeout(5000);
 for(let hop=0;hop<5;hop++){
  if(!await isPublic(url))return null;
  const r=await fetch(url,{redirect:"manual",signal,headers:{"User-Agent":"Mozilla/5.0 (compatible; BloomBot/1.0)","Accept":"text/html"}});
  if(r.status>=300&&r.status<400&&r.headers.get("location")){await r.body?.cancel();url=new URL(r.headers.get("location"),url);continue}
  if(!r.ok||!String(r.headers.get("content-type")).includes("text/html")){await r.body?.cancel();return null}
  let html="";const decoder=new TextDecoder();
  for await(const chunk of r.body){html+=decoder.decode(chunk,{stream:true});if(html.length>400000||html.includes("</head>"))break}
  for(const tag of html.match(/<meta\s[^>]*>/gi)||[]){
   if(!/(property|name)\s*=\s*["'](og:image|twitter:image)["']/i.test(tag))continue;
   const value=tag.match(/content\s*=\s*["']([^"']+)["']/i)?.[1];
   if(!value)continue;
   const image=new URL(value.replace(/&amp;/g,"&"),url);
   return image.protocol==="https:"?{image:image.href,url:url.href}:null;
  }
  return null;
 }
 return null;
}

module.exports=async function findImages(results){
 const found=await Promise.all(results.map(async item=>{
  try{const hit=await pageImage(item.url);return hit?{...hit,title:item.title}:null}catch{return null}
 }));
 return [...new Map(found.filter(Boolean).map(x=>[x.image,x])).values()];
};
