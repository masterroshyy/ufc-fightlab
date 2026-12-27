// Opt-in forecasts never read the ticket journals. Every matchup and grading
// key comes from a server-side fixture. Only the signed profile can cast a vote.
const ArenaStore=(()=>{
 const people={triage:'SysAdmin',chris:'Chris',zach:'Zach'}
 const leagues=['ufc',...sportLeagues.map(l=>l.id)]
 const path='arena/league-v1'
 const key=x=>JSON.stringify([x.league,x.id,x.start,x.home,x.away])
 const valid=(p)=>Number.isInteger(p)&&p>=1&&p<=99&&p!==50
 const textList=(a,re,n)=>Array.isArray(a)?[...new Set(a.filter(s=>typeof s==='string'&&re.test(s)))].slice(0,n):[]
 async function modify(b,k,fn){
  for(let i=0;i<5;i++){
   const old=await b.get(k+'.json'),data=old?await old.json():{}
   const problem=fn(data)
   if(problem)return json({error:problem},409)
   if(await b.put(k+'.json',JSON.stringify(data),{onlyIf:old?{etagMatches:old.etag}:{etagDoesNotMatch:'*'}}))return json({ok:true})
  }
  return json({error:'Someone else saved a change. Refresh before retrying.'},409)
 }
 async function source(b,id){
  if(id==='ufc')return {...await snapshot(b,'markets'),scores:await read(b,'octagon/score-v1')}
  const feed=(await read(b,'sport-v1/'+id+'/board/latest'))?.data
  if(feed)return feed
  for(const name of ['team','solo'])if(files[name+'-seed/'+id])return {...await base(name+'-seed/'+id),origin:'saved'}
  return {}
 }
 async function slate(b,id,data){
  data||=await source(b,id)
  const seen=new Set()
  const cancelled=g=>g.cancelled||g.dateOnly||/cancel|abandon|postpon|withdraw|scrapped/i.test(g.status||'')
  const blocked=new Set([...(data.games||[]),...(Array.isArray(data.history)?data.history:[]),...(data.cards||[]).flatMap(c=>c.fights||[])].filter(cancelled).map(x=>String(x.id)))
  return PulseStore.fixtures(id,data).filter(x=>{
   if(blocked.has(x.id))return false
   if(seen.has(x.id)||x.field||!x.home||!x.away||x.home===x.away||x.state!=='pre'||!(Date.parse(x.start)>Date.now())||x.dateOnly)return false
   seen.add(x.id);return true
  }).slice(0,120).map(({league,id,home,away,start,card,q})=>({league,id,home,away,start,card,q:data.origin==='saved'?null:q}))
 }
 function grade(x,rows,archive){
  const match=rows?.find(r=>key(r)===key(x)&&r.state==='post')
  if(match?.winner)return match.winner
  let a=archive?.events?.['event:'+(x.card||x.id)]
  if(!a||a.start!==x.start)return
  const sides=(a.rows||[]).filter(r=>r.market==='Moneyline'&&(!x.card||String(r.fight)===x.id))
  if(!sides.some(r=>r.pick===x.home)||!sides.some(r=>r.pick===x.away))return
  const hits=sides.filter(r=>r.status==='hit')
  return hits?.length===1?(hits[0].pick===x.home?'a':hits[0].pick===x.away?'b':undefined):undefined
 }
 function allowed(r,a){return !r.duel||r.duel.includes(a)}
 function visible(r,a){
  const unlocked=Date.parse(r.start)<=Date.now()||(r.duel||Object.keys(people)).every(p=>r.votes[p])
  const {votes,benchmark,...publicRow}=r
  return {...publicRow,unlocked,count:Object.keys(votes).length,votes:unlocked?votes:votes[a]?{[a]:votes[a]}:{},...(unlocked?{benchmark}:{})}
 }
 async function review(b,account){
  const state=await read(b,path)||{},rows=(state.rows||[]).filter(r=>allowed(r,account))
  const pending=rows.filter(x=>!x.grade&&Date.parse(x.start)<=Date.now()&&Date.now()-Date.parse(x.start)<30*86400000)
  const done=new Map()
  for(const id of new Set(pending.map(r=>r.league))){
   const games=PulseStore.fixtures(id,await source(b,id))
   const archive=await read(b,'irl/v1/'+id)
   for(const x of pending.filter(x=>x.league===id)){
    const y=grade(x,games,archive)
    if(y){x.grade=y;done.set(x.uid,y)}
   }
  }
  if(done.size)await modify(b,path,d=>{for(const r of d.rows||[])if(!r.grade&&done.has(r.uid))r.grade=done.get(r.uid)})
  return json({rows:rows.map(r=>visible(r,account)),pairs:state.pairs||[]})
 }
 async function benchmark(b,g){
  const x=await read(b,'irl/v1/'+g.league)
  const ev=x?.events?.['event:'+(g.card||g.id)]
  const sides=ev?.start===g.start&&Date.parse(ev.capturedAt)<Date.parse(g.start)?ev.rows?.filter(r=>r.market==='Moneyline'&&(!g.card||String(r.fight)===g.id))||[]:[]
  const a=sides.find(r=>r.pick===g.home)?.p,d=sides.find(r=>r.pick===g.away)?.p
  const implied=n=>Number.isInteger(n)&&Math.abs(n)>=100?(n>0?100/(n+100):n/(n-100)):0
  const pa=implied(g.q?.a),pb=implied(g.q?.b),age=Date.now()-Date.parse(g.q?.asof)
  return {model:a+d>0?a/(a+d):null,market:pa&&pb&&age>=0&&age<180000?pa/(pa+pb):null,at:new Date().toISOString()}
 }
 // Fork (BetLab): private calls have their own account-scoped ledger.
 // The public league and duels never contain these votes or their benchmarks.
 const sameGame=(a,b)=>key(a)===key(b)&&a.card===b.card
 function pair(g,archive){
  const event=archive?.events?.['event:'+(g.card||g.id)]
  if(!event||event.start!==g.start||!Array.isArray(event.rows))return
  const sides=event.rows.filter(r=>r.market==='Moneyline'&&(!g.card||String(r.fight)===g.id))
  if(sides.length!==2)return
  const a=sides.find(r=>r.pick===g.home),b=sides.find(r=>r.pick===g.away)
  if(a&&b&&a!==b)return {event,a,b}
 }
 function challengeModel(g,archive){
  const match=pair(g,archive)
  if(!match)return
  const {event,a,b}=match
  const capturedAt=a.capturedAt||event.capturedAt
  if(event.settledAt||capturedAt!==(b.capturedAt||event.capturedAt)||
     !(Date.parse(capturedAt)<=Date.now()&&Date.now()<Date.parse(g.start))||
     ![a,b].every(r=>(!r.status||r.status==='pending')&&Number.isFinite(r.p)&&r.p>=0&&r.p<=1)||
     Math.abs(a.p+b.p-1)>1e-5||a.p===b.p)return
  return {model:a.p/(a.p+b.p),capturedAt}
 }
 const challengeVoid=g=>g.canceled||LeagueModel.voidResult(g)||/withdraw|scrapped/i.test(g.status||'')
 // Team and individual feeds keep explicit cancellations outside the scoreboard.
 const cancelledCall=(data,x)=>Array.isArray(data.cancelled)&&data.cancelled.some(g=>String(g.id)===x.id&&g.start===x.start)
 async function opponents(b,league){
  const [data,stored]=await Promise.all([source(b,league),read(b,'irl/v1/'+league)])
  // Follow the same cold-start rule as IRLStore. A newer archive wins
  // entirely, even if an individual event has been removed.
  const archive=stored||{events:{}}
  if(!stored&&files['irl-seed/'+league]){
   for(const ev of await base('irl-seed/'+league))archive.events['event:'+ev.id]=ev
  }
  const games=await slate(b,league,data)
  const blocked=new Set(),seen=new Map()
  for(const g of PulseStore.fixtures(league,data)){
   if(g.state!=='pre'||challengeVoid(g)||seen.has(g.id)&&!sameGame(g,seen.get(g.id)))blocked.add(g.id)
   seen.set(g.id,g)
  }
  // Pulse projects unscored market bouts as pre even if a card was cancelled.
  if(league==='ufc'){
   const unavailable=g=>challengeVoid(g)||g.state&&g.state!=='pre'||/postpon|in progress|^final/i.test(g.status||'')
   for(const c of [...data.cards||[],...data.remaining||[]])for(const f of c.fights||[]){
    if(unavailable(c)||unavailable(f))blocked.add(String(f.id))
   }
  }else for(const g of data.games||[])if(challengeVoid(g))blocked.add(String(g.id))
  const ok=s=>typeof s==='string'&&s.trim()&&!/^(tbd|tba|unknown|to be determined|undefined|null)$/i.test(s.trim())
  const list=[]
  for(const {q,...game} of games){
   if(blocked.has(game.id)||cancelledCall(data,game)||![game.id,game.home,game.away].every(ok))continue
   const bench=challengeModel(game,archive)
   if(bench)list.push({game,bench})
  }
  return list.sort((a,b)=>Date.parse(a.game.start)-Date.parse(b.game.start))
 }
 function challengeGrade(x,fixtures,archive,raw){
  const games=fixtures.filter(g=>sameGame(g,x))
  const config=sportLeagues.find(c=>c.id===x.league)
  const results=new Set()
  const contest=raw.filter(g=>String(g.id)===x.id&&g.start===x.start&&g.a?.name===x.home&&g.b?.name===x.away)
  if(contest.some(challengeVoid)||games.some(challengeVoid))return 'void'
  if(x.league==='ufc'){
   for(const g of games)if(g.state==='post'&&g.winner)results.add(g.winner)
  }else for(const g of contest){
   if(g.state!=='post')continue
   if(g.a.winner===true&&g.b.winner===true||LeagueModel.regulationMissing(g,config))return
   // Match IRL moneyline grading. An adjusted cricket target can leave
   // the winning side with fewer runs. Never infer a result from runs.
   const winner=LeagueModel.declaredWinner(g.a,g.b,config)
   if(config.kind==='cricket'||!Number.isFinite(g.a.score)||!Number.isFinite(g.b.score)){
    if(winner!=null)results.add(winner===0?'a':'b')
    continue
   }
   const outcome=g.a.score>g.b.score?0:g.a.score<g.b.score?1:2
   if(winner!=null&&winner!==outcome)return
   if(outcome===2&&!['football','boxing','baseball'].includes(config.kind))continue
   results.add(['a','b','draw'][outcome])
  }
  const match=pair(x,archive)
  if(match){
   const {a,b}=match
   if(a.status==='hit'&&b.status==='miss')results.add('a')
   else if(b.status==='hit'&&a.status==='miss')results.add('b')
   else if(a.status==='push'&&b.status==='push')results.add('draw')
   else if(a.status==='void'&&b.status==='void')return 'void'
   else if([a,b].some(r=>r.status&&r.status!=='pending'))return
  }
  if(results.size===1)return [...results][0]
 }
 async function challengeReview(b,k,league){
  const rows=(await read(b,k))?.rows||[]
  const pending=rows.filter(r=>!r.grade&&Date.parse(r.start)<=Date.now())
  const done=new Map()
  for(const id of new Set(pending.map(r=>r.league))){
   const [data,archive]=await Promise.all([source(b,id),read(b,'irl/v1/'+id)])
   const fixtures=PulseStore.fixtures(id,data)
   const raw=[...(data.games||[]),...(Array.isArray(data.history)?data.history:[])]
   const calls=pending.filter(r=>r.league===id)
   // IRLStore compacts completed forecasts after 45 days. Recover older
   // outcomes in small batches for profiles returning after a long break.
   if(archive?.events&&Array.isArray(archive.past)){
    const wanted=new Set(calls.map(r=>String(r.card||r.id)))
    const refs=new Set(archive.past.filter(e=>wanted.has(String(e.id))&&e.ref).map(e=>e.ref))
    for(const ref of [...refs].slice(0,3)){
     const bundle=await read(b,ref)
     if(Array.isArray(bundle))for(const e of bundle)if(wanted.has(String(e.id)))archive.events['event:'+e.id]??=e
    }
   }
   for(const x of calls){
    const y=cancelledCall(data,x)?'void':challengeGrade(x,fixtures,archive,raw)
    if(y)done.set(key(x),y)
   }
  }
  let saved=rows
  if(done.size){
   const result=await modify(b,k,d=>{
    saved=d.rows||[]
    for(const row of saved)if(!row.grade&&done.has(key(row)))row.grade=done.get(key(row))
   })
   if(!result.ok)return result
  }
  if(!league)return json({rows:saved})
  const locked=new Set(saved.filter(r=>r.league===league).map(r=>r.id))
  const available=(await opponents(b,league)).map(o=>o.game).filter(g=>!locked.has(g.id))
  return json({rows:saved,slate:available})
 }
 async function challengeLock(b,k,x){
  if(!leagues.includes(x.league)||!valid(x.percent))return json({error:'Choose a side and a whole percentage.'},400)
  const match=(await opponents(b,x.league)).find(o=>sameGame(o.game,x))
  if(!match)return json({error:'This matchup or its forecast changed. Refresh the schedule.'},409)
  let row
  const result=await modify(b,k,d=>{
   const rows=d.rows||=[]
   if(rows.some(r=>r.league===x.league&&r.id===x.id))return 'You already locked a call on this matchup.'
   const now=Date.now()
   if(!(Date.parse(match.game.start)>now))return 'This matchup has started.'
   if(rows.length>=10000)return 'Forecast history is full. Your earlier calls are safe.'
   row={...match.game,...match.bench,percent:x.percent,lockedAt:new Date(now).toISOString()}
   rows.unshift(row)
  })
  return result.ok?json({ok:true,row}):result
 }
 async function route(req,url,b,account,owner){
  if(!owner||!Object.hasOwn(people,account)||req.headers.get('X-FightLab-Owner')!==owner||req.headers.get('X-FightLab-Account')!==account)return json({error:'Select your profile again.'},403)
  const part=url.pathname.split('/').at(-1),pref='arena/profiles/'+owner
  const privateCalls='arena/challenge-v1/'+owner
  if(req.method==='GET'){
   if(part==='prefs')return json(await read(b,pref)||{})
   if(part==='club')return review(b,account)
   const league=url.searchParams.get('league')
   if(part==='challenge'&&(league===null||leagues.includes(league)))return challengeReview(b,privateCalls,league)
   if(part==='slate'&&leagues.includes(league))return json({rows:(await slate(b,league)).map(({q,...r})=>r)})
  }
  if(req.method!=='POST')return json({error:'Unsupported request'},400)
  const raw=await req.text()
  if(raw.length>16000)return json({error:'Too large'},413)
  let x
  try{x=JSON.parse(raw)}catch{}
  if(!x||typeof x!=='object')return json({error:'Invalid request'},400)
  if(part==='challenge')return challengeLock(b,privateCalls,x)
  if(part==='prefs')return modify(b,pref,d=>{
   if(x.layout)d.layout=textList(x.layout,/^[a-z]{2,18}$/,14)
   if(x.large)d.large=textList(x.large,/^[a-z]{2,18}$/,14)
   if(x.hidden)d.hidden=textList(x.hidden,/^[a-z]{2,18}$/,14)
   if(x.sports)d.sports=textList(x.sports,/^[a-z0-9-]{2,18}$/,8).filter(k=>leagues.includes(k))
   if(x.fighters)d.fighters=textList(x.fighters,/^[a-z0-9]{16}$/i,125)
   if(x.pins)d.pins=textList(x.pins,/^[a-z0-9-]{2,18}:[A-Za-z0-9_.:-]{1,85}$/,4)
   if(x.mute)d.mute=textList(x.mute,/^[a-z]{2,16}$/,24)
   for(const k of ['haptic','start','blind'])if(typeof x[k]==='boolean')d[k]=x[k]
  })
  if(part==='pair'){
   if(!Array.isArray(x.ids)||x.ids.length!==2||x.ids[0]===x.ids[1]||![3,5].includes(x.n))return json({error:'Select two fighters.'},400)
   const history=await snapshot(b,'history'),pair=x.ids.map(id=>history.fighters.find(f=>f.id===id))
   if(pair.some(z=>!z))return json({error:'Choose two fighters with recorded UFC history.'},400)
   return modify(b,path,d=>{
    const p={ids:x.ids,n:x.n,names:pair.map(z=>z.name),account,at:Date.now()}
    d.pairs=[p,...(d.pairs||[]).filter(r=>r.account!==account||String(r.ids)!==String(p.ids)||p.n!==r.n)].slice(0,60)
   })
  }
  if(part!=='vote'||!leagues.includes(x.league)||!valid(x.percent))return json({error:'Check the matchup and percentage.'},400)
  const g=(await slate(b,x.league)).find(r=>key(r)===key(x))
  if(!g)return json({error:'This matchup changed or closed. Refresh the schedule.'},409)
  const duel=x.rival&&x.rival!==account&&Object.hasOwn(people,x.rival)?[account,x.rival].sort():null
  if(x.rival&&!duel)return json({error:'Invalid opponent'},400)
  const bench=await benchmark(b,g)
  return modify(b,path,d=>{
   if(Date.parse(g.start)<=Date.now())return 'Forecasts have closed.'
   const rows=d.rows||=[]
   const own=rows.find(v=>key(v)===key(g)&&v.votes[account])
   if(own&&own.votes[account].percent!==x.percent)return 'Your forecast for this event is already locked.'
   let row=rows.find(v=>key(v)===key(g)&&String(v.duel)===String(duel))
   if(!row){
    const {q,...game}=g
    row={...game,duel,uid:crypto.randomUUID(),benchmark:bench,votes:{}}
    rows.unshift(row)
   }
   if(row.votes[account])return 'Your prediction is already locked.'
   row.votes[account]={percent:x.percent,at:Date.now()}
   if(rows.length>10000)return 'League storage is full. No older entries were removed.'
  })
 }
 return {route,key,visible,grade,allowed}
})()
