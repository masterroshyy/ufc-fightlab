// Group paper slips (fork addition, BetLab): the Best Bets page's
// "Place these paper bets" button saves the generated slip as the
// account's own paper portfolio entry, and the Paper results view
// reads the list back. A second route, GET /api/metrics, serves
// the Metrics view: per-account slip AGGREGATES for the whole
// group (counts, settled record, P&L, ROI — totals only, never
// another account's line-by-line slips). A third route, PATCH
// /api/slips/:id/dk, stores the slip owner's DraftKings handoff
// progress (per line: placed?, price actually got) on the slip
// record — follow-through bookkeeping, never a grading input.
// Identity comes from the
// gate-verified session (the account argument the gate passes
// in), never from the payload, so one account can never see or
// touch another's slips. Storage prefers a real Cloudflare KV
// namespace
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
 // Settled outcomes per pick_id (win / loss / push), from the
 // same baked feed the removal guard and the dashboard grade
 // against. Null when the feed cannot be read — callers refuse
 // rather than guess.
 function settledOutcomes(){
  try{
   const raw=(typeof web!=='undefined'&&web)?web['/feed.json']:null
   if(!raw)return null
   const f=JSON.parse(raw),m=new Map()
   for(const b of (f&&f.settled)||[])if(b&&b.pick_id!=null)m.set(b.pick_id,b.result)
   return m
  }catch{return null}
 }
 // The group's accounts (the gate's profiles). The metrics route
 // reads every account's doc to build the group roll-up.
 const ACCOUNTS=['triage','chris','zach']
 const round2=v=>Math.round(v*100)/100
 // One account's slips graded line by line at each line's own
 // stake and price — the Paper results math, reduced to totals.
 function gradeDoc(doc,outcomes){
  let settled=0,wins=0,losses=0,pushes=0,pending=0,profit=0,settledStakes=0
  for(const s of doc.slips)for(const l of s.lines){
   const r=outcomes.get(l.pick_id)
   if(!r){pending++;continue}
   settled++;settledStakes+=l.stake
   if(r==='win'){wins++;profit+=l.stake*(l.odds_decimal-1)}
   else if(r==='loss'){losses++;profit-=l.stake}
   else pushes++
  }
  return {slips:doc.slips.length,settled_lines:settled,wins,losses,pushes,
   pending_lines:pending,profit:round2(profit),settled_stakes:round2(settledStakes),
   roi:settledStakes>0?round2(profit/settledStakes*10000)/10000:null}
 }
 // GET /api/metrics — session-gated group aggregates for the
 // Metrics view. Any signed-in account may see the group's
 // totals (a friends' paper game); no line detail leaves the
 // owner's own /api/slips route.
 async function metrics(req,url,env,account){
  if(!account)return json({error:'Sign in first.'},403)
  if(req.method!=='GET')return json({error:'Method not allowed'},405)
  const st=storeOf(env)
  if(!st)return json({error:'Slip storage unavailable.'},503)
  const outcomes=settledOutcomes()
  if(!outcomes)return json({error:'Results unavailable — try again in a moment.'},503)
  const accounts=[]
  for(const a of ACCOUNTS){
   const {doc}=await readDoc(st,a)
   accounts.push({account:a,...gradeDoc(doc,outcomes)})
  }
  const combined={account:'combined',slips:0,settled_lines:0,wins:0,losses:0,
   pushes:0,pending_lines:0,profit:0,settled_stakes:0,roi:null}
  for(const a of accounts)for(const k of ['slips','settled_lines','wins','losses','pushes','pending_lines','profit','settled_stakes'])combined[k]+=a[k]
  combined.profit=round2(combined.profit);combined.settled_stakes=round2(combined.settled_stakes)
  combined.roi=combined.settled_stakes>0?round2(combined.profit/combined.settled_stakes*10000)/10000:null
  return json({accounts,combined,store:st.kind})
 }
 // Fork (BetLab): KV has no conditional put. Fail visibly if two
 // requests here would write the same snapshot. This guard is local
 // to one worker isolate, not a lock between regions or machines.
 const writing=new Set()
 async function route(req,url,env,account){
  if(!account||!env.SLIPS_KV||req.method==='GET')return handle(req,url,env,account)
  if(writing.has(account))return json({error:'A slip update is in progress. Try again.'},409)
  writing.add(account)
  try{return await handle(req,url,env,account)}
  finally{writing.delete(account)}
 }
 async function handle(req,url,env,account){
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
    // An old request may be retried safely. A new slip must still be pregame at receipt.
    const now=Date.now()
    if(s.lines.some(l=>Date.parse(l.starts_at)<=now))return json({error:'An event has started. Review your updated slip.'},409)
    const slip={id:newId(),placed_at:new Date(now).toISOString(),total_in:s.total_in,feed_generated_at:s.feed_generated_at,sig,
     lines:s.lines.map(l=>({pick_id:l.pick_id,selection:l.selection,opponent:l.opponent,sport:l.sport||'',stake:l.stake,odds_american:l.odds_american,odds_decimal:l.odds_decimal,starts_at:l.starts_at}))}
    const next={version:(doc.version||0)+1,slips:[slip,...doc.slips].slice(0,MAX_SLIPS)}
    if(await writeDoc(st,account,next,etag))return json({ok:true,slip,store:st.kind})
   }
   return json({error:'Another tab saved changes. Try again.'},409)
  }
  if(req.method==='PATCH'){
   // PATCH /api/slips/:id/dk — the DraftKings handoff sheet
   // annotates the caller's OWN slip with real-world follow-
   // through: per line, whether the bet was placed on
   // DraftKings and the price actually got. Bookkeeping only —
   // it never touches stakes, prices or grading on the slip
   // itself, and it works on settled slips too (the bets were
   // placed before they settled). Unknown slip → 404; a pick
   // that is not on the slip, or a malformed update → 400.
   const parts=url.pathname.split('/').filter(Boolean)
   if(parts.length!==4||parts[3]!=='dk')return json({error:'Not found.'},404)
   const id=parts[2]
   let body
   try{body=await req.json()}catch{return json({error:'Invalid update.'},400)}
   if(!body||!Array.isArray(body.lines)||!body.lines.length||body.lines.length>MAX_LINES)return json({error:'Invalid update.'},400)
   const seen=new Set()
   for(const u of body.lines){
    if(!u||!Number.isSafeInteger(u.pick_id)||u.pick_id<=0||seen.has(u.pick_id))return json({error:'Invalid update.'},400)
    seen.add(u.pick_id)
    if(typeof u.placed!=='boolean')return json({error:'Invalid update.'},400)
    if(!(u.got_price===null||u.got_price===undefined||(Number.isInteger(u.got_price)&&Math.abs(u.got_price)>=100&&Math.abs(u.got_price)<=100000)))return json({error:'Invalid update.'},400)
   }
   for(let attempt=0;attempt<4;attempt++){
    const {doc,etag}=await readDoc(st,account)
    const slip=doc.slips.find(x=>x.id===id)
    if(!slip)return json({error:'No such slip.'},404)
    const onSlip=new Set(slip.lines.map(l=>l.pick_id))
    if(body.lines.some(u=>!onSlip.has(u.pick_id)))return json({error:'That bet is not on this slip.'},400)
    const dk={...(slip.dk||{})}
    for(const u of body.lines){
     const got=u.got_price===undefined?null:u.got_price
     if(!u.placed&&got===null)delete dk[u.pick_id]
     else dk[u.pick_id]={placed:u.placed,got_price:got}
    }
    const next={version:(doc.version||0)+1,slips:doc.slips.map(x=>x.id===id?{...x,dk}:x)}
    if(await writeDoc(st,account,next,etag))return json({ok:true,slip:next.slips.find(x=>x.id===id),store:st.kind})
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
 return {route,metrics}
})()
