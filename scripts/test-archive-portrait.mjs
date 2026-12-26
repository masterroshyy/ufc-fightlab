// Offline replay of the ESPN response structure against the real archive
// index. A successful join confirms identity only, never CDN availability.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8')
const init=Function('base','fetch','Date',read('worker/archive-portrait.js')+';return ArchivePortrait')
const history=JSON.parse(read('src/history.json'))
const gsp='6506c1d34da9c013',other='2b93ebd9f5417ad2'
const query='https://site.api.espn.com/apis/site/v2/sports/mma/ufc/scoreboard?dates=20171104-20171105'
const status={type:{name:'STATUS_FINAL',state:'post',completed:true}}
const fighter=(id,name)=>({id,type:'athlete',uid:'s:3301~a:'+id,athlete:{displayName:name}})
const a=fighter('2335659','Georges St. Pierre'),b=fighter('2335602','Michael Bisping')
const card=(sides=[a,b],extra={},patch={})=>({leagues:[{id:'3321',slug:'ufc'}],
 events:[{id:'500',date:'2017-11-05T00:10Z',status,competitions:[
  {id:'456',date:'2017-11-05T02:10Z',status,competitors:sides,...extra}
 ],...patch}]})
const seed={fighters:[{id:gsp,name:'Georges St-Pierre'},{id:other,name:'Michael Bisping'}],
 events:[{date:'2017-11-04'}],fights:[{a:0,b:1,e:0}]}
function setup(mock,data=seed){
 const calls=[],loads=[]
 let clock=Date.now()
 class Clock extends Date{static now(){return clock}}
 const api=init(async name=>{loads.push(name);return data},async(url,opts)=>{
  calls.push([url,opts])
  return typeof mock==='function'?mock():Response.json(mock)
 },Clock)
 return {calls,loads,find:api.find,advance:ms=>{clock+=ms}}
}
{
 const {calls,find,loads,advance}=setup(card([b,a]),history)
 const empty=history.fighters.find((p,i)=>!history.fights.some(f=>f.a===i||f.b===i))
 for(const uid of [null,123,gsp+'/',[gsp],gsp+'?id=1','georges-st-pierre',gsp.toUpperCase()])assert.equal(await find(uid),null)
 assert.deepEqual(loads,[])
 for(const uid of [empty.id,'0000000000000000'])assert.equal(await find(uid),null)
 assert.equal(calls.length,0)
 assert.deepEqual(await Promise.all(Array.from({length:20},()=>find(gsp))),Array(20).fill(a.id))
 assert.equal(await find(gsp),a.id)
 assert.deepEqual(loads,['history'])
 assert.equal(calls.length,1)
 const [url,opts]=calls[0]
 assert.equal(url,query)
 assert.equal(opts.credentials,'omit')
 assert.equal(opts.redirect,'error')
 assert.equal(opts.referrerPolicy,'no-referrer')
 assert.deepEqual(opts.headers,{Accept:'application/json'})
 assert.ok(opts.signal instanceof AbortSignal)
 advance(3600001)
 assert.equal(await find(gsp),a.id)
 assert.equal(calls.length,2)
}
{
 const {find,calls}=setup(card())
 assert.equal(await find(gsp),a.id)
 assert.equal(await find(other),b.id)
 assert.equal(calls.length,1)
}
{
 const changed={...seed,fighters:[{...seed.fighters[0],name:'Historical spelling',alias:'Georges St-Pierre'},seed.fighters[1]]}
 assert.equal(await setup(card(),changed).find(gsp),a.id)
 assert.equal(await setup(card([fighter(a.id,'GSP'),b]),changed).find(gsp),null)
}
for(const broken of [
 card([a,fighter('123','Another Opponent')]),card([fighter('123','George St-Pierre'),b]),
 card([a,a]),card([a,b,b]),card([a,{...b,type:'team'}]),
 card([{...a,uid:b.uid},b]),card([{...a,athlete:{...a.athlete,id:b.id}},b]),
 card([fighter('https://example.org/1','Georges St-Pierre'),b]),
 card(undefined,{cancelled:true}),card(undefined,{status:{type:{state:'pre'}}}),
 card(undefined,{date:'2017-11-02T00:00Z'}),card(undefined,{},{date:'2017-11-05T19:10Z'}),
 card(undefined,{},{status:{type:{state:'in'}}}),{...card(),leagues:[{slug:'nba',id:'46'}]},
 {events:[...card().events,...card([fighter('400',a.athlete.displayName),b]).events]},
 {events:[...card().events,...card([a,fighter('401',b.athlete.displayName)]).events]},
 {events:[...card().events,...card([fighter(a.id,'Someone Else'),b]).events]},
 ()=>new Response('not json',{headers:{'Content-Type':'application/json'}}),
 ()=>new Response(' '.repeat(786433),{headers:{'Content-Type':'application/json'}}),
 ()=>new Response(JSON.stringify(card()),{headers:{'Content-Type':'text/plain'}}),
 ()=>new Response(null,{status:302}),()=>{throw Error('Timeout')}
]){
 const {find,calls,advance}=setup(broken)
 assert.equal(await find(gsp),null)
 assert.equal(await find(gsp),null)
 assert.equal(calls.length,1)
 advance(3600001)
 assert.equal(await find(gsp),null)
 assert.equal(calls.length,2)
}
for(const data of [{...seed,fighters:[...seed.fighters,seed.fighters[0]]},{...seed,fights:[]}]){
 const {find,calls}=setup(card(),data)
 assert.equal(await find(gsp),null)
 assert.equal(calls.length,0)
}
console.log('Archive portrait ID resolution passed. Exact GSP archive bout, reversed corners, aliases, date rollover, competing IDs, caching and invalid inputs checked offline.')
