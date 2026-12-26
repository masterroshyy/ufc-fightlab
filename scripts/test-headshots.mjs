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
assert.equal(paintings.size,1685)
for(const [name,entry] of Object.entries(read('legend-photos'))){
 const expected='/portraits/'+entry.photo.split('/').pop().replace('.png','.webp')
 const profile=resolve(name)
 assert.equal(h.candidates('ufc',profile)[0],expected,name)
 const r=await get(expected)
 assert.equal(r.status,200,expected)
 assert.equal(r.headers.get('content-type'),'image/webp')
 const bytes=Buffer.from(await r.arrayBuffer())
 assert.ok(bytes.length>1500)
 assert.equal(bytes.toString('ascii',8,12),'WEBP')
 assert.deepEqual(bytes,readFileSync(new URL('../assets'+expected,import.meta.url)))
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
for(const [key,name] of Object.entries(illustrations)){
 const [league,id]=key.split('-')
 const row=(league==='ufc'?history.fighters:solo.boxing.players).find(x=>x.id===id)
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
console.log({rows,provided,leagues:sportLeagues.length,matchedUFC:paintings.size,newRealPhotos:Object.keys(read('legend-photos')).length,generated:Object.keys(illustrations).length})
