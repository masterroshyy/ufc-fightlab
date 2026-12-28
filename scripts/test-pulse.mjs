// Exercise the bundled app's real gate and R2 logic with disposable identities.
import assert from 'node:assert/strict'
import {mockBucket,config} from './test-client.mjs'
import worker from '../dist/server/index.js'
import fs from 'node:fs'
const env={...config(),BUCKET:mockBucket()}
async function login(account){
 const pin=env['FIGHTLAB_'+account.toUpperCase()+'_PIN']
 const call=(path,headers={},x)=>worker.fetch(new Request('https://test/api/'+path,{headers:{...headers,'content-type':'application/json'},method:x?'POST':'GET',body:x&&JSON.stringify(x)}),env,{})
 const signed=await call('access',{},{account,pin})
 const cookie=signed.headers.get('set-cookie').split(';')[0]
 const {owner}=await (await call('session',{cookie})).json()
 return async (path,x)=>call('pulse/'+path,{cookie,'X-FightLab-Account':account,'X-FightLab-Owner':owner},x)
}
const a=await login('triage'),b=await login('chris'),date=new Date(Date.now()+600000).toISOString(),now=new Date().toISOString()
const game={id:'321',start:date,state:'pre',a:{name:'A',id:'1'},b:{name:'B',id:'2'},odds:{a:105,b:-110,asof:now,book:'DraftKings'}}
const put=()=>env.BUCKET.put('sport-v1/nfl/board/latest.json',JSON.stringify({data:{games:[game],checked:now}}))
await put()
const event={id:'321',start:date,home:'A',away:'B',league:'nfl',key:'a',target:100}
assert.equal((await a('watch',event)).status,200)
assert.equal((await a('watch',{...event,home:'Wrong'})).status,409)
assert.equal((await a('watch',{...event,key:'over',line:45})).status,409)
const firstRead=(await (await a('me')).json()).watches[0]
assert.equal(firstRead.hit,true)
assert.equal(firstRead.storedTrigger,undefined,'displaying a quote does not persist a crossing')
assert.deepEqual((await (await b('me')).json()).watches,[])
assert.equal((await b('health')).status,403)
assert.equal((await (await a('health')).json()).rows.length,34)
assert.equal((await a('watch',{...event,target:null})).status,200)
assert.equal((await (await a('me')).json()).watches.length,2)
assert.equal((await a('pick',event)).status,200)
assert.equal((await a('pick',event)).status,400)
const realNow=Date.now; Date.now=()=>Date.parse(date)+60000; game.state='post';game.a.winner=true
await put()
const report=await (await b('league')).json()
assert.equal(report.rows[0].grade,'a')
assert.equal(report.rows[0].owner,undefined)
assert.equal(report.rows[0].target,undefined)
assert.equal((await b('pick',event)).status,409)
assert.equal((await a('preferences',{home:'mlb',favorites:['nfl:1','bogus']})).status,200)
assert.deepEqual((await (await a('me')).json()).prefs,{home:'mlb',favorites:['nfl:1']})
assert.deepEqual((await (await b('me')).json()).prefs,{})
const params={id:'123',league:'ufc',home:'A',away:'B',start:new Date(Date.now()+300000).toISOString(),key:'b'}
await env.BUCKET.put('markets.json',JSON.stringify({cards:[{date:params.start,id:'77',fights:[{id:'123',a:'A',b:'B'}]}]}))
assert.equal((await a('watch',params)).status,200)
const flip={id:'123',names:['B','A'],state:'in',r:2,clock:'2:35'}
const stamp=new Date(Date.parse(params.start)+300000).toISOString()
Date.now=()=>Date.parse(stamp)
const writeScore=()=>env.BUCKET.put('octagon/score-v1.json',JSON.stringify({asof:stamp,cards:[{date:params.start,id:'77',fights:[flip]}]}))
await writeScore()
assert.equal((await (await a('me')).json()).watches[0].score,'R2 2:35')
flip.state='post';flip.winner=0;flip.method='SUB'
await writeScore()
assert.equal((await (await a('me')).json()).watches[0].winner,'b')
assert.equal((await (await a('me')).json()).watches[0].score,'B · SUB')
Date.now=realNow; const V=new Function(fs.readFileSync('src/validation.js','utf8')+';return Validation')()
const ev={start:date,rows:[{market:'Moneyline',key:'ml-a',pick:'A',p:.4,control:.8,challenger:.4,side:0,status:'hit'},{market:'Moneyline',key:'ml-b',pick:'B',p:.6,control:.2,challenger:.6,side:1,status:'miss'}],version:V.version,capturedAt:now,settledAt:date}
assert.equal(Object.keys(V.record(ev,null,Date.now())).length,3)
assert.equal(V.paired(Array(120).fill(ev)).rollback,true)
assert.equal(V.paired(Array(119).fill(ev)).rollback,false)
assert.equal(V.paired([{...ev,capturedAt:date}]).groups.length,0)
console.log('Profile isolation, alerts, preferences, verified picks and model reversion passed')


