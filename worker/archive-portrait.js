// The client supplies only the archive UID. Choose one recorded bout from
// the immutable build, never from a visitor's saved profile or a query name.
const ArchivePortrait=(()=>{
 const root='https://site.api.espn.com/apis/site/v2/sports/mma/ufc/scoreboard?dates='
 const day=86400000,limit=786432
 const eastern=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York'})
 const cache=new Map(),pending=new Map()
 let index
 const numeric=x=>(typeof x==='string'||typeof x==='number')&&/^[1-9]\d{0,9}$/.test(String(x))
 const uidOK=x=>typeof x==='string'&&/^[a-f0-9]{16}$/.test(x)
 const normalize=x=>typeof x==='string'&&x.length<=120?x.normalize('NFD').toLowerCase().replace(/ł/g,'l').replace(/ø/g,'o').replace(/đ/g,'d').replace(/[\u0300-\u036f]/g,'').replace(/[^\p{L}\p{N}]/gu,''):''
 const names=p=>[...new Set([p.name,p.alias].map(normalize).filter(n=>n.length>=3))]
 async function catalog(){
  const history=await base('history'),people=history.fighters.map(p=>({id:p.id,names:names(p)}))
  const unique=new Set(),duplicate=new Set(),latest=new Map()
  for(const {id} of people){
   if(unique.has(id))duplicate.add(id)
   unique.add(id)
  }
  for(const f of history.fights){
   const date=history.events[f.e]?.date,a=people[f.a],b=people[f.b]
   if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date)))continue
   if(!a||!b||!uidOK(a.id)||!uidOK(b.id)||duplicate.has(a.id)||duplicate.has(b.id)||a.id===b.id)continue
   if(!a.names.length||!b.names.length||a.names.some(n=>b.names.includes(n)))continue
   for(const [who,other] of [[a,b],[b,a]]){
    if(!latest.has(who.id)||latest.get(who.id).date<date)latest.set(who.id,{date,who:who.names,other:other.names})
   }
  }
  return latest
 }
 function competitor(side){
  const athlete=side?.athlete
  if(!athlete||!numeric(side.id)||side.type&&side.type!=='athlete')return null
  const id=String(side.id)
  if(athlete.id!=null&&String(athlete.id)!==id||side.uid!=null&&side.uid!=='s:3301~a:'+id)return null
  const name=normalize(athlete.displayName||athlete.fullName)
  return name.length>=3?{id,name}:null
 }
 const final=type=>type?.state==='post'&&type.completed===true&&type.name==='STATUS_FINAL'
 function matches(data,date){
  if(data?.leagues&&(!Array.isArray(data.leagues)||!data.leagues.some(x=>x.slug==='ufc'&&String(x.id)==='3321')))return []
  if(!Array.isArray(data?.events)||data.events.length>16)return []
  const pairs=[]
  for(const event of data.events){
   if(!numeric(event?.id)||!final(event.status?.type)||!Array.isArray(event.competitions))continue
   const time=Date.parse(event.date)
   // The archive uses the event day. An evening US card can start on
   // the following UTC day. A neighboring calendar day alone never matches.
   if(!Number.isFinite(time)||new Date(time).toISOString().slice(0,10)!==date&&eastern.format(time)!==date)continue
   for(const bout of event.competitions){
    if(!numeric(bout?.id)||!final(bout.status?.type)||bout.cancelled||bout.canceled)continue
    if(bout.date&&!(Math.abs(Date.parse(bout.date)-time)<=16*3600000))continue
    if(!Array.isArray(bout.competitors)||bout.competitors.length!==2)continue
    const [a,b]=bout.competitors.map(competitor)
    if(!a||!b||a.id===b.id||a.name===b.name)continue
    pairs.push([a,b])
    if(pairs.length>96)return []
   }
  }
  return pairs
 }
 async function fetchCard(date){
  const following=new Date(Date.parse(date)+day).toISOString().slice(0,10)
  const url=root+date.replaceAll('-','')+'-'+following.replaceAll('-','')
  const res=await fetch(url,{headers:{Accept:'application/json'},redirect:'error',credentials:'omit',
   referrerPolicy:'no-referrer',signal:AbortSignal.timeout(5500)})
  if(res.status!==200||!res.body||res.redirected||res.url&&res.url!==url||
   !/^application\/json\b/i.test(res.headers.get('content-type')||'')||Number(res.headers.get('content-length'))>limit)return []
  const reader=res.body.getReader(),decoder=new TextDecoder()
  let size=0,body=''
  for(;;){
   const {done,value}=await reader.read()
   if(done)return matches(JSON.parse(body+decoder.decode()),date)
   size+=value.byteLength
   if(size>limit){await reader.cancel();return []}
   body+=decoder.decode(value,{stream:true})
  }
 }
 async function card(date){
  const prior=cache.get(date)
  if(prior&&Date.now()<prior.until)return prior.rows
  if(pending.has(date))return pending.get(date)
  if(pending.size>=12)return []
  const job=fetchCard(date).catch(()=>[]).then(rows=>{
   if(cache.size>=64)cache.delete(cache.keys().next().value)
   cache.set(date,{rows,until:Date.now()+(rows.length?3600000:300000)})
   return rows
  }).finally(()=>pending.delete(date))
  pending.set(date,job)
  return job
 }
 async function find(uid){
  if(!uidOK(uid))return null
  try{
   index??=catalog().catch(()=>{index=null;return null})
   const bout=(await index)?.get(uid)
   if(!bout)return null
   const rows=await card(bout.date)
   const ids=new Set(),opponents=new Set()
   for(const pair of rows)for(const i of [0,1]){
    const a=pair[i],b=pair[1-i]
    if(!bout.who.includes(a.name)||!bout.other.includes(b.name))continue
    ids.add(a.id)
    opponents.add(b.id)
   }
   if(ids.size!==1||opponents.size!==1)return null
   const id=ids.values().next().value
   return rows.some(pair=>pair.some(x=>x.id===id&&!bout.who.includes(x.name)))?null:id
  }catch{return null}
 }
 return {find}
})()
