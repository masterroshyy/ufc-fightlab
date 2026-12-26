// Offline, deterministic checks for the public v40 model center.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import client,{mockBucket} from './test-client.mjs'

const worker=fs.readFileSync('dist/server/index.js','utf8')
const {Validation:V,IRLStore:store,IRLLearn:learn,IRLSports:S,LeagueModel:M,sportLeagues,web}=Function(worker.replace('export default Access','return {Validation,IRLStore,IRLLearn,IRLSports,LeagueModel,sportLeagues,web}'))()
const now=Date.now(),day=86400000,t=n=>new Date(n).toISOString()
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' vs '+b)
const score=(i,p=[.45,.05,.50],base=[.45,.45,.1],win=1)=>({
 id:'id-'+i,start:t(now-(200-i)*day),capturedAt:t(now-(200-i)*day-90000),settledAt:t(now-(200-i)*day+50000),version:V.version,
 title:'Test event',sides:['h','a'],rows:p.map((v,j)=>({
  key:'ml-'+['a','b','draw'][j],market:'Moneyline',pick:['Home','Away','Draw'][j],side:j,
  p:v,control:base[j],challenger:v,status:j===win?'hit':'miss',price:[120,-110,250][j],secondary:v<Math.max(...p)
 }))
})
const ex=score(1)
const [r]=V.paired([ex]).groups
near(r.old,.2575);near(r.candidate,.6775);near(r.used,.6775)
assert.equal(r.priced,1)
const draw=V.paired([score(1,undefined,undefined,2)]).groups[0]
assert(draw.candidate<draw.old)
const binary=score(2,[.63,.37],[.78,.22])
near(V.paired([binary]).groups[0].candidate,.63**2)
assert.equal(V.paired([binary],[],'soccer').groups.length,0,'three-way markets require a draw row')
assert.equal(V.paired([{...ex,rows:ex.rows.slice(0,2)}]).groups.length,0)
for(const status of ['void','pending','push']){
 const event=structuredClone(ex)
 event.rows[0].status=status
 assert.deepEqual(V.scoreRows([event]),[])
}
const partial=structuredClone(ex);delete partial.rows[1].price
assert.equal(V.paired([partial]).groups[0].priced,0)
assert.deepEqual(V.scoreRows([{...ex,capturedAt:ex.start}]),[])
const unpaired=structuredClone(binary);delete unpaired.rows[0].control
assert.equal(V.report(V.scoreRows([unpaired])).n,1)
assert.deepEqual(V.paired([unpaired]).groups,[])
const c=key=>sportLeagues.find(x=>x.id===key)
const result={id:'1',start:t(now-day),state:'post',a:{id:'h',score:3,winner:true},b:{id:'a',score:1}}
for(const status of ['Retired','Walk-over','W/O','Abandoned','Cancelled','No contest','No result']){
 const g={...result,status}
 const [x]=S.results(c('atp'),{games:[g]})
 assert.equal(M.final(g,c('atp')),null)
 assert.equal(x.void,true)
 assert.ok(S.grade(c('atp'),{...binary,id:g.id},x).every(r=>r.status==='void'))
}
for(const kind of ['epl','rugby'])for(const status of ['AET','Extra time','FT after penalties','ET','PK shoot-out']){
 const g={...result,status}
 const [x]=S.results(c(kind),{games:[g]})
 assert.equal(M.final(g,c(kind)),null)
 assert.ok(S.grade(c(kind),{...ex,id:g.id},x).every(r=>r.status==='pending'))
}
const record=Array.from({length:120},(_,i)=>score(i))
assert.equal(V.paired(record).rollback,true)
assert.equal(V.paired(record.slice(0,119)).rollback,false)
const grade=V.report(V.scoreRows(record))
assert.equal(grade.n,120);assert.equal(grade.trend.length,4)
near(grade.brier,.6775);near(grade.error,.5)
assert.equal(grade.interval.length,2)
assert.equal(V.report(V.scoreRows(record.slice(0,9))).interval,null)
const mixed=record.slice(0,30).map((_,i)=>score(i,[.1,.85,.05])).concat(record.slice(30,60))
assert.equal(V.report(V.scoreRows(mixed)).flag,true)
const first={...binary,id:'future',start:t(now+day),settledAt:null,capturedAt:t(now-600000)}
first.frames=V.record(first,null,now-600000)
const newer={...first,rows:score(3,[.42,.58],[.51,.49]).rows,capturedAt:t(now-1000)}
newer.frames=V.record(newer,first,now-1000)
const move=V.movements([newer],now)
assert.equal(move.length,1);near(move[0].was,.37);near(move[0].delta,.21)
assert.deepEqual(V.movements([newer],now+day),[])
const changed={...newer,title:'Rebooked'}
changed.frames=V.record(changed,first,now-1000)
assert.deepEqual(V.movements([changed],now),[])

