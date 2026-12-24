// Supplement ESPN with public rosters from the schools' athletic departments.
import fs from 'node:fs'
import {gzipSync} from 'node:zlib'
const sources={
 lacrosse:{349:'goarmywestpoint',150:'goduke',183:'cuse',118:'hopkinssports',120:'umterps',130:'mgoblue',194:'ohiostatebuckeyes',153:'goheels',213:'gopsusports',164:'scarletknights',172:'cornellbigred',163:'goprincetontigers',108:'gocrimson',43:'yalebulldogs',225:'brownbears',159:'dartmouthsports',219:'pennathletics',2172:'denverpioneers',104:'goterriers',46:'guhoyas',2426:'navysports',2005:'goairforcefalcons',119:'towsontigers',2352:'loyolagreyhounds',2275:'gohofstra',254:'utahutes',257:'richmondspiders',222:'villanova',2272:'highpointpanthers',2142:'colgateathletics',2329:'lehighsports',261:'uvmathletics',2083:'bucknellbison',2217:'fairfieldstags',325:'csuvikings',399:'ualbanysports',2182:'drexeldragons',2378:'umbcretrievers',107:'goholycross',294:'judolphins',269:'gomarquette',322:'goleopards',2368:'goredfoxes',2603:'sjuhawks',2803:'bryantbulldogs',2619:'stonybrookathletics',2382:'mercerbears',91:'athletics.bellarmine.edu',48:'bluehens',2529:'sacredheartpioneers',2066:'binghamtonbearcats',2349:'goriverhawks',2599:'redstormsports'},
 collegebase:{93:'goduke',87:'umterps',89:'mgoblue',108:'ohiostatebuckeyes',96:'goheels',414:'gopsusports',148:'rolltide',59:'thesundevils',60:'arizonawildcats',55:'auburntigers',65:'calbears',146:'goccusports',75:'floridagators',72:'seminoles',78:'georgiadogs',83:'gocards',88:'msuspartans',150:'hailstate',95:'gopack',112:'soonersports',110:'okstate',273:'goducks',64:'gostanford',199:'utsports',123:'12thman',126:'texaslonghorns',147:'txst',201:'texastech',66:'uclabruins',132:'hokiesports',133:'gohuskies',136:'wvusports',94:'ecupirates',113:'osubeavers',134:'wsucougars',163:'fausports',76:'gousfbulls',84:'wkusports',129:'jmusports',138:'gseagles',57:'usajaguars'}}
const file='src/players-seed.json',seed=JSON.parse(fs.readFileSync(file))
const size=()=>gzipSync(JSON.stringify(seed)).length
const before=size()
const clean=v=>v.replace(/&#(?:x27|39);|&apos;|&#8217;/gi,"'").replace(/&amp;/g,'&').trim()
const queue=Object.entries(sources).flatMap(([id,teams])=>Object.entries(teams).map(([key,host])=>[id,key,host]))
async function read(){
 while(queue.length){
  const [id,key,host]=queue.shift()
  const section=seed[id],club=section.teams.find(t=>t.id===key)
  const sport=id==='lacrosse'?'mens-lacrosse':'baseball'
  const url='https://'+host+(host.includes('.')?'':'.com')+'/sports/'+sport+'/roster'
  try{
   const res=await fetch(url,{signal:AbortSignal.timeout(6300)})
   if(!res.ok)continue
   const html=await res.text()
   const title=html.match(/<title>(.*?)<\/title>/i)?.[1]||''
   const season=title.match(/\b20\d\d\b/)?.[0]||''
   if(!title.toLowerCase().includes('roster'))continue
   const roster=new Map()
   for(const m of html.matchAll(/href="(\/sports\/(?:mens-lacrosse|baseball)\/roster\/[^"/]+\/(\d+))"[^>]{0,320}aria-label="([^"]+?) jersey number ([0-9]+) full bio"/gi)){
    const [,path,pid,name,number]=m
    if(!path.startsWith('/sports/'+sport+'/')||name.length>60)continue
    roster.set(pid,{id:'school-'+key+'-'+pid,name:clean(name),teamId:key,team:club.name,number,position:(season?season+' ':'')+'School roster',link:new URL(path,res.url).href})
   }
   if(roster.size<10)continue
   section.players=section.players.filter(p=>p.teamId!==key).concat([...roster.values()])
   section.rosterChecked=new Date().toISOString()
   console.log(id,key,club.name,roster.size,season)
  }catch{}
 }
}
if(!process.argv.includes('--cfl-only'))await Promise.all(Array.from({length:12},read))
// Canadian clubs embed these same public league-maintained rosters.
await Promise.all(seed.cfl.teams.map(async club=>{
 const url='https://stats.cfl.ca/modules/club-roster?team_id='+club.id+'&view=all&locale=en-CA&show_title=0'
 try{
  const res=await fetch(url,{signal:AbortSignal.timeout(9500)})
  if(!res.ok)return
  const roster=new Map()
  for(const part of (await res.text()).split('<span class="col-no"').slice(1)){
   const pid=part.match(/href="\/stats\/player\/(\d+)"/)?.[1]
   const name=part.match(/aria-label="View ([^"]+)"/)?.[1]
   if(!pid||!name)continue
   const label=k=>clean(part.match(new RegExp('class="col-'+k+'"[^>]*>([^<]+)'))?.[1]||'')
   const [last,first]=clean(name).split(', ')
   const p={id:'cfl-'+pid,name:first?first+' '+last:name,teamId:club.id,team:club.name,number:part.match(/^[^>]*>(\d+)/)?.[1],position:label('pos'),height:label('ht'),weight:label('wt'),link:'https://stats.cfl.ca/stats/player/'+pid}
   if(part.includes(pid+'-headshot-64.webp'))p.photo='https://content.cfl.ca/headshots/'+pid+'-headshot-64.webp'
   roster.set(pid,p)
  }
  if(roster.size<10)return
  seed.cfl.players=seed.cfl.players.filter(p=>p.teamId!==club.id).concat([...roster.values()])
  seed.cfl.rosterChecked=new Date().toISOString()
  console.log('cfl',club.name,roster.size)
 }catch{}
}))
seed.cfl.players.sort((a,b)=>a.name.localeCompare(b.name))
for(const id of Object.keys(sources))seed[id].players.sort((a,b)=>a.name.localeCompare(b.name))
console.log('Added gzip bytes',size()-before)
if(size()-before>295000)throw Error('Over budget')
fs.writeFileSync(file,JSON.stringify(seed))
