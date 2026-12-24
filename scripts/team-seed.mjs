// Build small, dated league snapshots from public scoreboards. Cache raw responses only in OS scratch.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import zlib from 'node:zlib'
import {createHash} from 'node:crypto'
const clubs = JSON.parse(fs.readFileSync('src/leagues.json','utf8')).filter(c=>['football','basketball','soccer','hockey','baseball','cricket','rugby','lacrosse'].includes(c.kind))
const now = new Date()
const cache = path.join(os.tmpdir(), 'fightlab-board-'+now.toISOString().slice(0,10))
fs.mkdirSync(cache,{recursive:true})
const files = url=>path.join(cache,createHash('sha256').update(url).digest('hex')+'.json.gz')
const archives = new Map()
const jobs = []
for(const c of clubs){
 const base='https://site.api.espn.com/apis/site/v2/sports/'+c.sport+'/'+c.league+'/scoreboard'
 const urls=[]
 archives.set(c.id,urls)
 if(c.id==='cfl')continue
 const groups=['cbb','wcbb'].includes(c.id)?'&groups=50':c.id==='cfb'?'&groups=80':''
 const depth={cbb:2,wcbb:2,nfl:15,cfb:5,nba:10,nhl:10,mlb:10,ipl:12,bbl:13,wnba:10,collegebase:10,lacrosse:11}[c.id]||14
 const cricket={ipl:[['1510719',2026],['1449924',2025],['1410320',2024]],bbl:[['1490534',2026],['1490534',2025],['1443056',2025],['1443056',2024],['1386092',2024],['1386092',2023]]}
 for(const [series,year] of cricket[c.id]||[]){
  const prefix=base.replace('/'+c.league+'/','/'+series+'/')+'?dates='+year
  const days=c.id==='ipl'?['03','04','05','06']:['01','12']
  const fromCache=fs.existsSync(files(prefix))
  for(const url of fromCache?[prefix]:days.map(d=>prefix+d+'&limit=100')){
   urls.push(url)
   if(!fs.existsSync(files(url)))jobs.push([c.id,url])
  }
 }
 if(c.id==='cfb'){
  for(let week=1;week<=16;week++){
   const url=base+'?dates='+now.getUTCFullYear()+'&seasontype=2&week='+week+'&groups=80&limit=500'
   urls.push(url)
   if(!fs.existsSync(files(url)))jobs.push([c.id,url])
  }
 }
 if(groups==='&groups=50'){
  for(let day=0;day<20;day++){
   const date=new Date(now.getTime()-day*86400000).toISOString().slice(0,10).replaceAll('-','')
   const url=base+'?dates='+date+'&limit=300'+groups
   urls.push(url)
   if(!fs.existsSync(files(url)))jobs.push([c.id,url])
  }
 }
 for(let i=0;i<depth;i++){
  const month=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()-i,1)).toISOString().slice(0,7).replace('-','')
  if(c.id==='bbl'&&!['12','01','02'].includes(month.slice(4)))continue
  const limit=groups==='&groups=50'||c.id==='collegebase'?1000:500
  const url=base+'?dates='+month+'&limit='+limit+groups
  urls.push(url)
  if(!fs.existsSync(files(url)))jobs.push([c.id,url])
 }
}
async function job(){
 while(jobs.length){
  const [id,url]=jobs.shift()
  try{
   const response=await fetch(url,{signal:AbortSignal.timeout(35000)})
   if(!response.ok)throw Error('HTTP '+response.status)
   const data=await response.json()
   if(!Array.isArray(data.events))throw Error('no events')
   const checked=new Date(Math.min(Date.now(),Date.parse(response.headers.get('date'))||Date.now())-1000*Number(response.headers.get('age')||0)).toISOString()
   const events=data.events.map(e=>{
    const c=e?.competitions?.[0]
    if(!c)return null
    const row={id:e.id,name:e.name,date:e.date,status:e.status,competitions:[{id:c.id,date:c.date,status:c.status,neutralSite:c.neutralSite,competitors:c.competitors?.map(r=>({id:r.id,score:r.score,homeAway:r.homeAway,winner:r.winner,team:{id:r.team?.id,displayName:r.team?.displayName,name:r.team?.name,abbreviation:r.team?.abbreviation,color:r.team?.color,logo:r.team?.logo}}))}]}
    return row
   }).filter(Boolean)
   fs.writeFileSync(files(url),zlib.gzipSync(JSON.stringify({checked,events})))
   if(events.length)console.log(id,url.split('?')[1],events.length)
  }catch(err){console.log(id,url,'failed',err.message)}
 }
}
await Promise.all(Array.from({length:6},job))
if(process.argv.includes('--fetch-only'))process.exit()
const {teamArchive,teamBoard,teamCompact,teamSeed}=await import('../src/team-feeds.mjs')
const output={}
const previous=fs.existsSync('src/team-seed.json')?JSON.parse(fs.readFileSync('src/team-seed.json','utf8')):{}
const queue=clubs.slice()
async function build(){
 while(queue.length){
  const c=queue.shift()
  const lookup=new Map()
  for(const g of teamSeed(previous[c.id]).history)lookup.set(g.id,g)
  for(const url of archives.get(c.id)){
   if(!fs.existsSync(files(url)))continue
   const {events,checked}=JSON.parse(zlib.gunzipSync(fs.readFileSync(files(url))))
   for(const g of teamArchive(events,checked))lookup.set(g.id,g)
  }
  let live
  try{live=await teamBoard(c)}catch(err){console.log('Default missing',c.id,err.message)}
  if(!live&&previous[c.id]?.games?.length)live=teamSeed(previous[c.id])
  if(!live)live={source:'https://site.api.espn.com/apis/site/v2/sports/'+c.sport+'/'+c.league+'/scoreboard',games:[],history:[],checked:now.toISOString(),partial:true}
  for(const g of live.history)lookup.set(g.id,g)
  for(const g of live.games){
   for(const s of [g.a,g.b])if(s.rank===99)s.rank=null
  }
  const history=[...lookup.values()].sort((a,b)=>a.start.localeCompare(b.start))
  if(!live.games.length)live.games=history.slice(-12).reverse()
  output[c.id]=teamCompact({...live,history})
  const expanded=teamSeed(output[c.id])
  console.log('Verified',c.id,expanded.games.length,'games',expanded.history.length,'history',output[c.id].teams.length,'teams',live.games.filter(g=>g.odds).length,'DK')
 }
}
await Promise.all(Array.from({length:2},build))
const data=JSON.stringify(Object.fromEntries(clubs.map(c=>[c.id,output[c.id]])))
console.log('Raw',Buffer.byteLength(data),'Compressed',zlib.gzipSync(data,{level:9}).length)
if(clubs.some(c=>!output[c.id]?.history?.length))throw Error('Empty league history')
fs.writeFileSync('src/team-seed.json',data)
