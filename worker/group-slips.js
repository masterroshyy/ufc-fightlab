// Group paper slips (fork addition, BetLab): the Best Bets page's
// "Place these paper bets" button saves the generated slip as the
// account's own paper portfolio entry, and the Paper results view
// reads the list back. Identity comes from the gate-verified
// session (the account argument the gate passes in), never from
// the payload, so one account can never see or touch another's
// slips. Storage prefers a real Cloudflare KV namespace
// (env.SLIPS_KV, created and bound by the deploy tooling) and
// falls back to his BUCKET store — on this account a per-isolate
// in-memory shim, so the GET response names the store in use and
// the fallback is never silent. One JSON doc per account with
// journal-style versioning and conditional writes.
const GroupSlips=(()=>{
 const MAX_SLIPS=200,MAX_LINES=16
 const storeOf=env=>env.SLIPS_KV?{kind:'kv',ns:env.SLIPS_KV}:env.BUCKET?{kind:'bucket',ns:env.BUCKET}:null
 const keyOf=account=>'slips/v1/'+account+'.json'
 const newId=()=>Date.now().toString(36)+Array.from(crypto.getRandomValues(new Uint8Array(5)),x=>x.toString(16).padStart(2,'0')).join('')
 async function readDoc(st,account){
  if(st.kind==='kv'){
   const v=await st.ns.get(keyOf(account),'json')
   return {doc:v&&Array.isArray(v.slips)?v:{version:0,slips:[]},etag:null}
  }
  const obj=await st.ns.get(keyOf(account))
  if(!obj)return {doc:{version:0,slips:[]},etag:null}
  const v=await obj.json()
  return {doc:v&&Array.isArray(v.slips)?v:{version:0,slips:[]},etag:obj.etag}
 }
 async function writeDoc(st,account,doc,etag){
  if(st.kind==='kv'){await st.ns.put(keyOf(account),JSON.stringify(doc));return true}
  const written=await st.ns.put(keyOf(account),JSON.stringify(doc),{onlyIf:etag?{etagMatches:etag}:{etagDoesNotMatch:'*'}})
  return written!==null&&written!==undefined
 }
 function validLine(l){
  return !!l&&Number.isSafeInteger(l.pick_id)&&l.pick_id>0
   &&typeof l.selection==='string'&&l.selection.length>0&&l.selection.length<120
   &&typeof l.opponent==='string'&&l.opponent.length<120
   &&(l.sport===undefined||typeof l.sport==='string'&&l.sport.length<40)
   &&Number.isFinite(l.stake)&&l.stake>0&&l.stake<=100000
   &&Number.isFinite(l.odds_decimal)&&l.odds_decimal>1&&l.odds_decimal<1000
   &&Number.isFinite(l.odds_american)&&Math.abs(l.odds_american)>=100&&Math.abs(l.odds_american)<=100000
   &&typeof l.starts_at==='string'&&!Number.isNaN(Date.parse(l.starts_at))
 }
 function validSlip(s){
  if(!s||!Array.isArray(s.lines)||!s.lines.length||s.lines.length>MAX_LINES)return false
  if(!s.lines.every(validLine))return false
  if(new Set(s.lines.map(l=>l.pick_id)).size!==s.lines.length)return false
  if(!Number.isFinite(s.total_in)||s.total_in<=0)return false
  if(Math.abs(s.lines.reduce((a,l)=>a+l.stake,0)-s.total_in)>0.011)return false
  if(typeof s.feed_generated_at!=='string'||!s.feed_generated_at.length||s.feed_generated_at.length>40)return false
  return true
 }
 // Duplicate guard: the same account placing the same generated
 // slip (same feed state, same amount, same picks at the same
 // stakes and prices) gets the existing slip back, not a copy.
 const sigOf=s=>s.feed_generated_at+'|'+(+s.total_in).toFixed(2)+'|'+s.lines.map(l=>l.pick_id+':'+l.stake+':'+l.odds_decimal).sort().join(',')
 // Removal guard: a slip may only be removed while every line is
 // still pending. Grading joins the feed's settled list by
 // pick_id — the same source the Paper results dashboard grades
 // from, baked into this bundle as web['/feed.json']. If the
 // feed cannot be read, removal refuses rather than guessing:
 // an unverifiable slip is not removable.
 function settledPickIds(){
  try{
   const raw=(typeof web!=='undefined'&&web)?web['/feed.json']:null
   if(!raw)return null
   const f=JSON.parse(raw),s=new Set()
   for(const b of (f&&f.settled)||[])if(b&&b.pick_id!=null)s.add(b.pick_id)
   return s
  }catch{return null}
 }
 async function route(req,url,env,account){
  if(!account)return json({error:'Sign in first.'},403)
  const st=storeOf(env)
  if(!st)return json({error:'Slip storage unavailable.'},503)
  if(req.method==='GET'){
   const {doc}=await readDoc(st,account)
   return json({account,store:st.kind,slips:doc.slips})
  }
  if(req.method==='POST'){
   let s
   try{s=await req.json()}catch{return json({error:'Invalid slip.'},400)}
   if(!validSlip(s))return json({error:'Invalid slip.'},400)
   const sig=sigOf(s)
   for(let attempt=0;attempt<4;attempt++){
    const {doc,etag}=await readDoc(st,account)
    const dup=doc.slips.find(x=>x.sig===sig)
    if(dup)return json({duplicate:true,slip:dup,store:st.kind})
    const slip={id:newId(),placed_at:new Date().toISOString(),total_in:s.total_in,feed_generated_at:s.feed_generated_at,sig,
     lines:s.lines.map(l=>({pick_id:l.pick_id,selection:l.selection,opponent:l.opponent,sport:l.sport||'',stake:l.stake,odds_american:l.odds_american,odds_decimal:l.odds_decimal,starts_at:l.starts_at}))}
    const next={version:(doc.version||0)+1,slips:[slip,...doc.slips].slice(0,MAX_SLIPS)}
    if(await writeDoc(st,account,next,etag))return json({ok:true,slip,store:st.kind})
   }
   return json({error:'Another tab saved changes. Try again.'},409)
  }
  if(req.method==='DELETE'){
   const id=url.pathname.split('/').pop()
   if(!id||id==='slips')return json({error:'Missing slip id.'},400)
   const settled=settledPickIds()
   if(!settled)return json({error:'Could not check that slip’s results — try again in a moment.'},503)
   for(let attempt=0;attempt<4;attempt++){
    const {doc,etag}=await readDoc(st,account)
    const slip=doc.slips.find(x=>x.id===id)
    if(!slip)return json({error:'No such slip.'},404)
    if(slip.lines.some(l=>settled.has(l.pick_id)))return json({error:'That slip has settled bets — it can no longer be removed.'},409)
    const next={version:(doc.version||0)+1,slips:doc.slips.filter(x=>x.id!==id)}
    if(await writeDoc(st,account,next,etag))return json({ok:true,store:st.kind})
   }
   return json({error:'Another tab saved changes. Try again.'},409)
  }
  return json({error:'Method not allowed'},405)
 }
 return {route}
})()
