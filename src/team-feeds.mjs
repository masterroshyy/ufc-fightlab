// Scores, slates and box scores from ESPN. Canadian football uses CFL.ca.
// Every game keeps side A = designated home and B = designated away, including neutral sites.
const DAY=86400000
const iso=t=>new Date(t).toISOString()
const list=x=>Array.isArray(x)?x:[]
const label=x=>typeof x==='string'||typeof x==='number'?String(x).trim().slice(0,180):''
const id=x=>/^\d{1,14}$/.test(String(x))?String(x):''
const color=x=>/^#?[a-f0-9]{6}$/i.test(x)?x.replace('#',''):''
const https=x=>/^https:\/\/([\w.-]+\.)?(espn\.com|espn\.in|espncdn\.com|espncricinfo\.com|cfl\.ca)\//i.test(x)?x:''
const timestamp=x=>Number.isFinite(Date.parse(x))?iso(x):null
const base=c=>'https://site.api.espn.com/apis/site/v2/sports/'+c.sport+'/'+c.league+'/'
const et=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'})
function day(t){
 const parts=Object.fromEntries(et.formatToParts(new Date(t)).map(x=>[x.type,x.value]))
 return parts.year+parts.month+parts.day
}
async function get(url,html=false){
 const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),9000)
 try{
  const res=await fetch(url,{signal:abort.signal,headers:{Accept:html?'text/html':'application/json'}})
  if(!res.ok)throw Error('Scoreboard unavailable')
  const stamp=Date.now(),seen=Date.parse(res.headers.get('date')),age=Math.max(0,Number(res.headers.get('age')||0))*1000
  if(!Number.isFinite(age))throw Error('Unknown data age')
  return {checked:iso(Math.min(stamp-age,Number.isFinite(seen)?seen:stamp)),data:html?await res.text():await res.json()}
 }finally{clearTimeout(timer)}
}
function number(value){
 const clean=label(value).replace('−','-').replace(/^[uo]/i,'')
 return /^[-+]?\d{1,6}(?:\.\d+)?$/.test(clean)?Number(clean):null
}
function price(value){
 const n=number(value)
 return Number.isInteger(n)&&Math.abs(n)>=100?n:null
}
function available(x){
 return !!x&&!x.suspended&&!x.isSuspended&&x.active!==false&&x.available!==false&&!x.closed
}
function readOdds(rows,a,b,checked){
 const choices=list(rows).filter(r=>r?.provider?.name?.toLowerCase()==='draftkings')
 if(choices.length!==1||!available(choices[0]))return null
 const o=choices[0]
 for(const [side,team] of [['home',a],['away',b]]){
  const q=o[side+'TeamOdds']
  if(q&&(!available(q)||q.team?.id!=null&&id(q.team.id)!==team.id))return null
 }
 const line=(market,side,phase='close')=>{
  if(!available(market)||!available(market[side]))return {}
  const item=market[side][phase]
  return available(item)?item:{}
 }
 const prices=(phase,market,side)=>price(line(market,side,phase).odds)
 function group(phase){
  const current=phase==='close',ml=o.moneyline,sp=o.pointSpread,tot=o.total
  const pick=(side,legacy)=>prices(phase,ml,side)??(!ml&&current?price(legacy):null)
  const home=number(line(sp,'home',phase).line)??(!sp&&current?number(o.spread):null)
  const away=number(line(sp,'away',phase).line)
  const high=number(line(tot,'over',phase).line)??(!tot&&current?number(o.overUnder):null)
  const low=number(line(tot,'under',phase).line)
  const spread=away!=null&&home!==-away?null:home,total=low!=null&&low!==high?null:high
  return {
   a:pick('home',o.homeTeamOdds?.moneyLine),b:pick('away',o.awayTeamOdds?.moneyLine),draw:pick('draw',o.drawOdds?.moneyLine),
   spread,spreadA:spread==null?null:prices(phase,sp,'home')??(!sp&&current?price(o.homeTeamOdds?.spreadOdds):null),
   spreadB:spread==null?null:prices(phase,sp,'away')??(!sp&&current?price(o.awayTeamOdds?.spreadOdds):null),
   total,over:total==null?null:prices(phase,tot,'over')??(!tot&&current?price(o.overOdds):null),
   under:total==null?null:prices(phase,tot,'under')??(!tot&&current?price(o.underOdds):null)
  }
 }
 const close=group('close'),open=group('open')
 if(![close.a,close.b,close.draw,close.spread,close.total].some(Number.isFinite))return null
 for(const [key,value] of Object.entries(open))close['open'+key[0].toUpperCase()+key.slice(1)]=value
 return {...close,book:'DraftKings',asof:checked}
}
function side(row,state){
 const team=row?.team
 if(!team||!id(team.id??row.id))return null
 const name=label(team.displayName||team.name)
 if(!name||/^(TBA|TBD|To Be Determined|Winner of |Loser of )/i.test(name))return null
 const records=list(row.records||row.record),record=records.find(r=>r.type==='total'||r.name==='overall')||records[0]
 const scoreText=state==='pre'?'':label(row.score?.displayValue??row.score)
 const score=number(scoreText.split(/[ /(]/)[0])
 const rank=number(row.curatedRank?.current??row.rank)
 const winner=state==='post'&&row.winner!=null?String(row.winner)==='true':null
 return {id:id(team.id??row.id),name,abbr:label(team.abbreviation||team.shortDisplayName||name),logo:https(team.logo||team.logos?.[0]?.href),
  color:color(team.color),score,scoreText,winner,record:label(record?.summary||record?.displayValue),rank:rank>0&&rank<99?rank:null,form:label(row.form)}
}
function eventRow(e,checked,extra={}){
 const c=e?.competitions?.[0],start=timestamp(c?.date||e?.date),status=c?.status?.type??e?.status?.type
 const state=status?.state
 if(!start||!id(e?.id)||!['pre','in','post'].includes(state)||c?.competitors?.length!==2)return null
 if(/CANCEL|ABANDON|FORFEIT|POSTPON|SUSPEND|NO RESULT|VOID/i.test([status.name,status.description,status.detail].join(' ')))return null
 const a=side(c.competitors.find(r=>r.homeAway==='home'),state),b=side(c.competitors.find(r=>r.homeAway==='away'),state)
 if(!a||!b||a.id===b.id)return null
 const venue=extra.gameInfo?.venue||c.venue
 const odds=state==='pre'&&available(c)&&Date.parse(start)>Date.parse(checked)?readOdds(extra.pickcenter||c.odds,a,b,checked):null
 return {id:id(e.id),name:label(e.name)||b.name+' at '+a.name,start,state,status:label(status.shortDetail||status.detail||status.description),
  neutral:!!c.neutralSite,venue:label(venue?.fullName),city:label(venue?.address?.city),region:label(venue?.address?.state),country:label(venue?.address?.country),
  indoor:typeof venue?.indoor==='boolean'?venue.indoor:null,dateOnly:c.timeValid===false||/\b(TBD|TBA)\b/.test(status.shortDetail||''),
  lat:Number.isFinite(venue?.geo?.latitude)?venue.geo.latitude:null,lon:Number.isFinite(venue?.geo?.longitude)?venue.geo.longitude:null,broadcast:label(c.broadcast||c.broadcasts?.[0]?.names?.[0]),
  a,b,odds,link:list(e.links).map(l=>https(l?.href)).find(Boolean)||''}
}
function isResult(g){
 return g?.state==='post'&&Number.isFinite(g.a.score)&&Number.isFinite(g.b.score)
}
function unique(rows){
 const map=new Map()
 for(const row of rows)if(row)map.set(row.id,row)
 return [...map.values()].sort((a,b)=>a.start.localeCompare(b.start)||a.id.localeCompare(b.id))
}
function view(rows,date,now){
 const history=rows.filter(g=>isResult(g)&&Date.parse(g.start)<now)
 if(date)return {history,games:rows.filter(g=>day(g.start)===date)}
 const today=day(now),active=rows.filter(g=>g.state==='in'||g.state==='pre'&&Date.parse(g.start)>now)
 const soon=active.filter(g=>Date.parse(g.start)<now+14*DAY)
 const slate=soon.length?soon:active.slice(0,100)
 let games=unique([...rows.filter(g=>g.state==='post'&&day(g.start)===today),...slate]).slice(0,250)
 if(!games.length&&history.length)games=history.slice(-12).reverse()
 return {games,history}
}
async function cflBoard(date,now){
 const year=Number((date||day(now)).slice(0,4)),source='https://www.cfl.ca/schedule/'+year+'/'
 const {data,checked}=await get(source,true)
 const raw=[...data.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(m=>m[1]).find(x=>x.includes('"home_team_score"'))
 if(!raw)throw Error('CFL schedule unavailable')
 const values=JSON.parse(raw),teams=new Map(),venues=new Map()
 for(const row of values)if(row?.ID&&row?.name&&row?.capacity&&row?.time_zone){
  const key=id(values[row.ID])
  if(key)venues.set(key,label(values[row.name]))
 }
 for(const r of values)if(r?.abbreviation&&r.ID&&r.region_label){
  const key=id(values[r.ID])
  teams.set(key,{id:key,name:label(values[r.region_label]).replace(/\w+/g,w=>w[0]+w.slice(1).toLowerCase())+' '+label(values[r.name]),abbr:label(values[r.abbreviation]),color:color(values[r.primary_color]),record:'',logo:''})
 }
 const rows=[]
 for(const r of values){
  if(!r?.start_at||!r.home_team_id||!r.away_team_id)continue
  const home=teams.get(id(values[r.home_team_id])),away=teams.get(id(values[r.away_team_id]))
  const start=timestamp(values[r.start_at]),status=label(values[r.game_status])
  if(!home||!away||!start||!start.startsWith(String(year))||!id(values[r.ID])||/cancel|postpone/i.test(status))continue
  const state=/finished|final/i.test(status)?'post':Date.parse(start)>now?'pre':'in'
  if(state==='in'&&Date.parse(start)<now-DAY)continue
  const x=state==='pre'?null:number(values[r.home_team_score]),y=state==='pre'?null:number(values[r.away_team_score])
  rows.push({id:id(values[r.ID]),name:away.name+' at '+home.name,start,status,state,neutral:r.kind&&values[r.kind]==='greyCup',venue:venues.get(id(values[r.venue_id]))||'',
   a:{...home,score:x,winner:state==='post'?x>y:null},b:{...away,score:y,winner:state==='post'?y>x:null},odds:null,link:source})
 }
 if(!rows.length)throw Error('Season unavailable')
 return {...view(unique(rows),date,now),checked,source}
}
export async function teamBoard(config,date='',now=Date.now()){
 if(date&&!/^\d{8}$/.test(date))throw Error('Invalid date')
 if(config.id==='cfl')return cflBoard(date,now)
 const source=base(config)+'scoreboard'
 const group=['cbb','wcbb'].includes(config.id)?'&groups=50':config.id==='cfb'?'&groups=80':''
 const checkedDay=day(now)
 const large=['cbb','wcbb','collegebase','mlb'].includes(config.id)
 const query=key=>source+'?dates='+key+'&limit='+(large?250:500)+group
 const urls=new Set()
 if(date){
  urls.add(query(date))
  if(config.kind==='soccer'||config.kind==='cricket'||config.kind==='rugby')urls.add(query(day(Date.parse(date.slice(0,4)+'-'+date.slice(4,6)+'-'+date.slice(6)+'T12:00:00Z')+DAY)))
  // ESPN's cricket umbrellas often return only the latest campaign.
  if(config.kind==='cricket'){
   const year=Number(date.slice(0,4)),month=Number(date.slice(4,6))
   const season=config.id==='ipl'?{2024:1410320,2025:1449924,2026:1510719}[year]:{2023:1386092,2024:1443056,2025:1490534}[year-(month<6?1:0)]
   if(season)urls.add(query(date).replace('/'+config.league+'/','/'+season+'/'))
  }
 }else{
  urls.add(source+(group?'?limit=250'+group:''))
  if(large){
   for(const diff of [-2,-1,0,1,2,3])urls.add(query(day(now+diff*DAY)))
  }else{
   if(config.id==='ipl'&&checkedDay.startsWith('2026'))urls.add(query('2026').replace('/8048/','/1510719/'))
   urls.add(query(checkedDay.slice(0,6)))
   if(Number(checkedDay.slice(6))>15)urls.add(query(day(now+17*DAY).slice(0,6)))
   else urls.add(query(day(now-17*DAY).slice(0,6)))
  }
 }
 const pages=await Promise.allSettled([...urls].map(async url=>{
  const {data,checked}=await get(url)
  if(!Array.isArray(data.events))throw Error('No feed')
  return {checked,rows:data.events.map(e=>eventRow(e,checked)).filter(Boolean)}
 }))
 const ok=pages.filter(p=>p.status==='fulfilled').map(p=>p.value).sort((a,b)=>a.checked.localeCompare(b.checked))
 if(!ok.length)throw Error('Missing feed')
 const rows=unique(ok.flatMap(p=>p.rows))
 if(date&&pages[0].status==='rejected'&&!rows.some(g=>day(g.start)===date))throw Error('Missing feed')
 if(!date&&!rows.length)throw Error('Schedule unavailable')
 return {...view(rows,date,now),checked:ok.at(-1).checked,source,partial:ok.length!==pages.length}
}
// Offline history is indexed by team to keep the Worker small. All matches retain the original event ID.
export function teamArchive(events,checked){
 return events.map(e=>eventRow(e,checked)).filter(isResult)
}
export function teamCompact(board){
 const index=new Map(),teams=[]
 function code(s){
  if(!index.has(s.id)){
   index.set(s.id,teams.length)
   teams.push([s.id,s.name,s.abbr,s.logo,s.color])
  }
  return index.get(s.id)
 }
 const history=unique(board.history).filter(isResult).map(g=>[g.id,Date.parse(g.start)/60000,code(g.a),code(g.b),g.a.score,g.b.score,+g.neutral,
   g.a.winner===true?1:g.b.winner===true?2:0,...(g.a.scoreText?.includes('/')||g.b.scoreText?.includes('/')?[g.a.scoreText,g.b.scoreText]:[])])
 return {...board,teams,history}
}
export function teamSeed(data){
 if(!data)return {games:[],history:[],source:'',checked:null}
 const {teams,history,...rest}=data
 if(!teams)return data
 const decode=(code,score,winner,scoreText)=>{
  const [id,name,abbr,logo,color]=teams[code]
  return {id,name,abbr,logo,color,score,scoreText:scoreText||String(score),winner,record:''}
 }
 return {...rest,history:history.map(([id,time,h,v,x,y,neutral,winner,xt,yt])=>{
  const a=decode(h,x,winner===1,xt),b=decode(v,y,winner===2,yt)
  return {id,start:iso(time*60000),name:b.name+' at '+a.name,state:'post',status:'Final',neutral:!!neutral,venue:'',a,b,odds:null,link:''}
 })}
}
function playerInfo(athlete,team){
 const name=label(athlete?.displayName||athlete?.fullName),key=id(athlete?.id)
 if(!key||!name)return null
 return {id:key,name,team:label(team?.abbreviation||team?.displayName),teamId:id(team?.id),position:label(athlete.position?.abbreviation||athlete.position?.name||athlete.position),
  photo:https(athlete.headshot?.href||athlete.headshot),jersey:label(athlete.jersey),stats:[]}
}
function squadStats(box,game){
 const home=list(box?.teams).find(r=>id(r?.team?.id)===game.a.id)
 const away=list(box?.teams).find(r=>id(r?.team?.id)===game.b.id)
 function flatten(row){
  const wanted={
   batting:['runs','hits','homeRuns','RBIs','doubles','triples','walks','strikeouts','stolenBases','avg','OPS'],
   pitching:['pitches','strikes','earnedRuns','WHIP','ERA'],fielding:['errors','assists','doublePlays']
  }
  return list(row?.statistics).flatMap(item=>{
   if(!Array.isArray(item.stats))return [item]
   return (wanted[item.name]||[]).map(k=>item.stats.find(s=>s.name===k)).filter(Boolean)
  })
 }
 const first=flatten(home),second=flatten(away)
 const read=x=>label(x?.displayValue??x?.value)
 return first.map(r=>{
  const other=second.find(s=>s.name===r.name)
  return {label:label(r.label||r.displayName||r.abbreviation||r.name),a:read(r),b:read(other)}
 }).filter(r=>r.a&&r.b&&r.label)
}
function gameDetails(data,checked,source){
 const game=eventRow(data.header,checked,data)
 if(!game)throw Error('Missing game')
 const stats=squadStats(data.boxscore,game),roster=new Map(),leaders=[],injuries=[],recent=[]
 function add(person,team,facts,other={}){
  const p=playerInfo(person,team)
  if(!p)return
  const row=roster.get(p.id)||p
  for(const item of facts)if(item.label&&item.value&&!row.stats.some(s=>s.label===item.label))row.stats.push(item)
  roster.set(row.id,Object.assign(row,other))
 }
 for(const block of list(data.boxscore?.players)){
  for(const group of list(block.statistics)){
   const labels=list(group.labels).length?group.labels:list(group.names)
   const prefix=label(group.name).replace(/([a-z])([A-Z])/g,'$1 $2')
   for(const player of list(group.athletes)){
    if(player.didNotPlay||!Array.isArray(player.stats))continue
    const facts=player.stats.map((v,i)=>({label:[prefix,label(labels[i])].filter(Boolean).join(' '),value:label(v)}))
    add(player.athlete,block.team,facts,{starter:!!player.starter})
   }
  }
 }
 for(const block of list(data.rosters)){
  for(const row of list(block.roster)){
   const facts=list(row.stats).map(s=>({label:label(s.abbreviation||s.displayName||s.name),value:label(s.displayValue??s.value)}))
   add(row.athlete,block.team,facts,{starter:!!row.starter})
  }
 }
 for(const innings of list(data.matchcards)){
  for(const record of list(innings.playerDetails)){
   const row=roster.get(id(record.playerID))
   if(!row)continue
   for(const key of ['runs','ballsFaced','fours','sixes','dismissal','overs','maidens','conceded','wickets','economyRate']){
    const v=label(record[key])
    if(v)row.stats.push({label:key.replace(/([a-z])([A-Z])/g,'$1 $2'),value:v})
   }
  }
 }
 for(const block of list(data.leaders)){
  for(const category of list(block.leaders)){
   for(const entry of list(category.leaders)){
    const p=playerInfo(entry.athlete,block.team)
    if(!p)continue
    const field=label(category.displayName||category.name),value=label(entry.displayValue??entry.value)
    if(!field||!value)continue
    leaders.push({...p,label:field,value})
    if(game.state==='pre')add(entry.athlete,block.team,[{label:field,value}])
   }
  }
 }
 for(const block of list(data.injuries)){
  for(const item of list(block.injuries)){
   const p=playerInfo(item.athlete,block.team)
   if(!p)continue
   injuries.push({...p,status:label(item.status),detail:label(item.details?.type||item.details?.location||item.shortComment),date:timestamp(item.date),returnDate:label(item.details?.returnDate)})
  }
 }
 for(const block of list(data.lastFiveGames)){
  const games=list(block.events).map(e=>({id:id(e.id),date:timestamp(e.gameDate),opponent:label(e.opponent?.displayName||e.opponent?.abbreviation),result:label(e.gameResult),score:label(e.score)}))
   .filter(e=>e.date&&e.opponent).sort((a,b)=>b.date.localeCompare(a.date))
  recent.push({team:label(block.team?.abbreviation),teamId:id(block.team?.id),games})
 }
 const periods=[]
 const rows=data.header.competitions[0].competitors
 for(const team of [game.a,game.b]){
  const scores=list(rows.find(s=>id(s.id)===team.id)?.linescores)
  if(scores.length&&game.state!=='pre')periods.push({team:team.abbr,teamId:team.id,scores:scores.map(x=>label(x.runs??x.displayValue??x.value))})
 }
 const batting=[game.a,game.b].map(s=>list(rows.find(r=>id(r.id)===s.id)?.linescores).find(x=>x.isBatting))
 if(batting.every(Boolean)){
  for(const key of ['runs','wickets','overs','fours','sixes']){
   const [a,b]=batting.map(s=>label(s[key]))
   if(a&&b)stats.push({label:key[0].toUpperCase()+key.slice(1),a,b})
  }
 }
 const reports=list(data.news?.articles).map(x=>({title:label(x.headline),date:timestamp(x.published),url:https(x.links?.web?.href)})).filter(x=>x.url&&x.title)
 const players=[...roster.values()].sort((x,y)=>Number(!!y.stats.length)-Number(!!x.stats.length)||Number(y.starter||0)-Number(x.starter||0))
 return {game,stats,players,leaders,injuries,recent,periods,reports,source,checked}
}
export async function teamGame(config,code){
 if(!id(code))throw Error('Invalid game')
 if(config.id==='cfl'){
  const board=await cflBoard('',Date.now())
  const game=[...board.games,...board.history].find(g=>g.id===String(code))
  if(!game)throw Error('Unavailable game')
  const recent=[game.a,game.b].map(team=>{
   const rows=board.history.filter(g=>g.start<game.start&&[g.a.id,g.b.id].includes(team.id)).slice(-5).reverse()
   const games=rows.map(g=>{
    const [own,opp]=g.a.id===team.id?[g.a,g.b]:[g.b,g.a]
    return {id:g.id,date:g.start,opponent:opp.name,result:own.score===opp.score?'T':own.winner?'W':'L',score:own.score+'-'+opp.score}
   })
   return {team:team.abbr,teamId:team.id,games}
  })
  return {game,stats:[],players:[],leaders:[],injuries:[],recent,periods:[],reports:[],source:board.source,checked:board.checked}
 }
 const source=base(config)+'summary?event='+id(code)
 const {data,checked}=await get(source)
 if(id(data.header?.id)!==id(code))throw Error('Mismatched game')
 return gameDetails(data,checked,source)
}
