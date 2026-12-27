// Fork (BetLab): deterministic clocks and simulated profile responses only.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const read=name=>readFileSync(new URL('../src/'+name,import.meta.url),'utf8')
const engine={feed:JSON.parse(read('feed.json'))}
let root,body,selector,shield=false,result={rows:[]}
const reset=()=>{
 body={};selector={}
 root={querySelector:s=>s==='select'&&root.innerHTML?selector:null,setAttribute(k,v){this[k]=v}}
}
reset()
const el=id=>id==='rc-root'?root:body
const api=async path=>{
 assert.equal(path,'arena/challenge')
 return result
}
const esc=x=>String(x).replaceAll('<','&lt;').replaceAll('>','&gt;')
const helpers={
 api,el,esc,Engine:engine,Viewing:{on:()=>shield},Arena:{leagues:()=>[['ufc','UFC'],['nfl','NFL'],['nba','NBA']]},
 pct:x=>(100*x).toFixed(1)+'%',N:(x,n)=>x.toFixed(n),pp:x=>(x*100).toFixed(1)+' pp',
 opts:xs=>xs.map(x=>x[1]).join(','),panel:(title,x)=>title+x,btn:s=>s,sub:x=>x,when:()=> 'Dec 26'
}
const report=Function(...Object.keys(helpers),read('report-card.js')+';return ReportCard')(...Object.values(helpers))
const iso=n=>new Date(Date.UTC(2020,1,n)).toISOString()
const event={id:'g',league:'nfl',home:'A',away:'B',capturedAt:iso(1),lockedAt:iso(2),start:iso(3),percent:80,model:.2,grade:'a'}
const next={...event,id:'r',league:'ufc',percent:30,model:.8,grade:'b',start:iso(4)}
const pending={...event,id:'t',grade:null}
const extras=[{grade:'draw'},{grade:'void'},{model:null},{model:.5},{model:1.01},{percent:0},
 {percent:50},{percent:2.5},{capturedAt:iso(4)},{lockedAt:event.start},{start:'bad'}]
const data=[event,next,pending,event,...extras.map((row,i)=>({...event,id:'e'+i,...row}))]
const sample=report.compare(data)
assert.equal(sample.scored.length,2)
assert.equal(sample.pending,1)
assert.equal(sample.excluded,extras.length+1)
assert.equal(report.compare(data,'ufc').scored.length,1)
assert.equal(report.compare(data,'all',Date.parse(iso(2))).scored.length,0)
assert.equal(report.compare([event,{...event,start:iso(4)}]).scored.length,1)
assert.equal(report.stats([],'user').accuracy,null)
const me=report.stats(sample.scored,'user'),model=report.stats(sample.scored,'model')
const near=(v,w)=>assert(Math.abs(v-w)<1e-10)
near(me.accuracy,1);near(me.brier,.065);near(me.confidence,.75)
near(model.accuracy,0);near(model.brier,.64)
assert.deepEqual(me.bins.map(b=>b.band),[7,8])
assert.equal(model.bins.length,1)
assert.equal(model.bins[0].n,2)
assert.deepEqual(report.stats([.51,.5999,.4,.3,.2,.9,1].map(model=>({model,y:1})),'model').bins.map(b=>b.n),[2,1,1,1,2])
assert.match(report.view(),/Loading your predictions/)
await new Promise(resolve=>setImmediate(resolve))
assert.match(root.innerHTML,/Beat the Model/)
assert.match(body.innerHTML,/Pick a winner/)
assert.match(body.innerHTML,/Best Bets · paper record/)
assert.doesNotMatch(body.innerHTML,/NaN|undefined|Infinity|rc-score/)
assert.equal(root['aria-busy'],'false')
result={rows:data}
await report.load()
assert.match(body.innerHTML,/2 graded · 1 pending/)
assert.match(body.innerHTML,/Your calibration/)
assert.match(body.innerHTML,/0.065/)
assert.match(body.innerHTML,/0.640/)
assert.match(selector.innerHTML,/UFC/)
report.select('ufc')
assert.match(body.innerHTML,/1 graded · 0 pending/)
report.select('all')
result={rows:Array.from({length:10},(_,i)=>({...event,start:iso(i+3),id:'match'+i,grade:i>=5?'a':'b'}))}
await report.load()
assert.match(body.innerHTML,/Accuracy trend/)
assert.match(body.innerHTML,/30.0 percentage points above accuracy/)
assert.match(body.innerHTML,/100.0 pp/)
assert.match(body.innerHTML,/-100.0 pp/)
engine.feed={generated_at:iso(4),settled:[{sport:'<script>',lane:'nfl',result:'win'},{sport:'NFL',lane:'nfl',result:'push'}]}
report.select('nfl')
assert.match(body.innerHTML,/&lt;script&gt;/)
assert.match(body.innerHTML,/1 \/ 1/)
assert.doesNotMatch(body.innerHTML,/<script>/)
report.select('all')
engine.feed={metrics:{lanes:[{sport:'NFL',lane:'nfl',wins:2,losses:3,brier:null}]}}
result=Promise.reject(new Error('offline'))
await report.load()
assert.match(body.innerHTML,/Tap Refresh/)
assert.match(body.innerHTML,/2 \/ 5/)
assert.doesNotMatch(body.innerHTML,/Accuracy trend|rc-score/)
engine.feed={metrics:{wins:1,losses:3,brier_model:.2568,lanes:[
 {lane:'fightlab',sport:'MMA',wins:1,losses:1,brier:.125},
 {lane:'nba',sport:'NBA',wins:0,losses:2,brier:.310}]}}
result={rows:[]}
await report.load()
assert.match(body.innerHTML,/0.257/)
assert.match(body.innerHTML,/NBA/)
report.select('ufc')
assert.match(body.innerHTML,/0.125/)
assert.doesNotMatch(body.innerHTML,/0.257|NBA/)
assert.match(body.innerHTML,/50.0%/)
report.select('all')
engine.feed={}
result={rows:[...extras.map((row,i)=>({...event,id:'e'+i,...row}))]}
await report.load()
assert.match(body.innerHTML,/0 graded · 0 pending/)
assert.match(body.innerHTML,/No graded paper picks/)
assert.doesNotMatch(body.innerHTML,/NaN|undefined|Infinity|rc-score/)
let release
result=new Promise(resolve=>release=resolve)
const loading=report.load()
result={rows:[pending]}
await report.load()
release({rows:[event]})
await loading
assert.match(body.innerHTML,/0 graded · 1 pending/)
result=Promise.resolve({rows:[event]})
const detached=report.load()
reset()
await detached
assert.equal(body.innerHTML,undefined)
const interrupted=report.load()
shield=true
await interrupted
assert.equal(body.innerHTML,undefined)
assert.equal(report.view(),'')
console.log('Matched grading, calibration, Brier scores, recent trend, sport filters, paper ledger, retry, stale responses and protected viewing passed.')
