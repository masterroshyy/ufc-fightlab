import fs from 'node:fs'
import {brand,logo,icon} from '../src/brand.mjs'
import {irlFightModel} from '../worker/irl-fight-model.js'
import z from 'node:zlib'
// Translate client copy only. Keep the external engine snapshots, data files,
// server bindings, access headers and existing profile storage keys untouched.
function read(f){
 const source=fs.readFileSync(f,'utf8')
 if(brand==='BetLab'||f==='src/engine-feed.js')return source
 if(f==='worker/lock.html'||(f.startsWith('src/')&&/\.(?:html|js)$/.test(f))){
  return source.replace(/\bBetLab\b/g,brand).replace(/\bBETLAB\b/g,brand.toUpperCase())
 }
 return source
}
const branded=file=>read(file).replace('/* brand */',()=>read('src/brand.css'))
const models=['avatar-glove','avatar-skull','avatar-impact','avatar-helmet','avatar-ball','avatar-ricochet','avatar-relay'].map(k=>read('src/'+k+'.js')).join('\n;\n')
const motion=read('src/avatar-motion.js').replace('/* MODELS */',()=>models)
// Fork (BetLab): identify the deployed release before and after sign-in.
const release=JSON.parse(read('package.json')).version
if(!/^\d+\.\d+\.\d+$/.test(release))throw Error('Invalid release number')
const portraits=html=>html.replace('<!-- release -->',release)
 .replace('</head>','<meta name="application-version" content="'+release+'"></head>')
 .replace('</head>',()=>'<style>'+read('src/avatar-motion.css')+'</style></head>')
 .replace('</body>',()=>'<script>'+motion+'</script></body>')