const b=mockBucket(),path='irl/v1/epl.json'
let requests=0
globalThis.fetch=async()=>{requests++;throw Error('External requests are disabled')}
const query=async path=>{
 const res=await client.fetch(new Request('https://test/api/'+path),{BUCKET:b},{})
 assert.equal(res.status,200,path)
 return res.json()
}
const read=id=>query('irl/'+id+'?observatory=1')
const upcoming={...newer,title:'Fixture'}
const initial={events:Object.fromEntries([...record,upcoming].map(e=>['event:'+e.id,e])),recent:[],past:[],learning:learn.train(record)}
await b.put(path,JSON.stringify(initial))
const index=()=>b.get(path).then(x=>x.json())
const before=await index()
for(const league of [{id:'ufc'},...sportLeagues]){
 const row=await read(league.id)
 assert.equal(row.league,league.id)
 assert.ok(Array.isArray(row.report.bins))
 assert.ok(Array.isArray(row.changes))
}
assert.equal(requests,0)
assert.deepEqual(await index(),before)
const summary=await read('epl')
assert.equal(summary.report.n,120)
assert.equal(summary.changes.length,1)
assert.equal(summary.comparison.rollback,true)
near(summary.comparison.groups[0].delta.mean,.42)
near(summary.comparison.groups[0].delta.interval[0],.42)
// Force compaction through the same writer used in signed jobs.
const fixture={...result,status:'Final'}
const write=async id=>store.sports(b,c('epl'),{board:{games:[{...fixture,id}]},gradeOnly:true})
const compacted=await write('sample')
assert.equal(compacted.past.length,100)
assert.equal(compacted.learning.rollback,true)
assert.equal(compacted.validation.groups[0].n,120)
const after=await write('sample2')
assert.equal(after.past.length,120)
assert.equal(after.validation.groups[0].n,120)
assert.deepEqual((await read('epl')).report,summary.report)
// Migrate pre-v40 bundles, preserving one and only one score per event.
for(const e of after.past)delete e.scores
await b.put(path,JSON.stringify(after))
assert.deepEqual((await read('epl')).report,summary.report)
assert.deepEqual(await index(),JSON.parse(JSON.stringify(after)))
assert.equal((await write('sample3')).validation.groups[0].n,120)
assert.equal((await write('sample4')).validation.groups[0].n,120)
assert.equal((await read('epl')).pendingArchives,0)
const seed=JSON.parse(fs.readFileSync('src/solo-seed.json','utf8'))
function replay(c,events,runs=1200){
 const iter=M.fieldReplay(c,events,runs,Date.parse('2030-01-01'))
 for(;;){const step=iter.next();if(step.done)return step.value}
}
let fields=0,top=0
for(const league of sportLeagues.filter(x=>['golf','racing'].includes(x.kind))){
 const events=seed[league.id].events,history=replay(league,events)
 assert.ok(history.tests.length,league.id)
 for(const row of history.tests){
  for(const side of [row.current,row.old]){
   assert.ok(side.p>=0&&side.p<=1&&side.brier>=0&&side.brier<=1)
   if(side.top!=null)assert.ok(side.top>=0&&side.top<=1)
  }
  if(row.current.top!=null)top++
 }
 fields+=history.tests.length
 // Alter target results, order, qualifying and telemetry. Neither forecast
 // may depend on the final results of the field being predicted.
 const last=history.tests.at(-1)
 const swapped=structuredClone(events)
 const target=swapped.find(x=>x.id===last.id)
 target.field.reverse()
 const winner=target.field.find(x=>Number(x.rank)===1)
 const other=target.field.find(x=>Number(x.rank)>1)
 ;[winner.rank,other.rank]=[other.rank,winner.rank]
 for(const x of target.field){x.qualifying=34;x.rounds=[70,71,72];x.telemetry={times:[]}}
 const modified=replay(league,swapped).tests.at(-1)
 for(const k of ['current','old']){
  near(last[k].p,modified[k].p)
  assert.equal(last[k].leader,modified[k].leader)
 }
}
assert.equal(requests,0)
// Render the compiled browser client with the read-only endpoints above.
const parts={'ob-models':{isConnected:true,innerHTML:'',querySelector:()=>null},'ob-watch':{isConnected:true,innerHTML:''}}
const doc={getElementById:id=>parts[id]||null,querySelector:()=>null,documentElement:{dataset:{account:'triage'}}}
const send=async path=>client.fetch(new Request('https://test'+path),{BUCKET:b},{})
const {O,Viewing}=Function('document','fetch',web['/app.js'].split('let sessionTimer')[0]+';return {O:Observatory,Viewing}')(doc,send)
await O.refresh()
O.pick('epl')
const out=parts['ob-models'].innerHTML
assert.match(out,/34 of 34 loaded/)
assert.match(out,/0.6775/)
assert.match(out,/Prior restored|Previous engine restored/)
assert.match(out,/Model watch/)
assert.doesNotMatch(out,/NaN|undefined|Infinity/)
assert.equal(O.changes()[0].league,'epl')
O.pick('f1')
await O.replay()
assert.match(parts['ob-models'].innerHTML,/fields qualified/)
assert.equal(requests,0)
Viewing.blind=()=>true
assert.equal(O.view(),'')
assert.deepEqual(O.changes(),[])
Viewing.blind=()=>false;Viewing.safe=()=>true
assert.equal(O.watch(),'')
console.log('Model center passed for all 34 competitions, three-way scoring, corrected grades, reviewed windows, compacted archives, changed favorites and guarded UI.')
console.log('Seven field sports:',fields,'history-only paired events examined,',top,'eligible top-five comparisons. No outbound requests.')