// The unattended monitor can read its own status with a signed, scoped request.
const {createHmac}=await import('node:crypto')
async function job(path,method='GET',sign=true){
 const t=String(Math.floor(Date.now()/1000))
 const proof=createHmac('sha256',env.FIGHTLAB_JOBS).update([t,method,path.split('?')[0]].join('\n')).digest('hex')
 const req=new Request('https://test'+path,{method,headers:{'Content-Type':'application/json',...(sign?{'X-FightLab-Job':t+'.'+proof}:{})},body:method==='POST'?'{}':undefined})
 return worker.fetch(req,env,{})
}
assert.equal((await job('/api/pulse/monitor/nfl','POST',false)).status,401)
assert.equal((await job('/api/pulse/me')).status,401)
assert.equal((await job('/api/journal')).status,401)
assert.equal((await job('/api/pulse/monitor/fake','POST')).status,404)
const key='sport-v1/nfl/board/latest.json'
game.state='pre';game.a.winner=false
await env.BUCKET.put(key,JSON.stringify({stored:Date.now(),data:{games:[game],checked:now,history:[]}}))
globalThis.fetch=async()=>{throw Error('No external requests in this suite')}
const first=await (await job('/api/pulse/monitor/nfl','POST')).json()
assert.equal(first.ok,true)
assert.equal(first.newTargets,1)
assert.equal((await (await job('/api/pulse/monitor/nfl','POST')).json()).newTargets,0)
const data=await (await job('/api/status?monitor=1')).json()
assert.equal(Object.keys(data.monitor).length,34)
assert.equal(data.monitor.nfl.ok,true)
assert.equal(data.monitor.nfl.stamp,now)
assert.equal(data.monitor.nfl.owner,undefined)
console.log('Signed monitor, access boundaries, duplicate alerts and readback passed')
const race={id:'234',name:'Test Grand Prix',start:date,state:'pre',field:[{id:'11',name:'Driver 1'},{id:'22',name:'Driver 2'}]}
const storeRace=()=>env.BUCKET.put('sport-v1/f1/board/latest.json',JSON.stringify({data:{events:[race],games:[],checked:now}}))
await storeRace()
const follow={id:'234',league:'f1',home:race.name,away:'',start:race.start,key:'a'}
assert.equal((await b('watch',follow)).status,200)
assert.equal((await b('pick',{...follow,key:'entrant:99'})).status,400)
assert.equal((await b('pick',{...follow,key:'entrant:22'})).status,200)
race.field[1].rank=1;race.state='post';await storeRace()
Date.now=()=>Date.parse(date)+360000
const winner=(await (await a('league')).json()).rows.find(r=>r.league==='f1')
assert.equal(winner.grade,'entrant:22')
assert.equal(winner.selection,'Driver 2')
assert.equal((await (await b('me')).json()).watches[0].score,'Driver 2')
Date.now=realNow
console.log('Race and tournament entry, leaderboard and score updates passed')

