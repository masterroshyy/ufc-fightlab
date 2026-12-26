// Account and platform identity are both supplied by the gate, never the payload.
// Keep the original UFC object names exactly. A PIN-only session has its own
// namespace and cannot inherit any logged-in user's history.
const JournalStore=(()=>{
 const conflict=()=>json({error:'Another tab saved changes. Reload your journal and try again.'},409)
 const invalid=()=>json({error:'Invalid ticket. Check the selections, stake and result.'},400)
 const validName=v=>typeof v==='string'&&v.length>0&&v.length<500
 const goodId=id=>Number.isSafeInteger(id)&&id>0&&id<8640000000000000
 const leagues=new Set(sportLeagues.map(c=>c.id))
 function sportsTicket(t){
  if(!goodId(t.id)||!Number.isFinite(Date.parse(t.date))||t.legs.length>12||!Number.isSafeInteger(t.stake)||t.stake>100000000||!Number.isSafeInteger(t.gross)||t.status==='Draft')return false
  let a=BigInt(t.stake),b=1n
  const events=new Set()
  for(const l of t.legs){
   if(!l||!leagues.has(l.league)||!validName(l.match)||!validName(l.label)||!validName(l.event)||!l.event.startsWith(l.league+'/')||events.has(l.event))return false
   events.add(l.event)
   const q=l.odds
   if(!Number.isSafeInteger(q)||Math.abs(q)<100||Math.abs(q)>100000||l.book&&l.book!=='DraftKings')return false
   a*=BigInt(100+Math.abs(q));b*=BigInt(q>0?100:-q)
  }
  return a/b===BigInt(t.gross)
 }
 function validTicket(t,sports){
  if(!t||!goodId(t.id)||!Array.isArray(t.legs)||!t.legs.length||!Number.isFinite(t.stake)||t.stake<=0||!['Draft','Open','Won','Lost','Void','Cashed out'].includes(t.status))return false
  if(t.ticketOdds!=null&&(!sports||!Number.isSafeInteger(t.ticketOdds)||Math.abs(t.ticketOdds)<100||Math.abs(t.ticketOdds)>100000))return false
  if(t.paidCents!=null&&(!Number.isSafeInteger(t.paidCents)||t.paidCents<0||!['Won','Lost','Void','Cashed out'].includes(t.status)))return false
  if(t.status==='Cashed out'&&t.paidCents==null||t.settledAt!=null&&!goodId(t.settledAt)||t.placedAt!=null&&!goodId(t.placedAt))return false
  if(t.grades!=null&&(!Array.isArray(t.grades)||t.grades.length!==t.legs.length||t.grades.some(g=>!['pending','won','lost','void'].includes(g))))return false
  if(t.closes!=null&&(!Array.isArray(t.closes)||t.closes.length!==t.legs.length||t.closes.some(g=>g!=null&&(!Number.isSafeInteger(g.price)||Math.abs(g.price)<100||Math.abs(g.price)>100000||!['manual','observed'].includes(g.source)||!goodId(g.at)))))return false
  if(sports)return sportsTicket(t)
  return Number.isFinite(t.d)&&t.d>1&&t.legs.every(l=>l&&validName(l.name))
 }
 // Limits belong to the verified profile. Cash and practice tickets never share a list.
 const limits=['initial','daily','weekly','single','exposure','loss','unit']
 function validDesk(d){
  if(!d||typeof d.linked!=='boolean'||typeof d.auto!=='boolean'||!Number.isSafeInteger(d.until)||d.until<0||d.until>Date.now()+366*86400000)return false
  return limits.every(k=>Number.isSafeInteger(d[k])&&d[k]>=0&&d[k]<=100000000)&&d.unit>0
 }
 async function serve(req,b,account,owner,sports){
  if(!b||!account||!owner||!req.headers.has('X-FightLab-Account')||!req.headers.has('X-FightLab-Owner'))return json({error:'Reload to verify your account.'},403)
  if(!['GET','POST'].includes(req.method))return json({error:'Method not allowed'},405)
  const user=req.headers.get('oai-authenticated-user-id')
  const key=(sports?'journal-sports/v1/'+account+'/'+(user?'user/'+encodeURIComponent(user):'pin'):
   user?(account==='triage'?'journal/':'journal/'+account+'/')+encodeURIComponent(user):'journal-pin/v1/'+account)+'.json'
  const obj=await b.get(key)
  let record=obj?await obj.json():{version:0,budget:sports?100:250,tickets:[]}
  if(!Array.isArray(record.tickets)||!Number.isSafeInteger(record.version)||!Number.isFinite(record.budget)||record.owner&&record.owner!==owner)return json({error:'Journal unavailable. Nothing was changed.'},503)
  if(req.method==='POST'){
   const raw=await req.text()
   if(raw.length>2100000)return json({error:'Journal is full. Export a copy before making changes.'},413)
   let next
   try{next=JSON.parse(raw)}catch{return invalid()}
   if(next?.owner!==owner)return json({error:'This journal belongs to a different account.'},403)
   if(record.version!==next.version)return conflict()
   const {budget,tickets}=next
   if(!Number.isFinite(budget)||budget<0||!Array.isArray(tickets)||tickets.some(t=>!validTicket(t,sports))||new Set(tickets.map(t=>t.id)).size!==tickets.length)return invalid()
   const paper=next.paper===undefined?record.paper:next.paper
   const desk=next.desk===undefined?record.desk:next.desk
   if(paper!==undefined&&(!Array.isArray(paper)||paper.some(t=>!validTicket(t,sports))||new Set(paper.map(t=>t.id)).size!==paper.length))return invalid()
   if(desk!==undefined&&(sports||!validDesk(desk)))return invalid()
   if(record.desk?.until>Date.now()&&desk.until<record.desk.until)return json({error:'Your current cooldown must finish before it can be shortened.'},400)
   record={version:record.version+1,budget,tickets,owner,...paper===undefined?{}:{paper},...desk===undefined?{}:{desk}}
   if(JSON.stringify(record).length>2100000)return json({error:'Journal is full. Export a copy before making changes.'},413)
   const saved=await b.put(key,JSON.stringify(record),{onlyIf:obj?{etagMatches:obj.etag}:{etagDoesNotMatch:'*'}})
   if(!saved)return conflict()
  }
  return json({...record,owner})
 }
 return {serve}
})()