let out=''
for(let [fname,keys] of [['team-feeds.mjs','teamBoard,teamGame,teamSeed'],['players-feed.mjs','sportDirectory,sportTeam,sportPlayer,sportNews,sportSearch'],['solo-feed.mjs','soloBoard,soloPlayer'],['prop-feeds.mjs','propFeed'],['news.mjs','fetchNews'],['markets.mjs','fetchMarkets'],['books.mjs','fetchBooks'],['dk-props.mjs','fetchDKProps'],['results.mjs','recentResults'],['roster.mjs','fetchRoster,fetchSources'],['moves.mjs','updateMoves'],['watch.mjs','getRoster'],['watchMerge.mjs','mergeRoster'],['sherdog.mjs','sherdogHistory'],['matrix.js','updateMatrix,matrixHistory'],['update.mjs','updateHistory']]){
 const moduleText=read('src/'+fname).replace("import {gameHighlights} from './live-events.mjs'",()=>read('src/live-events.mjs'))
 out+='const {'+keys+'}=(()=>{\n'+moduleText.replace(/^export /gm,'')+'\nreturn {'+keys+'}})();\n'
}
out+=read('src/money-math.js')+';\n'+read('src/book-history.js')+';\n'+read('src/scanner.js')+';\n'
const leagues=read('src/leagues.json')
out+='const sportLeagues='+leagues+';\n'
let files={}
if(fs.existsSync('src/irl-seed.json')){
 for(const [id,rows] of Object.entries(JSON.parse(read('src/irl-seed.json'))))
  files['irl-seed/'+id]=z.gzipSync(JSON.stringify(rows),{level:9}).toString('base64')
}
// Fork (BetLab): reuse the directory's canonical logo URLs. A team's
// display abbreviation isn't necessarily the filename used by the CDN.
const teamMarks={},soloNames={}
function mergeTeamMarks(league,teams){
 const board=new Map(teamMarks[league].map(row=>[String(row[0]),row]))
 for(const team of teams){
  const key=String(team.id)
  const existing=board.get(key)
  const sameName=existing?.[1]===team.name
  const logo=team.logo||(sameName&&existing[3])
  const color=team.color||(sameName&&existing[4])
  board.set(key,[key,team.name,team.abbr,logo||'',color||''])
 }
 return [...board.values()].filter(([,,abbr,logo])=>abbr&&(logo||league==='cfl'))
}
// Save space for offline headshots. Only compact fields that can be
// reconstructed exactly from this player's own ID and league directory.
function compactDirectory(value){
 const teams=new Map((value.teams||[]).map(t=>[t.id,t.name]))
 const compact=player=>{
  const photo=/^https:\/\/a\.espncdn\.com\/i\/headshots\/([a-z-]+)\/players\/full\/(\d+)\.png$/.exec(player.photo)
  if(photo&&photo[2]===String(player.id))player.photo=[photo[1]]
  if(player.team&&teams.get(player.teamId)===player.team)player.team=true
 }
 for(const player of value.players||[])compact(player)
 for(const event of value.events||[])event.field?.forEach(compact)
}
for(const name of ['team','players','solo']){
 const groups=JSON.parse(read('src/'+name+'-seed.json'))
 for(const [id,value] of Object.entries(groups)){
  if(name==='solo')soloNames[id]=value.players.map(x=>id==='boxing'&&x.photo?[x.id,x.name,x.photo]:[x.id,x.name])
  if(name==='players'||name==='solo')compactDirectory(value)
  files[name+'-seed/'+id]=z.gzipSync(JSON.stringify(value),{level:9}).toString('base64')
  // Fork (BetLab): include tournament opponents and teams absent from
  // this week's board. Keep each sport's ID namespace separate.
  if(name==='team')teamMarks[id]=value.teams
  if(name==='players'&&teamMarks[id])teamMarks[id]=mergeTeamMarks(id,value.teams)
 }
}
for(let p of fs.readdirSync('assets',{recursive:true}))if(fs.statSync('assets/'+p).isFile()){
 const asset=fs.readFileSync('assets/'+p)
 // Compress raw fonts before base64 encoding to leave room for photos.
 files['/'+p]=(p.endsWith('.ttf')?z.gzipSync(asset,{level:9}):asset).toString('base64')
}
// Fork (BetLab): group repeated fields for gzip. The worker rebuilds the
// original objects before handing anything to the model or the API.
function packArchive(name,value){
 if(name==='rounds'){
  const fights=Object.values(value)
  if(fights.some(rows=>rows.some(r=>r.length!==2||r.some(side=>side.length!==22))))throw Error('Unexpected round shape')
  const sides=fights.flat(2)
  return [Object.keys(value),fights.map(r=>r.length),Array.from({length:22},(_,j)=>sides.map(side=>side[j]))]
 }
 for(const [group,rows] of Object.entries(value)){
  const keys=Object.keys(rows[0]).filter(k=>rows.every(r=>Object.hasOwn(r,k)))
  const columns=keys.map(k=>rows.map(r=>r[k]))
  const more=[]
  rows.forEach((row,i)=>{
   for(const k of Object.keys(row))if(!keys.includes(k))more.push([i,k,row[k]])
  })
  value[group]=[keys,columns,more]
 }
 return value
}
for(const name of ['history','rounds']){
 const packed=packArchive(name,JSON.parse(read('src/'+name+'.json')))
 files[name]=z.gzipSync(JSON.stringify(packed),{level:9}).toString('base64')
}
for(let name of ['news','pro','matrix','rosterSources','watch','roster','moves','sherdog']) files[name]=z.gzipSync(read('src/'+name+'.json'),{level:9}).toString('base64')
out+='const lookup='+JSON.stringify(Object.fromEntries(['extra','uids','direct'].map(k=>[k,JSON.parse(read('src/'+k+'.json'))])))+',sdUrls='+JSON.stringify(JSON.parse(read('src/extras.json')).sdLinks)+';\n'
files['/access/fightlab.svg']=Buffer.from(icon).toString('base64')
out+='const files='+JSON.stringify(files)+',seed='+read('src/seed.json')+';\n'
const scales=JSON.parse(read('src/weighins.json'))
const urls=[...new Set(Object.values(scales).map(r=>r[2]))]
for(const w of Object.values(scales))w[2]=urls.indexOf(w[2])
const compact='(()=>{const list='+JSON.stringify(urls)+',rows='+JSON.stringify(scales)+';for(const w of Object.values(rows))w[2]=list[w[2]];return rows})()'
const extras=JSON.parse(read('src/extras.json'))
extras.mmaHeadshots=JSON.parse(read('src/ufc-photos.json'))
extras.archivePhotos=JSON.parse(read('src/legends.json'))
extras.premierPhotos=JSON.parse(read('src/premier-photos.json'))
extras.clubPhotos=JSON.parse(read('src/club-photos.json'))
extras.localPortraits=Object.keys(files).flatMap(path=>path.match(/^\/portraits\/(\d+)\.webp$/)?.slice(1)||[])
extras.teamMarks=teamMarks
extras.soloNames=soloNames
extras.competitionPhotos=JSON.parse(read('src/competition-photos.json'))
const content={'/feed.json':read('src/feed.json'),'/':portraits(read('src/index.html')).replace('<!-- logo -->',()=>logo(true)).replace('<!-- arrival -->',()=>branded('src/arrival.html')),'/main.css':read('src/main.css')+'\n'+read('src/paths.css')+'\n'+['weight','reserves','replay','news','movement','daily','ideas','arena','editorial','markets-ui','fighter-ui','optimizer','outcome-grid','dk-cards','slips','conformal'].map(n=>read('src/'+n+'.css')).join('\n'),'/app.js':'"use strict";\nconst priceSnapshots='+read('src/price-snapshots.json')+',lineArchive='+read('src/line-archive.json')+',roundFit='+read('src/round-fit.json')+',replayData='+read('src/replay.json')+',scaleLedger='+compact+',weights='+read('src/weights.json')+';\n'+ 'const extras='+JSON.stringify(extras)+';const parseTapology=(()=>{'+read('src/import.mjs').replace(/^export /gm,'')+';return parseTapology})();\n'+['model','weight','endurance','trends','view-position','app','directory','analysis','weight-ui','theory','reserves','replay','round-data','paths','profiles','proview','recaps','recent-form','bets','ideas','profit','settlements','value-screen','money-math','book-history','outcome-grid','tickets','optimizer','conformal','dk-model','slips','dk-cards','daily','movement','news-ui','audit','visuals','feedback','top-plays','ufc-shortlist','engine-feed','engine','boot'].map(n=>read('src/'+n+'.js')).join('\n;\n')}
content['/main.css']+='\n'+['sports','live-recap','venue-art','studio','chart-finish','weather','help','irl','irl-archive','feedback','top-plays','bank','octagon','engines','pulse','engine'].map(k=>read('src/'+k+'.css')).join('\n')
const added=['headshots','intelligence','evidence','ringside','analyst','club','viewing','command','focus','observatory','briefing','challenge','report-card']
content['/main.css']+='\n'+added.filter(k=>k!=='club'&&k!=='viewing').map(k=>read('src/'+k+'.css')).join('\n')
const command=';\nconst illustrations='+read('src/illustrations.json')+';\n'+read('src/scanner.js').split('const AlertScan=')[0]+';\nconst intelligenceDB='+read('src/intelligence-data.json')+';\n'+added.map(k=>read('src/'+k+'.js')).join('\n;\n')+';\n'
const irlShared=['validation','irl-learn','irl-mma','irl-sports'].map(k=>read('src/'+k+'.js')).join(';\n')+';\n'
content['/app.js']=content['/app.js'].replace('let sessionTimer',()=>(
 'const sportLeagues='+leagues+';\n'+read('src/venue-art.js')+'\n;'+read('src/studio.js')+'\n;'+read('src/weather-venues.js')+';\n'+read('src/weather-model.js')+';\n'+read('src/engines.js')+';\n'+read('src/sport-model.js')+'\n;'+irlShared+read('src/irl-view.js')+';\n'+read('src/irl.js')+';\n'+read('src/sports.js').replace('/* LIVE RECAP */',()=>read('src/live-players.js')+'\n'+read('src/live-recap.js')+'\n'+read('src/inplay.js')+'\n;'+read('src/live-insight.js')).replace('/* WEATHER */',()=>read('src/weather-ui.js')).replace('/* DETAILS */',()=>read('src/sport-detail.js')).replace('/* WAGER */',()=>read('src/sport-wager.js'))+';\n'+['core','betting','mma','sports','weather','ui'].map(n=>read('src/help-'+n+'.js')).join('\n;\n')+';\n'+['bank','octagon','pulse'].map(k=>read('src/'+k+'.js')).join('\n;\n')+command+';\nlet sessionTimer'
))
fs.mkdirSync('dist/server',{recursive:true})
const dashboard=irlShared+irlFightModel(read,compact)+';\n'+read('src/engines.js')+';\n'+read('src/sport-model.js')+';\n'+read('src/weather-model.js')+';\n'+read('worker/irl-store.js')+';\n'+read('src/weather-venues.js')+';\n'+read('worker/weather.js')+';\n'+read('worker/sports.js')+';\n'+read('worker/feedback.js')+';\n'+read('worker/splits.js')+';\n'+read('worker/group-slips.js')+';\n'+read('worker/journal.js')+';\n'+read('worker/pulse.js')+';\n'+read('worker/octagon.js')+';\n'+read('worker/evidence.js')+';\n'+read('worker/arena.js')+';\n'+read('worker/school-portraits.js')+';\n'+read('worker/portrait-art.js')+';\n'+read('worker/archive-portrait.js')+';\n'+read('worker/athlete-photo.js')+';\n'+read('worker/index.js')
if(!dashboard.includes('export default {async fetch'))throw Error('Unexpected dashboard entry')
fs.writeFileSync('dist/server/index.js',out+'const web='+JSON.stringify(content)+';\n'+
 dashboard.replace('export default {async fetch','const dashboard={async fetch')+
 '\n;const lockPage='+JSON.stringify(portraits(branded('worker/lock.html').replace('<!-- logo -->',()=>logo())))+';\n'+read('worker/gate.js'))
console.log('worker bytes:',fs.statSync('dist/server/index.js').size)
