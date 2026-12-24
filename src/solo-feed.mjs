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
async function request(url,html=false){
 const controller=new AbortController()
 const timer=setTimeout(()=>controller.abort(),8500)
 try{
  const reply=await fetch(url,{signal:controller.signal,headers:{Accept:html?'text/html':'application/json'}})
  if(!reply.ok)throw Error('Feed unavailable')
  return html?await reply.text():await reply.json()
 }finally{clearTimeout(timer)}
}
function athleteCard(cfg,a,id=a.id){
 const name=str(a.displayName||a.fullName)
 if(!digits(id)||!name||/^(TBD|TBA|BYE|Qualifier|Unknown)$/i.test(name))return
 const photoPath=cfg.kind==='racing'?(cfg.league==='f1'?'f1':'rpm'):cfg.kind
 const route=cfg.kind==='racing'?'racing/driver':cfg.sport+'/player'
 const picture=cleanURL(a.headshot?.href||a.headshot)||ESPN_PHOTO+photoPath+'/players/full/'+id+'.png'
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
 if(!players.has(id)&&row.athlete){
  const player=athleteCard(cfg,row.athlete,id)
  if(player)players.set(id,player)
 }
 return players.get(id)
}
function raceSession(e){
 const sessions=e.competitions||[]
 return sessions.find(c=>c.type?.abbreviation==='Race')||(sessions.length===1?sessions[0]:undefined)
}
function eventDetails(e,cfg){
 const race=cfg.kind==='racing'?raceSession(e):null
 const status=race?.status?.type||e.status?.type
 const start=race?.date||e.date
 if(!validDate(start)||!e.name||!['pre','in','post'].includes(status?.state)||/CANCEL|POSTPON/.test(status.name))return
 const loc=e.circuit?.address||e.venue?.address||{}
 return {id:str(e.id),name:str(e.name),start:iso(start),end:validDate(e.endDate)?iso(e.endDate):null,state:status.state,
  status:str(status.description),city:str(loc.city),country:str(loc.country),region:str(loc.state),venue:str(e.venue?.displayName||[e.circuit?.fullName,loc.city,loc.country].filter(Boolean).join(', ')),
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
 if(!open(q)||sides.some((s,i)=>!open(s)||String(s.athlete?.id)!==String(c.competitors[i].id)))return null
 const [a,b]=sides.map(s=>Number(s.moneyLine))
 if([a,b].some(o=>!Number.isInteger(o)||Math.abs(o)<100||Math.abs(o)>100000))return null
 return {a,b,book:'DraftKings',asof:iso(now)}
}
function matchRows(cfg,e,event,players,now){
 const matches=[],field=new Map()
 for(const g of e.groupings||[]){
  if(g.grouping?.slug!==(cfg.league==='atp'?'mens-singles':'womens-singles'))continue
  for(const c of g.competitions||[]){
   const status=c.status?.type
   if(c.competitors?.length!==2||!validDate(c.date)||!digits(c.id)||!['pre','in','post'].includes(status?.state))continue
   if(/CANCEL|WALKOVER|POSTPON|SUSPEND/.test(status.name)||(status.state==='post'&&Date.parse(c.date)>now))continue
   const sides=c.competitors.map(p=>getEntry(players,cfg,p))
   if(!sides[0]||!sides[1]||sides[0].id===sides[1].id)continue
   const [a,b]=c.competitors.map((p,i)=>{
    const z=sides[i],sets=p.linescores||[]
    if(!field.has(z.id))field.set(z.id,{id:z.id,name:z.name,photo:z.photo,country:z.country,rank:null,seed:numericRank(p.curatedRank?.current),score:null})
    return {id:z.id,name:z.name,abbr:shortName(z.name),logo:z.photo,country:z.country,rank:z.rank,record:'',score:sets.length?sets.filter(q=>q.winner===true).length:null,
     sets:sets.map(q=>q.value),winner:p.winner===true,seed:numericRank(p.curatedRank?.current)}
   })
   const start=iso(c.date),round=str(c.round?.displayName)
   if(status.state==='post'){
    if(a.winner===b.winner)continue
    for(const [i,side] of [a,b].entries()){
     const rival=i?a:b
     sides[i].logs.push({date:start,opponent:rival.name,opponentId:rival.id,result:side.winner?'W':'L',score:side.sets.map((v,j)=>v+'–'+rival.sets[j]).join(' '),
      stats:[stat('Event',event.name),stat('Round',round),stat('Status',status.description)]})
    }
    // Retirements are real results, but raw sets won can indicate a different victor.
    if(status.name!=='STATUS_FINAL'||a.score==null||b.score==null||a.score===b.score||(a.score>b.score)!==a.winner)continue
   }
   matches.push({id:str(c.id),name:event.name+(round?' · '+round:''),start,state:status.state,status:str(status.description),round,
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
 const rows=comp.competitors||[]
 const maxRounds=Math.min(4,Math.max(0,...rows.map(c=>c.linescores?.length||0)))
 let prev
 for(const row of rows){
  const p=getEntry(players,cfg,row)
  if(!p)continue
  const rounds=racing?[]:(row.linescores||[]).filter(q=>q.period<=4&&q.value>0).map(q=>q.value)
  const short=event.state==='post'&&!racing&&rounds.length<maxRounds
  const raw=row.score==='E'?0:/^[+-]?\d+$/.test(row.score)?+row.score:null
  const score=event.state==='pre'?null:racing?numericRank(row.order):raw
  let rank=event.state==='pre'||short?null:numericRank(row.order)
  if(!racing&&rank&&score!==null&&prev?.score===score&&prev.rank&&!(prev.rank===1&&event.state==='post'))rank=prev.rank
  const rec={id:p.id,name:p.name,rank,score,rounds,photo:p.photo,country:p.country}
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
 return {id:p.id,name:p.name,logo:p.photo,abbr:shortName(p.name),rank:p.rank,record:p.record,score,scoreText:score==null?undefined:score?'W':'L'}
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
 const [schedule,ranking]=await Promise.all([request(BOX_SCHEDULE,true),request(BOX_RANK,true).catch(()=>'')])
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
 return {checked:iso(now),source:BOX_SCHEDULE,rankSource:BOX_RANK,published:iso(published),games:gamesForDay(games,history,date),history:history.sort(descending),
  events:[],players:[...roster.values()].sort(rankOrder)}
}
function rankOrder(a,b){return (a.rank||9999)-(b.rank||9999)||a.name.localeCompare(b.name)}
function dateRange(cfg,date,now){
 if(date)return date
 const [past,next]=cfg.kind==='racing'?[190,165]:cfg.league==='liv'?[230,125]:cfg.kind==='tennis'?[120,60]:[82,105]
 return day(now-past*DAY)+'-'+day(now+next*DAY)
}
export async function soloBoard(cfg,date='',now=Date.now()){
 validateConfig(cfg)
 if(date&&!/^\d{8}$/.test(date))throw Error('Invalid date')
 if(cfg.kind==='boxing')return boxingBoard(date,now)
 const source=ESPN_SITE+cfg.sport+'/'+cfg.league+'/scoreboard?dates='+dateRange(cfg,date,now)
 const ranks=rankURL(cfg)
 const [board,ranking]=await Promise.all([request(source),ranks?request(ranks).catch(()=>null):null])
 if(!Array.isArray(board?.events))throw Error('Invalid event feed')
 const players=rankPlayers(cfg,ranking)
 const games=[],history=[],events=[],seen=new Set()
 for(const e of board.events){
  const event=eventDetails(e,cfg)
  if(!event||event.state==='post'&&Date.parse(event.start)>now)continue
  if(event.state!=='post'&&Date.parse(event.end||event.start)+DAY<now)continue
  if(cfg.kind==='tennis'){
   for(const g of matchRows(cfg,e,event,players,now)){
    if(seen.has(g.id))continue
    seen.add(g.id)
    if(g.state==='post')history.push(g)
    else if(g.state==='in'||Date.parse(g.start)>now||g.dateOnly&&calendarDay(g.start)===calendarDay(now))games.push(g)
   }
  }else populateField(cfg,e,event,players)
  events.push(event)
 }
 if(!date&&!events.length&&!players.size)throw Error('Circuit calendar unavailable')
 const sorted=[...players.values()].map(p=>finalizePlayer(p,cfg.kind)).sort(rankOrder)
 for(const match of [...games,...history]){
  for(const side of [match.a,match.b])side.record=players.get(side.id)?.record||''
 }
 const directory=cfg.kind==='golf'&&cfg.league!=='pga'?sorted.sort((p,q)=>(q.logs.length-p.logs.length)||rankOrder(p,q)):sorted
 const slate=events.filter(e=>e.state!=='post').sort(ascending).sort((a,b)=>(b.state==='in')-(a.state==='in'))
 const finals=events.filter(e=>e.state==='post').sort(descending)
 return {checked:iso(now),source,rankSource:ranks,rankingDate:ranking?.rankings?.[0]?.update,events:[...slate,...finals],players:directory,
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
