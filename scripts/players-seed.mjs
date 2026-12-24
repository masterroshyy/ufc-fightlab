// Rebuild the compact fallback directory from ESPN. The server refreshes
// standings, individual rosters, profiles, and news independently on demand.
import fs from 'node:fs'
import {gzipSync} from 'node:zlib'
import {sportDirectory,sportRoster,sportNews,playerSnapshot} from '../src/players-feed.mjs'
const leagues=JSON.parse(fs.readFileSync('src/leagues.json'))
const file='src/players-seed.json'
const previous=fs.existsSync(file)?JSON.parse(fs.readFileSync(file)):{}
const data={}
const teamKinds=new Set(['soccer','baseball','basketball','hockey','football','cricket','rugby','lacrosse'])
const counts={cfb:150,cbb:365,wcbb:365,collegebase:15}
const profileSample={nba:[1966,3975,3112335,3945274,5104157,4278073,3032977,3934672,4065648],nfl:[3139477,3918298,4040715,3915511,3916387,3043078,4262921,3929630],nhl:[3895074,3041969,3114,3101,4024123,4233563,3114778,4565222],mlb:[39832,33192,36969,30836,4719507,42403,32129],epl:[253989,280555,296395,124091,157892],wnba:[4433403,4433402,3149391,2998928,4066533,3917450,4433730],mls:[45843],laliga:[231388,362150,252107,291281],bundesliga:[142200],seriea:[225607],ligue1:[229744]}
const rosters=new Map()
function players(config,team) {
  const key=(config.kind==='soccer'?'soccer':config.id)+'/'+team.id
  if(!rosters.has(key))rosters.set(key,sportRoster(config,team.id))
  return rosters.get(key)
}
for(const config of leagues) {
  const {id,kind}=config
  const old=previous[id]
  const [news,catalog]=await Promise.all([sportNews(config).catch(()=>null),teamKinds.has(kind)?sportDirectory(config).catch(()=>null):null])
  const entry=data[id]={checked:catalog?.checked||news?.checked||old?.checked,teams:catalog?.teams||old?.teams||[],players:[],season:catalog?.season||old?.season,articles:(news?.articles||old?.articles||[]).slice(0,6)}
  const seen=new Set()
  const teams=entry.teams.filter(t=>!['cfb','cbb','wcbb'].includes(id)||t.rank).sort((a,b)=>(a.rank||999)-(b.rank||999))
  const queue=kind==='cricket'?[]:teams.slice(0,counts[id]||teams.length)
  const read=async()=>{
    while(queue.length){
      const t=queue.shift()
      const rows=await players(config,t)
      const current=rows.length?rows:(old?.players||[]).filter(p=>p.teamId===t.id)
      for (const p of current) {
        if(seen.has(p.id))continue
        seen.add(p.id)
        const light={id:p.id,name:p.name,teamId:t.id,team:t.name,position:p.position}
        if(p.number)light.number=p.number
        if(p.photo)light.photo=p.photo
        entry.players.push(light)
      }
    }
  }
  await Promise.all(Array.from({length:5},read))
  if(['cricket','rugby'].includes(kind))await competitionArchive(config,entry)
  const featured=entry.players.filter(p=>profileSample[id]?.includes(Number(p.id)))
  await Promise.all(featured.map(async player=>{
    const profile=await playerSnapshot(config,player.id)
    if(profile) Object.assign(player,profile)
  }))
  entry.players.sort((a,b)=>a.name.localeCompare(b.name))
  if(entry.players.length)entry.rosterChecked=entry.checked
  console.log(id,entry.teams.length,entry.players.length,entry.articles.length,gzipSync(JSON.stringify(entry)).length)
}
const json=JSON.stringify(data)
console.log('Total compressed',gzipSync(json,{level:9}).length)
fs.writeFileSync(file,json)

// ESPN cricket publishes batting and bowling in separate innings. Keep
// wickets taken and runs scored by the same athlete on one match row.
async function competitionArchive(config,entry) {
  const year=Number(entry.season?.slice(0,4))||new Date().getUTCFullYear()
  const league=config.id==='ipl' && year===2026 ? '1510719' : config.league
  const url='https://site.api.espn.com/apis/site/v2/sports/'+config.sport+'/'
  const json=async path=>{
    try {
      const r=await fetch(url+path,{signal:AbortSignal.timeout(14000)})
      return r.ok?await r.json():null
    } catch {return null}
  }
  const season=await json(league+'/scoreboard?dates='+year)
  const queue=(season?.events||[]).filter(g=>g.status?.type?.state==='post' && (config.kind!=='rugby'||g.date>=year+'-09'))
  const pool=new Map()
  const results=[]
  async function read(){
    while(queue.length){
      const game=queue.shift()
      const sheet=await json(config.league+'/summary?event='+game.id)
      for(const side of sheet?.rosters||[]){
        const match=game.competitions?.[0], team=side.team
        const own=match?.competitors?.find(c=>c.id===team.id)
        const other=match?.competitors?.find(c=>c.id!==team.id)
        if(!own||!other)continue
        const item={id:game.id,date:game.date,opponent:other.team.displayName,result:String(own.winner)==='true'?'W':String(other.winner)==='true'?'L':'NR',score:[own.score,other.score].map(v=>String(v||'').split(' ')[0]).join(' – ')}
        results.push({...item,teamId:team.id,opponentId:other.id})
        for(const line of side.roster || []){
          const a=line.athlete
          if(!a?.id)continue
          const stats=[]
          for(const innings of line.linescores||[]){
            for(const section of innings.linescores||[]){
              const group=section.statistics?.categories?.find(g=>g.name==='general')
              if(!group)continue
              const d=Object.fromEntries(group.stats.map(s=>[s.name,s.displayValue]))
              const add=key=>{
                for(const [label,name] of Object.entries(key))if(d[name] && d[name]!=='-')stats.push({label,value:d[name]})
              }
              if(+d.batted)add({Runs:'runs',Balls:'ballsFaced','4s':'fours','6s':'sixes',SR:'strikeRate'})
              if(+d.bowled)add({Wickets:'wickets',Overs:'overs',Conceded:'conceded',Econ:'economyRate'})
              if(+d.fielded)add({Catches:'caught'})
            }
          }
          if(config.kind==='rugby') {
            const position=line.position?.abbreviation||a.position?.abbreviation
            if(position)stats.push({label:'Position',value:position})
            if(line.jersey)stats.push({label:'Jersey',value:line.jersey})
          }
          if(!stats.length)continue
          const player=pool.get(a.id)||{id:a.id,name:a.displayName,teamId:team.id,team:team.displayName,position:a.position?.abbreviation||'',logs:[]}
          if(/^https:\/\/a\.espncdn\.com\//.test(a.headshot?.href))player.photo=a.headshot.href
          player.logs.push({...item,stats})
          pool.set(a.id,player)
        }
      }
    }
  }
  await Promise.all(Array.from({length:4},read))
  const latest=(a,b)=>Date.parse(b.date)-Date.parse(a.date)
  entry.results=results.sort(latest)
  entry.players=[...pool.values()]
  for(const p of entry.players)p.logs.sort(latest)
}
