// ESPN's public standings, squad, bio and box score feeds. An incomplete
// response must never turn an unavailable statistic into a zero.
// CFL.ca IDs identify the games, ESPN IDs identify the team endpoints.
const cflIds = {'1':'79','7':'81','6':'80','17':'84','20':'86','8':'82','19':'85','13':'87','11':'83'}
const siteRoot = 'https://site.api.espn.com/apis/site/v2/sports/'
const webRoot = 'https://site.web.api.espn.com/apis/common/v3/sports/'
const stamp = () => new Date().toISOString()
const list = value => Array.isArray(value) ? value : []
const nameOf = row => row?.displayName || row?.fullName || row?.name || ''
const sportPath = cfg => cfg.sport + '/' + cfg.league
const validId = id => /^\d{1,12}$/.test(String(id))
const safeLink = value => {
  try {
    const u = new URL(value)
    if (/^https?:$/.test(u.protocol) && /(^|\.)(espn\.com|espncdn\.com|espncricinfo\.com|cricinfo\.com|espn\.in|espn\.co\.uk)$/.test(u.hostname) && !u.username && !u.password && !u.port) {
      u.protocol = 'https:'
      return u.href
    }
  } catch {}
  return ''
}
const espnLink = obj => safeLink(list(obj?.links).find(link=>link.rel?.includes('desktop'))?.href || obj?.clubhouse)
const uniq = (items, key) => Array.from(new Map(items.map(item=>[item[key],item])).values())
async function getData(url, type='json') {
  const controller = new AbortController()
  const timer = setTimeout(()=>controller.abort(), 8500)
  try {
    const response = await fetch(url, {signal:controller.signal})
    if (!response.ok) return null
    return await response[type]()
  } catch {return null}
  finally {clearTimeout(timer)}
}
function compactStats(items) {
  return items.filter(s=>s.label && s.value!=null && !/^(?:-+|nan|undefined|null)?$/i.test(String(s.value).trim())).map(s=>({...s,value:String(s.value).trim()}))
}
function basicTeam(t) {
  return {
    id:String(t.id), name:nameOf(t), abbr:t.abbreviation || t.shortDisplayName || '',
    logo:safeLink(t.logos?.[0]?.href || t.logo), color:t.color||'', record:t.recordSummary || t.record?.items?.[0]?.summary || '',
    group:t.standingSummary || '', stats:[], link:espnLink(t)
  }
}
function standingTeam(cfg, row, group) {
  const t=basicTeam(row.team), values=new Map()
  // NCAA returns overall, home and road data with identical keys.
  for (const stat of list(row.stats)) {
    if (!values.has(stat.name)) values.set(stat.name,stat.displayValue ?? stat.value)
  }
  const val = k=>values.get(k)
  const leaguePoints=['hockey','soccer','rugby','cricket'].includes(cfg.kind)
  const record = val('overall') || (val('matchesWon') != null ? [val('matchesWon'),val('matchesLost'),val('noresult')].join('-') : t.record)
  const parts = String(record||'').split('-').map(Number)
  const played = +(val('gamesPlayed') || val('matchesPlayed') || (parts.length>1 && parts.every(Number.isFinite) ? parts.reduce((a,b)=>a+b,0) : 0))
  const rank = Number(val('rank') || val('playoffSeed'))
  const numeric = key => val(key)!=null && String(val(key)).trim()!=='' && Number.isFinite(+val(key))
  const perGame = key => played>0 && numeric(key) ? (+val(key)/played).toFixed(2) : null
  const averageFor = val('avgPointsFor') ?? perGame('pointsFor')
  const averageAgainst = val('avgPointsAgainst') ?? perGame('pointsAgainst')
  const stats = compactStats([
    {label:'GP',value:played||null},
    {label:'Win %',value:numeric('winPercent') && +val('winPercent')>=0 && +val('winPercent')<=1 ? (100*Number(val('winPercent'))).toFixed(1)+'%' : null},
    {label:'Points',value:leaguePoints ? val('matchPoints') || val('points') : null},
    {label:'PF/G',value:averageFor}, {label:'PA/G',value:averageAgainst},
    {label:'Diff',value:val('pointDifferential') ?? val('pointsDifference')},
    {label:'Home',value:val('Home')}, {label:'Away',value:val('Road') || val('Away')},
    {label:'L10',value:val('Last Ten Games')}, {label:'Streak',value:val('streak')},
    {label:'GB',value:val('gamesBehind')}, {label:'Conference',value:val('vs. Conf.')},
    {label:'NRR',value:val('netrr')},{label:'For',value:val('for')},{label:'Against',value:val('against')}
  ])
  return {...t,record,group,stats,rank:rank>0 ? rank:null}
}
function standings(cfg,data) {
  const rows = []
  let season
  function visit(node) {
    const table = node?.standings
    for (const item of list(table?.entries)) {
      if (!validId(item.team?.id)) continue
      rows.push(standingTeam(cfg,item,node.name || node.displayName || ''))
      season ||= table.seasonDisplayName || String(table.season||'')
    }
    for (const child of list(node?.children)) visit(child)
  }
  visit(data)
  return {teams:uniq(rows,'id'),season}
}
function injuryInfo(a) {
  return list(a.injuries).map(x=>[x.status, x.details?.type||x.type?.description, x.details?.detail].filter(Boolean).join(' · ')).filter(Boolean)
}
// Portraits may be direct links, headshot objects or a collection.
// Never copy a different player's image or treat a team logo as a portrait.
function athletePhoto(a,key){
 if(!a||!key||a.id!=null&&String(a.id)!==String(key))return ''
 for(const image of [a.headshot,a.photo,...(Array.isArray(a.headshots)?a.headshots:[])]){
  const value=image?.href||image?.url||image
  const url=typeof value==='string'?safeLink(value):''
  if(!url||/\/teamlogos?\//i.test(url))continue
  const subject=/\/headshots\/[^/]+\/players\/(?:full\/)?(\d+)\./i.exec(url)
  if(!subject||subject[1]===String(key))return url
 }
 return ''
}
function bio(a, team) {
  const t = a.team || team
  const from = [a.birthPlace?.city, a.birthPlace?.state, a.birthPlace?.country].filter(Boolean).join(', ')
  return {
    id:String(a.id),name:nameOf(a),teamId:String(t?.id||''),team:nameOf(t),position:a.position?.abbreviation||a.position?.displayName||'',
    photo:athletePhoto(a,a.id),number:a.jersey||'',age:a.age||null,height:a.displayHeight||'',weight:a.displayWeight||'',
    birthplace:a.displayBirthPlace||from,country:a.citizenship || a.birthPlace?.country || a.flag?.alt || '',
    experience:a.displayExperience || (a.experience?.years ? a.experience.years+' yr' : ''),status:a.status?.name || '',
    college:nameOf(a.college),draft:a.displayDraft||'',injuries:injuryInfo(a),link:espnLink(a),stats:[]
  }
}
function rosterPlayers(roster,team) {
  const rows = list(roster?.athletes).flatMap(entry=>entry.items || [entry])
  const people=new Map()
  for(const a of rows)if(validId(a?.id)&&nameOf(a)){
    const p=bio(a,team)
    p.photo ||= people.get(p.id)?.photo||''
    people.set(p.id,p)
  }
  return [...people.values()]
}
export async function sportDirectory(config,seed) {
  const path=sportPath(config)
  const url='https://site.api.espn.com/apis/v2/sports/'+path+'/standings'
  let table=standings(config,await getData(url))
  if(config.id==='ipl' && !table.teams.length){
    const saved=await getData('https://site.api.espn.com/apis/v2/sports/cricket/1510719/standings')
    table=standings(config,saved)
  }
  const teams=new Map(table.teams.map(t=>[t.id,t]))
  if (!teams.size || ['collegebase','cfb','wnba'].includes(config.id)) {
    const all=await getData(siteRoot+path+'/teams?limit=500')
    for(const {team} of list(all?.sports?.[0]?.leagues?.[0]?.teams)) {
      if (validId(team?.id) && !teams.has(String(team.id)) && !team.isAllStar && team.isActive!==false)
        teams.set(String(team.id),basicTeam(team))
    }
  }
  if (config.id==='cfl') {
    for (const [local,id] of Object.entries(cflIds)){
      if(!teams.has(id))continue
      const team=teams.get(id)
      teams.delete(id)
      teams.set(local,{...team,id:local})
    }
  }
  if (!teams.size) {
    if(seed?.teams?.length) return {...seed,stale:true}
    throw Error('League directory unavailable')
  }
  const initial = new Map(list(seed?.teams).map(t=>[t.id,t]))
  for(const team of teams.values()) {
    const saved=initial.get(team.id)
    if (saved) {
      team.color ||= saved.color
      team.logo ||= saved.logo
    }
  }
  const sorted=[...teams.values()].sort((a,b)=>Number(!a.group)-Number(!b.group) || a.group.localeCompare(b.group) || (a.rank||999)-(b.rank||999) || a.name.localeCompare(b.name))
  return {checked:stamp(),season:table.season,teams:sorted,players:list(seed?.players).filter(p=>teams.has(p.teamId)),rosterChecked:seed?.rosterChecked||seed?.checked,source:url}
}
export async function sportSearch(config,query) {
  const term=String(query||'').trim().slice(0,64)
  if(term.length<3) return {players:[],checked:stamp()}
  const data=await getData('https://site.web.api.espn.com/apis/search/v2?query='+encodeURIComponent(term)+'&limit=40&type=player')
  const rows=list(data?.results).find(r=>r.type==='player')?.contents
  const players=[]
  for(const item of list(rows)){
    const id=/~a:(\d+)$/.exec(item.uid)?.[1]
    if(!id||!item.displayName||item.sport!==config.sport)continue
    if(item.defaultLeagueSlug!==config.league && !['cricket','rugby'].includes(config.kind))continue
    players.push({id,name:item.displayName,team:item.subtitle||'',teamId:'',photo:athletePhoto({...item,id,photo:item.image?.default||item.photo},id),position:'',link:safeLink(item.link?.web)})
  }
  return {players:uniq(players,'id'),checked:stamp()}
}
function teamSchedule(id,schedule) {
  const rows=[]
  for (const event of list(schedule?.events)) {
    const game=event.competitions?.[0]
    if (!game?.status?.type?.completed)continue
    const entries=list(game.competitors)
    const home=entries.find(s=>String(s.id)===String(id))
    const other=entries.find(s=>String(s.id)!==String(id))
    if(!home || !other)continue
    const own=home.score?.displayValue ?? home.score?.value
    const opp=other.score?.displayValue ?? other.score?.value
    if(own==null || opp==null)continue
    const result=home.winner?'W':other.winner?'L':Number(own)>Number(opp)?'W':Number(own)<Number(opp)?'L':Number(own)===Number(opp)?'D':''
    rows.push({id:String(event.id),date:event.date,opponent:nameOf(other.team),opponentId:String(other.id),
      result,score:own+'–'+opp,home:home.homeAway==='home',link:espnLink(event)})
  }
  return rows.sort((a,b)=>Date.parse(b.date)-Date.parse(a.date))
}
function teamNumbers(data) {
  const rows=[]
  for (const category of list(data?.results?.stats?.categories)) {
    for (const stat of list(category.stats)) {
      rows.push({label:stat.shortDisplayName||stat.abbreviation||stat.displayName,value:stat.displayValue,
        description:stat.displayName,group:category.displayName})
    }
  }
  return compactStats(rows)
}
export async function sportRoster(config,id) {
  const espnId=config.id==='cfl' ? cflIds[id] : id
  if(!validId(espnId))return []
  const roster=await getData(siteRoot+sportPath(config)+'/teams/'+espnId+'/roster')
  if(String(roster?.team?.id)!==String(espnId))return []
  return rosterPlayers(roster,{...roster.team,id})
}
export async function sportTeam(config, publicId, seed) {
  const saved=seed?.teams?.find(t=>t.id===String(publicId))
  if(saved && ['cricket','rugby'].includes(config.kind) && seed?.results?.length){
    const players=list(seed.players).filter(p=>p.teamId===saved.id)
    const games=list(seed.results).filter(g=>g.teamId===saved.id)
    return {team:saved,players,games,season:seed.season,checked:seed.checked,stale:true}
  }
  const id=config.id==='cfl' ? cflIds[publicId] : publicId
  if(!validId(id))throw Error('Unknown club')
  const url=siteRoot+sportPath(config)+'/teams/'+id
  // Separate endpoints can occasionally return a different club. Never mix
  // that roster, schedule or stat block into a valid response for this team.
  const forTeam=async part=>{
    const data=await getData(url+part)
    return data?.team?.id!=null && String(data.team.id)!==String(id) ? null:data
  }
  const [roster,calendar,numbers,detail]=await Promise.all(['/roster','/schedule','/statistics',''].map(forTeam))
  const raw=roster?.team || detail?.team || calendar?.team || numbers?.team
  if(!raw?.id || String(raw.id)!==String(id)) {
    if(saved)return {team:saved,players:list(seed.players).filter(p=>p.teamId===saved.id),games:[],season:seed.season,checked:seed.checked,stale:true}
    throw Error('Club data unavailable')
  }
  const team=basicTeam({...detail?.team,...raw})
  team.id=String(publicId)
  team.logo ||= saved?.logo||''
  let players=rosterPlayers(roster,team)
  const previous=list(seed?.players).filter(p=>p.teamId===String(publicId))
  if(!players.length)players=previous
  else{
    const savedById=new Map(previous.map(p=>[p.id,p]))
    for(const p of players)p.photo ||= athletePhoto(savedById.get(p.id),p.id)
  }
  let games=teamSchedule(id,calendar)
  let gameSeason=calendar?.season?.displayName
  let num=numbers
  if(config.kind==='football' && calendar?.season?.type===3){
    const regular=await forTeam('/schedule?seasontype=2')
    games=uniq([...games,...teamSchedule(id,regular)],'id').sort((a,b)=>Date.parse(b.date)-Date.parse(a.date))
  }
  if (!games.length && calendar?.season?.year && +calendar.season.year>=new Date().getUTCFullYear()) {
    const year=Number(calendar.season.year)-1
    const [last,lastStats]=await Promise.all([forTeam('/schedule?season='+year),forTeam('/statistics?season='+year)])
    if(teamSchedule(id,last).length) {
      games=teamSchedule(id,last)
      gameSeason=last.season?.displayName||String(year)
      if(lastStats?.results)num=lastStats
    }
  }
  team.stats=teamNumbers(num)
  if(!team.stats.length){
    const directory=saved?seed:await sportDirectory(config).catch(()=>null)
    const table=directory?.teams?.find(t=>t.id===team.id)
    if(table){
      team.stats=table.stats
      team.rank=table.rank
      team.record ||= table.record
    }
  }
  team.season=num?.season?.displayName||''
  team.coach=nameOf(roster?.coach?.[0])
  return {checked:stamp(),team,players,games,season:gameSeason,source:team.link||url}
}

function columns(table, values) {
  // Passing and rushing sections often use the same labels for yards and TDs.
  const groups=list(table?.categories).flatMap(c=>Number.isInteger(c.count) && c.count<100 ? Array(c.count).fill(c.displayName||c.name) : [])
  const labels=list(table?.labels)
  return compactStats(list(values).map((value,i)=>{
    const raw=labels[i] || table?.displayNames?.[i] || table?.names?.[i]
    const repeat=labels.indexOf(raw)!==labels.lastIndexOf(raw)
    const label=repeat && groups[i] ? groups[i].slice(0,4)+' '+raw : raw
    return {label,value,description:table?.displayNames?.[i]}
  }))
}
function playerLogs(data,overview) {
  const logRows=new Map()
  function collect(table, entries, events, season) {
    for (const item of list(entries)) {
      const game=events?.[item.eventId]
      if(!game?.gameDate || !Number.isFinite(Date.parse(game.gameDate)) || !game.opponent)continue
      const stats=columns(table,item.stats)
      if (!stats.length)continue
      const id=String(item.eventId)
      const prev=logRows.get(id)
      const row=prev || {id, date:game.gameDate, opponent:nameOf(game.opponent), result:game.gameResult||'', score:game.score||'',
        home:game.atVs==='vs',season,link:espnLink(game),stats:[]}
      row.stats.push(...stats)
      logRows.set(id,row)
    }
  }
  for (const season of list(data?.seasonTypes)) {
    for (const category of list(season.categories)) {
      if(category.type==='event')collect(data,category.events,data.events,season.displayName)
    }
  }
  if(!logRows.size) {
    for(const group of list(overview?.gameLog?.statistics))collect(group,group.events,overview.gameLog.events,'')
  }
  return [...logRows.values()].sort((a,b)=>Date.parse(b.date)-Date.parse(a.date)).slice(0,100)
}
function seasonRows(stats) {
  const rows=[]
  for(const category of list(stats?.categories)){
    for(const row of list(category.statistics)){
      const label=row.season?.displayName || row.season?.year
      if(!label)continue
      const team=stats.teams?.[row.teamId]?.abbreviation || ''
      rows.push({label:[label,team,category.displayName].filter(Boolean).join(' · '),stats:columns(category,row.stats),year:row.season.year})
    }
  }
  return rows.sort((a,b)=>b.year-a.year)
}
export async function sportPlayer(config,id,teamId,seed) {
  const fallback=list(seed?.players).find(p=>p.id===String(id))
  if(config.kind==='cricket' && fallback?.logs?.length) {
    const stats=[{label:'Matches',value:String(fallback.logs.length)}]
    for(const label of ['Runs','Wickets','4s','6s','Catches']){
      const values=fallback.logs.flatMap(g=>g.stats.filter(s=>s.label===label).map(s=>Number(s.value))).filter(Number.isFinite)
      if(values.length)stats.push({label,value:String(values.reduce((a,b)=>a+b,0))})
    }
    const info=await getData(webRoot+sportPath(config)+'/athletes/'+id)
    const detail=info?.athlete?.id===String(id)?bio(info.athlete):{}
    return {...detail,...fallback,photo:detail.photo||athletePhoto(fallback,id),stats,career:[],seasons:[],checked:seed.checked,stale:true,season:[seed.season,config.label,'recorded games'].join(' · ')}
  }
  if(fallback&&/^(school|cfl)-/.test(String(id)))return {...fallback,checked:seed.rosterChecked||seed.checked,stale:true}
  if(!validId(id))throw Error('Unknown player')
  const root=webRoot+sportPath(config)+'/athletes/'+id
  const [profile,overview,log,stats]=await Promise.all(['','/overview','/gamelog','/stats'].map(path=>
    config.kind==='soccer' && path==='/stats' ? null : getData(root+path).then(data=>{
      const owner=data?.athlete?.id??data?.athleteId
      return owner!=null && String(owner)!==String(id) ? null:data
    })))
  let raw=profile?.athlete
  let member
  if(!raw && validId(teamId)) {
    const team=await getData(siteRoot+sportPath(config)+'/teams/'+teamId+'/roster')
    member=rosterPlayers(team,team?.team).find(p=>p.id===String(id))
  }
  if(!member && (!raw || String(raw.id)!==String(id))){
    if(fallback)return {stats:[],logs:[],career:[],seasons:[],...fallback,checked:seed.checked,stale:true}
    throw Error('Athlete profile unavailable')
  }
  const player=member||bio(raw)
  for(const row of [overview?.athlete,log?.athlete,stats?.athlete,fallback]){
    if(String(row?.id)===String(id))player.photo ||= athletePhoto(row,id)
  }
  const table=overview?.statistics, splits=list(table?.splits)
  const selected=splits.find(s=>s.leagueSlug===config.league) || splits.find(s=>/regular season/i.test(s.displayName)) ||
    splits.find(s=>!/(career|projected|last \d+)/i.test(s.displayName))
  const career = splits.find(s=>/^career/i.test(s.displayName))
  const summary=compactStats(list(raw?.statsSummary?.statistics).map(s=>({
    label:s.shortDisplayName || s.abbreviation || s.displayName, value:s.displayValue, description:s.displayName, rank:s.rankDisplayValue
  })))
  player.stats=columns(table,selected?.stats)
  const priority={soccer:['G','A','SHOT','SOG','SV','GA','STRT'],basketball:['PTS','REB','AST','GP','MIN','FG%'],hockey:['G','A','PTS','+/-','GP','SV%','GAA'],baseball:['HR','RBI','ERA','SO','GP','AB','H'],football:['Pass YDS','Pass TD','YDS','TD','INT','CMP%','RTG','Rush YDS','Rush TD']}[config.kind]||[]
  const order=s=>priority.indexOf(s.label)<0?100:priority.indexOf(s.label)
  player.stats.sort((a,b)=>order(a)-order(b))
  // Make the sport-specific key stats visible even if the summary table omits them (e.g. OPS).
  const labels=new Set(player.stats.flatMap(s=>[s.label,s.description]))
  const differentCompetition = selected?.leagueSlug && config.kind==='soccer'
  if (!differentCompetition) player.stats=[...summary.filter(s=>!labels.has(s.label) && !labels.has(s.description)),...player.stats]
  if (!player.stats.length) player.stats=summary
  player.season=selected?.leagueSlug ? selected.displayName : raw?.statsSummary?.displayName || profile?.season?.displayName || selected?.displayName || ''
  player.career=columns(table,career?.stats)
  player.logs=playerLogs(log,overview)
  player.seasons=seasonRows(stats)
  if(!player.seasons.length) player.seasons=splits.filter(s=>s.leagueSlug).map(s=>({label:s.displayName,stats:columns(table,s.stats)}))
  if(!player.career.length && stats?.categories?.[0]?.totals)player.career=columns(stats.categories[0],stats.categories[0].totals)
  if (!player.stats.length && fallback?.stats?.length) {
    player.stats=fallback.stats
    player.season=fallback.season
    player.stale=true
  }
  if (!player.logs.length && fallback?.logs?.length)player.logs=fallback.logs
  player.news=articleRows(overview?.news?.articles).slice(0,5)
  return {...player,checked:stamp(),source:player.link||root}
}
function articleRows(rows) {
  const articles=list(rows).map(a=>({
    title:a.headline || a.title, date:a.published || a.date, link:safeLink(a.links?.web?.href||a.link),
    image:safeLink(a.images?.[0]?.url),description:a.description||'',source:'ESPN'
  })).filter(a=>a.title && a.link && Number.isFinite(Date.parse(a.date)))
  return uniq(articles,'link').sort((a,b)=>Date.parse(b.date)-Date.parse(a.date))
}
function rssArticles(xml) {
  const articles=[]
  for (const item of String(xml||'').match(/<item>[\s\S]+?<\/item>/gi)||[]) {
    const get=tag=>{
      const value=item.split('<'+tag+'>')[1]?.split('</'+tag+'>')[0] || ''
      return value.replace(/^<!\[CDATA\[|\]\]>$/g,'').replace(/<[^>]*>/g,'').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;/g,"'").trim()
    }
    const date=Date.parse(get('pubDate').replace(/ EST$/,' -0500').replace(/ EDT$/,' -0400'))
    if(Number.isFinite(date))articles.push({title:get('title'),link:get('link'),description:get('description'),date:new Date(date).toISOString()})
  }
  return articleRows(articles)
}
export async function sportNews(config) {
  const url=siteRoot+sportPath(config)+'/news?limit=30'
  let articles
  if(['boxing','rugby'].includes(config.kind)) {
    articles=rssArticles(await getData('https://www.espn.com/espn/rss/'+config.kind+'/news','text'))
  } else {
    const raw=await getData(url)
    articles=articleRows(raw?.articles)
  }
  if(!articles.length)throw Error('No current headlines available')
  return {checked:stamp(),articles}
}

export async function playerSnapshot(config,id){
  if(!validId(id))return null
  const info=await getData(webRoot+sportPath(config)+'/athletes/'+id+'/overview')
  const table=info?.statistics
  const splits=list(table?.splits)
  const line=splits.find(s=>s.leagueSlug===config.league)||splits.find(s=>/regular season/i.test(s.displayName))
  if(!line)return null
  return {stats:columns(table,line.stats),season:line.leagueSlug?line.displayName:table.displayName,logs:playerLogs(null,info)}
}
