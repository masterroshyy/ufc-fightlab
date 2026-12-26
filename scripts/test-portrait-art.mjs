// No real API calls, user identities or platform credentials. Tests inject a
// closed mock fetch and an in-memory R2 bucket supporting conditional writes.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8')
const init=Function('fetch','sportLeagues','Date',read('worker/portrait-art.js')+';return PortraitArt')
const leagues=JSON.parse(read('src/leagues.json'))
const transparent='UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA=='
const image=()=>Response.json({data:[{b64_json:transparent}]})
const sample=(id='58',name='Example Athlete')=>({id,name,secret:'ignored',prompt:'do not send this',url:'https://untrusted.invalid'})
const baseDay=Date.UTC(2026,11,30,23,58)
function setup(request=image,limit='3'){
 const rows=new Map()
 let serial=0,calls=0,clock=baseDay
 class Day extends Date{static now(){return clock}}
 const bucket={
  async get(k){return rows.get(k)||null},
  async put(k,value,opts){
   const {onlyIf,customMetadata,httpMetadata}=opts
   const prior=rows.get(k)
   if(onlyIf.etagMatches?prior?.etag!==onlyIf.etagMatches:onlyIf.etagDoesNotMatch!=='*'||prior)return null
   const bytes=Buffer.from(value)
   const row={etag:'etag-'+(++serial),size:bytes.length,customMetadata,httpMetadata,
    arrayBuffer:async()=>new Uint8Array(bytes).buffer,json:async()=>JSON.parse(bytes.toString())}
   rows.set(k,row)
   return row
  }
 }
 const env={BUCKET:bucket,FIGHTLAB_PORTRAIT_KEY:'testing-only',FIGHTLAB_PORTRAIT_MODEL:'gpt-image-1-mini',FIGHTLAB_PORTRAIT_DAILY_LIMIT:limit}
 const fetch=async(url,opts)=>{
  calls++
  assert.equal(url,'https://api.openai.com/v1/images/generations')
  assert.equal(opts.method,'POST')
  assert.equal(opts.redirect,'error')
  assert.equal(opts.credentials,'omit')
  assert.ok(opts.signal)
  assert.ok(opts.headers.Authorization==='Bearer '+env.FIGHTLAB_PORTRAIT_KEY)
  const body=JSON.parse(opts.body)
  assert.equal(body.output_format,'webp')
  assert.equal(body.background,'transparent')
  assert.equal(body.n,1)
  assert.equal(body.response_format,undefined)
  assert.equal(body.model,env.FIGHTLAB_PORTRAIT_MODEL)
  assert.doesNotMatch(opts.body,/ignored|untrusted|do not send this|testing-only/)
  assert.ok(body.prompt.includes('"sport":')&&body.prompt.includes('"name":'))
  return request(body)
 }
 const app=init(fetch,leagues,Day)
 const get=(p=sample(),league='nba',config=env)=>app.get(config,league,p.id,p)
 return {rows,env,app,get,calls:()=>calls,advance:()=>{clock+=180000}}
}
const off=setup()
for(const key of Object.keys(off.env))assert.equal(await off.get(sample(),'nba',{...off.env,[key]:undefined}),null)
for(const limit of ['0','-1','',1.1,'2x','Infinity','9007199254740992'])assert.equal(await off.get(sample(),'nba',{...off.env,FIGHTLAB_PORTRAIT_DAILY_LIMIT:limit}),null)
assert.equal(await off.get(sample(),'nba',{...off.env,FIGHTLAB_PORTRAIT_MODEL:'other'}),null)
assert.equal(await off.get(sample(),'unknown'),null)
assert.equal(await off.get(sample('12','Bad\nname')),null)
assert.equal(await off.get(sample('../escape')),null)
assert.equal(await off.app.get(off.env,'nba','different',sample()),null)
assert.equal(off.calls(),0)
assert.equal(off.rows.size,0)
const first=setup()
const one=await first.get()
assert.equal(one.headers.get('content-type'),'image/webp')
assert.equal(one.headers.get('x-fightlab-portrait'),'ai-generated')
assert.equal(Buffer.from(await one.arrayBuffer()).toString('base64'),transparent)
const stored=[...first.rows.values()].find(x=>x.customMetadata)
assert.equal(stored.customMetadata.origin,'ai-generated')
assert.equal(stored.httpMetadata.contentType,'image/webp')
assert.equal((await first.get()).status,200)
assert.equal(first.calls(),1)
assert.equal((await first.get(sample('58','Different Athlete'))).status,200)
assert.equal((await first.get(sample(),'ufc')).status,200)
assert.equal(first.calls(),3)
assert.equal(await first.get(sample('62')),null)
first.advance()
assert.equal((await first.get(sample())).status,200)
assert.equal((await first.get(sample('62'))).status,200)
assert.equal(first.calls(),4)
const race=setup()
await Promise.all(Array.from({length:16},()=>race.get()))
assert.equal(race.calls(),1)
await Promise.all(Array.from({length:20},(_,i)=>race.get(sample(String(i+500)))))
assert.equal(race.calls(),3)
assert.equal([...race.rows.values()].filter(x=>x.customMetadata).length,3)
for(const bad of [
 ()=>{throw Error('Synthetic timeout')},
 ()=>Response.redirect('https://untrusted.invalid'),
 ()=>Response.json({},{status:429}),
 ()=>Response.json({data:[{url:'https://untrusted.invalid/remote-image'}]}),
 ()=>Response.json({data:[{b64_json:'invalid'}]}),
 ()=>Response.json({data:[{b64_json:Buffer.from('RIFFxxxxWEBP').toString('base64')}]}),
 ()=>{const opaque=Buffer.from(transparent,'base64');opaque[24]=0;return Response.json({data:[{b64_json:opaque.toString('base64')}]})},
 ()=>new Response('{}',{headers:{'content-length':'99999999','content-type':'application/json'}})
]){
 const failed=setup(bad,'1')
 assert.equal(await failed.get(),null)
 assert.equal(await failed.get(),null)
 assert.equal(await failed.get(sample('10')),null)
 assert.equal(failed.calls(),1)
}
const unavailable=setup()
unavailable.env.BUCKET.put=async()=>null
assert.equal(await unavailable.get(),null)
assert.equal(unavailable.calls(),0)
console.log('Opt-in portrait art passed offline. Identity cache, UTC rollover, concurrent cap, fixed origin, no retries, WebP transparency and AI labels verified.')
