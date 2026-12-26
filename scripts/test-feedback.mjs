// Real gate and worker with synthetic credentials and an isolated in-memory bucket.
import assert from 'node:assert/strict'
import worker from '../dist/server/index.js'
import {config,mockBucket} from './test-client.mjs'

const bucket=mockBucket(),env={...config(),BUCKET:bucket}
const root='/api/feedback',status=root+'/status',count=root+'?summary=1'
async function call(cookie,path,data,headers={}){
 const options={headers:{cookie,'Content-Type':'application/json',...headers}}
 if(data!==undefined)Object.assign(options,{method:'POST',body:typeof data==='string'?data:JSON.stringify(data)})
 return worker.fetch(new Request('https://test'+path,options),env,{})
}
async function login(account,pin){
 const response=await call('','/api/access',{account,pin})
 assert.equal(response.status,200)
 return response.headers.get('set-cookie').split(';')[0]
}
async function check(request,expected=200){
 const response=await request,value=await response.json()
 assert.equal(response.status,expected,value.error)
 if(expected!==200)assert.equal(typeof value.error,'string')
 else assert.match(response.headers.get('cache-control'),/no-store/)
 return value
}
const chris=await login('chris',env.FIGHTLAB_CHRIS_PIN)
const zach=await login('zach',env.FIGHTLAB_ZACH_PIN)
const triage=await login('triage',env.FIGHTLAB_TRIAGE_PIN)
const id=crypto.randomUUID(),change={id,status:'reviewing'}
const report={id,type:'bug',page:'NFL · Scoreboard',route:'sport/nfl/board/123',message:' Missing game\n🛠️ '}
const idea={id:crypto.randomUUID(),type:'suggestion',page:'UFC',route:'',message:'Show the next card'}
for(const path of [root,count]){
 await check(call('',path),401)
 await check(call(chris,path),403)
 await check(call(zach,path),403)
}
await check(call('',root,report),401)
await check(call('',status,change),401)
await check(call(triage,root,report),403)
await check(call(chris,status,change),403)
await check(call(zach,status,change),403)
await check(call(zach,root,{...report,author:'chris'}),400)
await check(call(triage,status),405)
await check(call(chris,root,report,{'sec-fetch-site':'cross-site'}),403)
await check(call(chris,root,report,{'X-FightLab-Account':'triage'}),401)
await check(call(triage,status,change,{'X-FightLab-Account':'chris'}),401)
await check(call(triage,status,change),404)
for(const invalid of [{id:'no'},{author:'triage'},{status:'resolved'},{type:'invalid'},{message:'  '},{message:99},{message:'a'.repeat(3001)},{page:'a'.repeat(121)},{route:'#card'},{route:'https://example.com'},{route:'a'.repeat(201)}]){
 await check(call(chris,root,{...report,...invalid}),400)
}
await check(call(chris,root,'{bad'),400)
await check(call(chris,root,'x'.repeat(25000)),413)
await check(call(triage,status,{...change,status:'deleted'}),400)
assert.deepEqual(await check(call(triage,root)),{items:[],newCount:0})

const submit=r=>check(call(chris,root,r))
assert.deepEqual(await submit(report),{ok:true,id})
assert.deepEqual(await submit(report),{ok:true,id})
await check(call(chris,root,{...report,message:'Other content'}),409)
const first=await check(call(triage,root))
assert.equal(first.items.length,1)
assert.equal(first.items[0].message,report.message.trim())
assert.equal(first.items[0].status,'new')
assert(Number.isFinite(Date.parse(first.items[0].createdAt)))
assert.deepEqual(await check(call(triage,count)),{newCount:1})
assert.equal((await check(call(triage,status,change))).item.status,'reviewing')
assert.deepEqual(await submit(report),{ok:true,id})
assert.deepEqual(await check(call(triage,count)),{newCount:0})

// Force a write during a status update. The conditional write must retry without losing the new item.
let raced=false
env.BUCKET={...bucket,async put(...args){
 if(!raced){raced=true;await submit(idea)}
 return bucket.put(...args)
}}
const resolved=await check(call(triage,status,{id,status:'resolved'}))
assert(raced)
assert.equal(resolved.item.createdAt,first.items[0].createdAt)
const second=await login('triage',env.FIGHTLAB_TRIAGE_PIN)
const inbox=await check(call(second,root))
assert.deepEqual(inbox.items.map(r=>[r.id,r.status]),[[idea.id,'new'],[id,'resolved']])
assert.equal(inbox.newCount,1)
assert.equal((await check(call(second,status,{id,status:'new'}))).item.status,'new')

// Storage unavailable or repeated write conflicts must not acknowledge an unsaved entry.
const unsaved={...idea,id:crypto.randomUUID()}
env.BUCKET={...bucket,put:async()=>null}
await check(call(chris,root,unsaved),409)
env.BUCKET={...bucket,put:async()=>{throw Error('offline')}}
await check(call(chris,root,unsaved),503)
env.BUCKET=bucket
assert.equal((await check(call(triage,root))).items.length,2)
// Previously saved feedback had no author. Keep it attributed to Chris.
await bucket.put('feedback/chris/v1.json',JSON.stringify([{...report,createdAt:new Date().toISOString(),status:'new'}]))
const baseball={...idea,route:'sport/mlb/board',page:'MLB · Scoreboard'}
await check(call(zach,root,baseball))
await check(call(chris,root,baseball),409)
const mixed=await check(call(triage,root))
assert.deepEqual(mixed.items.map(i=>i.author),['zach','chris'])
assert.equal((await check(call(triage,status,{id:baseball.id,status:'resolved'}))).item.author,'zach')
console.log('Feedback permissions, validation, retries, concurrent writes, review, counts and persistence passed.')
