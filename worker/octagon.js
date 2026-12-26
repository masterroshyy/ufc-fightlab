// Event status lives separately from the pre-fight board. A card that has
// started cannot produce a book quote or a pregame suggestion here.
const OctagonFeed=(()=>{
 const day=86400000,iso=t=>new Date(t).toISOString(),date=t=>iso(t).slice(0,10).replaceAll('-','')
 const digits=x=>/^\d{1,12}$/.test(x||'')
 const clean=v=>String(v??'').trim().slice(0,120)
 const integer=(v,max=1500)=>/^\d+$/.test(String(v))&&+v<=max?+v:null
 const clock=v=>/^\d{1,2}:[0-5]\d$/.test(v)?String(v):null
 const state=s=>/CANCEL|POSTPON/.test(s?.type?.name)?'off':
  s?.type?.state==='post'&&s.type.completed===true?'post':
  s?.type?.state==='in'?'in':s?.type?.state==='pre'?'pre':'unknown'
 function rounds(row){
  const n=Number(row.format?.regulation?.periods)
  return [3,5].includes(n)?n:null
 }
 function parse(data,now){
  if(!Array.isArray(data?.events))throw Error('No UFC scoreboard')
  const cards=[]
  for(const e of data.events){
   const start=Date.parse(e?.date)
   if(!digits(e?.id)||!Array.isArray(e.competitions)||!(start<=now&&now-start<=42*day)||state(e.status)==='off')continue
   const fights=[],ids=new Set()
   for(const c of [...e.competitions].reverse()){
    if(!digits(c.id)||c.competitors?.length!==2||ids.has(c.id))continue
    const sides=[...c.competitors].sort((a,b)=>a.order-b.order)
    const names=sides.map(s=>clean(s.athlete?.displayName||s.athlete?.fullName))
    if(!names.every(Boolean)||!sides.every(s=>digits(s.id))||String(sides[0].id)===String(sides[1].id))continue
    ids.add(c.id)
    const st=state(c.status),period=integer(c.status?.period,5)
    const win=st==='post'&&sides.filter(s=>s.winner===true).length===1?sides.findIndex(s=>s.winner===true):null
    fights.push({id:String(c.id),ids:sides.map(s=>String(s.id)),names,division:clean(c.type?.abbreviation),
      n:rounds(c),state:st,r:period||null,clock:clock(c.status?.displayClock),winner:win,
      detail:clean(c.status?.type?.shortDetail),method:null,stats:null})
   }
   if(!fights.length)continue
   const final=fights.every(f=>['post','off'].includes(f.state))
   if(!final&&now-start>18*3600000)continue
   cards.push({id:String(e.id),name:clean(e.name),date:iso(start),url:'https://www.espn.com/mma/fightcenter/_/id/'+e.id+'/league/ufc',
    state:final?'post':fights.some(f=>f.state==='in'||f.state==='post')||state(e.status)==='in'?'in':'awaiting',fights})
  }
  return cards.sort((a,b)=>b.date.localeCompare(a.date)).slice(0,2)
 }
 function stats(s){
  if(!s||s.isPre)return null
  const result={kd:integer(s.kd),sig:integer(s.sigstr?.val),attempts:integer(s.sigstr?.tot),td:integer(s.td?.val),
    tries:integer(s.td?.tot),subs:integer(s.subatt),ctrl:clock(s.ctrl),head:integer(s.hd?.val),body:integer(s.bdy?.val),leg:integer(s.lgs?.val)}
  if(result.sig===null||result.attempts!==null&&result.attempts<result.sig||result.tries!==null&&result.tries<result.td)return null
  return result
 }
 function details(card,html,stamp){
  const marker="window['__espnfitt__']=",i=html.indexOf(marker),end=html.indexOf('</script>',i)
  if(i<0||end<0)throw Error('No FightCenter payload')
  const pkg=JSON.parse(html.slice(i+marker.length,end).trim().replace(/;$/,'')).page?.content?.gamepackage
  const event=pkg?.hdr?.evt
  if(String(event?.id)!==card.id||!(Math.abs(Date.parse(event.dt)-Date.parse(card.date))<36e5)||!Array.isArray(pkg.cardSegs))throw Error('Card mismatch')
  for(const m of pkg.cardSegs.flatMap(s=>s.mtchs||[])){
   const f=card.fights.find(f=>f.id===String(m.id))
   if(!f||!['in','post'].includes(f.state)||f.state!==m.status?.state)continue
   const pair=f.ids.map(id=>[m.awy,m.hme].find(s=>String(s?.id)===id))
   if(!pair.every(Boolean)||f.winner!==null&&pair[f.winner].isWin!==true)continue
   const r=Number(/^R([1-5])$/.exec(m.status.rd)?.[1])||null
   if(r&&f.r&&r!==f.r)continue
   if(f.state==='post'&&m.status.det==='Final'){
    f.method=clean(m.dec?.shrtDspNm)||null
    f.explanation=clean(m.dec?.det)
   }
   const both=pair.map(s=>stats(s.stats))
   if(both.every(Boolean)){f.stats=both;f.statsAt=stamp}
  }
 }
 // Save only the predictions recorded for these exact athletes at this event.
 // Never infer a pre-fight pick by feeding its outcome back into the model.
 function attach(cards,doc){
  for(const c of cards){
   const ev=doc?.events?.['event:'+c.id]
   if(!ev||Date.parse(ev.start)!==Date.parse(c.date)||!(Date.parse(ev.capturedAt)<Date.parse(c.date)))continue
   for(const f of c.fights){
    const bout=ev.bouts?.find(x=>x.id===f.id)
    if(!bout||bout.n!==f.n||!f.ids.every(id=>bout.ids.includes(id)))continue
    const rows=ev.rows.filter(r=>r.fight===f.id&&Number.isFinite(r.p)&&r.p>=0&&r.p<=1)
    const side=j=>bout.ids.indexOf(f.ids[j])
    const p=(market,j,k)=>rows.find(r=>r.market===market&&r.j===side(j)&&r.method===k)?.p
    const wins=[0,1].map(j=>[0,1,2].map(k=>p('Winner by method',j,k)))
    const timing=Array.from({length:f.n},(_,i)=>[0,1].map(j=>p('Win in round',j,i+10)))
    if(!wins.flat().every(Number.isFinite)||!timing.flat().every(Number.isFinite))continue
    f.recorded={at:ev.capturedAt,wins,timing}
   }
  }
 }
 async function pull(url,text,now){
  const resp=await fetch(url,{headers:{Accept:text?'text/html':'application/json'},redirect:'error',signal:AbortSignal.timeout(6000)})
  if(!resp.ok||Number(resp.headers.get('content-length'))>8000000)throw Error('UFC source unavailable')
  const dt=Date.parse(resp.headers.get('date')),age=Math.max(0,Number(resp.headers.get('age')||0))
  const seen=Math.min(now-age*1000,Number.isFinite(dt)?dt:now)
  if(!Number.isFinite(seen))throw Error('Missing observation')
  const body=await resp.text()
  if(body.length>8000000)throw Error('Feed too large')
  return {data:text?body:JSON.parse(body),asof:iso(seen)}
 }
 async function collect(now=Date.now()){
  const source='https://site.api.espn.com/apis/site/v2/sports/mma/ufc/scoreboard?dates='+date(now-42*day)+'-'+date(now+day)
  const {data,asof}=await pull(source,false,now)
  if(now-Date.parse(asof)>90000)throw Error('Delayed scoreboard')
  const cards=parse(data,now)
  await Promise.all(cards.map(async c=>{
   try{
    const r=await pull(c.url,true,now)
    if(c.state!=='post'&&now-Date.parse(r.asof)>90000)throw Error('Delayed cumulative totals')
    details(c,r.data,r.asof)
   }catch{c.partial=true}
  }))
  return {source,asof,cards}
 }
 // Keep observed snapshots on the existing public-score cache. No ticket,
 // profile, or scorecard data ever enters this timeline. A change of fighter,
 // corner, date or format invalidates the earlier observations.
 function trace(data,prior){
  for(const card of data.cards){
   const old=prior?.cards?.find(c=>c.id===card.id&&c.date===card.date)
   for(const f of card.fights){
    if(!['in','post'].includes(f.state)||!f.n)continue
    const prev=old?.fights?.find(b=>b.id===f.id&&b.n===f.n&&f.ids.every((id,j)=>b.ids?.[j]===id))
    const points=Array.isArray(prev?.trace)?prev.trace.slice(-88):[]
    if(f.state==='in'&&f.r>0&&f.r<=f.n){
     const last=points.at(-1),stats=f.stats&&Math.abs(Date.parse(f.statsAt)-Date.parse(data.asof))<=90000?f.stats:null
     const point={at:data.asof,r:f.r,clock:f.clock,stats}
     if(!last||Date.parse(point.at)>Date.parse(last.at)&&point.r>=last.r&&
        (point.r!==last.r||JSON.stringify(point.stats)!==JSON.stringify(last.stats)))points.push(point)
    }
    if(points.length)f.trace=points.slice(-88)
   }
  }
  return data
 }
 async function route(b){
  const now=Date.now(),key='octagon/score-v1',prior=await read(b,key).catch(()=>null)
  const age=now-Date.parse(prior?.asof)
  let data=prior
  if(!(age>=0&&age<22000)){
   try{
    data=await collect(now)
    if(age>=0&&Date.parse(data.asof)<Date.parse(prior.asof))throw Error('Older update')
    if(prior?.cards?.some(a=>a.state==='in'&&now-Date.parse(a.date)<12*3600000&&!data.cards.some(c=>c.id===a.id)))throw Error('Dropped active card')
    trace(data,prior)
    if(b)await put(b,key,data).catch(()=>{})
   }catch{
    if(!prior||!(age>=0&&age<2*day))return json({error:'UFC score feed unavailable'},503)
    data={...prior,stale:true}
   }
  }
  if(data.cards?.length&&b)attach(data.cards,await read(b,'irl/v1/ufc').catch(()=>null))
  return json(data)
 }
 return {route,parse,details,attach,collect,trace}
})()
