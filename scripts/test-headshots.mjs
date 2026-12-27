// Check the shipped dashboard, including actual local image delivery, with
// an ephemeral login. No credentials, live feeds or paid image calls needed.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import app,{config,mockBucket} from './test-client.mjs'
import direct from '../dist/server/index.js'
globalThis.fetch=async()=>{throw Error('External network disabled')}
const read=k=>JSON.parse(readFileSync(new URL('../src/'+k+'.json',import.meta.url)))
const get=(path,opts)=>app.fetch(new Request('https://test'+path,opts),{}, {})
const env={...config(),BUCKET:mockBucket()}
const script=await (await get('/app.js')).text()
const document={documentElement:{dataset:{}},getElementById:()=>({}),querySelector:()=>({})}
const window={innerWidth:900,addEventListener(){}}
const storage={getItem(){return null}}
const access=Function('document','window','localStorage','location','innerWidth',script.slice(0,script.indexOf('let sessionTimer'))+`
 return {Headshots,photo,extras,filterRoster,resolve,sportLeagues,illustrations,
 init(h){historyDB=h;board={cards:[]};matrix=[];directory={fighters:[]};mapData()}}`)(document,window,storage,{hash:''},900)
const {Headshots:h,photo,extras,filterRoster,resolve,sportLeagues,illustrations}=access
const history=read('history')
access.init(history)
const gsp=resolve('GSP')
assert.equal(gsp.name,'Georges St-Pierre')
assert.equal(gsp.id,'6506c1d34da9c013')
assert.equal(filterRoster('gsp').filter(x=>x.id===gsp.id).length,1)
assert.equal(gsp.espn,undefined,'Artwork must not change betting identities')
assert.match(photo(gsp),/src="\/portraits\/2335659.webp"/)
assert.ok(photo(gsp).includes('/illustrations/ufc-6506c1d34da9c013.webp'))
const ids=new Set(history.fighters.map(x=>x.id))
const paintings=new Set()
for(const [uid,[id]] of Object.entries({...extras.portraits,...extras.archivePhotos})){
 assert.ok(ids.has(uid),uid)
 assert.ok(!paintings.has(id),'Duplicate ESPN image '+id)
 paintings.add(id)
}
assert.equal(paintings.size,2159)
// Validate every bundled portrait through the authenticated worker, plus
// both fallback paths when the host cannot resolve a dynamic image.
const embedded=new Set(extras.localPortraits)
for(const id of embedded){
 const path='/portraits/'+id+'.webp'
 const r=await get(path)
 assert.equal(r.status,200,path)
 assert.equal(r.headers.get('content-type'),'image/webp')
 const bytes=Buffer.from(await r.arrayBuffer())
 assert.ok(bytes.length>1500)
 assert.equal(bytes.toString('ascii',8,12),'WEBP')
 assert.deepEqual(bytes,readFileSync(new URL('../assets'+path,import.meta.url)))
}
const alternate=new Set()
for(const [uid,url] of Object.entries(extras.mmaHeadshots)){
 assert(ids.has(uid)&&!alternate.has(url),uid)
 assert.match(url,/^https:\/\/www\.(?:ufc\.com\/images\/|sherdog\.com\/image_crop\/460\/(?:334|690)\/_images\/fighter\/|aca-mma\.com\/Upload\/Pictures\/Fighters\/)/)
 assert.doesNotMatch(url,/comingsoon|silhouette|placeholder/i)
 const z=history.fighters.find(x=>x.id===uid)
 assert(h.candidates('ufc',z).includes(url),z.name)
 alternate.add(url)
}
assert.equal(alternate.size,577)
// Count distinct fighters with recorded bouts separately from signed
// fighters and the wider profile directory.
const fought=new Set(history.fights.flatMap(f=>[history.fighters[f.a].id,history.fighters[f.b].id]))
const withSource=[...fought].filter(id=>extras.mmaHeadshots[id]||extras.portraits[id]||extras.archivePhotos[id])
assert.equal(fought.size,2794)
assert.equal(withSource.length,2639)
const roster=(await (await get('/api/roster')).json()).fighters
assert(roster.length>=793)
for(const row of roster){
 const player={...row,id:row.uid,current:row}
 const sources=h.candidates('ufc',player)
 const id=extras.archivePhotos[row.uid]?.[0]||extras.portraits[row.uid]?.[0]||row.espn
 const path='/portraits/'+id+'.webp'
 const full='https://a.espncdn.com/i/headshots/mma/players/full/'+id+'.png'
 assert(!sources.some(src=>src.includes('.s160.')),row.name)
 if(row.rank===0)assert(embedded.has(id),row.name)
 if(embedded.has(id))assert.equal(sources[0],path,row.name)
 else if(extras.mmaHeadshots[row.uid])assert.equal(sources[0],extras.mmaHeadshots[row.uid],row.name)
 else assert.deepEqual(sources.slice(0,2),[full,path],row.name)
 if(id)assert(sources.includes(full)&&sources.includes(path),row.name)
}
const islam=resolve('Islam Makhachev')
assert.match(photo(islam,'portrait'),/src="\/portraits\/3332412.webp"/)
assert.match(photo(islam),/src="\/portraits\/3332412.webp"/)
// The two Anthony Romeros have different UFC IDs and different photos.
const romeros=history.fighters.filter(x=>x.name==='Anthony Romero')
assert.equal(romeros.length,2)
const genius=h.candidates('ufc',romeros.find(x=>x.nick==='The Genius'))
const bully=h.candidates('ufc',romeros.find(x=>x.nick==='The Bully'))
assert.match(genius[0],/4684470/)
assert.match(bully[0],/ROMERO_ANTHONY_10-03/)
assert(!bully.some(src=>genius.includes(src)))
for(const [name,entry] of Object.entries(read('legend-photos'))){
 const expected='/portraits/'+entry.photo.split('/').pop().replace('.png','.webp')
 const profile=resolve(name)
 assert.equal(h.candidates('ufc',profile)[0],expected,name)
 assert(embedded.has(expected.split('/').pop().split('.')[0]))
}
const teams=read('players-seed'),solo=read('solo-seed')
let rows=0,provided=0
for(const c of sportLeagues){
 const players=(solo[c.id]||teams[c.id]).players
 for(const x of players){
  const q=h.candidates(c.id,x)
  assert(q.length,c.id+' '+x.id)
  if(x.photo&&!/default-player-logo/.test(x.photo)){
   if(q.includes(x.photo))provided++
  }
  assert(!q.some(url=>url.includes('default-player-logo')||url.includes('/teamlogos/')))
  if(c.id==='boxing')assert(!q.some(url=>url.includes('players/full/'+x.id)))
  rows++
 }
}
assert.equal(rows,36628)
assert.equal(provided,27390,'Retain every non-placeholder source in the seed')
// Alternate league photos must match both the ESPN identity and its name.
const premierPlayers=new Map(teams.epl.players.map(x=>[x.id,x]))
const photoCodes=new Set()
for(const [id,[name,code]] of Object.entries(extras.premierPhotos)){
 const player=premierPlayers.get(id)
 assert.equal(player?.name,name)
 assert(Number.isSafeInteger(code)&&code>0&&!photoCodes.has(code))
 photoCodes.add(code)
 const url='https://resources.premierleague.com/premierleague25/photos/players/110x140/'+code+'.png'
 assert.equal(h.candidates('epl',player)[0],url)
 assert(h.candidates('ucl',player).includes(url))
 assert(!h.candidates('epl',{id,name:'Other athlete'}).includes(url))
 assert(!h.candidates('nba',player).includes(url))
}
assert.equal(photoCodes.size,502)
const clubImageURLs=new Set()
for(const league of ['mls','bundesliga']){
 const players=new Map(teams[league].players.map(x=>[x.id,x]))
 for(const [id,[name,teamId]] of Object.entries(extras.clubPhotos[league])){
  const player=players.get(id)
  assert.equal(player?.name,name)
  assert.equal(player.teamId,teamId)
  const url=h.candidates(league,player)[0]
  assert.equal(new URL(url).hostname,league==='mls'?'images.mlssoccer.com':'assets.bundesliga.com')
  assert(!clubImageURLs.has(url))
  clubImageURLs.add(url)
  assert(!h.candidates(league,{...player,teamId:'unrelated'}).includes(url))
  assert(!h.candidates(league,{...player,name:'Unrelated'}).includes(url))
  assert.equal(h.candidates('ucl',player).includes(url),league==='bundesliga')
 }
}
assert(clubImageURLs.size>900)
const uefaImages=new Set()
let covered=0
for(const league of ['ucl','laliga','seriea','ligue1','epl','bundesliga']){
 for(const player of teams[league].players){
  const match=extras.clubPhotos.ucl[player.id]
  if(!match)continue
  const [name,teamId,code]=match
  assert.equal(player.teamId,teamId)
  assert.equal(player.name,name)
  assert.match(code,/^\d+$/)
  const url='https://img.uefa.com/imgml/TP/players/1/2027/324x324/'+code+'.jpg'
  assert.equal(h.candidates(league,player)[0],url)
  assert(!h.candidates(league,{...player,teamId:'other'}).includes(url))
  assert(!h.candidates(league,{...player,name:'Wrong player'}).includes(url))
  assert(!h.candidates('nba',player).includes(url))
  if(league==='ucl')uefaImages.add(url)
  covered++
 }
}
assert.equal(uefaImages.size,Object.keys(extras.clubPhotos.ucl).length)
assert.equal(uefaImages.size,592)
assert.equal(covered,887)
// Additional club coverage is keyed by the roster's ESPN identity. The
// same person can appear in both domestic and Champions League squads.
const clubs=new Set()
const added={}
const iplHosts=['royalchallengers.com','delhicapitals.in','lucknowsupergiants.in','gujarattitansipl.com','punjabkingsipl.in','rajasthanroyals.com','kkr.in']
for(const {id,kind} of sportLeagues.filter(c=>c.kind==='soccer'||c.kind==='cricket')){
 const index=extras.clubPhotos[kind==='soccer'?'fotmob':id]
 added[id]=0
 for(const player of teams[id].players){
  const match=index[player.id]
  if(!match)continue
  const [name,team,src]=match
  assert.equal(player.name,name)
  assert.equal(player.teamId,team)
  const url=kind==='soccer'?'https://images.fotmob.com/image_resources/playerimages/'+src+'.png':src
  assert.equal(new URL(url).protocol,'https:')
  if(kind==='soccer')assert(Number.isSafeInteger(src)&&src>0)
  else if(id==='ipl')assert(iplHosts.some(host=>new URL(url).hostname==='www.'+host))
  else assert.equal(new URL(url).hostname,'resources.'+player.team.toLowerCase().replaceAll(' ','-')+'.pulselive.com')
  assert.equal(h.candidates(id,player)[0],url)
  assert(!h.candidates(id,{...player,teamId:'unrelated'}).includes(url))
  assert(!h.candidates(id,{...player,name:'Other player'}).includes(url))
  assert(!h.candidates('nba',player).includes(url))
  clubs.add(url)
  added[id]++
 }
 assert(added[id]>0,id)
}
assert.equal(clubs.size,1726)
assert.equal(added.ipl,36)
assert.equal(added.bbl,31)
console.log('Additional club photo coverage',added)
for(const [key,name] of Object.entries(illustrations)){
 const [league,id]=key.split('-')
 const row=(league==='ufc'?history.fighters:(solo[league]||teams[league]).players).find(x=>x.id===id)
 assert.equal(row.name,name)
 const path='/illustrations/'+key+'.webp'
 assert(h.candidates(league,row).includes(path))
 assert(!h.candidates(league,{...row,name:'Wrong Name'}).includes(path))
 const r=await get(path)
 assert.equal(r.status,200)
 assert.equal(r.headers.get('content-type'),'image/webp')
 assert.equal(Buffer.from(await r.arrayBuffer()).toString('ascii',8,12),'WEBP')
}
const wrongURLs=['https://a.espncdn.com/i/teamlogos/nba/23.png','https://a.espncdn.com/i/headshots/nba/players/full/999.png','https://a.espncdn.com/i/headshots/nfl/players/full/23.png','https://a.espncdn.com.invalid.example/photo/23.png','https://bad.invalid/x.png','javascript:alert(1)']
for(const url of wrongURLs)assert(!h.candidates('nba',{id:'23',name:'Example',photo:url}).includes(url))
assert.equal(h.tag('ufc',{name:'No ID'}),'')
const example={id:'23',name:'Example'}
const path='https://a.espncdn.com/photo/2026/photo-23.png'
const classes=new Set(),classList={add:c=>classes.add(c)}
const holder={classList,removeAttribute(){}},initials={hidden:false,style:{}}
const img={naturalWidth:460,naturalHeight:334,getAttribute(){return this.src},src:path,
 dataset:{athlete:'nba/23',person:'Example',rest:'[]'},classList,parentElement:holder,previousElementSibling:initials,remove(){this.removed=true}}
