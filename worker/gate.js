// The dashboard and every data route share this boundary. The service proof
// authorizes only the existing scheduled feed operations and their readback.
const Access=(()=>{
 const cookie='__Host-fightlab',lifetime=12*3600,encoder=new TextEncoder()
 const pins={triage:'FIGHTLAB_TRIAGE_PIN',chris:'FIGHTLAB_CHRIS_PIN',zach:'FIGHTLAB_ZACH_PIN'}
 const profiles=Object.keys(pins)
 const avatars=new Set(profiles.map(id=>'/avatars/'+id+'.webp'))
 function zachConfigured(env){
  const code=env.FIGHTLAB_ZACH_PIN
  return /^\d{6}$/.test(code||'')&&code!==env.FIGHTLAB_TRIAGE_PIN&&code!==env.FIGHTLAB_CHRIS_PIN
 }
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
  if(!/^[a-z]+\.\d{10}\.[a-f0-9]{32}\.[a-f0-9]{64}$/.test(raw))return
  const [account,exp,id,sig]=raw.split('.')
  if(!profiles.includes(account)||(account==='zach'&&!zachConfigured(env)))return
  if(+exp<=stamp()||+exp>stamp()+lifetime||!await verify(env.FIGHTLAB_SESSION,'access.'+account+'.'+exp+'.'+id,sig))return
  if(await env.BUCKET.get(revokeKey(id)))return
  return {id,account,expires:+exp}
 }
 async function scheduled(req,path,env){
  if(!/^[0-9a-f]{64}$/.test(env.FIGHTLAB_JOBS||''))return false
  const allowed=req.method==='GET'?/^\/api\/(arbitrage|status|markets|roster|news)$/.test(path):
   req.method==='POST'&&(/^\/api\/refresh\/(markets|history|matrix|moves|roster|news)$/.test(path)||/^\/api\/pulse\/monitor\/[-a-z0-9]{2,16}$/.test(path))
  if(!allowed)return false
  const [ts,sig,extra]=(req.headers.get('X-FightLab-Job')||'').split('.')
  if(extra!==undefined||!/^\d{10}$/.test(ts)||Math.abs(stamp()-Number(ts))>120)return false
  return verify(env.FIGHTLAB_JOBS,ts+'\n'+req.method+'\n'+path,sig||'')
 }
 // Reserve an attempt before comparison. Conditional writes prevent concurrent
 // requests overwriting a newer count. Keep one bounded, rolling window in R2.
 async function admit(req,env,account){
  const key='gate/attempts',b=env.BUCKET,now=stamp()
  const origin=req.headers.get('cf-connecting-ip')||req.headers.get('oai-authenticated-user-id')||'anonymous'
  const who=(await mac(env.FIGHTLAB_SESSION,'visitor:'+account+':'+origin)).slice(0,24)
  const row=await b.get(key)
  const list=(row?await row.json():[]).filter(x=>x.at>now-600)
  if(list.length>=35||list.filter(x=>x.who===who).length>=6)return false
  const update=await b.put(key,JSON.stringify([...list,{at:now,who}]),{onlyIf:row?{etagMatches:row.etag}:{etagDoesNotMatch:'*'}})
  if(!update)return false
  // Release a successful attempt only if no other request has modified the window.
  return ()=>b.put(key,JSON.stringify(list),{onlyIf:{etagMatches:update.etag}})
 }
 async function unlock(req,env){
  if(Number(req.headers.get('Content-Length'))>128)return locked()
  let account,pin
  try{({account,pin}=await req.json())}catch{}
  if(!profiles.includes(account))return locked('Choose an account.',400)
  if(account==='zach'&&!zachConfigured(env))return locked('This account is temporarily unavailable.',503)
  if(typeof pin!=='string'||!/^\d{6}$/.test(pin))return locked('Enter six digits.',400)
  const release=await admit(req,env,account)
  if(!release){
   const r=locked('Too many attempts. Try again in 10 minutes.',429);r.headers.set('Retry-After','600');return r
  }
  const expected=await mac(env.FIGHTLAB_SESSION,'pin:'+env[pins[account]])
  let ok=await verify(env.FIGHTLAB_SESSION,'pin:'+pin,expected)
  // Fork change (BetLab): triage also accepts an optional second PIN from
  // FIGHTLAB_TRIAGE_PIN_2 when bound, so the SysAdmin account has two codes.
  // Ignored unless it is a valid 6-digit code distinct from every other PIN.
  if(!ok&&account==='triage'){
   const alt=env.FIGHTLAB_TRIAGE_PIN_2
   if(/^\d{6}$/.test(alt||'')&&alt!==env[pins.triage]&&alt!==env[pins.chris]&&alt!==env[pins.zach])
    ok=await verify(env.FIGHTLAB_SESSION,'pin:'+pin,await mac(env.FIGHTLAB_SESSION,'pin:'+alt))
  }
  if(!ok)return locked('Incorrect passcode. Try again.')
  // A failed cleanup counts this attempt until it expires, but needn't block a valid login.
  await release().catch(()=>{})
  const prior=await session(req,env)
  if(prior)await env.BUCKET.put(revokeKey(prior.id),String(prior.expires))
  const part=account+'.'+(stamp()+lifetime)+'.'+hex(crypto.getRandomValues(new Uint8Array(16)))
  return reply(part+'.'+await mac(env.FIGHTLAB_SESSION,'access.'+part),lifetime)
 }
 async function fetchGate(req,env,ctx){
  try{
   const url=new URL(req.url),path=url.pathname,method=req.method
   // Never offer a passcode field over HTTP or redirect a credential POST.
   if(url.protocol==='http:'&&!['localhost','127.0.0.1','[::1]'].includes(url.hostname)){
    if(method!=='GET'&&method!=='HEAD')return locked('Use HTTPS to sign in.',403)
    url.protocol='https:'
    return Response.redirect(url.href,308)
   }
   if(method==='POST'&&(req.headers.get('sec-fetch-site')==='cross-site'||!/^application\/json(?:;|$)/i.test(req.headers.get('content-type')||'')))return locked('Invalid request',403)
   if(!env.BUCKET||!/^\d{6}$/.test(env.FIGHTLAB_TRIAGE_PIN||'')||!/^\d{6}$/.test(env.FIGHTLAB_CHRIS_PIN||'')||env.FIGHTLAB_TRIAGE_PIN===env.FIGHTLAB_CHRIS_PIN||!/^[a-f0-9]{64}$/.test(env.FIGHTLAB_SESSION||''))return locked('Access temporarily unavailable.',503)
   if(method==='GET'&&avatars.has(path))return response(bytes(files[path]),'image/webp',200,'public, max-age=3600')
   if(method==='GET'&&/^\/access\/(display|mono|text)\.woff$/.test(path))return response(bytes(files[path]),'font/woff',200,'public, max-age=86400')
   if(method==='GET'&&path==='/access/fightlab.svg')return response(bytes(files[path]),'image/svg+xml',200,'public, max-age=86400')
   if(method==='POST'&&path==='/api/access')return await unlock(req,env)
   const access=await session(req,env)
   // The browser can distinguish a missing cookie from a rejected session.
   // Never return the cookie, the attempted account or details of the signature.
   if(!access&&path==='/api/session'&&method==='GET')
    return json({error:'Dashboard locked',code:token(req)?'session_invalid':'session_missing'},401)
   // A tab opened before an account change must never write into the new session.
   if(req.headers.has('X-FightLab-Account')&&req.headers.get('X-FightLab-Account')!==access?.account)return locked()
   if(method==='POST'&&path==='/api/lock'){
    if(access)await env.BUCKET.put(revokeKey(access.id),String(access.expires))
    return reply()
   }
   if(!access&&!await scheduled(req,path,env)){
    if(path!=='/'||method!=='GET')return locked()
    // A missing or duplicate new PIN must never lock the original accounts out.
    const picker=zachConfigured(env)?lockPage:lockPage.replace('class="profile" data-account="zach"','class="profile" data-account="zach" disabled title="Temporarily unavailable"')
    const page=response(picker,'text/html; charset=utf-8')
    page.headers.set('Content-Security-Policy',"default-src 'none'; img-src 'self'; font-src 'self'; connect-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'")
    page.headers.set('X-Robots-Tag','noindex, nofollow')
    page.headers.set('Vary','Cookie')
    return page
   }
   let owner=''
   if(access&&(path==='/'||path==='/api/session'||path.startsWith('/api/journal')||req.headers.has('X-FightLab-Owner'))){
    const user=req.headers.get('oai-authenticated-user-id')||''
    owner=hex(await crypto.subtle.digest('SHA-256',encoder.encode(JSON.stringify(['fightlab-v2',access.account,user]))))
    if(req.headers.has('X-FightLab-Owner')&&req.headers.get('X-FightLab-Owner')!==owner)return locked()
   }
   if(path==='/api/session')return json({account:access.account,owner,seconds:Math.max(0,access.expires-stamp())})
   const res=await dashboard.fetch(req,env,ctx,access?.account,owner)
   res.headers.set('Cache-Control','private, no-store')
   res.headers.set('X-Robots-Tag','noindex, nofollow')
   res.headers.set('Vary','Cookie')
   return res
  }catch{return locked('Access temporarily unavailable. Try again shortly.',503)}
 }
 return {fetch:fetchGate}
})()
export default Access
