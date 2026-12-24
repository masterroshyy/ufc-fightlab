const LeagueService=(()=>{
 const soloKinds=new Set(['tennis','boxing','golf','racing'])
 const ttl={weather:900,board:65,directory:3600,game:90,team:1800,player:21600,news:900,props:180,search:0}
 const acceptedPrice=v=>Number.isInteger(v)&&Math.abs(v)>=100
 const identity=g=>[g.id,g.a.id,g.b.id].join(':')
 async function seedFor(config,kind){
  const k=kind+'-seed/'+config.id
  return files[k]?base(k):null
 }
 function mergeBoard(remote,saved,initial,selectedDay){
  const history=new Map()
  for(const board of [initial,saved,remote]){
   for(const g of [...(board?.history||[]),...(board?.games||[])]){
    if(g.state==='post'&&g.a&&g.b&&Date.parse(g.start)<Date.now())history.set(identity(g),g)
   }
  }
  const source=remote||saved||initial
  if(!source)return null
  const games=[...(source.games||[])]
  if(!selectedDay&&!games.length&&!source.events?.length&&source!==initial){
   for(const game of initial?.games||[])if(game.a&&game.b&&Date.parse(game.start)>Date.now()&&game.state==='pre'&&!history.has(identity(game)))games.push({...game,odds:null,saved:true})
  }
  const combined={...source,games,history:[...history.values()].sort((a,b)=>Date.parse(b.start)-Date.parse(a.start)).slice(0,3600)}
  {
   for(const name of selectedDay?['players']:['events','players']){
    const items=new Map()
    for(const b of [initial,saved,remote]){
     for(const row of b?.[name]||[])if(row.id){
      const id=String(row.id),old=items.get(id)
      const merged={...old,...row}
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
    const point=[q.asof,q.a,q.b,q.draw??null,q.spread??null,q.total??null]
    const prior=row.series.at(-1)
    if(prior&&(Date.parse(prior[0])>=Date.parse(point[0])||(etDay.format(Date.parse(prior[0]))===etDay.format(Date.parse(point[0]))&&point.slice(1).every((v,i)=>v===prior[i+1]))))continue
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
 async function route(url,b,req){
  if(req.method!=='GET')return json({error:'Read only'},405)
  const [, , ,sport,part,code='',tail]=url.pathname.split('/')
  const c=sportLeagues.find(l=>l.id===sport)
  if(!c||!Object.hasOwn(ttl,part)||tail!==undefined||!/^[-a-zA-Z0-9_.:]{0,70}$/.test(code))return json({error:'Unknown league or view'},404)
  const solo=soloKinds.has(c.kind)
  const param=url.searchParams,day=param.get('day')||'',team=param.get('team')||'',query=(param.get('q')||'').trim().slice(0,60)
  if((day&&!/^20\d{6}$/.test(day))||!/^[-a-zA-Z0-9_.:]{0,55}$/.test(team)||(['game','weather','team','player'].includes(part)&&(!code||code==='.'||code==='..')))return json({error:'Invalid request'},400)
  if(part==='weather'){
   const last=await read(b,['sport-v1',sport,'board',day||'latest'].join('/')).catch(()=>null)
   function find(d){return [...d?.games||[],...d?.events||[]].find(g=>String(g.id)===code)}
   const game=find(last?.data)||find(await seedFor(c,solo?'solo':'team'))
   if(!game)return json({error:'Unknown event'},404)
   return json(await VenueForecast.load(b,c,game,param.get('sync')==='1'))
  }
  if(part==='search')return json(query.length>=3&&!solo?await sportSearch(c,query):{players:[]})
  const key=['sport-v1',sport,part,part==='board'?day||'latest':code||'latest',team].filter(Boolean).join('/')
  const cached=await read(b,key)
  const seedRequest=param.get('cached')==='1'
  const forced=param.get('sync')==='1'
  const fresh=cached&&Date.now()-cached.stored<(forced?12000:ttl[part]*1000)
  let initial=null
  if(part==='board'){
   const seed=await seedFor(c,solo?'solo':'team')
   initial=solo?seed:seed?teamSeed(seed):null
  }
  if(['directory','news'].includes(part)||['team','player'].includes(part)&&!solo)initial=await seedFor(c,'players')
  const fetchNew=async()=>{
   switch(part){
    case 'board':return solo?soloBoard(c,day):teamBoard(c,day)
    case 'directory':return sportDirectory(c,initial)
    case 'game':return teamGame(c,code)
    case 'team':return sportTeam(c,code,initial)
    case 'player':return solo?soloPlayer(c,code):sportPlayer(c,code,team,initial)
    case 'news':return sportNews(c)
    case 'props':return propFeed(c)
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
    await put(b,key,{data,stored:Date.now()}).catch(()=>{})
   }catch{}
  }
  if(!data){
   source='saved'
   data=cached?.data||(!day&&['directory','news','board'].includes(part)&&initial)
   if(part==='news'&&data)data={articles:data.articles||[],checked:data.checked}
   if(!data&&part==='board'&&day&&initial){
    const games=[...initial.games||[],...initial.history||[]].filter(g=>Date.parse(g.start)&&etDay.format(Date.parse(g.start)).replaceAll('-','')===day)
    if(games.length)data={...initial,games,events:[]}
   }
  }
  if(!data)return json({error:'No saved data for this view.'},503)
  if(part==='board'){
   data=mergeBoard(data,null,initial,day)
   const gameRows=data.games.filter(g=>g.a?.id&&g.b?.id)
   const log=await record(b,c,source==='feed'?gameRows:[]).catch(()=>({}))
   for(const game of gameRows)game.lines=log[identity(game)]?.series||[]
   if(day&&solo)data.games=data.games.filter(g=>Date.parse(g.start)&&etDay.format(Date.parse(g.start)).replaceAll('-','')===day)
  }
  return json({...data,origin:source})
 }
 return {route}
})()