// A missing game, stale quote or exact-line mismatch must neither show a
// live target nor rearm it. Only a fresh below-target price permits a new hit.
const initial=Date.parse(now)
let offset=0
const monitor=async({skip=false,change={}}={})=>{
 offset+=1000
 Date.now=()=>initial+offset
 const checked=new Date(Date.now()).toISOString()
 const next={...game,odds:{...game.odds,asof:checked,...change}}
 await env.BUCKET.put(key,JSON.stringify({stored:Date.now(),data:{games:skip?[]:[next],checked,history:[]}}))
 return (await job('/api/pulse/monitor/nfl','POST')).json()
}
const watch=async target=>(await (await a('me')).json()).watches.find(w=>w.target===target)
const firstHit=(await watch(100)).trigger
assert.equal((await watch(100)).storedTrigger,firstHit)
for(const patch of [{change:{a:115,asof:firstHit.replace('Z','+00:00')}},{skip:true},{change:{asof:new Date(initial-240000).toISOString()}},{change:{suspended:true}}]){
 assert.equal((await monitor(patch)).newTargets,0)
 assert.equal((await watch(100)).hit,false)
 assert.equal((await watch(100)).price,null)
 assert.equal((await monitor()).newTargets,0)
 assert.equal((await watch(100)).trigger,firstHit)
}
const priorTime=new Date(initial+offset).toISOString().replace('Z','+00:00')
assert.equal((await monitor({change:{a:-105,asof:priorTime}})).newTargets,0)
assert.equal((await watch(100)).belowAt,undefined)
assert.equal((await monitor()).newTargets,0)
assert.equal((await monitor({change:{a:-105}})).newTargets,0)
const belowAt=new Date(initial+offset).toISOString()
assert.equal((await watch(100)).belowAt,belowAt)
assert.equal((await monitor()).newTargets,1)
const recovered=await watch(100)
assert.notEqual(recovered.trigger,firstHit)
assert.equal(recovered.storedTrigger,recovered.trigger)
assert.equal(recovered.belowAt,belowAt)
const total=(line,price)=>monitor({change:{total:line,over:price}})
await total(null,120)
assert.equal((await a('watch',{...event,key:'over',target:110})).status,409,'a price without an exact total is unavailable')
await total(45,120)
assert.equal((await a('watch',{...event,key:'over',line:45,target:110})).status,200)
assert.equal((await total(45,120)).newTargets,1)
assert.equal((await total(46,-120)).newTargets,0)
assert.equal((await watch(110)).hit,false)
assert.equal((await total(45,120)).newTargets,0)
await total(45,-120)
assert.equal((await total(45,120)).newTargets,1)
Date.now=realNow
console.log('Signed target checks preserve thresholds across stale reads, gaps and different totals.')

// Dashboard polling can observe a fresh price before the next background run.
// Verify the browser latch across reloads without reading real account state.
const mem=new Map(),accountStorage={getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v)}
let rows=[],hidden=false,blind=false,alerts=0
const pulse=()=>Function('accountStorage','sportLeagues','api','el','Arena','Viewing',
 fs.readFileSync('src/pulse.js','utf8').replace('return {tracked:', 'return {sync,tracked:')+';return Pulse'
)(accountStorage,[],async()=>({watches:rows,prefs:{}}),()=>null,{target(){alerts++}},{blind:()=>blind,safe:()=>hidden})
const recent=delta=>new Date(Date.now()-delta).toISOString()
const p=pulse(),item={uid:'fixture',key:'a',state:'pre',target:110,start:date,at:recent(2000),price:125,hit:true}
rows=[item];hidden=true;await p.sync();hidden=false;blind=true;await p.sync()
assert.equal(alerts,0)
blind=false;await p.sync()
assert.equal(alerts,1)
rows=[{...item,hit:false,at:null}];await p.sync()
rows=[item];await p.sync();await pulse().sync()
assert.equal(alerts,1)
rows=[{...item,hit:false,price:-105,at:recent(1000)}];await p.sync()
rows=[{...item,at:recent(0)}];await p.sync()
assert.equal(alerts,2)
console.log('In-app target deduplication survives reloads and hidden viewing.')

