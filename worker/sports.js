const LeagueService=(()=>{
 const soloKinds=new Set(['tennis','boxing','golf','racing'])
 const ttl={weather:900,board:65,directory:3600,game:90,team:1800,player:21600,news:900,props:180,search:0}
 const acceptedPrice=v=>Number.isInteger(v)&&Math.abs(v)>=100
 const identity=g=>[g.id,g.a.id,g.b.id].join(':')
 // Normalize on read so live data, existing cache entries and offline snapshots
 // follow identical rules. These checks never change scores or feed the model.
 function standingsRow(c,team){
  if(!team?.stats?.length)return team
  let stats=team.stats
  const values=Object.fromEntries(stats.map(s=>[s.label,s.value]))
  const record=/^(\d+)-(\d+)(?:-(\d+))?$/.exec(team.record||'')
  let gp=Number(values.GP)
  const omit=new Set()
  if(record){
   const wins=+record[1],losses=+record[2],ties=+(record[3]||0)
   // Some college baseball tables omit ties in GP but include them in W-L-T.
   if(c.id==='collegebase'&&ties&&gp===wins+losses){
    gp+=ties
    stats=stats.map(s=>s.label==='GP'?{...s,value:String(gp)}:s)
   }
   if(gp>0&&gp===wins+losses&&ties===0&&['basketball','football','baseball'].includes(c.kind)){
    const rate=parseFloat(values['Win %'])
    if(Number.isFinite(rate)&&Math.abs(rate-100*wins/gp)>.2)omit.add('Win %')
   }
  }
  const pf=Number(values['PF/G']),pa=Number(values['PA/G']),diff=Number(values.Diff)
  const placeholder=c.kind==='baseball'&&gp>0&&pf===0&&pa===0
  const inconsistent=gp>0&&Math.abs((pf-pa)*gp-diff)>Math.max(1,.11*gp)
  if(placeholder||inconsistent){
   omit.add('PF/G');omit.add('PA/G')
   if(!placeholder&&omit.has('Win %'))omit.add('Diff')
  }
  if(omit.size)return {...team,stats:stats.filter(s=>!omit.has(s.label)),partialStats:true}
  return stats===team.stats?team:{...team,stats}
 }
 async function seedFor(config,kind){
  const k=kind+'-seed/'+config.id
  return files[k]?base(k):null
 }
 // The scoreboard and the game summary can update at different times.
 // Only a matching event with both team IDs can confirm a score. Kickoff
 // alone never changes an event from scheduled to live.
 const calendar=t=>Number.isFinite(Date.parse(t))?etDay.format(Date.parse(t)).replaceAll('-',''):''
 const onDay=(ev,day)=>ev.sessions?.some(s=>calendar(s.start)===day)||
   calendar(ev.start)<=day&&calendar(ev.end||ev.start)>=day
 const recentlyChecked=stamp=>Date.parse(stamp)<=Date.now()+5000&&Date.now()-Date.parse(stamp)<180000
 async function confirmScores(c,next,prior,seed,day,b){
  const now=Date.now(),today=calendar(new Date(now).toISOString())
  if(c.id==='cfl'||day&&day!==today&&day!==calendar(new Date(now-86400000).toISOString()))return next
  const rows=new Map((next?.games||[]).map(g=>[g.id,g]))
  const blocked=new Set([...(next?.cancelled||[]),...(next?.history||[])].map(g=>g.id))
  const recent=g=>!g.dateOnly&&!blocked.has(g.id)&&g.a?.id&&g.b?.id&&
   now>=Date.parse(g.start)&&now-Date.parse(g.start)<12*3600000&&(!day||calendar(g.start)===day)
  const pending=new Map()
  for(const board of [seed,prior,next]){
   for(const row of board?.games||[]){
    if(!recent(row))continue
    const current=rows.get(row.id)
    if(current&&(identity(current)!==identity(row)||!recent(current)||current.state==='post'))continue
    const stamp=row.checked||board.checked
    if(board!==next&&row.state==='post'){
     if(current||calendar(row.start)===(day||today))rows.set(row.id,{...row,checked:stamp,odds:null})
     pending.delete(row.id)
     continue
    }
    if(row.state==='in'&&board!==next&&current?.state==='pre')rows.set(row.id,{...row,checked:stamp,odds:null,saved:true})
    if(current?.state==='in'&&Number.isFinite(current.a.score)&&Number.isFinite(current.b.score)&&recentlyChecked(current.checked||next?.checked)&&!current.saved&&current.verification?.state!=='checking')continue
    if(row.state!=='post')pending.set(row.id,current||row)
   }
  }
  let recovered=0
  // Keep the additional cost bounded on large college and soccer boards.
  const due=[...pending.values()].sort((a,b)=>Date.parse(b.start)-Date.parse(a.start)).slice(0,4)
  await Promise.allSettled(due.map(async g=>{
   const detail=await teamGame(c,g.id),r=detail.game
   if(!r||identity(r)!==identity(g)||!recent(r)||!['in','post'].includes(r.state)||
     !recentlyChecked(detail.checked)||!Number.isFinite(r.a.score)||!Number.isFinite(r.b.score))return
   const old=rows.get(r.id)
   if(old?.state==='post'||old?.state==='in'&&r.state==='in'&&Date.parse(old.checked)>Date.parse(detail.checked))return
   rows.set(g.id,{...g,...r,a:{...g.a,...r.a},b:{...g.b,...r.b},odds:null,checked:detail.checked,
    link:r.link||g.link,venue:r.venue||g.venue,saved:false,fromSummary:true})
   recovered++
   await put(b,'sport-v1/'+c.id+'/game/'+g.id,{data:detail,stored:Date.now()})
  }))
  if(!next&&!recovered)return null
  if(!next){
   const fallback=prior||seed
   for(const g of fallback?.games||[])if(!rows.has(g.id)&&(!day||calendar(g.start)===day))rows.set(g.id,{...g,saved:true,checked:g.checked||fallback.checked,odds:null})
   return {games:[...rows.values()],history:prior?.history||[],source:fallback?.source,partial:true,summaryOnly:true,checked:fallback?.checked}
  }
  return {...next,games:[...rows.values()]}
 }
 function mergeBoard(remote,saved,initial,selectedDay){
  const history=new Map()
  const cancelled=new Set((remote?.cancelled||[]).map(g=>String(g.id)))
  for(const board of [initial,saved,remote]){
   for(const g of [...(board?.history||[]),...(board?.games||[])]){
    if(g.state==='post'&&g.a&&g.b&&!cancelled.has(String(g.id))&&Date.parse(g.start)<Date.now())history.set(identity(g),g)
   }
  }
  const source=remote||saved||initial
  if(!source)return null
  const games=(source.games||[]).filter(g=>!cancelled.has(String(g.id)))
  if(!selectedDay&&!games.length&&!source.events?.length&&source!==initial){
   for(const game of initial?.games||[])if(game.a&&game.b&&!cancelled.has(String(game.id))&&Date.parse(game.start)>Date.now()&&game.state==='pre'&&!history.has(identity(game)))games.push({...game,odds:null,saved:true})
  }
  const combined={...source,games,history:[...history.values()].sort((a,b)=>Date.parse(b.start)-Date.parse(a.start)).slice(0,3600)}
  {
   for(const name of selectedDay?['players']:['events','players']){
    const items=new Map()
    for(const b of [initial,saved,remote]){
     for(const row of b?.[name]||[])if(row.id){
      if(name==='events'&&(cancelled.has(String(row.id))||b!==source&&row.state!=='post'))continue
      const id=String(row.id),old=items.get(id)
      const merged={...old,...row}
      if(name==='players'&&old?.name===row.name&&!row.photo&&old.photo)merged.photo=old.photo
      if(name==='players')for(const k of ['stats','logs'])if(old?.[k]?.length&&!row[k]?.length)merged[k]=old[k]
      items.set(id,merged)
     }
    }
    if(items.size)combined[name]=[...items.values()]
   }
  }
  return combined
 }
 async function record(b,config,games){
  const key='sport-v1/lines/'+config.id
  for(let retry=0;retry<3;retry++){
   const previous=await b.get(key+'.json')
   const dict=previous?await previous.json():{}
   const now=Date.now()
   let changed=false
   for(const g of games){
    const q=g.odds
    if(g.state!=='pre'||!(Date.parse(g.start)>now)||q?.book!=='DraftKings'||!acceptedPrice(q.a)||!acceptedPrice(q.b)||!(Math.abs(now-Date.parse(q.asof))<180000))continue
    const id=identity(g)
    const row=dict[id]??={start:g.start,series:[]}
    const point=[q.asof,q.a,q.b,q.draw??null,q.spread??null,q.total??null,q.spreadA??null,q.spreadB??null,q.over??null,q.under??null]
    const prior=row.series.at(-1)
    if(prior&&Date.parse(row.lastSeen||prior[0])>=Date.parse(point[0]))continue
    row.lastSeen=point[0];changed=true
    if(prior&&(etDay.format(Date.parse(prior[0]))===etDay.format(Date.parse(point[0]))&&point.slice(1).every((v,i)=>v===prior[i+1])))continue
    row.start=g.start
    row.series.push(point)
    row.series=row.series.slice(-100)
    changed=true
   }
   for(const [id,row] of Object.entries(dict))if(Date.parse(row.start)<now-35*86400000)delete dict[id]
   if(!changed||await b.put(key+'.json',JSON.stringify(dict),{onlyIf:previous?{etagMatches:previous.etag}:{etagDoesNotMatch:'*'}}))return dict
  }
  return await read(b,key)||{}
 }
 async function playerLines(b,c){
  const feed=await propFeed(c)
  if(!feed.rows.length||typeof SportEngines==='undefined')return feed
  const seed=await seedFor(c,'players'),norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'')
  const people=new Map()
  for(const p of seed?.players||[]){
   const name=norm(p.name)
   people.set(name,people.has(name)?null:p)
  }
  let remaining=5
  const pending=new Map()
  await Promise.allSettled(feed.rows.map(async r=>{
   const player=people.get(norm(r.name)),club=seed?.teams?.find(t=>t.id===player?.teamId)
   const code=norm(r.team?.abbreviation||r.team?.name||r.team)
   if(!player||!club||!code||![club.name,club.abbr].some(v=>norm(v)===code))return
   if(!pending.has(player.id)){
    if(remaining--<=0)return
    pending.set(player.id,(async()=>{
     const key='sport-v1/'+c.id+'/player/'+player.id+'/'+club.id
     let old=await read(b,key)
     if(!old||Date.now()-old.stored>3600000){
      const data=await sportPlayer(c,player.id,club.id,seed)
      if(!data?.stale){old={data,stored:Date.now()};await put(b,key,old)}
     }
     return old?.data
    })())
   }
   const x=await pending.get(player.id)
   if(!x||x.stale||norm(x.name)!==norm(player.name)||String(x.teamId)!==String(club.id))return
   const output=SportEngines.player(c,x,Date.parse(r.start)).find(v=>v.label===r.label)
   const est=SportEngines.over(output,r.entries[0].line)
   if(est)r.projection={...est,teamId:String(club.id),at:output.at,n:output.n,mean:output.mean}
  }))
  return feed
 }
 async function route(url,b,req){
  if(req.method!=='GET')return json({error:'Read only'},405)
  const [, , ,sport,part,code='',tail]=url.pathname.split('/')
  const c=sportLeagues.find(l=>l.id===sport)
  if(!c||!Object.hasOwn(ttl,part)||tail!==undefined||!/^[-a-zA-Z0-9_.:]{0,70}$/.test(code))return json({error:'Unknown league or view'},404)
  const solo=soloKinds.has(c.kind)
  const param=url.searchParams,day=param.get('day')||'',team=param.get('team')||'',query=(param.get('q')||'').trim().slice(0,60)
  if((day&&(!/^20\d{6}$/.test(day)||calendar(day.slice(0,4)+'-'+day.slice(4,6)+'-'+day.slice(6)+'T16:00Z')!==day))||!/^[-a-zA-Z0-9_.:]{0,55}$/.test(team)||(['game','weather','team','player'].includes(part)&&(!code||code==='.'||code==='..')))return json({error:'Invalid request'},400)
  if(part==='weather'){
   const last=await read(b,['sport-v1',sport,'board',day||'latest'].join('/')).catch(()=>null)
   function find(d){return [...d?.games||[],...d?.events||[]].find(g=>String(g.id)===code)}
   const game=find(last?.data)||find(await seedFor(c,solo?'solo':'team'))
   if(!game)return json({error:'Unknown event'},404)
   return json(await VenueForecast.load(b,c,game,param.get('sync')==='1'))
  }
  if(part==='search')return json(query.length>=3&&c.kind!=='boxing'?await sportSearch(c,query):{players:[]})
  const key=['sport-v1',sport,part,part==='board'?day||'latest':code||'latest',team].filter(Boolean).join('/')
  const cached=await read(b,key).catch(()=>null)
  const seedRequest=param.get('cached')==='1'
  const forced=param.get('sync')==='1'
  const fast=part==='board'&&(param.get('live')==='1'||[...cached?.data?.games||[],...cached?.data?.events||[]].some(g=>
   g.state==='in'||g.state==='pre'&&!g.dateOnly&&Math.abs(Date.now()-Date.parse(g.start))<900000))||
   part==='game'&&cached?.data?.game?.state!=='post'
  const fresh=cached&&Date.now()>=cached.stored&&Date.now()-cached.stored<(forced?12000:fast?20000:ttl[part]*1000)
  let initial=null
  if(part==='board'){
   const seed=await seedFor(c,solo?'solo':'team')
   initial=solo?seed:seed?teamSeed(seed):null
  }
  if(['directory','news'].includes(part)||['team','player'].includes(part)&&!solo)initial=await seedFor(c,'players')
  const fetchNew=async()=>{
   switch(part){
    case 'board':{
     if(solo)return soloBoard(c,day)
     const current=await teamBoard(c,day).catch(()=>null)
     const prior=cached?.data||(day?(await read(b,'sport-v1/'+sport+'/board/latest').catch(()=>null))?.data:null)
     return confirmScores(c,current,prior,initial,day,b)
    }
    case 'directory':return sportDirectory(c,initial)
    case 'game':return teamGame(c,code)
    case 'team':return sportTeam(c,code,initial)
    case 'player':return solo?soloPlayer(c,code):sportPlayer(c,code,team,initial)
    case 'news':return sportNews(c)
    case 'props':return playerLines(b,c)
   }
  }
  let data=fresh?cached.data:null,source=fresh?'cache':'feed'
  if(!data&&!seedRequest){
   try{
    const next=await fetchNew()
    if(!next||part==='directory'&&!next.teams?.length||part==='news'&&!next.articles?.length||part==='team'&&!next.team||part==='player'&&!next.name||part==='board'&&!Array.isArray(next.games))throw Error('Unavailable')
    data=next
    if(part==='board'&&!day&&cached?.data?.history?.length){
     const recent=mergeBoard(next,cached.data,null,false)
     data={...next,history:recent.history.slice(0,600)}
    }
    if(!data.summaryOnly){
     const stamp=Date.parse(data.checked)
     const improved=part==='board'&&data.games?.some(g=>g.fromSummary&&Date.parse(g.checked)>Date.parse(cached?.data?.checked))
     if(improved||!cached?.data?.checked||!(stamp<Date.parse(cached.data.checked))){
      await put(b,key,{data,stored:Date.now()}).catch(()=>{})
     }else if(part==='board'||part==='game'){data=cached.data;source='cache'}
    }
   }catch{}
  }
  if(!data){
   source='saved'
   data=cached?.data||(!day&&['directory','news','board'].includes(part)&&initial)
   if(part==='news'&&data)data={articles:data.articles||[],checked:data.checked}
   if(!data&&part==='board'&&day){
    const latest=(await read(b,'sport-v1/'+sport+'/board/latest').catch(()=>null))?.data
    for(const board of [latest,initial]){
     if(!board)continue
     const games=[...board.games||[],...board.history||[]].filter(g=>calendar(g.start)===day)
     const events=(board.events||[]).filter(g=>onDay(g,day))
     if(games.length||events.length){data={...board,games,events};break}
    }
   }
  }
  if(!data)return json({error:'No saved data for this view.'},503)
  if(part==='directory'&&data.teams)data={...data,teams:data.teams.map(row=>standingsRow(c,row))}
  if(part==='team')data={...data,team:standingsRow(c,data.team)}
  if(part==='board'){
   data=mergeBoard(data,null,initial,day)
   const gameRows=data.games.filter(g=>g.a?.id&&g.b?.id)
   const log=await record(b,c,source==='feed'?gameRows:[]).catch(()=>({}))
   for(const game of gameRows){
    const entry=log[identity(game)]
    game.lines=entry?.series?.slice()||[]
    game.linesLastSeen=entry?.lastSeen
    const last=game.lines.at(-1)
    if(last&&Date.parse(entry.lastSeen)>Date.parse(last[0]))game.lines.push([entry.lastSeen,...last.slice(1)])
   }
   if(day){
    data.games=data.games.filter(g=>calendar(g.start)===day)
    if(data.events)data.events=data.events.filter(g=>onDay(g,day))
   }
  }
  return json({...data,origin:source})
 }
 return {route,playerLines}
})()
