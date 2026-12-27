function bytes(x){const s=atob(x),b=new Uint8Array(s.length);for(let i=0;i<s.length;i++)b[i]=s.charCodeAt(i);return b}
function inflateFile(k){
 return new Response(bytes(files[k])).body.pipeThrough(new DecompressionStream('gzip'))
}
async function base(k){
 const data=await new Response(inflateFile(k)).json()
 // Fork (BetLab): restore the bundled archive only. Live snapshots and
 // cached provider responses keep their normal, unmodified structure.
 if(k==='rounds'){
  const [ids,counts,columns]=data
  let offset=0
  const side=()=>{const i=offset++;return columns.map(col=>col[i])}
  return Object.fromEntries(ids.map((id,i)=>[id,Array.from({length:counts[i]},()=>[side(),side()])]))
 }
 if(k==='history'){
  for(const [group,[keys,columns,more]] of Object.entries(data)){
   const rows=columns[0].map((_,i)=>{
    const row={}
    keys.forEach((key,j)=>{row[key]=columns[j][i]})
    return row
   })
   for(const [i,key,value] of more)rows[i][key]=value
   data[group]=rows
  }
 }
 if(k.startsWith('players-seed/')||k.startsWith('solo-seed/')){
  // Expand the build-time directory references before any feed or image lookup.
  const teams=new Map((data.teams||[]).map(t=>[t.id,t.name]))
  const expand=player=>{
   if(Array.isArray(player.photo))player.photo='https://a.espncdn.com/i/headshots/'+player.photo[0]+'/players/full/'+player.id+'.png'
   if(player.team===true)player.team=teams.get(player.teamId)
  }
  for(const player of data.players||[])expand(player)
  for(const event of data.events||[])event.field?.forEach(expand)
 }
 return data
}
function response(data,type='application/json',status=200,cache='no-store'){
 return new Response(type==='application/json'?JSON.stringify(data):data,{status,headers:{'Content-Type':type,'Cache-Control':cache,'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}})
}
const json=(d,s=200)=>response(d,'application/json',s)
const read=async (b,k)=>b?(await b.get(k+'.json'))?.json():null
const put=(b,k,v)=>b.put(k+'.json',JSON.stringify(v))
async function snapshot(b,k){
 let x=await read(b,k)
 if(k==='roster'){
   const doc=x||await base(k),watch=await read(b,'watch')||await base('watch'),moves=await snapshot(b,'moves')
   const combined=mergeRoster(doc,watch,lookup,moves),stamp=await read(b,'checked-roster')
   if(stamp?.sources){combined.sources=stamp.sources;combined.updated=stamp.checked}
   return combined
 }
 if(x&&k==='markets')return restoreMarkets(x)
 if(x&&k==='matrix'){
  const originals=new Map((await base('matrix')).map(f=>[f.url,f]))
  const currentById=new Map([...originals.values()].filter(v=>v.uid).map(v=>[v.uid,v]))
  x=x.filter(r=>!currentById.has(r.uid)||currentById.get(r.uid).url===r.url||r.date>currentById.get(r.uid).date)
  let seen=new Set(x.map(r=>r.url))
  for(let row of originals.values())if(!seen.has(row.url))x.push(row.date===x[0].date?row:{...row,rank:null,points:null})
  for(let r of x)if(r.rank==null&&originals.get(r.url)?.date===r.date&&originals.get(r.url)?.rank){Object.assign(r,originals.get(r.url))}
 }
 if(x)return x
 if(k==='markets')return {...merge(null,seed),origin:'saved'}
 return base(k)
}
const marketKey=f=>f.id+'-'+f.aid+'-'+f.bid
const validPrice=q=>Array.isArray(q)&&q.length===2&&q.every(n=>Number.isFinite(n)&&Math.abs(n)>=100)
const etDay=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'})
function withOpen(x,prev){
 const first=new Map()
 for(const feed of [seed,prev])for(const c of feed?.cards||[])for(const f of c.fights){
  if((!f.book||f.book==='DraftKings')&&validPrice(f.open))first.set(marketKey(f),f.open)
 }
 for(const c of x.cards)for(const f of c.fights){
  const key=marketKey(f)
  const open=prev?.tracked?.[key]?.open||x.tracked?.[key]?.open||first.get(key)
  if(open&&!f.open&&(!f.book||f.book==='DraftKings'))f.open=open
 }
 return x
}
// Preserve the final observed quote on each Eastern calendar date independently
// of the rolling change log. No timestamp is inferred from a booking or an opener.
function dailyWriter(base){
 const daily={...base},touched=new Map()
 function add(key,stamp,q){
  if(typeof stamp!=='string'||!stamp.includes('T')||!validPrice(q))return
  const ms=Date.parse(stamp)
  if(!Number.isFinite(ms))return
  if(!touched.has(key))touched.set(key,new Map((daily[key]||[]).map(r=>[etDay.format(Date.parse(r[0])),r])))
  const days=touched.get(key),day=etDay.format(ms),prior=days.get(day)
  if(!prior||ms>=Date.parse(prior[0]))days.set(day,[stamp,...q])
 }
 function finish(){
  for(const [key,days] of touched)daily[key]=[...days.values()].sort((a,b)=>Date.parse(a[0])-Date.parse(b[0]))
  return daily
 }
 return {add,finish}
}
function recordCards(feed,tracked,writer){
 for(const c of feed?.cards||[])for(const f of c.fights||[]){
  if(f.book&&f.book!=='DraftKings')continue
  const key=marketKey(f)
  const quote=f.book==='DraftKings'&&validPrice(f.odds)&&Number.isFinite(Date.parse(f.asof))
  if(quote)writer.add(key,f.asof,f.odds)
  if(quote||f.open||feed.history?.[key]?.length||tracked[key]){
   tracked[key]={id:f.id,a:f.a,b:f.b,division:f.division,open:f.open||tracked[key]?.open||null,date:c.date,eventName:c.name,source:f.source||tracked[key]?.source||null}
  }
 }
}
function restoreMarkets(x){
 if(x.daily)return withOpen(x)
 // The former history array was populated only with verified DraftKings price
 // changes. The card snapshot can have a later unchanged quote on another day.
 const tracked={...x.tracked},writer=dailyWriter()
 recordCards(seed,tracked,writer)
 for(const [key,rows] of Object.entries(x.history||{})){
  for(const [t,a,b] of rows)writer.add(key,t,[a,b])
 }
 recordCards(x,tracked,writer)
 return withOpen({...x,tracked,daily:writer.finish()})
}
function merge(old,source){
 const prev=old?restoreMarkets(old):null
 const history={...prev?.history},tracked={...prev?.tracked},writer=dailyWriter(prev?.daily)
 withOpen(source,prev)
 recordCards(source,tracked,writer)
 for(const f of source.cards.flatMap(c=>c.fights)){
  const id=marketKey(f),rows=history[id]||[]
  const fresh=f.book==='DraftKings'&&validPrice(f.odds)&&Number.isFinite(Date.parse(f.asof))
  if(fresh&&(!rows.length||Date.parse(f.asof)>=Date.parse(rows.at(-1)[0])&&(f.odds[0]!==rows.at(-1)[1]||f.odds[1]!==rows.at(-1)[2]))){
   history[id]=[...rows,[f.asof,...f.odds]].slice(-300)
  }else if(!history[id])history[id]=[]
 }
 const boutClocks=typeof EvidenceStore!=='undefined'?EvidenceStore.clocks(prev?.boutClocks,source):{}
 return {...source,history,tracked,daily:writer.finish(),boutClocks}
}
async function refresh(b,k){
 if(!b)return json({error:'Cloud storage unavailable'},503)
 const meta=await read(b,'checked-'+k),t=Date.now(),age=t-Date.parse(meta?.checked)
 if(age>=0&&age<(k==='markets'?120000:k==='news'?900000:3600000)&&(k!=='roster'||meta.sources))return json({...meta,cached:true})
 let result
 try{
  if(k==='markets'){
   const snap=await fetchMarkets()
   if((!snap.cards?.length&&!snap.remaining?.length)||!snap.checked&&snap.failed&&![...snap.cards||[],...snap.remaining||[]].some(c=>c.fights.some(f=>f.odds)))throw Error('Odds provider unavailable')
   // A slower poll mustn't overwrite a more recent card or drop its line history.
   const prior=await b.get('markets.json'),old=prior?await prior.json():merge(null,seed)
   if(prior&&Date.parse(old.updated)>Date.parse(snap.updated)&&Date.parse(old.updated)<=Date.now())throw Error('Earlier snapshot')
   const x=merge(old,snap)
   const written=await b.put('markets.json',JSON.stringify(x),{onlyIf:prior?{etagMatches:prior.etag}:{etagDoesNotMatch:'*'}})
   if(written===null)return json({cached:true,concurrent:true})
   result={cards:x.cards.length,fights:x.cards.flatMap(c=>c.fights).length,prices:x.cards.flatMap(c=>c.fights).filter(f=>f.odds).length,failed:x.failed}
  }else if(k==='news'){
   const before=await snapshot(b,'news')
   const data=await fetchNews(before)
   const count=data.sources.filter(s=>s.live).length
   if(!count||!data.articles.length)throw Error('No usable feeds')
   // An available events calendar alone cannot date the saved headlines.
   if(!data.sources.some(s=>s.live&&!/ · (schedule|results|events)$/.test(s.source)))data.updated=before.updated
   await put(b,k,data)
   result={active:count,feeds:data.sources.length,stories:data.articles.length,events:data.events.length,newest:data.articles[0].date}
  }else if(k==='roster'){
   const prior=await snapshot(b,'roster'),market=await snapshot(b,'markets')
   market.cards=market.cards.filter(c=>Date.parse(c.date)>t)
   const saved=await read(b,'rosterParts')||await base('rosterSources')
   const [ro,wa]=await Promise.allSettled([fetchSources({market,prior,saved}),fetch('https://www.roster.watch/',{signal:AbortSignal.timeout(11500)}).then(r=>r.ok?r.text():Promise.reject(Error('Roster Watch unavailable'))).then(getRoster)])
   const valid=wa.value?.length>500&&wa.value.length>=(prior.watchCount||0)*.90&&new Set(wa.value.map(w=>w.profile||w.name)).size>=wa.value.length*.99
   const input=ro.value?.document,info=ro.value?.state||Object.fromEntries(['calendar','media','reference'].map(k=>[k,{live:false,checked:saved[k]?.checked}]))
   info.watch={live:valid,checked:valid?new Date().toISOString():meta?.sources?.watch?.checked||prior.updated}
   if(!input&&!valid)throw Error('Roster unavailable')
   if(valid)await put(b,'watch',wa.value)
   if(input){
    await put(b,'rosterParts',{...saved,...ro.value.changes})
    await put(b,'roster',input)
   }
   const list=await snapshot(b,'roster')
   result={primary:!!input,sources:info,watch:!!valid,checkedRoster:input?.updated||prior.updated,total:list.fighters.length,listed:list.fighters.filter(z=>!z.conflict&&z.status!=='Suspended').length}
  }else if(k==='moves'){
   const moves=await updateMoves(await snapshot(b,k))
   await put(b,k,moves);result={changes:moves.length,through:moves[0]?.date}
  }else if(k==='matrix'){
   let old=await snapshot(b,k),rows=await updateMatrix()
   if(rows.length<450||!rows[0].date||rows[0].date<old[0]?.date||rows.some(r=>r.date!==rows[0].date))throw Error('Incomplete or older rankings')
   let byURL=new Map(old.map(f=>[f.url,f])),now=new Set(rows.map(f=>f.url))
   for(let row of rows)row.uid=byURL.get(row.url)?.uid
   const output=[...rows,...old.filter(x=>!now.has(x.url)).map(x=>x.date===rows[0].date?x:({...x,rank:null,points:null}))]
   await put(b,k,output);result={ranked:rows.length,date:rows[0].date}
  }else{
   let prev=await snapshot(b,k),out=await updateHistory(prev)
   if(out.fights.length>prev.fights.length){
    const {rounds,...data}=out
    const extras=await read(b,'extra')||{}
    await put(b,'extra',{...extras,...rounds});await put(b,k,data)
   }
   result={fights:out.fights.length,last:out.events.at(-1).date}
  }
  const stamp={checked:new Date().toISOString(),...result}
  await put(b,'checked-'+k,stamp);return json(stamp)
 }catch(e){return json({error:'Update unavailable. Last successful snapshot retained.',source:k},502)}
}
// Multi-book observations are intentionally isolated from the historical DK
// prices. Invalidate even a fresh cache after a replacement or schedule change.
async function sportsbookBoard(b,apiKey){
 const board=await snapshot(b,'markets'),now=Date.now()
 const identity=board.cards.filter(c=>Date.parse(c.date)>now).map(c=>[c.date,c.fights.map(marketKey)])
 const signature=JSON.stringify([2,!!apiKey,identity])
 const cache=await read(b,'books-v1'),age=now-Date.parse(cache?.payload?.checked)
 if(cache?.signature===signature&&age>=0&&age<120000)return json(cache.payload)
 const payload=await fetchBooks(board,{apiKey,now})
 payload.history=BookHistory.merge(cache?.payload?.history,board,payload,now)
 if(b)try{await put(b,'books-v1',{signature,payload})}catch{}
 return json(payload)
}
async function propsBoard(b){
 const board=await snapshot(b,'markets'),now=Date.now()
 const signature=JSON.stringify(board.cards.filter(c=>Date.parse(c.date)>now).map(c=>[c.date,c.fights.map(marketKey)]))
 const cached=await read(b,'dk-props-v1'),age=now-Date.parse(cached?.payload?.checked)
 if(cached?.signature===signature&&age>=0&&age<120000)return json(cached.payload)
 const payload=await fetchDKProps(board,{now})
 if(b)try{await put(b,'dk-props-v1',{signature,payload})}catch{}
 return json(payload)
}
// Read through the same upstream caches as the dashboard. No caller-supplied
// prices, identity, budget, state or webhook can alter the results of this scan.
async function dkAlert(b,apiKey){
 const updated=await refresh(b,'markets')
 if(!updated.ok)return json({error:'Schedule unavailable',opportunities:[]},503)
 const board=await snapshot(b,'markets')
 const feed=await (await sportsbookBoard(b,apiKey)).json()
 const guarded=async rows=>({...rows,scores:await read(b,'octagon/score-v1')})
 const initial=AlertScan.scan(await guarded(board),feed)
 if(!initial.opportunities.length)return json({...initial,rechecked:false})
 // Re-fetch the schedule and card feed separately if a split survived the
 // first quote. Reject changes in price, time, booking or sportsbook.
 try{
  const again=await fetchMarkets({maxRequests:9,recheck:initial.opportunities.map(x=>x.fight)})
  return json(AlertScan.confirm(initial,AlertScan.scan(await guarded(again),null)))
 }catch{return json({error:'Recheck unavailable',opportunities:[]},503)}
}
export default {async fetch(req,env,ctx,account,owner){
 try{
 const url=new URL(req.url),path=url.pathname,b=env.BUCKET
 if(req.method==='POST'&&(req.headers.get('sec-fetch-site')==='cross-site'||!req.headers.get('content-type')?.startsWith('application/json')))return json({error:'Invalid request'},403)
 if(path==='/')return response(web[path].replace('data-account=""',(AthletePhoto.enabled(env)?'data-portrait-art="on" ':'')+'data-account="'+account+'" data-owner="'+owner+'" data-identity="'+(req.headers.get('oai-authenticated-user-id')?'user':'pin')+'"'),'text/html; charset=utf-8')
 if(path==='/feed.json')return response(web[path],'application/json; charset=utf-8')
 if(Object.hasOwn(web,path))return response(web[path],path.endsWith('.js')?'text/javascript; charset=utf-8':'text/css')
 // Fork (BetLab): serve a blocked CDN logo through the existing gate.
 // Accept only known league paths and filenames, never a target URL.
 const teamLogo=/^\/team-logo\/(nfl|nba|nhl|mlb|wnba|ncaa|soccer|cricket|rugby\/teams)\/([a-z0-9]{1,10}\.png)$/.exec(path)
 if(teamLogo&&account&&req.method==='GET'){
  try{
   const target='https://a.espncdn.com/i/teamlogos/'+teamLogo[1]+'/500/'+teamLogo[2]
   const image=await fetch(target,{redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(5000)})
   if(image.ok&&!image.redirected&&image.headers.get('content-type')?.split(';')[0]==='image/png'&&Number(image.headers.get('content-length'))<2000000){
    return response(image.body,'image/png',200,'private, max-age=86400')
   }
  }catch{}
  return response('','text/plain',404,'private, max-age=300')
 }
 const portrait=/^\/(athlete-photo|api\/portrait-art)\/([a-z0-9-]{2,20})\/([a-zA-Z0-9_-]{1,60})$/.exec(path)
 if(portrait&&account){
  const [,mode,league,id]=portrait
  if(mode==='athlete-photo'&&req.method==='GET')return await AthletePhoto.image(league,id)
  if(mode==='api/portrait-art'&&req.method==='POST')return await AthletePhoto.art(req,env,league,id,account,owner)
  return json({},405)
 }
 if(Object.hasOwn(files,path)){
  const font=path.endsWith('.ttf')
  return response(font?inflateFile(path):bytes(files[path]),font?'font/ttf':path.endsWith('.webp')?'image/webp':'text/plain',200,'private,max-age=604800')
 }
 if(/^\/portraits\/\d{1,10}\.webp$/.test(path)){
  try{
   const r=await fetch('https://a.espncdn.com/i/headshots/mma/players/full/'+path.split('/')[2].split('.')[0]+'.png',{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(5000)})
   const mime=r.headers.get('content-type')?.split(';')[0]
   if(r.ok&&!r.redirected&&['image/png','image/jpeg','image/webp'].includes(mime))return response(r.body,mime,200,'private,max-age=86400')
  }catch{}
  return response('','text/plain',404,'private,max-age=300')
 }
 let key=path.split('/').pop()
 if(path.startsWith('/api/arena/'))return await ArenaStore.route(req,url,b,account,owner)
 if(path==='/api/evidence'&&req.method==='GET'&&account)return await EvidenceStore.route(b)
 if(path.startsWith('/api/pulse/'))return await PulseStore.route(req,url,b,account,owner,ctx)
 if(path==='/api/octagon'&&req.method==='GET')return await OctagonFeed.route(b,url)
 if(path.startsWith('/api/irl/'))return await IRLStore.route(b,url,req,ctx)
 if(path==='/api/markets'){
  const data=await snapshot(b,key)
  data.learning=await IRLStore.currentLearning(b,'ufc')
  IRLStore.background(ctx,'ufc',()=>IRLStore.mma(b))
  return json(data)
 }
 if(/^\/api\/(markets|history|matrix|roster|moves|news)$/.test(path))return json(await snapshot(b,key))
 if(path.startsWith('/api/sports/'))return await IRLStore.observe(b,url,await LeagueService.route(url,b,req),ctx)
 if(path==='/api/books'&&req.method==='GET'||path==='/api/refresh/books'&&req.method==='POST')return await sportsbookBoard(b,env.ODDS_API_KEY)
 if(path==='/api/dk-props'&&req.method==='GET'){
  const data=await (await propsBoard(b)).json()
  if(data.quotes?.length)IRLStore.background(ctx,'ufc',()=>IRLStore.mma(b,{force:true,feed:data}))
  return json(data)
 }
 if(path==='/api/arbitrage'&&req.method==='GET')return await dkAlert(b,env.ODDS_API_KEY)
 if(path==='/api/rounds')return json({...await base('rounds'),...await read(b,'extra')})
 if(path==='/api/results'&&req.method==='GET'){
  const prior=await read(b,'scoreboard-v1')
  if(prior&&Date.now()-Date.parse(prior.checked)<60000)return json(prior)
  const data=await recentResults()
  if(b)await put(b,'scoreboard-v1',data)
  return json(data)
 }
 if(path==='/api/status'&&!account&&req.headers.has('X-FightLab-Job')&&url.searchParams.get('monitor')==='1')return PulseStore.status(b)
 if(path==='/api/status'&&req.headers.has('X-FightLab-Job')&&url.searchParams.get('comparisons')==='1')return json({comparisons:await IRLStore.status(b)})
 if(path==='/api/status')return json(Object.fromEntries(await Promise.all(['markets','history','matrix','roster','moves','news'].map(async k=>[k,await read(b,'checked-'+k)||null]))))
 if(/^\/api\/refresh\/(markets|history|matrix|roster|moves|news)$/.test(path)&&req.method==='POST'){
  const result=await refresh(b,key)
  if(req.headers.has('X-FightLab-Job'))IRLStore.sweep(ctx,b,key)
  else if(key==='history')IRLStore.background(ctx,'ufc',()=>IRLStore.mma(b,{gradeOnly:true,refreshResults:true}))
  else if(key==='markets'&&result.ok)IRLStore.background(ctx,'ufc',()=>IRLStore.mma(b))
  return result
 }
 if(/^\/api\/sherdog\/[a-f0-9]{16}$/.test(path)){
  const url=sdUrls[key]; if(!url)return json({rows:[]})
  const cached=await read(b,'sd-'+key)
  if(cached&&Date.now()-cached.time<5*86400000)return json(cached)
  let seedSD=(await base('sherdog'))[key]
  if(!cached&&seedSD&&Date.now()<Date.parse('2026-12-29T00:00Z'))return json({...seedSD,seed:true})
  try{
   const value={...await sherdogHistory(url),time:Date.now()};if(b)await put(b,'sd-'+key,value);return json(value)
  }catch{return json({...cached||seedSD||{},stale:true})}
 }
 if(/^\/api\/pro\/\d{1,10}$/.test(path)){
  let fighter=(await snapshot(b,'matrix')).find(r=>r.url.endsWith('/'+key+'/'));if(!fighter)return json([],404)
  let cached=await read(b,'fighter-'+key),initial=(await base('pro'))[fighter.url]
  if(cached&&Date.now()-cached.time<5*86400000)return json(cached)
  if(!cached&&initial&&Date.now()<Date.parse('2026-12-31T00:00Z')&&(!fighter.last||initial[0]?.date>=fighter.last))return json({rows:initial,seed:true})
  try{
   const result={time:Date.now(),rows:await matrixHistory(fighter.url)}
   if(b)await put(b,'fighter-'+key,result);return json(result)
  }catch{return json(cached||{rows:initial||[],stale:true})}
 }
 if(req.method==='GET'&&/^\/api\/splits\/[a-z0-9-]{2,20}$/.test(path))return json(await PublicSplits.get(b,key))
 if(path==='/api/feedback'||path==='/api/feedback/status')return await feedbackEndpoint(req,url,b,account)
 if(path==='/api/slips'||path.startsWith('/api/slips/'))return await GroupSlips.route(req,url,env,account,owner)
 if(path==='/api/metrics')return await GroupSlips.metrics(req,url,env,account)
 if(path==='/api/journal'||path==='/api/journal/sports')return await JournalStore.serve(req,b,account,owner,path.endsWith('/sports'))
 return json({error:'Unavailable'},404)
 }catch(e){return json({error:'Data temporarily unavailable'},503)}
}}