// An advancing side may have drawn its second leg. In cricket,
// reductions to the target can make raw run totals misleading.
const removed={...game,id:'removed',state:'pre'}
await env.BUCKET.put(key,JSON.stringify({data:{games:[removed],cancelled:[{id:removed.id,start:date}]}}))
assert.equal((await a('pick',{...event,id:removed.id})).status,400)
assert.equal((await a('watch',{...event,id:removed.id})).status,409)
const results=[
 ['ucl','aggregate',1,1,'Full time','a','draw'],
 ['ucl','extra',2,1,'After extra time','a',undefined],
 ['bbl','revised',155,67,'Final','b','b'],
 ['bbl','unknown',155,67,'Final',null,undefined],
 ['bbl','abandoned',155,67,'No result',null,undefined],
 ['nfl','both',13,10,'Final','both',undefined],
 ['nfl','conflict',13,10,'Final','b',undefined]
]
for(const league of new Set(results.map(r=>r[0]))){
 const games=results.filter(r=>r[0]===league).map(([,id])=>({id,start:date,state:'pre',a:{name:'A',id:'1'},b:{name:'B',id:'2'}}))
 const store=()=>env.BUCKET.put('sport-v1/'+league+'/board/latest.json',JSON.stringify({data:{games,checked:now}}))
 await store()
 for(const g of games){
  assert.equal((await a('pick',{...event,league,id:g.id})).status,200)
  const [,,home,away,status,flag]=results.find(r=>r[1]===g.id)
  Object.assign(g,{state:'post',status})
  Object.assign(g.a,{score:home,winner:flag==='a'||flag==='both'})
  Object.assign(g.b,{score:away,winner:flag==='b'||flag==='both'})
 }
 await store()
}
Date.now=()=>Date.parse(date)+60000
try{
 const graded=(await (await a('league')).json()).rows
 assert.deepEqual(results.map(([,id])=>graded.find(g=>g.id===id)?.grade),results.map(r=>r[6]))
}finally{Date.now=realNow}

// A live card may still have valid, independently timed pre-fight prices.
// A canceled card or bout must never open an exact-line target.
const preFight={id:'884',a:'A',b:'B',state:'pre',boutStart:date,asof:now,book:'DraftKings',odds:[120,-135]}
const card={id:'880',date:new Date(initial-60000).toISOString(),state:'in',status:'In progress',fights:[preFight]}
const track={league:'ufc',id:preFight.id,home:'A',away:'B',key:'a',start:card.date,target:115}
const putCard=c=>env.BUCKET.put('markets.json',JSON.stringify({cards:[],remaining:[c],updated:now,calendarAsOf:now}))
await putCard(card)
assert.equal((await a('watch',track)).status,200)
assert.equal((await watch(115)).hit,true)
for(const closed of [{...card,status:'Canceled'},{...card,void:true},{...card,fights:[{...preFight,status:'No contest'}]}]){
 await putCard(closed)
 assert.equal((await a('watch',track)).status,409)
 assert.equal((await watch(115)).hit,false)
}
const day=new Date(initial+4*86400000).toISOString().slice(0,10)
const fieldEvent={...race,id:'145',state:'pre',dateOnly:true,start:day+'T00:00:00Z'}
const fieldPick={...follow,id:fieldEvent.id,start:fieldEvent.start,key:'entrant:11'}
const saveField=(league,entry,cancelled=[])=>env.BUCKET.put('sport-v1/'+league+'/board/latest.json',JSON.stringify({data:{events:[entry],cancelled}}))
for(const league of ['pga','f1']){
 for(const closed of [{...fieldEvent,status:'Canceled'},{...fieldEvent,cancelled:true}]){
  await saveField(league,closed)
  assert.equal((await a('pick',{...fieldPick,league})).status,400)
 }
 await saveField(league,fieldEvent,[{id:fieldEvent.id,start:fieldEvent.start}])
 assert.equal((await a('pick',{...fieldPick,league})).status,400)
 await saveField(league,fieldEvent)
 const cutoff=Date.parse(fieldEvent.start)-14*3600000
 try{
  Date.now=()=>cutoff-1
  const early=await login('triage'),late=await login('chris')
  assert.equal((await early('pick',{...fieldPick,league})).status,200)
  Date.now=()=>cutoff
  assert.equal((await late('pick',{...fieldPick,league})).status,400)
 }finally{Date.now=realNow}
}
