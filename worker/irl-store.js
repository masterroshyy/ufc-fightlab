// The only writers use FightLab's own models, fixtures and results feeds.
// A league's R2 object is replaced conditionally, so concurrent refreshes
// cannot grade an event twice or overwrite a newer forecast.
const IRLStore=(()=>{
 const day=86400000, iso=t=>new Date(t).toISOString()
 const path=id=>'irl/v1/'+id
 const propLeagues=new Set(['nba','nfl','mlb','nhl','wnba','cfb','cbb'])
 const league=id=>id==='ufc'?{id,label:'UFC',kind:'mma'}:sportLeagues.find(c=>c.id===id)
 const newer=(a,b)=>Date.parse(b.start)-Date.parse(a.start)
 const key=id=>'event:'+id
 const source=c=>c.id==='ufc'?'UFCStats / ESPN':c.id==='cfl'?'CFL.ca':'ESPN'
 const empty=()=>({events:{},past:[],recent:[],learning:IRLLearn.train([])})
 const load=async(b,id)=>{
  const doc=await b.get(path(id)+'.json')
  if(doc)return {doc,state:await doc.json()}
  const state=empty()
  if(files['irl-seed/'+id])for(const f of await base('irl-seed/'+id))state.events[key(f.id)]=f
  return {doc,state}
 }
 function summary(ev){
  const {id,title,start,capturedAt,settledAt,summary,historyId}=ev
  const decisions=(ev.rows||[]).filter(IRLLearn.counted)
  return {id,title,start,capturedAt,settledAt,summary,historyId,n:decisions.length,expected:decisions.reduce((s,r)=>s+r.p,0),hits:decisions.filter(x=>x.status==='hit').length,
   size:ev.rows?.length||0,pending:ev.rows?.filter(r=>r.status==='pending').length||0}
 }
 // Preserve exactly one immutable winner score per contest beside its
 // archived event. The mutable rows are always recomputed on correction.
 const archived=state=>state.past.flatMap(e=>e.scores||[])
 const pendingArchives=state=>state.past.filter(e=>!e.scores&&e.ref)
 function review(c,state){
  state.validation=Validation.paired(Object.values(state.events),archived(state),c.kind)
  state.learning.rollback=!['golf','racing','mma'].includes(c.kind)&&state.validation.rollback
 }
 // Older bundles retain the complete rows. Recover them incrementally on
 // writes. The observatory can also read them without writing or regrading.
 async function recover(b,state,limit,kind){
  const missing=pendingArchives(state)
  if(!missing.length)return false
  const keys=[...new Set(missing.map(e=>e.ref))].slice(0,limit)
  let changed=false
  for(const ref of keys){
   const bundle=await read(b,ref).catch(()=>null)
   if(!Array.isArray(bundle))continue
   const byId=new Map(bundle.map(ev=>[String(ev.id),ev]))
   for(const old of missing){
    if(old.ref!==ref||!byId.has(String(old.id)))continue
    old.scores=Validation.scoreRows([byId.get(String(old.id))],kind)
    changed=true
   }
  }
  return changed
 }
 function recordForecasts(state,events,at){
  let changed=false
  for(const ev of events){
   const k=key(ev.id),old=state.events[k]
   if(!ev.id||!ev.rows?.length||state.past.some(e=>e.id===ev.id)||!(Date.parse(ev.start)>at)||old&&(old.settledAt||Date.parse(old.start)<=at||Date.parse(old.capturedAt)>=at))continue
   // Retain a previously observed line when the new feed omits that market.
   const map=new Map(ev.rows.map(r=>[r.key,r]))
   if(old&&old.title===ev.title&&old.start===ev.start){
    for(const row of old.rows){
     if(map.has(row.key))continue
     if(ev.bouts&&(row.legs||[row]).some(leg=>leg.fight&&!ev.bouts.some(b=>b.id===leg.fight&&b.ids.join('/')===old.bouts?.find(x=>x.id===leg.fight)?.ids.join('/'))))continue
     // A line move replaces the prior pair. Don't re-introduce opposite
     // selections when a market changes favorite.
     if((row.benchmark||row.market==='Player projection')&&(!ev.rows.some(r=>r.player===row.player&&r.stat===row.stat&&r.line!==row.line))||!ev.rows.some(r=>r.market===row.market)){
      map.set(row.key,{...row,capturedAt:row.capturedAt||old.capturedAt})
     }
    }
   }
   if(typeof Validation!=='undefined'){
    ev.version=Validation.version
    ev.frames=Validation.record(ev,old,at)
   }
   state.events[k]={...ev,rows:[...map.values()],capturedAt:iso(at)}
   changed=true
  }
  return changed
 }
 function settle(c,state,results,details,at){
  let changed=false
  const latest=new Map(state.recent.map(r=>[String(r.id),r]))
  for(const result of results){
   if(!result.id||!(Date.parse(result.start)<=at))continue
   const k=key(result.id),ev=state.events[k]
   if(!ev){
    if(!state.past.some(x=>x.id===result.id))latest.set(String(result.id),summary(result))
    continue
   }
   // Reject an early kickoff that would turn the recorded pick into a live pick.
   if(!(Date.parse(ev.capturedAt)<Math.min(Date.parse(ev.start),Date.parse(result.start))))continue
   const rows=c.id==='ufc'?IRLMMA.grade(ev,result):IRLSports.grade(c,ev,result,details[result.id])
   if(!Array.isArray(rows)||rows.length!==ev.rows.length)continue
   const grades=rows.map((r,i)=>{
    const prior=ev.rows[i]
    if(!r||r.key!==prior.key||(!r.status||r.status==='pending')&&prior.status&&prior.status!=='pending')return prior
    return {...prior,...r,p:prior.p,raw:prior.raw,status:r.status||'pending'}
   })
   if(ev.settledAt&&ev.summary===result.summary&&JSON.stringify(ev.rows)===JSON.stringify(grades))continue
   state.events[k]={...ev,rows:grades,summary:result.summary,historyId:result.historyId||ev.historyId,settledAt:ev.settledAt||iso(at),updatedAt:iso(at)}
   changed=true
  }
  const recent=[...latest.values()].sort(newer).slice(0,c.id==='ufc'?1500:180)
  if(JSON.stringify(state.recent)!==JSON.stringify(recent)){state.recent=recent;changed=true}
  if(changed){
   state.learning=IRLLearn.train(Object.values(state.events),state.prior)
   if(typeof Validation!=='undefined')review(c,state)
  }
  return changed
 }
 async function compact(b,c,state){
  // Closed results are moved into immutable bundles only after the correction
  // window. Their aggregate contribution is kept once in the same index.
  const cutoff=Date.now()-45*day
  const old=Object.values(state.events).filter(e=>Date.parse(e.settledAt)<cutoff&&!e.rows.some(r=>r.status==='pending')).sort(newer).reverse().slice(0,100)
  if(old.length<20)return
  const ref=path(c.id)+'/archive/'+crypto.randomUUID()
  await put(b,ref,old)
  for(const ev of old){state.past.push({...summary(ev),ref,scores:Validation.scoreRows([ev],c.kind)});delete state.events[key(ev.id)]}
  state.prior=IRLLearn.train(old,state.prior)
 }
 async function persist(b,c,first,opts){
  let current=first
  for(let i=0;i<4;i++){
   const {doc,state}=current
   const recovered=await recover(b,state,4,c.kind)
   const changed=settle(c,state,opts.results||[],opts.details||{},Date.now())
   if(recovered&&!changed)review(c,state)
   const saved=recordForecasts(state,opts.forecasts||[],opts.at)
   if(doc&&!changed&&!saved&&!recovered)return state
   if(saved)state.lastCapture=opts.at
   if(changed)await compact(b,c,state)
   const written=await b.put(path(c.id)+'.json',JSON.stringify(state),{onlyIf:doc?{etagMatches:doc.etag}:{etagDoesNotMatch:'*'}})
   if(written)return state
   current=await load(b,c.id)
  }
  throw Error('Concurrent update')
 }
 async function boardFor(b,c,dayCode='',cached=false){
  const url=new URL('https://dashboard/api/sports/'+c.id+'/board')
  if(dayCode)url.searchParams.set('day',dayCode)
  if(cached)url.searchParams.set('cached','1')
  const response=await LeagueService.route(url,b,{method:'GET'})
  return response.ok?response.json():null
 }
 async function detailsFor(b,c,state,results,selected){
  const details={}
  const needs=results.filter(r=>{
   const ev=state.events[key(r.id)]
   return ev?.rows.some(x=>x.market==='Player prop'||x.market==='Player projection'||x.benchmark)&&
    (!ev.settledAt||String(r.id)===selected||ev.rows.some(x=>x.status==='pending')||Date.now()-Date.parse(ev.start)<day)
  }).sort((a,b)=>Number(String(b.id)===selected)-Number(String(a.id)===selected)||Number(!!state.events[key(a.id)].settledAt)-Number(!!state.events[key(b.id)].settledAt)||newer(a,b)).slice(0,10)
  await Promise.allSettled(needs.map(async r=>{
   const id=String(r.id)
   if(!/^\d{1,15}$/.test(id))return
   const k='sport-v1/'+c.id+'/game/'+id
   const prior=await read(b,k)
   let detail=prior?.data?.game?.state==='post'?prior.data:null
   if(!detail||Date.now()-prior.stored>300000){
    const fresh=await teamGame(c,id).catch(()=>null)
    if(fresh?.game?.state==='post'&&String(fresh.game.id)===id){
     detail=fresh
     await put(b,k,{data:detail,stored:Date.now()}).catch(()=>{})
    }
   }
   if(detail)details[id]=detail
  }))
  return details
 }
 async function sports(b,c,{board,props,weather,selected,dayCode,refresh=false,gradeOnly=false,force=false}={}){
  const first=await load(b,c.id),{state}=first
  board=board||await boardFor(b,c,dayCode,false)||await boardFor(b,c,'',true)
  if(!board)return state
  const results=IRLSports.results(c,board)
  // Large slates sometimes age off the board before the first final is seen.
  // Recheck those exact game IDs, without ever treating a missing score as zero.
  if(!LeagueModel.individual(c.kind)&&!weather){
   const active=new Set([...results,...board.games].map(g=>String(g.id)))
   const missing=Object.values(state.events).filter(e=>!e.settledAt&&!active.has(e.id)&&
    Date.parse(e.start)<Date.now()-2*3600000&&/^\d{1,14}$/.test(e.id))
    .sort((a,b)=>Number(b.id===selected)-Number(a.id===selected)||newer(a,b))
   await Promise.allSettled(missing.slice(0,3).map(async e=>{
    const detail=await teamGame(c,e.id)
    if(detail.game?.state!=='post'||String(detail.game.id)!==e.id)return
    const [result]=IRLSports.results(c,{games:[detail.game]})
    if(!result)return
    results.push(result)
    await put(b,'sport-v1/'+c.id+'/game/'+e.id,{data:detail,stored:Date.now()})
   }))
  }
  const details=await detailsFor(b,c,state,results,selected)
  const at=Date.now()
  const shouldCapture=!gradeOnly&&board.origin!=='saved'&&!board.stale&&(force||!state.lastCapture||at-state.lastCapture>120000||
   board.games.some(g=>g.state==='pre'&&Date.parse(g.start)>at&&!state.events[key(IRLSports.key(c,g))]))
  let forecasts=[]
  if(shouldCapture){
   if(!props&&propLeagues.has(c.id)){
    const k='sport-v1/'+c.id+'/props/latest'
    const prior=await read(b,k)
    props=prior?.data
    if(refresh&&(!prior||at-prior.stored>180000)){
     const live=await LeagueService.playerLines(b,c).catch(()=>null)
     if(live?.rows?.length){props=live;await put(b,k,{data:live,stored:at}).catch(()=>{})}
    }
   }
   const context={}
   const games=board.games.filter(g=>g.state==='pre'&&Date.parse(g.start)>Date.now())
   // Reuse the same automatic weather data as the matchup. Manual scenarios
   // never reach the shared record.
   if(WeatherModel.scored.has(c.kind)){
    const outdoor=games.filter(g=>Date.parse(g.start)<at+7*day&&WeatherModel.roofFor(c,g)!=='fixed')
    await Promise.allSettled(outdoor.slice(0,24).map(async g=>{
     const w=(await read(b,'weather-v1/'+c.id+'/'+g.id))?.data
     if(w?.start===g.start&&w.venue===(g.venue||'')&&at-Date.parse(w.checked)<16*60000)context[g.id]={weather:w}
    }))
    if(weather)context[weather.id]={weather:weather.data}
   }
   forecasts=IRLSports.forecasts(c,{...board,games},props||{rows:[]},context,state.learning)
  }
  return persist(b,c,first,{results,details,forecasts,at:Date.now()})
 }
 async function mma(b,{force=false,gradeOnly=false,feed,refreshResults=false}={}){
  const c=league('ufc'),first=await load(b,c.id),{state}=first,now=Date.now()
  const events=Object.values(state.events).filter(ev=>Date.parse(ev.start)<now)
  const due=!gradeOnly&&(force||!state.lastCapture||now-state.lastCapture>900000)
  // Quote checks run on every verified market refresh even when the model
  // has not changed. Avoid rereading the bucket for a cached response.
  const quotes=!gradeOnly&&typeof EvidenceStore!=='undefined'?await snapshot(b,'markets'):null
  if(!due&&quotes)await EvidenceStore.record(b,{board:quotes,now}).catch(e=>warn('ufc-evidence',e))
  if(!due&&!refreshResults&&!events.some(ev=>!ev.settledAt))return state
  let scoreboard=await read(b,'irl/ufc-scoreboard')
  if(events.length&&(!scoreboard||now-Date.parse(scoreboard.checked)>60000||!scoreboard.cards)){
   try{scoreboard=await recentResults(now,events.map(e=>e.id));await put(b,'irl/ufc-scoreboard',scoreboard)}catch{}
  }
  const historyDB=await snapshot(b,'history')
  const results=IRLMMA.results({historyDB,scoreboard,events})
  const history=IRLMMA.history(historyDB,1500).filter(h=>!results.some(r=>r.historyId===h.id))
  let forecasts=[]
  if(due){
   const board=quotes||await snapshot(b,'markets')
   board.cards=board.cards.filter(card=>Date.parse(card.date)>Date.now()&&card.fights.length)
   if(board.origin!=='saved'&&board.cards.length){
    const [directory,matrix,roundDB,props]=await Promise.all([
     snapshot(b,'roster'),snapshot(b,'matrix'),base('rounds').then(async data=>Object.assign(data,await read(b,'extra'))),
     feed||read(b,'dk-props-v1').then(x=>x?.payload)])
    const model=irlFightModel({board,historyDB,roundDB,matrix,directory})
    forecasts=IRLMMA.forecasts(board,model,props||{quotes:[]},state.learning)
   }
  }
  if(typeof EvidenceStore!=='undefined'&&(due||results.length)){
   await EvidenceStore.record(b,{board:quotes,forecasts,results,now:Date.now()}).catch(e=>warn('ufc-evidence',e))
  }
  return persist(b,c,first,{results:[...results,...history],forecasts,at:Date.now()})
 }
 const warn=(id,error)=>console.warn('Result archive',id,String(error?.message||'unavailable').slice(0,110))
 function background(ctx,id,task){
  if(ctx?.waitUntil)ctx.waitUntil(task().catch(err=>warn(id,err)))
 }
 // Piggyback on the existing authenticated cloud refresh. Each of its six
 // operations takes a disjoint group so a failed feed cannot stop other sports.
 const batches={
  markets:['nba','epl','pga','bbl','lacrosse','indycar'],
  history:['nfl','atp','ucl','nascar','laliga'],
  matrix:['mlb','cfb','mls','wta','liga-mx','lpga'],
  moves:['nhl','cbb','bundesliga','boxing','rugby','eur'],
  roster:['wnba','wcbb','seriea','f1','ipl'],
  news:['collegebase','cfl','nwsl','ligue1','liv']
 }
 function sweep(ctx,b,part){
  if(part==='markets'||part==='history')background(ctx,'ufc',async()=>{
   if(part==='history')return mma(b,{gradeOnly:true,refreshResults:true})
   const feed=await propsBoard(b).then(r=>r.json()).catch(()=>null)
   return mma(b,{force:true,feed})
  })
  for(const id of batches[part]||[])background(ctx,id,()=>sports(b,league(id),{refresh:true,force:true}))
 }
 async function currentLearning(b,id){
  try{return (await load(b,id)).state.learning}catch{return IRLLearn.train([])}
 }
 async function observe(b,url,res,ctx){
  if(!res.ok)return res
  const [,,,id,part,code]=url.pathname.split('/'),c=league(id)
  if(!['board','props','weather'].includes(part))return res
  const dayCode=url.searchParams.get('day')||''
  const data=await res.json()
  if(part==='board'){
   data.learning=await currentLearning(b,id)
   if(!url.searchParams.has('cached'))background(ctx,id,()=>sports(b,c,{board:data,dayCode,force:!!dayCode||url.searchParams.get('sync')==='1',refresh:!dayCode}))
  }else if(part==='props'&&data.rows?.length||part==='weather'&&data.rows&&WeatherModel.scored.has(c.kind)){
   background(ctx,id,async()=>{
    const board=await boardFor(b,c,dayCode,true)
    if(!board)return
    if(part==='weather')board.games=board.games.filter(g=>String(g.id)===code)
    return sports(b,c,{board,force:true,...(part==='weather'?{weather:{data,id:code}}:{props:data})})
   })
  }
  return json(data)
 }
 async function route(b,url,req,ctx){
  const [,,,id,extra]=url.pathname.split('/'),c=league(id)
  const selected=url.searchParams.get('id')||'',dayCode=url.searchParams.get('day')||''
  if(!c||extra!==undefined||!/^[-a-zA-Z0-9_.:]{0,165}$/.test(selected)||dayCode&&!/^20\d{6}$/.test(dayCode))return json({error:'Unknown event'},404)
  if(req.method!=='GET')return json({error:'Read only'},405)
  let state=(await load(b,id)).state
  if(url.searchParams.get('observatory')==='1'){
   // This endpoint reads saved snapshots only, even while an event is live.
   // It must not call a provider, initiate training, write or inspect profiles.
   await recover(b,state,24,c.kind)
   const archive=archived(state),events=Object.values(state.events),now=Date.now()
   const comparison=Validation.paired(events,archive,c.kind)
   return json({league:id,kind:c.kind,at:iso(now),capture:state.lastCapture?iso(state.lastCapture):null,
    pendingArchives:pendingArchives(state).length,comparison,restored:!!state.learning.rollback,
    report:Validation.report(archive.concat(Validation.scoreRows(events,c.kind))),
    changes:Validation.movements(events,now),
    upcoming:events.filter(e=>!e.settledAt&&Date.parse(e.start)>now).length})
  }
  const known=state.events[key(selected)]
  const sync=url.searchParams.get('sync')==='1'
  const ungraded=Object.values(state.events).some(e=>Date.parse(e.start)<=Date.now()&&!e.settledAt)
  const historical=state.recent.some(e=>e.id===selected)||state.past.some(e=>e.id===selected)
  if(sync||!state.recent.length||!selected&&ungraded||selected&&!historical&&(!known?.settledAt||known.rows.some(x=>x.status==='pending'))){
   try{
    if(id==='ufc'){
     if(sync||Object.values(state.events).some(e=>Date.parse(e.start)<Date.now()&&!e.settledAt))await refresh(b,'history')
     state=await mma(b,{gradeOnly:true,refreshResults:true})
    }else{
     state=await sports(b,c,{dayCode,selected,gradeOnly:true})
    }
   }catch(err){warn(id,err)}
  }
  const {learning}=state
  const all=Object.values(state.events)
  const taken=new Set([...all,...state.past].flatMap(x=>[x.historyId,x.id]).filter(Boolean))
  const recent=state.recent.filter(e=>!taken.has(e.id))
  if(selected){
   let event=state.events[key(selected)]
   if(!event){
    const retired=state.past.find(e=>e.id===selected)
    if(retired)event=(await read(b,retired.ref))?.find(e=>e.id===selected)
   }
   if(!event){
    const item=recent.find(e=>e.id===selected)
    if(item)event={...item,rows:[]}
   }
   if(!event||event.capturedAt&&!event.settledAt)return json({error:event?'This forecast is saved. Waiting for a confirmed final.':'Final result not available yet.'},404)
   return json({learning,event:{...event,league:id,label:c.label,source:source(c)}})
  }
  const completed=[...all.filter(e=>e.settledAt).map(summary),...state.past.map(({ref,scores,...info})=>info),...recent].sort(newer)
  const next=all.filter(e=>!e.settledAt&&Date.parse(e.start)>Date.now()).sort((a,b)=>-newer(a,b))
  return json({league:id,label:c.label,learning,validation:Validation.paired(all,archived(state),c.kind),completed,upcoming:next.length,watching:all.filter(e=>!e.settledAt&&Date.parse(e.start)<=Date.now()).length,
   next:next.length?summary(next[0]):null})
 }
 // Job readback uses the persisted record only. No synthetic fallback or
 // journal data enters the monitor.
 async function status(b){
  const ids=['ufc',...sportLeagues.map(c=>c.id)]
  const result={}
  for(let i=0;i<ids.length;i+=5)await Promise.all(ids.slice(i,i+5).map(async id=>{
   const record=await read(b,path(id))
   if(!record)return
   const rows=Object.values(record.events)
   result[id]=[rows.length,record.learning.n,record.recent.length,record.lastCapture||0]
  }))
  return result
 }
 return {sports,mma,observe,route,sweep,background,currentLearning,status}
})()
