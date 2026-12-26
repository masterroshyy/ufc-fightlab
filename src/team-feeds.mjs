import {gameHighlights} from './live-events.mjs'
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
// Advance calendar days from midday, independent of DST and the viewer's zone.
function shiftDay(key,n){
 return day(Date.UTC(+key.slice(0,4),+key.slice(4,6)-1,+key.slice(6)+n,12))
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
 const statsFrom=rows=>list(rows).flatMap(r=>Array.isArray(r.stats)?statsFrom(r.stats):[{
  label:label(r.abbreviation||r.displayName||r.name),value:label(r.displayValue??r.value)
 }]).filter(r=>r.label&&r.value).slice(0,32)
 const p=list(row?.probables).find(x=>x?.athlete?.id)
 const starter=p?{id:id(p.athlete.id),name:label(p.athlete.displayName||p.athlete.fullName),position:label(p.position?.abbreviation||p.name),stats:statsFrom(p.statistics),status:'Probable'}:null
 const team=row?.team
 if(!team||!id(team.id??row.id))return null
 const name=label(team.displayName||team.name)
 if(!name||/^(TBA|TBD|To Be Determined|Winner of |Loser of )/i.test(name))return null
 const records=list(row.records||row.record),record=records.find(r=>r.type==='total'||r.name==='overall')||records[0]
 const scoreText=state==='pre'?'':label(row.score?.displayValue??row.score?.value??row.score)
 const score=number(scoreText.split(/[ /(]/)[0])
 const rank=number(row.curatedRank?.current??row.rank)
 const winner=state==='post'&&row.winner!=null?String(row.winner)==='true':null
 return {id:id(team.id??row.id),name,abbr:label(team.abbreviation||team.shortDisplayName||name),logo:https(team.logo||team.logos?.[0]?.href),
  color:color(team.color),starter,stats:statsFrom(row.statistics),score,scoreText,winner,record:label(record?.summary||record?.displayValue),rank:rank>0&&rank<99?rank:null,form:label(row.form)}
}
// ESPN sometimes updates the enclosing event and the competition separately.
// Prefer explicit exceptional statuses, then terminal and in-progress states.
function eventStatus(e){
 const types=[e?.competitions?.[0]?.status?.type,e?.status?.type].filter(Boolean)
 return types.find(t=>/CANCEL|ABANDON|VOID|NO[ _]RESULT|FORFEIT|POSTPON|SUSPEND/i.test([t.name,t.description,t.detail,t.shortDetail].join(' ')))||
  types.find(t=>t.state==='post')||types.find(t=>t.state==='in')||types.find(t=>t.state==='pre')
}
// Keep explicit cancellations separate from completed scores and the model's
// training history. A postponement/suspension can still resume under the same ID.
function cancelledGame(e){
 const c=e?.competitions?.[0],status=eventStatus(e)
 const desc=[status?.name,status?.description,status?.detail,status?.shortDetail].join(' ')
 const start=timestamp(c?.date||e?.date)
 if(!start||!id(e?.id)||!(/CANCEL|ABANDON|NO[ _]RESULT|VOID/i.test(desc)))return null
 return {id:id(e.id),start,state:'cancelled',name:label(e.name),status:label(status.description||status.detail)||'Canceled'}
}
function eventRow(e,checked,extra={}){
 const c=e?.competitions?.[0],start=timestamp(c?.date||e?.date),status=eventStatus(e)
 const state=status?.state
 if(!start||!id(e?.id)||!['pre','in','post'].includes(state)||c?.competitors?.length!==2)return null
 if(/CANCEL|ABANDON|FORFEIT|POSTPON|SUSPEND|NO[ _]RESULT|VOID/i.test([status.name,status.description,status.detail,status.shortDetail].join(' ')))return null
 const a=side(c.competitors.find(r=>r.homeAway==='home'),state),b=side(c.competitors.find(r=>r.homeAway==='away'),state)
 if(!a||!b||a.id===b.id)return null
 const sit=c.situation||extra.situation||{}
 const situationData={}
 for(const k of ['down','distance','yardLine','homeTimeouts','awayTimeouts','balls','strikes','outs','pitchCount','powerPlayTimeRemaining'])
  if(sit[k]!=null&&number(sit[k])!=null)situationData[k]=number(sit[k])
 for(const k of ['onFirst','onSecond','onThird','isRedZone','isPowerPlay'])if(typeof sit[k]==='boolean')situationData[k]=sit[k]
 for(const k of ['batter','pitcher'])if(sit[k]?.athlete?.displayName)situationData[k]=label(sit[k].athlete.displayName)
 for(const k of ['downDistanceText','possessionText','possession','lastPlayText'])if(sit[k]!=null)situationData[k]=label(sit[k])
 const venue=extra.gameInfo?.venue||c.venue
 const dateOnly=c.timeValid===false||/\b(TBD|TBA)\b/i.test([status.shortDetail,status.detail].join(' '))
 const odds=state==='pre'&&!dateOnly&&available(c)&&Date.parse(start)>Date.parse(checked)?readOdds(extra.pickcenter||c.odds,a,b,checked):null
 return {id:id(e.id),name:label(e.name)||b.name+' at '+a.name,start,state,status:label(status.shortDetail||status.detail||status.description)||(state==='in'?'In progress':state==='post'?'Final':'Scheduled'),
  situationData,period:number(c.status?.period??e.status?.period),clock:label(c.status?.displayClock||e.status?.displayClock),
  neutral:!!c.neutralSite,venue:label(venue?.fullName),city:label(venue?.address?.city),region:label(venue?.address?.state),country:label(venue?.address?.country),
  indoor:typeof venue?.indoor==='boolean'?venue.indoor:null,dateOnly,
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
// Calendar and weekly slates can still have a scheduled row for a game
// already underway or finished. Never undo a confirmed change of state solely
// because a schedule response was downloaded later. Keep the chosen row intact
// so score, clock and price timestamps always refer to the same observation.
function scoreboardRows(pages,now){
 const byEvent=new Map()
 const phase=g=>isResult(g)?4:g.state==='post'?3:g.state==='in'?2:1
 const today=day(now)
 for(const page of pages)for(const g of page.rows){
  const prior=byEvent.get(g.id)
  const same=prior&&prior.a?.id===g.a?.id&&prior.b?.id===g.b?.id&&prior.start===g.start
  if(same&&phase(g)<phase(prior))continue
  if(prior?.state==='cancelled'&&g.start===prior.start&&g.state==='pre')continue
  if(g.state!=='post'||day(g.start)===today)g.checked=page.checked
  if(g.state==='pre'&&Date.parse(g.start)<=now){
   g.odds=null
   if(!g.dateOnly)g.status='Awaiting update'
  }
  byEvent.set(g.id,g)
 }
 return unique(byEvent.values())
}
function view(rows,date,now){
 const history=rows.filter(g=>isResult(g)&&Date.parse(g.start)<now)
 if(date)return {history,games:rows.filter(g=>day(g.start)===date)}
 const today=day(now),active=rows.filter(g=>g.state==='in'||g.state==='pre'&&(Date.parse(g.start)>now||day(g.start)===today))
 const soon=active.filter(g=>Date.parse(g.start)<now+14*DAY)
 const slate=soon.length?soon:active.slice(0,100)
 let games=unique([...rows.filter(g=>g.state==='post'&&day(g.start)===today),...slate])
 if(games.length>250)games=games.sort((a,b)=>+(b.state==='in')-+(a.state==='in')).slice(0,250)
 if(!games.length&&history.length)games=history.slice(-12).reverse()
 return {games,history}
}
async function cflBoard(date,now){
 const year=Number((date||day(now)).slice(0,4)),source='https://www.cfl.ca/schedule/'+year+'/'
 const {data,checked}=await get(source,true).catch(()=>get(source,true))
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
 const rows=[],cancelled=[]
 for(const r of values){
  if(!r?.start_at||!r.home_team_id||!r.away_team_id)continue
  const home=teams.get(id(values[r.home_team_id])),away=teams.get(id(values[r.away_team_id]))
  const start=timestamp(values[r.start_at]),status=label(values[r.game_status])
  if(!home||!away||!start||!start.startsWith(String(year))||!id(values[r.ID])||/postpone|suspend/i.test(status))continue
  if(/cancel|abandon|void/i.test(status)){
   cancelled.push({id:id(values[r.ID]),name:away.name+' at '+home.name,start,state:'cancelled',status})
   continue
  }
  // A scheduled kickoff is not evidence of a live game.
  const state=/^(finished|final|completed|ended)\b/i.test(status)?'post':
   /^(live|in[ _-]?(progress|play)|half[ _-]?time|overtime|intermission|Q[1-4]|[1-4](st|nd|rd|th) quarter)\b/i.test(status)?'in':'pre'
  if(state==='in'&&Date.parse(start)<now-DAY)continue
  const x=state==='pre'?null:number(values[r.home_team_score]),y=state==='pre'?null:number(values[r.away_team_score])
  const awaiting=state==='pre'&&Date.parse(start)<=now
  rows.push({id:id(values[r.ID]),name:away.name+' at '+home.name,start,status:awaiting?'Awaiting update':status,state,checked,neutral:r.kind&&values[r.kind]==='greyCup',venue:venues.get(id(values[r.venue_id]))||'',
   a:{...home,score:x,winner:state==='post'?x>y:null},b:{...away,score:y,winner:state==='post'?y>x:null},odds:null,link:source})
 }
 if(!rows.length&&!cancelled.length)throw Error('Season unavailable')
 return {...view(unique(rows),date,now),cancelled,checked,source}
}
export async function teamBoard(config,date='',now=Date.now()){
 if(date&&(!/^20\d{6}$/.test(date)||shiftDay(date,0)!==date))throw Error('Invalid date')
 if(config.id==='cfl')return cflBoard(date,now)
 const source=base(config)+'scoreboard'
 const group=['cbb','wcbb'].includes(config.id)?'&groups=50':config.id==='cfb'?'&groups=80':''
 const checkedDay=day(now)
 const auxiliary=(!date||date===checkedDay)&&['nfl','nba','nhl','mlb','wnba'].includes(config.id)?verifySlate(config,checkedDay,now):null
 const large=['cbb','wcbb','collegebase','mlb'].includes(config.id)
 const query=key=>source+'?dates='+key+'&limit='+(large?250:500)+group
 const urls=new Set()
 if(date){
  urls.add(query(date))
  // Some feeds group by UTC. Keep late Eastern kickoffs, then trim by ET.
  if(['soccer','cricket','rugby','football','basketball','baseball','hockey'].includes(config.kind))urls.add(query(shiftDay(date,1)))
  if(config.id==='nfl'&&date===checkedDay)urls.add(source)
  // ESPN's cricket umbrellas often return only the latest campaign.
  if(config.kind==='cricket'){
   const year=Number(date.slice(0,4)),month=Number(date.slice(4,6))
   const season=config.id==='ipl'?{2024:1410320,2025:1449924,2026:1510719}[year]:{2023:1386092,2024:1443056,2025:1490534}[year-(month<6?1:0)]
   if(season)urls.add(query(date).replace('/'+config.league+'/','/'+season+'/'))
  }
 }else{
  urls.add(source+(group?'?limit=250'+group:''))
  urls.add(query(checkedDay))
  if(large){
   for(const diff of [-2,-1,1,2,3])urls.add(query(shiftDay(checkedDay,diff)))
  }else{
   if(config.id==='ipl'&&checkedDay.startsWith('2026'))urls.add(query('2026').replace('/8048/','/1510719/'))
   urls.add(query(checkedDay.slice(0,6)))
   urls.add(query(shiftDay(checkedDay,+checkedDay.slice(6)>15?17:-17).slice(0,6)))
  }
 }
 const pages=await Promise.allSettled([...urls].map(async url=>{
  const {data,checked}=await get(url)
  if(!Array.isArray(data.events))throw Error('No feed')
  const focus=new URL(url).searchParams.get('dates')
  const priority=focus===(date||checkedDay)?2:!focus?1:0
  return {checked,priority,rows:data.events.map(e=>{
   const game=cancelledGame(e)||eventRow(e,checked)
   if(game?.state==='in'){
    const highlights=gameHighlights(config,game,{header:e})
    const situation=e.competitions[0].situation
    if(config.kind==='football'&&situation?.downDistanceText){
     const possession=[game.a,game.b].find(t=>t.id===id(situation.possession))
     game.situation=[possession?.abbr,label(situation.downDistanceText)].filter(Boolean).join(' · ')
    }
    if(highlights.latest||highlights.moments.length||highlights.injuries.length)game.highlights=highlights
   }
   return game
  }).filter(Boolean)}
 }))
 const ok=pages.filter(p=>p.status==='fulfilled').map(p=>p.value).sort((a,b)=>a.checked.localeCompare(b.checked)||a.priority-b.priority)
 const backup=await auxiliary
 if(!ok.length&&backup?.games?.length&&config.id!=='mlb')ok.push({rows:backup.games.map(g=>({...g,odds:null})),checked:backup.checked,priority:0})
 if(!ok.length)throw Error('Missing feed')
 const all=scoreboardRows(ok,now)
 crossCheck(all,backup,now)
 const rows=all.filter(g=>g.state!=='cancelled'),cancelled=all.filter(g=>g.state==='cancelled')
 if(date&&pages[0].status==='rejected'&&!all.some(g=>day(g.start)===date))throw Error('Missing feed')
 if(!date&&!all.length)throw Error('Schedule unavailable')
 return {...view(rows,date,now),cancelled,checked:ok.at(-1).checked,source,partial:ok.length!==pages.length}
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
   g.a.winner===true?1:g.b.winner===true?2:0,
   // Preserve period qualifiers in future snapshots. Historical 8- and
   // 10-column seeds predate this field and retain their original fallback.
   ...(g.status&&g.status!=='Final'?[g.a.scoreText,g.b.scoreText,g.status]:
    g.a.scoreText?.includes('/')||g.b.scoreText?.includes('/')?[g.a.scoreText,g.b.scoreText]:[])])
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
 return {...rest,history:history.map(([id,time,h,v,x,y,neutral,winner,xt,yt,status])=>{
  const a=decode(h,x,winner===1,xt),b=decode(v,y,winner===2,yt)
  return {id,start:iso(time*60000),name:b.name+' at '+a.name,state:'post',status:status||'Final',neutral:!!neutral,venue:'',a,b,odds:null,link:''}
 })}
}
// Portraits may be direct links, headshot objects or a collection.
// Never copy a different player's image or treat a team logo as a portrait.
function athletePhoto(a,key){
 if(!a||!key||a.id!=null&&String(a.id)!==String(key))return ''
 for(const image of [a.headshot,a.photo,...(Array.isArray(a.headshots)?a.headshots:[])]){
  const value=image?.href||image?.url||image
  const url=typeof value==='string'?https(value):''
  if(!url||/\/teamlogos?\//i.test(url))continue
  const subject=/\/headshots\/[^/]+\/players\/(?:full\/)?(\d+)\./i.exec(url)
  if(!subject||subject[1]===String(key))return url
 }
 return ''
}
function playerInfo(athlete,team){
 const name=label(athlete?.displayName||athlete?.fullName),key=id(athlete?.id)
 if(!key||!name)return null
 return {id:key,name,team:label(team?.abbreviation||team?.displayName),teamId:id(team?.id),position:label(athlete.position?.abbreviation||athlete.position?.name||athlete.position),
  photo:athletePhoto(athlete,key),jersey:label(athlete.jersey),stats:[]}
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
function gameDetails(data,checked,source,config){
 const game=eventRow(data.header,checked,data)
 if(!game)throw Error('Missing game')
 game.checked=checked
 if(Date.parse(game.start)<=Date.now())game.odds=null
 const stats=squadStats(data.boxscore,game),roster=new Map(),inactive=new Map(),leaders=[],injuries=[],recent=[]
 function add(person,team,facts,other={}){
  const p=playerInfo(person,team)
  if(!p)return
  const row=roster.get(p.id)||p
  if(row.teamId===p.teamId)row.photo ||= p.photo
  for(const item of facts)if(item.label&&item.value&&!row.stats.some(s=>s.label===item.label))row.stats.push(item)
  roster.set(row.id,Object.assign(row,other))
 }
 for(const block of list(data.boxscore?.players)){
  for(const group of list(block.statistics)){
   const labels=list(group.labels).length?group.labels:list(group.names)
   const prefix=label(group.name).replace(/([a-z])([A-Z])/g,'$1 $2')
   for(const player of list(group.athletes)){
    if(player.didNotPlay){
     const p=playerInfo(player.athlete,block.team)
     if(p)inactive.set(p.id,{id:p.id,teamId:p.teamId,name:p.name,photo:p.photo})
     continue
    }
    if(!Array.isArray(player.stats))continue
    const facts=player.stats.map((v,i)=>({label:[prefix,label(labels[i])].filter(Boolean).join(' '),value:label(v)}))
    add(player.athlete,block.team,facts,{starter:!!player.starter,...player.ejected===true?{ejected:true}:{}})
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
 // Different sections of one game can omit the same athlete's portrait.
 // Join by provider team and person IDs only, including out and inactive rows.
 const faces=new Map(),people=[...players,...inactive.values(),...leaders,...injuries]
 const photoKey=p=>p.teamId+'/'+p.id
 for(const p of people)if(p.teamId&&p.photo)faces.set(photoKey(p),p.photo)
 for(const p of people)if(p.teamId&&!p.photo)p.photo=faces.get(photoKey(p))||''
 const trend=list(data.winprobability).filter(p=>Number.isFinite(p.homeWinPercentage)&&p.homeWinPercentage>=0&&p.homeWinPercentage<=1).map(p=>Math.round(p.homeWinPercentage*10000)/10000).slice(-750)
 const drives=list(data.drives?.previous).slice(-35).map(d=>({team:label(d.team?.abbreviation),text:label(d.description),result:label(d.displayResult||d.result),q:number(d.start?.period?.number)}))
 const gamePlays=list(data.plays)
 const drivePlays=config?.kind==='football'?[...list(data.drives?.previous),data.drives?.current].flatMap(d=>list(d?.plays)):[]
 const plays=gamePlays.length?gamePlays:[...new Map(drivePlays.filter(p=>p?.id).map(p=>[String(p.id),p])).values()]
 const shots=plays.filter(p=>p.shootingPlay&&[game.a.id,game.b.id].includes(id(p.team?.id))&&
  [p.coordinate?.x,p.coordinate?.y].every(x=>Number.isFinite(x)&&x>=0&&x<=100)).slice(-350).map(p=>[p.coordinate.x,p.coordinate.y,+(id(p.team?.id)===game.a.id),+!!p.scoringPlay,label(p.text),number(p.period?.number)])
 const log=gamePlays.filter(p=>p.text).slice(-80).reverse().map(p=>({text:label(p.text),clock:label(p.clock?.displayValue),period:label(p.period?.displayValue),team:id(p.team?.id),score:p.scoringPlay?[number(p.homeScore),number(p.awayScore)]:null}))
 const highlights=game.state==='in'?gameHighlights(config,game,data,players):undefined
 let inplay
 if(['football','basketball'].includes(config?.kind)&&game.state==='in'){
  const timing=data.format?.regulation||{},ot=data.format?.overtime||{}
  const report={periods:number(timing.periods),duration:number(timing.clock),extra:number(ot.clock)}
  const timeline=new Map(),events=[]
  for(const p of plays){
   const text=label(p.text||p.shortText),key=String(p.id||'')
   if(!text||!/^\d{1,20}$/.test(key)||timeline.has(key))continue
   const q=number(p.period?.number),clock=label(p.clock?.displayValue)
   if(!q||q>game.period)continue
   const point={q,clock,text}
   timeline.set(key,point)
   const type=label(p.type?.text)
   const detail=type+' '+text
   const kind=/\b(injured|injury timeout|helped off|will not return|questionable to return|limping|medical attention)\b/i.test(detail)?'Injury':
    /\b(ejected|ejection|fouls out|disqualified)\b/i.test(detail)?'Exit':
    /\b(substitution|enters the game for|checks in for)\b/i.test(detail)?'Sub':
    /\b(fouls?|fouled)\b/i.test(detail)&&config.kind==='basketball'?'Foul':
    /\b(penalty|penalized)\b/i.test(detail)&&config.kind==='football'?'Penalty':''
   if(kind)events.push({...point,kind})
  }
  const changes=[],probs=list(data.winprobability)
  for(let i=1;i<probs.length;i++){
   const p=probs[i],a=probs[i-1]?.homeWinPercentage,b=p?.homeWinPercentage
   const play=timeline.get(String(p?.playId||''))
   if(!play||a===b||![a,b].every(x=>Number.isFinite(x)&&x>=0&&x<=1))continue
   changes.push({...play,from:a,to:b})
  }
  report.events=events.slice(-60).reverse()
  report.swings=changes.sort((a,b)=>Math.abs(b.to-b.from)-Math.abs(a.to-a.from)).slice(0,5)
  inplay=report
 }
 return {game,inplay,trend,drives,shots,log,highlights,stats,players,inactive:[...inactive.values()].filter(p=>!roster.has(p.id)),leaders,injuries,recent,periods,reports,source,checked}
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
 return gameDetails(data,checked,source,config)
}

// Supplemental observations never manufacture event IDs, offers or a kickoff.
async function verifySlate(config,focus,now){
 const limit=new AbortController(),timer=setTimeout(()=>limit.abort(),3800)
 const mlb=config.id==='mlb'
 const url=mlb?'https://statsapi.mlb.com/api/v1/schedule?sportId=1&date='+focus.replace(/(....)(..)(..)/,'$1-$2-$3')+'&hydrate=probablePitcher,linescore,team':
  'https://cdn.espn.com/core/'+config.league+'/scoreboard?xhr=1'
 try{
  const r=await fetch(url,{signal:limit.signal,headers:{Accept:'application/json'}})
  if(!r.ok)return
  const data=await r.json(),at=Math.min(now,Date.parse(r.headers.get('date'))||now,now-Number(r.headers.get('age')||0)*1000)
  if(!Number.isFinite(at)||now-at>90000)return
  const checked=iso(at)
  if(!mlb){
   const events=data.content?.sbData?.events
   if(!Array.isArray(events))return
   return {checked,source:'ESPN alternate',games:events.map(e=>eventRow(e,checked)).filter(g=>g&&day(g.start)===focus)}
  }
  const games=list(data.dates).flatMap(d=>list(d.games)).flatMap(g=>{
   const teams=[g.teams?.home,g.teams?.away],state=({Live:'in',Final:'post',Preview:'pre'})[g.status?.abstractGameState]
   if(!state||!timestamp(g.gameDate)||teams.some(t=>!t?.team?.name)||/postpon|suspend|cancel|delay/i.test(g.status?.detailedState))return []
   const [a,b]=teams.map(t=>({name:label(t.team.name),score:number(t.score),starter:t.probablePitcher?.fullName?{name:label(t.probablePitcher.fullName),stats:[],position:'P',status:'Probable · MLB'}:undefined}))
   return [{a,b,start:timestamp(g.gameDate),state,status:label(g.status.detailedState),checked}]
  })
  return {checked,source:'MLB Stats',games}
 }catch{}finally{clearTimeout(timer)}
}
function crossCheck(rows,other,now){
 if(!other?.games?.length)return
 for(const game of rows){
  if(!game.a||!game.b)continue
  const match=other.games.filter(g=>Math.abs(Date.parse(game.start)-Date.parse(g.start))<300000&&
   ['a','b'].every(k=>g[k].id?g[k].id===game[k].id:g[k].name.toLowerCase()===game[k].name.toLowerCase()))
  if(match.length!==1)continue
  const m=match[0]
  for(const k of ['a','b'])if(m[k].starter&&!game[k].starter)game[k].starter=m[k].starter
  if(m.state==='pre'||Date.parse(game.start)>now||![m.a.score,m.b.score].every(Number.isFinite))continue
  const agree=m.state===game.state&&m.a.score===game.a.score&&m.b.score===game.b.score
  game.verification={source:other.source,checked:other.checked,state:agree?'match':'checking'}
  if(!agree&&game.state!=='post'&&(game.state==='pre'||now-Date.parse(game.checked)>180000)){
   game.odds=null;game.state=m.state;game.status=m.status;game.checked=other.checked
   game.verification.state='recovered'
   for(const k of ['a','b'])Object.assign(game[k],{score:m[k].score,scoreText:String(m[k].score),winner:m.state==='post'?m[k].score>m[k==='a'?'b':'a'].score:null})
  }
 }
}