h.ready(img)
assert.equal(h.candidates('nba',example)[0],path)
assert(!h.candidates('nfl',example).includes(path))
assert(!h.candidates('nba',{...example,name:'Other'}).includes(path))
assert(classes.has('ds-ready')&&initials.hidden&&!classes.has('fl-illustration'))
img.dataset.rest='["/illustrations/boxing-182245397660.webp"]'
await h.fail(img)
h.ready(img)
assert(classes.has('fl-illustration')&&img.alt.includes('AI-generated'))
await h.fail(img)
assert(img.removed&&!initials.hidden)
for(const path of ['/portraits/2335659.webp','/illustrations/boxing-182245397660.webp','/athlete-photo/ufc/'+gsp.id,'/api/portrait-art/ufc/'+gsp.id]){
 const r=await direct.fetch(new Request('https://test'+path),env,{})
 assert.equal(r.status,401,'Unauthenticated '+path)
}
assert.equal((await get('/athlete-photo/ufc/invalid')).status,404)
assert.equal((await get('/api/portrait-art/ufc/'+gsp.id,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})).status,404)
assert(!((await (await get('/')).text()).includes('data-portrait-art="on"')))
console.log({rows,provided,officialUEFA:uefaImages.size,additionalRows:covered,roster:roster.length,archiveWithSource:withSource.length,archiveTotal:fought.size,leagues:sportLeagues.length,matchedUFC:paintings.size,newRealPhotos:Object.keys(read('legend-photos')).length,generated:Object.keys(illustrations).length})
