// A subscription is an event and an optional price threshold. Shared picks
// contain just an outcome and profile label. No journal access in this module.
const PulseStore=(()=>{
 const leagues=new Map([{id:'ufc',label:'UFC'},...sportLeagues].map(c=>[c.id,c]))
 const boardStamp=(id,data)=>id==='ufc'?data?.updated:data?.checked
 // League picks and watches use the same result evidence as the forecast
 // archive. Advancement flags and raw run totals can reverse a decision.
 function winner(g,c){
  if(g.state!=='post'||g.canceled||LeagueModel.voidResult(g)||LeagueModel.regulationMissing(g,c))return null
  const {a,b}=g
  if(a.winner===true&&b.winner===true)return null
  const declared=LeagueModel.declaredWinner(a,b,c)
  if(c.kind==='cricket'||!Number.isFinite(a.score)||!Number.isFinite(b.score)){
   return declared==null?null:declared===0?'a':'b'
  }
  if(g.dateOnly&&a.winner==null&&b.winner==null)return null
  if(a.score===b.score){
   if(['soccer','rugby'].includes(c.kind))return 'draw'
   return declared==null&&['football','baseball','boxing'].includes(c.kind)?'draw':null
  }
  const result=a.score>b.score?0:1
  if(declared!=null&&declared!==result)return null
  return result===0?'a':'b'
 }
 const withdrawn=g=>g.canceled||g.cancelled||g.void||/cancel|postpon|abandon|withdraw|scrapped|no contest|no result|retir|void|walk.?over|\bw\/o\b/i.test(g.status||'')
 const unavailable=g=>g.closed||g.dateOnly||withdrawn(g)||g.state&&g.state!=='pre'||/in progress|^final/i.test(g.status||'')
 const allowed=['a','b','draw','spreadA','spreadB','over','under']
 const fresh=t=>Date.now()>=Date.parse(t)&&Date.now()-Date.parse(t)<180000
 const valid=n=>Number.isInteger(n)&&Math.abs(n)>=100&&Math.abs(n)<=100000
 const shared='pulse/v1/league',subscriptions='pulse/v1/watches'
 const names={triage:'SysAdmin',chris:'Chris',zach:'Zach'}
 const now=()=>new Date().toISOString()
 const itemId=x=>[x.league,x.id,x.start,x.home,x.away].join('/')
 async function change(b,key,fn){
  for(let n=0;n<4;n++){
   const row=await b.get(key+'.json'),data=row?await row.json():{}
   const out=fn(data)
   if(out?.error)return json(out,400)
   if(await b.put(key+'.json',JSON.stringify(data),{onlyIf:row?{etagMatches:row.etag}:{etagDoesNotMatch:'*'}}))return json(out||{ok:true})
  }
  return json({error:'Another update arrived. Refresh and retry.'},409)
 }
 const fixtures=(league,data)=>{
  if(!data)return []
  if(league==='ufc'){
   const bouts=(data.scores?.cards||[]).flatMap(c=>c.fights.filter(f=>f.state==='in'||f.state==='post').flatMap(f=>[0,1].map(i=>({
    league,id:String(f.id),home:f.names[i],away:f.names[1-i],card:c.id,start:c.date,state:f.state,
    checked:data.scores.asof,score:f.state==='post'?(f.winner==null?'Result pending':f.names[f.winner]+' · '+(f.method||f.detail||'Winner')):'R'+(f.r||'–')+' '+(f.clock||''),
    winner:f.winner==null?null:f.winner===i?'a':'b',status:f.detail
   }))))
   const observed=Date.now()
   return bouts.concat([...data.cards||[],...data.remaining||[]].flatMap(c=>c.fights.filter(f=>!bouts.some(s=>s.id===String(f.id)&&s.card===c.id)).map(f=>{
    const clock=BoutTiming.inspect(data,c,f,observed)
    // A live card can still have a separately timed, upcoming bout.
    // Only the per-bout clock may extend price eligibility past card start.
    const during=data.remaining?.includes(c)&&Date.parse(c.date)<=observed
    const closed=!!(unavailable(f)||withdrawn(c)||c.closed||c.dateOnly||
     (during?c.state&&c.state!=='in'||/^final/i.test(c.status||''):unavailable(c)))
    const q=!closed&&clock.eligible(f.asof)&&f.book==='DraftKings'&&f.odds?.length===2&&f.odds.every(valid)?
     {a:f.odds[0],b:f.odds[1],asof:f.asof}:null
    return {league,id:String(f.id),home:f.a,away:f.b,start:c.date,card:c.id,state:'pre',boutStart:clock.boutStart,closed,q}
   })))
  }
  // A cancellation may arrive separately from the board. Match its
  // scheduled time so a rescheduled fixture can still open.
  const cancelled=new Set((Array.isArray(data.cancelled)?data.cancelled:[]).map(g=>g.id+'|'+g.start))
  if(['racing','golf'].includes(leagues.get(league)?.kind))return (data.events||[]).filter(g=>g.name&&g.id).map(g=>{
   const list=(g.field||[]).filter(x=>x.name&&x.id),leaders=list.filter(t=>Number(t.rank)===1)
   const removed=withdrawn(g)||cancelled.has(g.id+'|'+g.start)
   // For fields with no time, the conservative date cutoff below applies.
   const closed=!!(removed||g.closed||g.state!=='pre'||/in progress|^final/i.test(g.status||''))
   return {league,id:String(g.id),home:g.name,away:'',start:g.start,field:true,closed,state:g.state,status:g.status,checked:g.checked||data.checked,
    cutoff:g.dateOnly?Date.parse(g.start.slice(0,10)+'T00:00Z')-14*3600000:Date.parse(g.start),
    winner:!removed&&g.state==='post'&&leaders.length===1?'entrant:'+leaders[0].id:null,score:leaders.map(x=>x.name).slice(0,3).join(' / ')||g.status||'Awaiting standings',
    entries:!closed?list.map(t=>({key:'entrant:'+t.id,name:t.name})):[]}
  })
  const config=leagues.get(league)
  return [...data.games||[],...data.history||[]].filter(g=>g.a&&g.b).map(g=>{
   const removed=cancelled.has(g.id+'|'+g.start)
   const closed=removed||unavailable(g)
   return {
    league,id:String(g.id),home:g.a.name,away:g.b.name,start:g.start,state:g.state,closed,
    score:g.state!=='pre'&&g.a.score!=null&&g.b.score!=null?g.a.score+' – '+g.b.score:'',
    status:g.status,checked:g.checked||data.checked,winner:removed?null:winner(g,config),
    q:!closed&&g.odds?.book==='DraftKings'&&BoutTiming.available(g)&&BoutTiming.available(g.odds)&&data.origin!=='saved'&&!data.stale?g.odds:null
   }
  })
 }
 async function saved(b,id){
  if(id!=='ufc')return (await read(b,'sport-v1/'+id+'/board/latest'))?.data
  const [board,scores]=await Promise.all([read(b,'markets'),read(b,'octagon/score-v1')])
  return {...board,scores}
 }
 function line(q,key){
  return key==='spreadA'?q?.spread:key==='spreadB'&&Number.isFinite(q?.spread)?-q.spread:['over','under'].includes(key)?q?.total:null
 }
 function matchQuote(g,w){
  const q=g?.q
  if(!g||g.closed||g.state!=='pre'||!(Date.parse(g.boutStart||g.start)>Date.now())||!q||!fresh(q.asof)||!valid(q[w.key]))return
  if(!allowed.includes(w.key)||(['spreadA','spreadB','over','under'].includes(w.key)&&!Number.isFinite(w.line))||line(q,w.key)!==w.line)return
  return {price:q[w.key],at:q.asof}
 }
 function evaluate(x,by){
  const g=by.get(itemId(x))
  // A missing poll, moved line or suspended market cannot prove the price
  // fell below a target. Keep its latch until an exact-line observation.
  const qualified=x.qualified??!!x.hit
  const observed=x.observed||x.at
  const absent={...x,qualified,observed,price:null,at:null,hit:false}
  if(!g)return absent
  if(g.state==='post')return {...absent,score:g.score||'',state:'post',checked:g.checked,winner:g.winner}
  if(g.state==='in'&&fresh(g.checked))return {...absent,score:g.score||'',status:g.status,checked:g.checked,state:g.state}
  if(x.league==='ufc')absent.boutStart=g.boutStart||null
  const q=matchQuote(g,x)
  if(!q||Date.parse(q.at)<Date.parse(observed))return absent
  const hit=valid(x.target)&&q.price>=x.target
  // Fork (BetLab): equivalent ISO timestamps must agree, including prices
  // on the same side of the threshold. Preserve evidence through gaps.
  const oldPrice=x.observedPrice??x.price
  if(Date.parse(q.at)===Date.parse(observed)&&(hit!==qualified||valid(oldPrice)&&oldPrice!==q.price))return absent
  return {...absent,...q,hit,qualified:hit,observed:q.at,observedPrice:q.price,
   belowAt:x.target!=null&&!hit?q.at:x.belowAt,trigger:hit&&!qualified?q.at:x.trigger}
 }
 async function monitor(b,id,ctx){
  const c=leagues.get(id)
  if(!c)return json({error:'Unknown league'},404)
  let data
  if(id==='ufc'){
   const [r]=await Promise.all([refresh(b,'markets'),OctagonFeed.route(b).catch(()=>null)])
   if(r.ok)data=await saved(b,id)
   IRLStore.background(ctx,id,()=>IRLStore.mma(b,{force:true,refreshResults:true}))
  }else{
   const u=new URL('https://dashboard/api/sports/'+id+'/board?sync=1')
   const r=await LeagueService.route(u,b,{method:'GET'})
   if(r.ok)data=await r.json()
   if(data)IRLStore.background(ctx,id,()=>IRLStore.sports(b,c,{board:data,refresh:true,force:true}))
  }
  const rows=fixtures(id,data),stamp=boardStamp(id,data)
  const ok=!!stamp&&data.origin!=='saved'&&!data.stale
  const status={id,at:now(),ok,stamp,live:new Set(rows.filter(g=>g.state==='in'&&fresh(g.checked)).map(g=>g.id)).size,partial:!!(data?.partial||data?.failed)}
  await put(b,'pulse/status/'+id,status)
  if(!ok)return json(status)
  const by=new Map(rows.map(g=>[itemId(g),g]))
  let newTargets=0
  if((await read(b,subscriptions))?.rows?.some(x=>x.league===id)){
   const written=await change(b,subscriptions,d=>{
    newTargets=0
    d.rows=(d.rows||[]).filter(x=>Date.parse(x.start)>Date.now()-7*86400000).map(x=>{
     if(x.league!==id)return x
     const next=evaluate(x,by)
     if(x.account==='triage'&&next.hit&&next.trigger!==x.trigger)newTargets++
     return next
    })
   })
   if(!written.ok){
    const failed={...status,ok:false}
    await put(b,'pulse/status/'+id,failed)
    return json(failed,409)
   }
  }
  return json({...status,newTargets})
 }
 async function status(b){
  const ids=[...leagues.keys()],monitor={}
  while(ids.length)await Promise.all(ids.splice(0,5).map(async id=>{monitor[id]=await read(b,'pulse/status/'+id)||null}))
  return json({monitor})
 }
 async function health(b){
  const result=[]
  const ids=[...leagues.keys()]
  while(ids.length)await Promise.all(ids.splice(0,5).map(async id=>{
   const state=await read(b,'pulse/status/'+id)
   const data=await saved(b,id)
   const rows=fixtures(id,data),live=rows.filter(g=>g.state==='in'&&fresh(g.checked))
   const stamp=data?.updated||data?.checked
   const verified=(data?.games||[]).filter(g=>g.verification?.state==='match'&&fresh(g.verification.checked)).length
   const prices=rows.filter(g=>g.q&&fresh(g.q.asof)&&Date.parse(g.boutStart||g.start)>Date.now()&&valid(g.q.a)&&valid(g.q.b)).length
   result.push({id,label:leagues.get(id).label,source:id==='cfl'?'CFL.ca':'ESPN',stamp,live:new Set(live.map(g=>g.id)).size,verified,prices,partial:!!(data?.partial||data?.failed),failed:state?.ok===false&&(!stamp||Date.parse(state.at)>Date.parse(stamp))})
  }))
  return json({rows:[...leagues.keys()].map(id=>result.find(x=>x.id===id))})
 }
 async function party(b){
  const rows=(await read(b,shared))?.rows||[]
  const recent=rows.filter(x=>Date.parse(x.start)>Date.now()-28*86400000)
  const scores=new Map()
  for(const id of new Set(recent.filter(x=>!x.grade&&Date.parse(x.start)<Date.now()).map(x=>x.league))){
   const data=await saved(b,id)
   for(const g of fixtures(id,data))if(g.winner)scores.set(itemId(g),g.winner)
   if(id==='ufc'){
    const events=(await read(b,'irl/v1/ufc'))?.events||{}
    for(const x of recent.filter(x=>x.league==='ufc')){
     const ev=events['event:'+x.card],r=ev?.rows?.find(r=>r.fight===x.id&&r.market==='Moneyline'&&r.status==='hit'&&r.pick===(r.j?x.away:x.home))
     if(r)scores.set(itemId(x),r.j?'b':'a')
    }
   }
  }
  if(scores.size)await change(b,shared,d=>{for(const x of d.rows||[])if(!x.grade&&scores.has(itemId(x)))x.grade=scores.get(itemId(x))})
  return json({rows:recent.map(({owner,...x})=>({...x,grade:x.grade||scores.get(itemId(x))}))})
 }
 async function route(req,url,b,account,owner,ctx){
  const part=url.pathname.slice(11)
  if(!account&&part.startsWith('monitor/')&&req.method==='POST')return monitor(b,part.slice(8),ctx)
  if(!account||!owner||req.headers.get('X-FightLab-Owner')!==owner||req.headers.get('X-FightLab-Account')!==account)return json({error:'Check profile'},403)
  const pref='pulse/prefs/'+owner
  if(req.method==='GET'){
   if(part==='health'&&account==='triage')return health(b)
   if(part==='league')return party(b)
   if(part==='me'){
    const [p,doc]=await Promise.all([read(b,pref),read(b,subscriptions)])
    const rows=(doc?.rows||[]).filter(x=>x.owner===owner&&Date.parse(x.start)>Date.now()-7*86400000)
    const by=new Map(),focus=url.searchParams.get('refresh')
    if(focus&&rows.some(x=>x.league===focus&&x.state!=='post')){
     if(focus==='ufc'){
      await Promise.all([rows.some(x=>x.league===focus&&x.target!=null&&Date.parse(x.boutStart||x.start)>Date.now())?refresh(b,'markets'):null,
       rows.some(x=>x.league===focus&&Date.parse(x.start)<=Date.now())?OctagonFeed.route(b):null]).catch(()=>null)
     }else await LeagueService.route(new URL('https://dashboard/api/sports/'+focus+'/board?live=1'),b,{method:'GET'}).catch(()=>null)
    }
    for(const id of new Set(rows.map(x=>x.league))){
     for(const g of fixtures(id,await saved(b,id)))by.set(itemId(g),g)
    }
    // A dashboard read evaluates the latest line without writing it. Keep
    // the last independently persisted crossing distinct from this read.
    return json({prefs:p||{},watches:rows.map(x=>({...evaluate(x,by),storedTrigger:x.trigger}))})
   }
  }
  if(req.method!=='POST'||Number(req.headers.get('Content-Length'))>16000)return json({error:'Unavailable'},403)
  let x
  try{x=await req.json()}catch{return json({error:'Invalid data'},400)}
  if(part==='preferences'){
   return change(b,pref,d=>{
    if(Array.isArray(x.favorites))d.favorites=[...new Set(x.favorites.filter(v=>typeof v==='string'&&/^[-a-z0-9]{1,16}:[-a-z0-9_.]{1,32}$/i.test(v)))].slice(-200)
    if(x.home==='default'||leagues.has(x.home))d.home=x.home
    return d
   })
  }
  if(part==='remove')return change(b,subscriptions,d=>{d.rows=(d.rows||[]).filter(r=>r.owner!==owner||r.uid!==x.uid)})
  if(!['watch','pick'].includes(part)||!leagues.has(x.league))return json({error:'Unknown action'},400)
  const rows=fixtures(x.league,await saved(b,x.league))
  const g=rows.find(g=>g.id===x.id&&g.start===x.start&&g.home===x.home&&g.away===x.away)
  if(!g||g.state==='post')return json({error:'Refresh the latest slate to verify this matchup.'},409)
  const item={id:g.id,home:g.home,away:g.away,league:g.league,start:g.start,card:g.card,account,owner,key:x.key,created:now()}
  if(part==='pick'){
   if(g.closed)return json({error:'Pick unavailable.'},400)
   if(g.field){
    const chosen=g.entries.find(p=>p.key===x.key)
    if(!chosen||g.entries.length<2||!(g.cutoff>Date.now()))return json({error:'Entry unavailable.'},400)
    item.selection=chosen.name
   }else if(g.state!=='pre'||!(Date.parse(g.start)>Date.now())||!['a','b','draw'].includes(x.key)||x.key==='draw'&&!['soccer','rugby'].includes(leagues.get(x.league).kind))return json({error:'Pick unavailable.'},400)
   return change(b,shared,d=>{
    const list=(d.rows||[]).filter(x=>Date.parse(x.start)>Date.now()-28*86400000)
    if(list.some(x=>x.account===account&&itemId(x)===itemId(item)))return {error:'Your profile already picked this event.'}
    d.rows=[{...item,name:names[account]},...list].slice(0,1200)
   })
  }
  if(!allowed.includes(x.key))return json({error:'Invalid market'},400)
  const w={...item,boutStart:g.boutStart||null,target:x.target??null,line:x.line??null,uid:crypto.randomUUID(),state:g.state}
  if(w.target!=null&&(!valid(w.target)||!matchQuote(g,w)))return json({error:'The current market could not be confirmed. Check the board again.'},409)
  return change(b,subscriptions,d=>{
   const list=(d.rows||[]).filter(y=>Date.parse(y.start)>Date.now()-7*86400000&&!(y.owner===owner&&itemId(y)===itemId(item)&&y.key===w.key&&y.line===w.line&&(y.target==null)===(w.target==null)))
   if(list.filter(y=>y.owner===owner).length>=24)return {error:'Remove a watch first. The limit is 24.'}
   d.rows=[w,...list]
  })
 }
 return {route,status,matchQuote,fixtures,evaluate}
})()
