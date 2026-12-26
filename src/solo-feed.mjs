// Individual events have fields, brackets or bouts, never synthetic team fixtures.
// ESPN's published rankings and event orders are separate inputs.
const ESPN_SITE='https://site.api.espn.com/apis/site/v2/sports/'
const ESPN_WEB='https://www.espn.com/'
const ESPN_PHOTO='https://a.espncdn.com/i/headshots/'
const BOX_SCHEDULE=ESPN_WEB+'boxing/story/_/id/12508267/boxing-schedule'
const BOX_RANK=ESPN_WEB+'boxing/story/_/id/21675272/boxing-rankings-espn-division-division-boxing-rankings'
const DAY=86400000
const iso=t=>new Date(t).toISOString()
const validDate=t=>Number.isFinite(Date.parse(t))
const day=t=>iso(t).slice(0,10).replace(/-/g,'')
const easternDay=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'})
const calendarDay=t=>easternDay.format(new Date(t)).replace(/-/g,'')
function eventOnDay(event,date){
 if(!date)return true
 if(event.sessions?.some(s=>calendarDay(s.start)===date))return true
 return calendarDay(event.start)<=date&&calendarDay(event.end||event.start)>=date
}
function gamesForDay(games,history,date){
 if(!date)return games.sort(ascending)
 const onDay=g=>calendarDay(g.start)===date
 const view=[...games.filter(onDay),...history.filter(onDay)]
 return view.sort(ascending)
}
const str=v=>String(v??'').replace(/\s+/g,' ').trim().slice(0,180)
const digits=v=>/^[1-9]\d{0,13}$/.test(String(v))
const cleanURL=s=>/^https:\/\/(?:www\.espn\.com|a\.espncdn\.com)\//.test(s)?s:''
const linkFor=o=>cleanURL(o?.links?.find(x=>cleanURL(x.href))?.href)
const stat=(label,value)=>({label:str(label),value:str(value)})
const stats=rows=>rows.filter(x=>x.value&&x.value!=='--')
const ascending=(x,y)=>Date.parse(x.start)-Date.parse(y.start)
const descending=(x,y)=>-ascending(x,y)
const shortName=name=>name.split(/\s+/).slice(0,3).map(t=>t[0]).join('').toUpperCase()
const numericRank=n=>Number.isInteger(+n)&&+n>0&&+n<5000?+n:null
function validateConfig(cfg){
 if(!['tennis','racing','golf','boxing'].includes(cfg.kind)||cfg.kind!==cfg.sport||!/^[a-z0-9-]+$/.test(cfg.league))throw Error('Unknown circuit')
}
async function request(url,html=false,obs=null){
 const controller=new AbortController()
 const timer=setTimeout(()=>controller.abort(),8500)
 try{
  const reply=await fetch(url,{signal:controller.signal,headers:{Accept:html?'text/html':'application/json'}})
  if(!reply.ok)throw Error('Feed unavailable')
  if(obs){
   const age=Number(reply.headers.get('age')||0),date=Date.parse(reply.headers.get('date'))
   if(!Number.isFinite(age)||age<0||obs.at-age*1000<=0)throw Error('Unknown feed age')
   obs.at=Math.min(obs.at-age*1000,Number.isFinite(date)?date:obs.at)
  }
  return html?await reply.text():await reply.json()
 }finally{clearTimeout(timer)}
}
// Portraits may be direct links, headshot objects or a collection.
// Never copy a different player's image or treat a team logo as a portrait.
function athletePhoto(a,key){
 if(!a||!key||a.id!=null&&String(a.id)!==String(key))return ''
 for(const image of [a.headshot,a.photo,...(Array.isArray(a.headshots)?a.headshots:[])]){
  const value=image?.href||image?.url||image
  const url=typeof value==='string'?cleanURL(value):''
  if(!url||/\/teamlogos?\//i.test(url))continue
  const subject=/\/headshots\/[^/]+\/players\/(?:full\/)?(\d+)\./i.exec(url)
  if(!subject||subject[1]===String(key))return url
 }
 return ''
}
function athleteCard(cfg,a,id=a.id){
 const name=str(a.displayName||a.fullName)
 if(!digits(id)||!name||/^(TBD|TBA|BYE|Qualifier|Unknown)$/i.test(name))return
 const photoPath=cfg.kind==='racing'?(cfg.league==='f1'?'f1':'rpm'):cfg.kind
 const route=cfg.kind==='racing'?'racing/driver':cfg.sport+'/player'
 const picture=athletePhoto(a,id)||ESPN_PHOTO+photoPath+'/players/full/'+id+'.png'
 return {id:String(id),name,country:str(a.flagAltText||a.flag?.alt||a.citizenshipCountry?.abbreviation||a.citizenship),
  photo:picture,link:linkFor(a)||ESPN_WEB+route+'/_/id/'+id,age:Number(a.age)||undefined,rank:null,stats:[],logs:[]}
}
function rankURL(cfg){
 if(cfg.kind==='racing')return 'https://site.api.espn.com/apis/v2/sports/racing/'+cfg.league+'/standings'
 if(cfg.kind==='tennis')return ESPN_SITE+'tennis/'+cfg.league+'/rankings'
 if(cfg.league==='pga')return ESPN_SITE+'golf/all/rankings?polls=1'
 return ''
}
function rankPlayers(cfg,table){
 const players=new Map()
 const standings=table?.children?.find(s=>s.standings?.entries?.[0]?.athlete)?.standings
 for(const row of standings?.entries||[]){
  if(!row.athlete)continue
  const p=athleteCard(cfg,row.athlete)
  if(!p)continue
  p.rank=numericRank(row.stats?.find(x=>x.name==='rank')?.value)
  p.stats=stats([stat('Season',standings.season),...(row.stats||[]).filter(x=>['championshipPts','points','wins','poles','top5','top10'].includes(x.name)).map(x=>stat(x.displayName,x.displayValue??x.value))])
  players.set(p.id,p)
 }
 const ranking=table?.rankings?.[0]
 for(const row of (ranking?.ranks||[]).slice(0,300)){
  if(!row.athlete)continue
  const p=athleteCard(cfg,row.athlete)
  if(!p)continue
  p.rank=numericRank(row.current)
  p.stats=stats([stat(cfg.kind==='golf'?'World rank':'Singles rank',p.rank),stat('Ranking points',row.points),stat('Prior rank',numericRank(row.previous)),...(row.recordStats||[]).filter(x=>['totalPoints','averagePoints','totalEvents'].includes(x.name)).map(x=>stat(x.displayName,x.displayValue))])
  players.set(p.id,p)
 }
 return players
}
function getEntry(players,cfg,row){
 const id=String(row.id??row.athlete?.id??'')
 if(row.athlete?.id!=null&&String(row.athlete.id)!==id)return
 if(!players.has(id)&&row.athlete){
  const player=athleteCard(cfg,row.athlete,id)
  if(player)players.set(id,player)
 }
 const person=players.get(id)
 const photo=athletePhoto(row.athlete,id)||athletePhoto(row,id)
 if(person&&photo)person.photo=photo
 return person
}
function raceSession(e){
 const sessions=e.competitions||[]
 // A lone practice or qualifying session is not the race result.
 const main=sessions.find(c=>[c.type?.abbreviation,c.type?.name].some(v=>/^race$/i.test(v)))
 if(main||sessions.length!==1)return main
 const type=sessions[0].type
 if(!/practice|qual|sprint|warm.?up|\b(?:FP\d+|SR|SS)\b/i.test([type?.name,type?.abbreviation].join(' ')))return sessions[0]
}
const description=status=>[status?.name,status?.description,status?.detail,status?.shortDetail].join(' ')
function eventStatus(e,cfg,race){
 const stage=cfg.kind==='golf'?e.competitions?.[0]:race
 const outer=e.status?.type,inner=stage?.status?.type
 if(/CANCEL|POSTPON|SUSPEND|ABANDON|VOID/i.test(description(outer)))return outer
 if(cfg.kind==='golf'&&['in','post'].includes(outer?.state)&&inner?.state==='pre')return outer
 return inner?.state?inner:outer
}
function eventDetails(e,cfg,race,status){
 const start=race?.date||e.date
 if(!str(e.id)||!validDate(start)||!e.name||!['pre','in','post'].includes(status?.state)||/CANCEL|POSTPON|SUSPEND|ABANDON|VOID/i.test(description(status)))return
 const loc=e.circuit?.address||e.venue?.address||{}
 return {id:str(e.id),name:str(e.name),start:iso(start),end:validDate(e.endDate)?iso(e.endDate):null,state:status.state,
  status:str(status.state==='in'&&(status.shortDetail||status.detail)||status.description),city:str(loc.city),country:str(loc.country),region:str(loc.state),venue:str(e.venue?.displayName||[e.circuit?.fullName,loc.city,loc.country].filter(Boolean).join(', ')),
  link:linkFor(e)||ESPN_WEB+(cfg.kind==='racing'?'racing/':cfg.sport+'/'),field:[],dateOnly:cfg.kind!=='racing'||race?.timeValid===false}
}
// Reject every price without explicit side identities and a single, active DK market.
function tennisMarket(c,now){
 if(c.status.type.state!=='pre'||Date.parse(c.date)<=now||!c.timeValid)return null
 const books=(c.odds||[]).filter(q=>q.provider?.name==='DraftKings')
 if(books.length!==1)return null
 const q=books[0], open=o=>o&&!o.suspended&&!o.isSuspended&&o.active!==false&&!o.closed&&o.available!==false
 const line=s=>s==='home'?q.homeAthleteOdds:s==='away'?q.awayAthleteOdds:null
 const sides=c.competitors.map(p=>line(p.homeAway))
 if(!open(c)||!open(q)||sides.some((s,i)=>!open(s)||String(s.athlete?.id)!==String(c.competitors[i].id)))return null
 const [a,b]=sides.map(s=>Number(s.moneyLine))
 if([a,b].some(o=>!Number.isInteger(o)||Math.abs(o)<100||Math.abs(o)>100000))return null
 return {a,b,book:'DraftKings',asof:iso(now)}
}
function matchRows(cfg,e,event,players,now,cancelled,seen){
 const matches=[],field=new Map()
 for(const g of e.groupings||[]){
  if(g.grouping?.slug!==(cfg.league==='atp'?'mens-singles':'womens-singles'))continue
  for(const c of g.competitions||[]){
   const status=c.status?.type
   if(!validDate(c.date)||!digits(c.id)||seen.has(str(c.id))||!['pre','in','post'].includes(status?.state))continue
   const desc=description(status)
   if(/CANCEL|WALK[ _-]?OVER|ABANDON|RETIR|NO[ _]CONTEST/i.test(desc)){
    const names=(c.competitors||[]).map(x=>str(x?.athlete?.displayName||x?.athlete?.fullName))
    cancelled.push({id:str(c.id),name:names.length===2&&names.every(Boolean)?names.join(' vs '):event.name,start:iso(c.date),state:'cancelled',status:str(status.description)||'Canceled'})
    seen.add(str(c.id))
    // Preserve retirement information in player logs. It is not a completed
    // scored match and must not enter the set model.
    if(!/RETIR/i.test(desc)||status.state!=='post')continue
   }
   if(c.competitors?.length!==2||/POSTPON|SUSPEND/i.test(desc)||(status.state==='post'&&Date.parse(c.date)>now))continue
   const sides=c.competitors.map(p=>getEntry(players,cfg,p))
   if(!sides[0]||!sides[1]||sides[0].id===sides[1].id)continue
   seen.add(str(c.id))
   const [a,b]=c.competitors.map((p,i)=>{
    const z=sides[i],sets=status.state==='pre'?[]:(p.linescores||[])
    if(!field.has(z.id))field.set(z.id,{id:z.id,name:z.name,photo:z.photo,country:z.country,rank:null,seed:numericRank(p.curatedRank?.current),score:null})
    return {id:z.id,name:z.name,abbr:shortName(z.name),logo:z.photo,country:z.country,rank:z.rank,record:'',score:sets.length?sets.filter(q=>q.winner===true).length:null,
     sets:sets.map(q=>q.value),winner:p.winner===true,seed:numericRank(p.curatedRank?.current)}
   })
   const start=iso(c.date),round=str(c.round?.displayName)
   if(status.state==='post'){
    if(a.winner===b.winner||a.sets.length!==b.sets.length)continue
    for(const [i,side] of [a,b].entries()){
     const rival=i?a:b
     sides[i].logs.push({date:start,opponent:rival.name,opponentId:rival.id,result:side.winner?'W':'L',score:side.sets.map((v,j)=>v+'–'+rival.sets[j]).join(' '),
      stats:[stat('Event',event.name),stat('Round',round),stat('Status',status.description)]})
    }
    // Retirements are real results, but raw sets won can indicate a different victor.
    if(/RETIR/i.test(desc)||status.name!=='STATUS_FINAL'||a.score==null||b.score==null||a.score===b.score||![2,3].includes(Math.max(a.score,b.score))||a.score+b.score!==a.sets.length||(a.score>b.score)!==a.winner)continue
   }
   const surface=str(c.surface?.displayName||c.surface?.name||e.surface?.name||c.venue?.surface||'')
   // Use published match format first. No outcome data is used to infer it.
   const listed=Number(c.bestOf??c.format?.bestOf??c.format?.regulation?.periods)
   const major=cfg.id==='atp'&&/Australian Open|Roland.Garros|French Open|Wimbledon|US Open|Next Gen ATP Finals/i.test(event.name)&&!/qualif/i.test(round+' '+event.name)
   const bestOf=[3,5].includes(listed)?listed:major?5:3
   matches.push({id:str(c.id),surface,bestOf,formatSource:[3,5].includes(listed)?'listed':'event default',name:event.name+(round?' · '+round:''),start,state:status.state,status:str(status.state==='in'&&(status.shortDetail||status.detail)||status.description),round,
    dateOnly:c.timeValid===false,city:str(c.venue?.address?.city||event.city),country:str(c.venue?.address?.country||event.country),indoor:typeof c.venue?.indoor==='boolean'?c.venue.indoor:null,venue:str(c.venue?.fullName||event.venue),a,b,event:event.id,odds:tennisMarket(c,now),link:event.link})
  }
 }
 event.field=[...field.values()].sort((x,y)=>(x.seed||999)-(y.seed||999))
 return matches
}
function populateField(cfg,e,event,players){
 const racing=cfg.kind==='racing'
 const comp=racing?raceSession(e):e.competitions?.[0]
 if(!comp)return
 if(racing&&e.competitions.length>1){
  event.sessions=e.competitions.filter(c=>c.type?.abbreviation&&validDate(c.date)).map(c=>({name:c.type.abbreviation,start:iso(c.date),state:c.status?.type?.state}))
 }
 const rows=comp.competitors||[],seen=new Set()
 const qual=racing&&e.competitions.find(v=>/^qual(?:ifying)?$/i.test(v.type?.abbreviation||v.type?.name||'')&&v.status?.type?.state==='post'&&Date.parse(v.date)<Date.parse(event.start))
 const qualifying=new Map()
 for(const q of qual?.competitors||[]){
  const key=str(q.id||q.athlete?.id),rank=numericRank(q.order)
  if(!digits(key)||q.athlete?.id&&str(q.athlete.id)!==key||!rank)continue
  qualifying.set(key,qualifying.has(key)?null:rank)
 }
 const maxRounds=Math.min(4,Math.max(0,...rows.map(c=>c.linescores?.length||0)))
 let prev
 for(const row of rows){
  const p=getEntry(players,cfg,row)
  if(!p||seen.has(p.id))continue
  seen.add(p.id)
  const rounds=racing?[]:(row.linescores||[]).filter(q=>q.period<=4&&q.value>0).map(q=>q.value)
  const short=event.state==='post'&&!racing&&rounds.length<maxRounds
  const raw=row.score==='E'?0:/^[+-]?\d+$/.test(row.score)?+row.score:null
  const score=event.state==='pre'?null:racing?numericRank(row.order):raw
  let rank=event.state==='pre'||short?null:numericRank(row.order)
  if(!racing&&rank&&score!==null&&prev?.score===score&&prev.rank&&!(prev.rank===1&&event.state==='post'))rank=prev.rank
  const rec={id:p.id,name:p.name,rank,score,rounds,photo:p.photo,country:p.country}
  if(racing&&qualifying.get(p.id))rec.qualifying=qualifying.get(p.id)
  if(!racing){
   const holes=(row.linescores||[]).filter(r=>r.period>=1&&r.period<=4).map(r=>{
    const vals=(r.linescores||[]).filter(h=>h.period>0&&h.period<=18&&Number.isInteger(h.value)&&h.value>0&&h.value<=25)
    if(!vals.length||new Set(vals.map(x=>x.period)).size!==vals.length)return null
    const delta=vals.map(v=>v.scoreType?.displayValue==='E'?0:/^[+-]?\d+$/.test(v.scoreType?.displayValue)?Number(v.scoreType.displayValue):null)
    return {round:r.period,holes:vals.length,strokes:vals.reduce((a,h)=>a+h.value,0),birdies:delta.every(Number.isFinite)?delta.filter(v=>v<0).length:null,bogeys:delta.every(Number.isFinite)?delta.filter(v=>v>0).length:null}
   }).filter(Boolean)
   if(holes.length)rec.cards=holes
  }
  if(short)rec.status='Incomplete'
  event.field.push(rec)
  prev=rec
  if(event.state==='post'){
   const line=score==null?'':racing?'P'+score:score===0?'E':score>0?'+'+score:String(score)
   p.logs.push({date:event.start,opponent:event.name,result:rank?'P'+rank:'Incomplete',rank,score:line,
    stats:racing?[stat('Field',rows.length),stat('Track',event.venue)]:rounds.map((v,j)=>stat('R'+(j+1),v))})
  }
 }
}
function finalizePlayer(p,kind){
 p.logs.sort((a,b)=>Date.parse(b.date)-Date.parse(a.date))
 if(p.logs.length){
  if(kind==='tennis'){
   const wins=p.logs.filter(l=>l.result==='W').length
   p.record=wins+'-'+(p.logs.length-wins)
   p.stats.push(stat('Recent singles',p.record))
  }else if(kind==='golf'||kind==='racing'){
   const places=p.logs.map(l=>l.rank).filter(Boolean)
   p.stats.push(stat('Recent starts',p.logs.length))
   if(places.length)p.stats.push(stat('Best finish',Math.min(...places)),stat('Avg. finish',(places.reduce((x,y)=>x+y,0)/places.length).toFixed(1)),stat(kind==='golf'?'Recent top 10':'Recent podiums',places.filter(x=>x<=(kind==='golf'?10:3)).length))
  }
 }
 p.logs=p.logs.slice(0,15)
 return p
}

// Timed enrichment, independent of the main scoreboard. Never overwrite a
// position or infer a retirement. Resolve one race and one exact driver name.
const f1Sessions=new Map()
let f1Schedule
function f1Calendar(now){
 const year=iso(now).slice(0,4)
 if(f1Schedule?.year===year&&f1Schedule.until>now)return f1Schedule.task
 const task=request('https://api.openf1.org/v1/sessions?session_name=Race&year='+year).catch(()=>[])
 f1Schedule={task,year,until:now+3600000}
 return task
}
async function enrichF1(events,now,sessions){
 const races=events.filter(e=>['post','in'].includes(e.state)&&e.field?.length&&Date.parse(e.start)<=now&&now-Date.parse(e.start)<35*DAY).sort(descending)
 const ev=races.find(e=>e.state==='in')||races[0]
 if(!ev)return
 const cacheKey=ev.id+'/'+ev.start+'/'+ev.state
 let entry=f1Sessions.get(cacheKey)
 const key=s=>str(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'')
 if(!entry||entry.until<=now){
  const root='https://api.openf1.org/v1/'
  const signal=new AbortController()
  const timer=setTimeout(()=>signal.abort(),8500)
  const get=async(tab,param)=>{
   try{
    const r=await fetch(root+tab+'?'+param,{signal:signal.signal,headers:{Accept:'application/json'}})
    if(!r.ok)return []
    const body=await r.json()
    return Array.isArray(body)?body:[]
   }catch{return []}
  }
  try{
   const rows=ev.start.slice(0,4)===iso(now).slice(0,4)?await sessions:await get('sessions','session_name=Race&year='+ev.start.slice(0,4))
   const eligible=rows.filter(v=>v.session_name==='Race'&&!v.is_cancelled&&digits(v.session_key)&&Math.abs(Date.parse(v.date_start)-Date.parse(ev.start))<2*3600000)
   if(eligible.length!==1)return
   const session=eligible[0],query='session_key='+session.session_key
   const table=tab=>get(tab,query).then(rs=>rs.filter(r=>r.session_key===session.session_key&&r.meeting_key===session.meeting_key))
   const [drivers,stints,pit,laps]=await Promise.all(['drivers','stints','pit','laps'].map(table))
   if(!drivers.length||!stints.length&&!pit.length&&!laps.length)return

   const byName=new Map()
   for(const driver of drivers){
    const name=key(driver.full_name),number=driver.driver_number
    if(!name||!digits(number))continue
    if(byName.has(name)){byName.set(name,null);continue}
    const sequence=stints.filter(x=>x.driver_number===number&&numericRank(x.stint_number)&&x.compound).sort((l,r)=>l.stint_number-r.stint_number).map(x=>[x.lap_start,str(x.compound)])
    const stops=pit.filter(x=>x.driver_number===number&&numericRank(x.lap_number)&&Date.parse(x.date)<=now).map(x=>x.lap_number)
    const times=laps.filter(x=>x.driver_number===number&&numericRank(x.lap_number)&&Date.parse(x.date_start)<=now&&Number.isFinite(x.lap_duration)&&x.lap_duration>15&&x.lap_duration<600&&!x.is_pit_out_lap&&!stops.includes(x.lap_number))
     .sort((a,b)=>a.lap_number-b.lap_number).map(x=>[x.lap_number,x.lap_duration])
    byName.set(name,{team:str(driver.team_name),stints:sequence,pits:stops,times})
   }
   entry={until:now+(ev.state==='in'?60*1000:3600*1000),checked:iso(now),byName,session:session.session_key}
   if(f1Sessions.size>=5)f1Sessions.delete(f1Sessions.keys().next().value)
   f1Sessions.set(cacheKey,entry)
  }finally{clearTimeout(timer)}
 }
 const matching=ev.field.filter(p=>entry.byName.has(key(p.name))&&entry.byName.get(key(p.name)))
 if(matching.length<Math.max(3,.7*ev.field.length))return
 ev.telemetry={checked:entry.checked,session:entry.session,source:'OpenF1'}
 for(const athlete of matching)athlete.telemetry=entry.byName.get(key(athlete.name))
}
const textOf=html=>str(String(html||'').replace(/<[^>]+>/g,' ').replace(/&(?:nbsp|emsp);/gi,' ').replace(/&amp;/gi,'&').replace(/&#(?:x27|39);|&rsquo;/gi,"'").replace(/&quot;/gi,'"'))
const boxerKey=name=>name.replace(/"[^"]+"/g,'').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g,'').replace(/jr$/,'')
function boxingId(value){
 // Stable numeric ID across independently edited schedule and ranking tables.
 let n=0
 for(const ch of value)n=(n*131+ch.charCodeAt(0))%1000000000039
 return String(n)
}
const titleCase=name=>name.toLowerCase().replace(/\b[a-z]/g,m=>m.toUpperCase())
function addBoxer(roster,name){
 const id=boxingId(boxerKey(name))
 if(!roster.has(id))roster.set(id,{id,name,country:'',photo:'',rank:null,record:'',stats:[],logs:[],link:BOX_SCHEDULE})
 return roster.get(id)
}
function boxSide(p,score){
 return {id:p.id,name:p.name,logo:p.photo,abbr:shortName(p.name),rank:p.rank,record:p.record,stats:score==null?(p.stats||[]).filter(x=>x.label==='Knockouts'):[],score,scoreText:score==null?undefined:score?'W':'L'}
}
function publication(html){
 const stamp=/name="DC\.date\.issued" content="([^"]+)"/i.exec(html)?.[1]||/"datePublished":"([^"]+)"/.exec(html)?.[1]
 return validDate(stamp)?new Date(stamp):null
}
function boxingDate(strDate,stamp,future){
 const parts=/^([a-z]{3,9})\.?\s+(\d{1,2})(?:,\s*(20\d\d))?$/i.exec(strDate.trim())
 if(!parts||!stamp)return
 const month=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'].indexOf(parts[1].toLowerCase().slice(0,3))
 if(month===-1)return
 let year=Number(parts[3]||stamp.getUTCFullYear())
 if(!parts[3]&&future&&stamp.getUTCMonth()-month>5)year++
 if(!parts[3]&&!future&&(month>stamp.getUTCMonth()||month===stamp.getUTCMonth()&&+parts[2]>stamp.getUTCDate()))year--
 const d=new Date(Date.UTC(year,month,+parts[2],12))
 if(d.getUTCMonth()===month)return d.toISOString()
}
function rankedBoxers(roster,html,link,women=false){
 const stamp=publication(html)
 let division=''
 const entries=women?html.split(/<h3>/i):html.split(/<h2>/i)
 for(const piece of entries.slice(1)){
  const [heading,body]=piece.split(women?/<\/h3>/i:/<\/h2>/i,2)
  if(!body)continue
  const text=textOf(heading).split(/Previous ranking:/i)[0].trim()
  const title=/^(?:T-)?(\d+)\.\s*([^,]+)(?:,\s*(.*))?/.exec(text)
  if(!title){
   if(/WEIGHT\s*\(/i.test(text))division=titleCase(text.split('(')[0].trim())
   continue
  }
  const record=/Record:<\/b>\s*(\d+-\d+(?:-\d+)?)(?:-\d+ NC)?(?:,\s*(\d+)\s*KOs?)?/i.exec(body)
  if(!record)continue
  const p=addBoxer(roster,women?titleCase(title[2].trim()):title[2].trim())
  const divisionLabel=women?textOf(/DIVISION:<\/b>(.*?)<br/i.exec(body)?.[1]):division
  const last=textOf(/Last(?: Fight)?:<\/b>(.*?)<br/i.exec(body)?.[1])
  const next=textOf(/Next(?: Fight)?:<\/b>(.*?)(?:<\/div>|<\/p>|<br)/i.exec(body)?.[1])
  Object.assign(p,{link,record:record[1],rank:Number(title[1]),position:divisionLabel,division:divisionLabel})
  p.photo=cleanURL(/src="(https:\/\/(?:a\.espncdn|www\.espn)\.com\/photo\/[^"]+)"/.exec(heading)?.[1])
  p.stats=stats([stat('Record',p.record),stat('Knockouts',record[2]),stat(women?'Women’s pound-for-pound':'ESPN division rank',p.rank),
   stat('Division',divisionLabel),stat('Titles',title[3]),stat('Last fight',last),stat('Next fight',next),stat('Rankings dated',stamp?.toISOString().slice(0,10))])
  const bout=/^([WLD])\s+\(([^)]+)\)\s+(.+?),\s*([A-Za-z.]+ \d+(?:, 20\d+)?)$/.exec(last)
  if(!bout)continue
  const date=boxingDate(bout[4],stamp,false)
  if(date)p.logs.push({date,opponent:bout[3],result:bout[1],score:bout[2],stats:[stat('Method',bout[2])],dateOnly:true,yearInferred:!/, 20\d{2}/.test(bout[4])})
 }
}
async function boxingBoard(date,now){
 const observed={at:now}
 const [schedule,ranking]=await Promise.all([request(BOX_SCHEDULE,true,observed),request(BOX_RANK,true).catch(()=>'')])
 const published=publication(schedule)
 if(!published||!schedule.match(/full schedule/i))throw Error('Schedule format unavailable')
 const roster=new Map(),games=[],history=[],seen=new Set()
 rankedBoxers(roster,ranking,BOX_RANK)
 const menSlug=/href="(\/boxing\/story\/_\/id\/\d+\/[a-z0-9-]+)"[^>]*>\s*(?:<b>)?Men(?:'|&#39;|&rsquo;)s/i.exec(schedule)?.[1]
 const womenSlug=/href="(\/boxing\/story\/_\/id\/\d+\/[a-z0-9-]+)"[^>]*>\s*(?:<b>)?Women(?:'|&#39;|&rsquo;)s/i.exec(schedule)?.[1]
 const [women,men]=await Promise.all([womenSlug,menSlug].map(slug=>slug?request('https://www.espn.com'+slug,true).catch(()=>''):''))
 if(women)rankedBoxers(roster,women,'https://www.espn.com'+womenSlug,true)
 for(const m of men.matchAll(/<h3>(.*?)<\/h3>/gis)){
  const name=/^(?:T-)?(\d+)\.\s*(.+?)(?:\s+Previous ranking.*)?$/i.exec(textOf(m[1]))
  if(!name)continue
  const boxer=roster.get(boxingId(boxerKey(name[2])))
  if(!boxer)continue
  const photo=cleanURL(/src="(https:\/\/(?:a\.espncdn|www\.espn)\.com\/photo\/[^"]+)"/.exec(m[1])?.[1])
  const bio=/href="(\/boxing\/story\/_\/id\/\d+\/[a-z0-9-]+)"/.exec(m[1])?.[1]
  if(photo)boxer.photo=photo
  if(bio)boxer.link='https://www.espn.com'+bio
  boxer.stats.splice(2,0,stat('Men’s pound-for-pound',name[1]))
 }
 for(const section of schedule.split(/full schedule:/i).pop().split(/<h3>/i).slice(1)){
  const [header,body]=section.split(/<\/h3>/i,2)
  if(!body)continue
  const m=/^([a-z.]+ \d{1,2}(?:, 20\d{2})?):\s*(.+)/i.exec(textOf(header))
  if(!m)continue
  const start=boxingDate(m[1],published,true)
  if(!start||calendarDay(start)<calendarDay(now))continue
  const venue=str(m[2].split(' (')[0]),event=boxingId(start+venue)
  for(const row of body.matchAll(/<li[^>]*>(.*?)<\/li>/gis)){
   const bout=/^(?:Title fight:\s*)?(.+?)\s+vs\.?\s+(.+?),\s*(\d{1,2})\s+rounds?(?:,\s*(.*))?$/i.exec(textOf(row[1]))
   if(!bout||[bout[1],bout[2]].some(n=>/\b(?:TBA|TBD|TBC)\b/i.test(n)))continue
   const a=addBoxer(roster,bout[1]),b=addBoxer(roster,bout[2])
   if(a.id===b.id)continue
   const id=boxingId([event,a.id,b.id].join('-'))
   if(seen.has(id))continue
   seen.add(id)
   const label=bout[3]+' rounds'+(bout[4]?' · '+bout[4]:'')
   games.push({id,name:label,start,venue,state:'pre',status:'Date listed · time TBA',dateOnly:true,event,rounds:Number(bout[3]),division:str(bout[4]),link:BOX_SCHEDULE,
    a:boxSide(a,null),b:boxSide(b,null),odds:null})
   for(const [p,rival] of [[a,b],[b,a]]){
    if(!p.stats.length)p.stats.push(stat('Scheduled opponent',rival.name),stat('Scheduled date',start.slice(0,10)),stat('Show',venue),stat('Bout',label))
   }
  }
 }
 for(const p of roster.values()){
  const log=p.logs[0]
  if(!log||log.date>iso(now))continue
  const rival=roster.get(boxingId(boxerKey(log.opponent)))||{name:log.opponent,id:boxingId(boxerKey(log.opponent)),photo:'',record:'',rank:null}
  const id=boxingId([log.date,...[p.id,rival.id].sort()].join('-'))
  if(seen.has(id)||p.id===rival.id||log.result==='D')continue
  seen.add(id)
  const points=log.result==='W'?[1,0]:log.result==='L'?[0,1]:[0,0]
  history.push({id,name:str(p.division)+' · '+log.score,start:log.date,state:'post',status:log.score,venue:'',dateOnly:true,yearInferred:log.yearInferred,
   link:p.link,a:boxSide(p,points[0]),b:boxSide(rival,points[1]),odds:null})
 }
 if(!roster.size&&!date)throw Error('Boxing data unavailable')
 // Match the article's date-only listings to reported results, regardless
 // of athlete order. A schedule listing alone does not establish live status.
 const resultKey=g=>[calendarDay(g.start),...[g.a.id,g.b.id].sort()].join('/')
 const finished=new Set(history.map(resultKey))
 return {checked:iso(observed.at),source:BOX_SCHEDULE,rankSource:BOX_RANK,published:iso(published),games:gamesForDay(games.filter(g=>!finished.has(resultKey(g))),history,date),history:history.sort(descending),
  events:[],players:[...roster.values()].sort(rankOrder)}
}
function rankOrder(a,b){return (a.rank||9999)-(b.rank||9999)||a.name.localeCompare(b.name)}
function dateRange(cfg,date,now){
 // A late Eastern match can start on the next UTC day. Include both dates
 // and filter normalized rows back to the requested Eastern day.
 if(date)return date+'-'+day(Date.parse(date.slice(0,4)+'-'+date.slice(4,6)+'-'+date.slice(6)+'T00:00Z')+DAY)
 const [past,next]=cfg.kind==='racing'?[190,165]:cfg.league==='liv'?[230,125]:cfg.kind==='tennis'?[120,60]:[82,105]
 return day(now-past*DAY)+'-'+day(now+next*DAY)
}
export async function soloBoard(cfg,date='',now=Date.now()){
 validateConfig(cfg)
 if(date){
  const stamp=Date.parse(date.slice(0,4)+'-'+date.slice(4,6)+'-'+date.slice(6)+'T00:00Z')
  if(!/^20\d{6}$/.test(date)||!Number.isFinite(stamp)||day(stamp)!==date)throw Error('Invalid date')
 }
 if(cfg.kind==='boxing')return boxingBoard(date,now)
 const source=ESPN_SITE+cfg.sport+'/'+cfg.league+'/scoreboard?dates='+dateRange(cfg,date,now)
 const ranks=rankURL(cfg)
 const sessions=cfg.id==='f1'?f1Calendar(now):null
 const observed={at:now}
 const [board,ranking]=await Promise.all([request(source,false,observed),ranks?request(ranks).catch(()=>null):null])
 if(!Array.isArray(board?.events))throw Error('Invalid event feed')
 const players=rankPlayers(cfg,ranking)
 const games=[],history=[],events=[],cancelled=[],seen=new Set()
 for(const e of board.events){
  const race=cfg.kind==='racing'?raceSession(e):null
  if(cfg.kind==='racing'&&e.competitions?.length&&!race)continue
  const status=eventStatus(e,cfg,race)
  if(cfg.kind!=='tennis'&&validDate(race?.date||e.date)&&e.id&&/CANCEL|ABANDON|VOID/i.test(description(status))){
   cancelled.push({id:str(e.id),name:str(e.name),start:iso(race?.date||e.date),state:'cancelled',status:str(status.description)||'Canceled'})
   continue
  }
  const event=eventDetails(e,cfg,race,status)
  if(!event||event.state==='post'&&Date.parse(event.start)>now)continue
  // A multi-day tournament may omit its end time. Let the individual
  // matches determine liveness instead of expiring the entire draw on day 2.
  const end=event.end||(['golf','tennis'].includes(cfg.kind)?null:event.start)
  if(event.state!=='post'&&end&&Date.parse(end)+DAY<now)continue
  if(cfg.kind==='tennis'){
   for(const g of matchRows(cfg,e,event,players,now,cancelled,seen)){
    if(g.odds)g.odds.asof=iso(observed.at)
    if(g.state==='post')history.push(g)
    else if(g.state==='in'||Date.parse(g.start)>now||g.dateOnly&&calendarDay(g.start)===calendarDay(now))games.push(g)
   }
  }else populateField(cfg,e,event,players)
  if(eventOnDay(event,date))events.push(event)
 }
 if(cfg.id==='f1')await enrichF1(events,now,sessions).catch(()=>{})
 if(!date&&!events.length&&!players.size&&!cancelled.length)throw Error('Circuit calendar unavailable')
 const sorted=[...players.values()].map(p=>finalizePlayer(p,cfg.kind)).sort(rankOrder)
 for(const match of [...games,...history]){
  for(const side of [match.a,match.b]){
   const athlete=players.get(side.id)
   side.record=athlete?.record||''
   if(athlete?.photo)side.logo=athlete.photo
  }
 }
 for(const e of events)for(const entry of e.field||[]){
  const photo=players.get(entry.id)?.photo
  if(photo)entry.photo=photo
 }
 const directory=cfg.kind==='golf'&&cfg.league!=='pga'?sorted.sort((p,q)=>(q.logs.length-p.logs.length)||rankOrder(p,q)):sorted
 const slate=events.filter(e=>e.state!=='post').sort(ascending).sort((a,b)=>(b.state==='in')-(a.state==='in'))
 const finals=events.filter(e=>e.state==='post').sort(descending)
 return {checked:iso(observed.at),source,rankSource:ranks,rankingDate:ranking?.rankings?.[0]?.update,cancelled,events:[...slate,...finals],players:directory,
  games:gamesForDay(games,history,date),history:history.sort(descending).slice(0,1300)}
}

const statLabels={
 singlesWon:'Singles wins',singlesLost:'Singles losses',singlesTitles:'Singles titles',doublesTitles:'Doubles titles',prize:'Prize money',
 tournamentsPlayed:'Starts',wins:'Wins',topTenFinishes:'Top 10',cutsMade:'Cuts made',roundsPlayed:'Rounds',amount:'Earnings',
 scoringAverage:'Scoring average',greensInRegPct:'Greens in regulation %',birdiesPerRound:'Birdies per round',yardsPerDrive:'Driving distance',driveAccuracyPct:'Driving accuracy %',
 eagles:'Eagles',birdies:'Birdies',bogeys:'Bogeys',savePct:'Sand saves %',puttsGirAvg:'Putts per GIR'
}
export async function soloPlayer(cfg,id){
 validateConfig(cfg)
 if(!digits(id))throw Error('Invalid athlete ID')
 if(cfg.kind==='boxing'){
  const p=(await boxingBoard('',Date.now())).players.find(p=>p.id===String(id))
  if(!p)throw Error('Boxer profile unavailable')
  return p
 }
 const core='https://sports.core.api.espn.com/v2/sports/'+cfg.sport+'/leagues/'+cfg.league
 const year=new Date().getUTCFullYear()
 const bio='https://site.web.api.espn.com/apis/common/v3/sports/'+cfg.sport+'/'+cfg.league+'/athletes/'+id
 const [card,seasons]=await Promise.all([request(bio),cfg.kind==='racing'?request(rankURL(cfg)).catch(()=>null):request(core+'/seasons/'+year+'/types/2/athletes/'+id+'/statistics').catch(()=>null)])
 const a=card.athlete
 if(!a||String(a.id)!==String(id))throw Error('Athlete unavailable')
 const player=athleteCard(cfg,a)
 if(!player)throw Error('Invalid player')
 const {name,photo,link,country,age}=player
 const result={id:String(id),name,photo,link,age,height:str(a.displayHeight),weight:str(a.displayWeight)}
 if(country)result.country=country
 const bioStats=stats([stat('Hand',a.hand?.displayValue),stat('Turned pro',a.turnedPro),stat('Tour debut',cfg.kind!=='racing'?a.debutYear:null),stat('Birthplace',a.displayBirthPlace),stat('Born',a.displayDOB)])
 if(cfg.kind==='racing'){
  const racer=rankPlayers(cfg,seasons).get(String(id))
  if(racer?.rank)result.rank=racer.rank
  result.stats=[...(racer?.stats||[]),...bioStats]
 }else{
  const rows=seasons?.splits?.categories?.flatMap(c=>c.stats||[])||a.statsSummary?.statistics||[]
  const index=new Map(rows.map(s=>[s.name,s]))
  const values=[]
  for(const [k,label] of Object.entries(statLabels)){
   const item=index.get(k)
   if(!item?.displayValue)continue
   if(cfg.kind==='golf'&&!index.get('holesPlayed')?.value&&!['wins','scoringAverage','topTenFinishes','cutsMade','roundsPlayed','tournamentsPlayed','amount'].includes(k))continue
   const value=k==='prize'&&Number.isFinite(item.value)?'$'+item.value.toLocaleString('en-US'):item.displayValue
   values.push(stat(label,value))
  }
  if(index.has('singlesWon')&&index.has('singlesLost'))result.record=index.get('singlesWon').displayValue+'-'+index.get('singlesLost').displayValue
  result.stats=[...(values.length?[stat('Season',seasons?year:card.season?.year),...values]:[]),...bioStats]
 }
 return result
}
