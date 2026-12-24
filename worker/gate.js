// The dashboard and every data route share this boundary. The service proof
// authorizes only the existing scheduled feed operations and their readback.
const Access=(()=>{
 const cookie='__Host-fightlab',lifetime=12*3600,encoder=new TextEncoder()
 const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('')
 const bytesOf=s=>Uint8Array.from(s.match(/../g)||[],x=>parseInt(x,16))
 const keyOf=s=>crypto.subtle.importKey('raw',encoder.encode(s),{name:'HMAC',hash:'SHA-256'},false,['sign','verify'])
 const mac=async (key,s)=>hex(await crypto.subtle.sign('HMAC',await keyOf(key),encoder.encode(s)))
 const verify=async(key,s,sig)=>/^[a-f0-9]{64}$/.test(sig)&&crypto.subtle.verify('HMAC',await keyOf(key),bytesOf(sig),encoder.encode(s))
 const locked=(message='Dashboard locked',code=401)=>json({error:message},code)
 const sessionCookie=(value,age)=>cookie+'='+value+'; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age='+age
 const reply=(value='',maxAge=0)=>{
  const r=json({ok:true,seconds:maxAge})
  r.headers.set('Set-Cookie',sessionCookie(value,maxAge))
  return r
 }
 const token=req=>(req.headers.get('Cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1)||''
 const revokeKey=id=>'gate/revoked/'+id
 const stamp=()=>Math.floor(Date.now()/1000)
 async function session(req,env){
  const raw=token(req)
  if(!/^\d{10}\.[a-f0-9]{32}\.[a-f0-9]{64}$/.test(raw))return
  const [exp,id,sig]=raw.split('.')
  if(+exp<=stamp()||+exp>stamp()+lifetime||!await verify(env.FIGHTLAB_SESSION,'access.'+exp+'.'+id,sig))return
  if(await env.BUCKET.get(revokeKey(id)))return
  return {id,expires:+exp}
 }
 async function scheduled(req,path,env){
  if(!/^[0-9a-f]{64}$/.test(env.FIGHTLAB_JOBS||''))return false
  const allowed=req.method==='GET'?/^\/api\/(arbitrage|status|markets|roster|news)$/.test(path):
   req.method==='POST'&&/^\/api\/refresh\/(markets|history|matrix|moves|roster|news)$/.test(path)
  if(!allowed)return false
  const [ts,sig,extra]=(req.headers.get('X-FightLab-Job')||'').split('.')
  if(extra!==undefined||!/^\d{10}$/.test(ts)||Math.abs(stamp()-Number(ts))>120)return false
  return verify(env.FIGHTLAB_JOBS,ts+'\n'+req.method+'\n'+path,sig||'')
 }
 // Reserve an attempt before comparison. Conditional writes prevent concurrent
 // requests overwriting a newer count. Keep one bounded, rolling window in R2.
 async function admit(req,env){
  const key='gate/attempts',b=env.BUCKET,now=stamp()
  const origin=req.headers.get('cf-connecting-ip')||req.headers.get('oai-authenticated-user-id')||'anonymous'
  const who=(await mac(env.FIGHTLAB_SESSION,'visitor:'+origin)).slice(0,24)
  const row=await b.get(key)
  const list=(row?await row.json():[]).filter(x=>x.at>now-600)
  if(list.length>=35||list.filter(x=>x.who===who).length>=6)return false
  const update=await b.put(key,JSON.stringify([...list,{at:now,who}]),{onlyIf:row?{etagMatches:row.etag}:{etagDoesNotMatch:'*'}})
  return !!update
 }
 async function unlock(req,env){
  if(Number(req.headers.get('Content-Length'))>128)return locked()
  let pin
  try{pin=(await req.json())?.pin}catch{}
  if(typeof pin!=='string'||!/^\d{6}$/.test(pin))return locked('Enter six digits.',400)
  if(!await admit(req,env)){
   const r=locked('Too many attempts. Try again in 10 minutes.',429);r.headers.set('Retry-After','600');return r
  }
  const expected=await mac(env.FIGHTLAB_SESSION,'pin:'+env.FIGHTLAB_PIN)
  if(!await verify(env.FIGHTLAB_SESSION,'pin:'+pin,expected))return locked('Incorrect passcode. Try again.')
  const part=(stamp()+lifetime)+'.'+hex(crypto.getRandomValues(new Uint8Array(16)))
  return reply(part+'.'+await mac(env.FIGHTLAB_SESSION,'access.'+part),lifetime)
 }
 async function fetchGate(req,env,ctx){
  try{
   const url=new URL(req.url),path=url.pathname,method=req.method
   if(method==='POST'&&(req.headers.get('sec-fetch-site')==='cross-site'||!/^application\/json(?:;|$)/i.test(req.headers.get('content-type')||'')))return locked('Invalid request',403)
   if(!env.BUCKET||!/^\d{6}$/.test(env.FIGHTLAB_PIN||'')||!/^[a-f0-9]{64}$/.test(env.FIGHTLAB_SESSION||''))return locked('Access temporarily unavailable.',503)
   if(method==='POST'&&path==='/api/access')return await unlock(req,env)
   const access=await session(req,env)
   if(method==='POST'&&path==='/api/lock'){
    if(access)await env.BUCKET.put(revokeKey(access.id),String(access.expires))
    return reply()
   }
   if(!access&&!await scheduled(req,path,env)){
    if(path!=='/'||method!=='GET')return locked()
    const page=response(lockPage,'text/html; charset=utf-8')
    page.headers.set('Content-Security-Policy',"default-src 'none'; connect-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'")
    page.headers.set('X-Robots-Tag','noindex, nofollow')
    return page
   }
   if(path==='/api/session')return json({seconds:Math.max(0,access.expires-stamp())})
   const res=await dashboard.fetch(req,env,ctx)
   res.headers.set('Cache-Control','private, no-store')
   res.headers.set('X-Robots-Tag','noindex, nofollow')
   res.headers.set('Vary','Cookie')
   return res
  }catch{return locked('Access temporarily unavailable. Try again shortly.',503)}
 }
 return {fetch:fetchGate}
})()
export default Access
