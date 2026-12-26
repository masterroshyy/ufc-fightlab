import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import worker from './test-client.mjs'
const read=filename=>readFileSync(new URL('../src/'+filename,import.meta.url),'utf8')
const db=name=>JSON.parse(read(name+'.json'))
const get=path=>worker.fetch(new Request('https://test'+path),{},{})
const illustrations=db('illustrations')
const history=db('history').fighters, boxing=db('solo-seed').boxing.players
let paidCalls=0
const document={documentElement:{dataset:{}}}
const portraits=Function('document','illustrations','sportLeagues','norm','esc','fetch',read('headshots.js')+';return Headshots')(
 document,illustrations,db('leagues'),s=>String(s).toLowerCase(),String,()=>{paidCalls++})
const seen=new Set()
for(const [key,name] of Object.entries(illustrations)){
 const [league,...rest]=key.split('-'),id=rest.join('-')
 const athlete=(league==='ufc'?history:boxing).find(f=>String(f.id)===id)
 assert.equal(athlete?.name,name,key)
 const path='/illustrations/'+key+'.webp'
 assert.equal(portraits.candidates(league,athlete).at(-1),path)
 assert.ok(!portraits.candidates(league,{...athlete,name:'Someone else'}).includes(path))
 const result=await get(path)
 assert.equal(result.status,200)
 assert.equal(result.headers.get('content-type'),'image/webp')
 const buf=Buffer.from(await result.arrayBuffer())
 assert.equal(buf.toString('ascii',0,4),'RIFF')
 assert.equal(buf.toString('ascii',8,12),'WEBP')
 assert.equal(buf.readUInt32LE(4)+8,buf.length)
 seen.add(buf.toString('base64'))
}
assert.equal(seen.size,27)
for(const [league,photo] of [['bbl','cricket/players/default-player-logo-500.png'],['nba','mlb/players/full/100.png']]){
 const src='https://a.espncdn.com/i/headshots/'+photo
 assert.ok(!portraits.candidates(league,{id:'100',photo:src}).includes(src))
}
const players=db('players-seed')
for(const league of ['ipl','bbl']){
 const generic=players[league].players.filter(x=>x.photo?.includes('default-player-logo'))
 assert.ok(generic.length)
 for(const x of generic){
  const urls=portraits.candidates(league,{...x,alternatePhoto:x.photo})
  assert.ok(!urls.includes(x.photo))
  assert.ok(urls[0].endsWith('/'+x.id+'.png'))
 }
}
const person={id:'6506c1d34da9c013',name:'Georges St-Pierre',espn:'2335659'}
const q=portraits.candidates('ufc',person)
assert.deepEqual(q,['/portraits/2335659.webp','/illustrations/ufc-6506c1d34da9c013.webp'])
const classes=new Set(),holder={classList:{add:s=>classes.add(s)},removeAttribute(){}}
const image={src:q.shift(),getAttribute(){return this.src},classList:{add:s=>classes.add(s)},
 previousElementSibling:{style:{}},parentElement:holder,naturalWidth:0,naturalHeight:0,
 dataset:{rest:JSON.stringify(q),person:person.name,art:'ufc/'+person.id},isConnected:true,remove(){this.removed=true}}
await portraits.ready(image)
assert.equal(image.src,'/illustrations/ufc-6506c1d34da9c013.webp')
image.naturalWidth=300
image.naturalHeight=400
portraits.ready(image)
assert.equal(image.previousElementSibling.hidden,true)
assert.ok(classes.has('fl-illustration'))
assert.match(image.alt,/Georges St-Pierre · AI-generated likeness/)
await portraits.fail(image)
assert.ok(image.removed)
assert.equal(paidCalls,0)
assert.doesNotMatch(await (await get('/')).text(),/data-portrait-art="on"/)
assert.ok(!portraits.candidates('nba',{id:'1',photo:'https://a.espncdn.com/i/headshots/nba/players/full/2.png'}).some(s=>s.includes('/2.png')))
console.log('27 unique WebP assets served by the compiled worker, athlete IDs, GSP fallback, AI disclosure, disabled billing and mismatched identity checks passed.')
