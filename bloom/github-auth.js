// Вход через GitHub: нужны GITHUB_CLIENT_ID и GITHUB_CLIENT_SECRET
const crypto=require("crypto");
module.exports=function githubAuth(app,{authPool,ensureAuth,createSession,rateLimit,developerEmail}){
 const id=()=>String(process.env.GITHUB_CLIENT_ID||"").trim(),secret=()=>String(process.env.GITHUB_CLIENT_SECRET||"").trim();
 const cookie={httpOnly:true,secure:true,sameSite:"lax",path:"/api/auth/github"};
 const redirect="https://bloom-q1.onrender.com/api/auth/github/callback";
 app.get("/api/auth/github",rateLimit,(_req,res)=>{
  if(!id()||!secret())return res.redirect("/?login=github_off");
  const state=crypto.randomBytes(24).toString("base64url");
  res.cookie("bloom_gh_state",state,{...cookie,maxAge:600000});
  res.redirect("https://github.com/login/oauth/authorize?"+new URLSearchParams({client_id:id(),redirect_uri:redirect,scope:"read:user user:email",state}));
 });
 app.get("/api/auth/github/callback",rateLimit,async(req,res)=>{
  const state=String(req.query.state||""),saved=req.cookies?.bloom_gh_state,code=String(req.query.code||"");
  res.clearCookie("bloom_gh_state",cookie);
  if(!code||!saved||state!==saved)return res.redirect("/?login=github_failed");
  try{
   await ensureAuth();
   const tokenData=await (await fetch("https://github.com/login/oauth/access_token",{method:"POST",headers:{"Accept":"application/json","Content-Type":"application/json"},body:JSON.stringify({client_id:id(),client_secret:secret(),code,redirect_uri:redirect}),signal:AbortSignal.timeout(10000)})).json();
   if(!tokenData.access_token)throw new Error("no token");
   const api=async url=>{const r=await fetch("https://api.github.com"+url,{headers:{"Authorization":"Bearer "+tokenData.access_token,"User-Agent":"Bloom-Q1","Accept":"application/vnd.github+json"},signal:AbortSignal.timeout(10000)});if(!r.ok)throw new Error("GitHub "+r.status);return r.json()};
   const [user,emails]=await Promise.all([api("/user"),api("/user/emails")]);
   // только подтверждённый основной адрес, чтобы нельзя было войти в чужой аккаунт
   const email=String(emails.find(x=>x.primary&&x.verified)?.email||"").trim().toLowerCase();
   if(!email)throw new Error("no verified email");
   const result=await authPool.query(
    "INSERT INTO bloom_accounts(email,display_name,avatar_url,role,verified_at,last_login_at) VALUES($1,$2,$3,$4,NOW(),NOW()) ON CONFLICT(email) DO UPDATE SET last_login_at=NOW() RETURNING id",
    [email,String(user.name||user.login||"").slice(0,160),String(user.avatar_url||"").slice(0,1000),email===developerEmail?"developer":"user"]);
   await createSession(result.rows[0],res);
   res.redirect("/");
  }catch(err){console.error("GitHub sign-in:",err.message);res.redirect("/?login=github_failed")}
 });
};
