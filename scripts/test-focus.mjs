// Exercise the shipped client with the bundled competition data. No providers.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {teamSeed} from '../src/team-feeds.mjs'
import worker from './test-client.mjs'
globalThis.fetch=async()=>{throw Error('Offline')}
const read=k=>JSON.parse(fs.readFileSync('src/'+k+'.json','utf8'))
const app=await (await worker.fetch(new Request('https://test/app.js'),{},{})).text()
const payload=['seed','history','matrix','roster','moves','rounds'].map(read)
const test=String.raw`
;[board,historyDB,matrix,directory,movement,roundDB]=payload
sdIndex=extras.sdIndex;mapData()
const F=MatchFocus
const verify=(x,g=null)=>{
 const value=F.content(x,g,0)
 assert.doesNotMatch(value,/undefined|NaN|\[object Object\]|Infinity/)
 assert.ok(value.length>30)
 for(const row of x.points){
  assert.equal(row.values.length,2)
  assert.ok(row.values.every(p=>p>=0&&p<=1))
 }
}
const f=all().find(f=>sides(f).every(z=>z?.s?.n>3))
const fixture={id:'ufc:'+f.id,league:'ufc',a:f.a,b:f.b,event:String(f.id),start:new Date(Date.now()+7200000).toISOString(),state:'pre'}
const before=F.describe(fixture)
verify(before)
assert.equal(before.points.length,rounds(f))
for(const point of before.points)assert.ok(Math.abs(point.values[0]+point.values[1]-1)<1e-8)
const outcomes=[3,5].map(len=>({len,m:theoretical(f,len)}))
for(let i=0;i<2;i++){
 const mix={score:-1,kd0:1,td1:2,fade1:35}
 const x=F.simulation({f,outcomes,mix},i)
 verify(x)
 assert.equal(x.points.length,3)
 assert.equal(x.points[1].label,'R3 baseline')
 assert.equal(x.points[2].values[0],Intelligence.combine(outcomes[i].m,mix).p)
 assert.equal(x.points[1].values[0],Intelligence.combine(outcomes[i].m,mix).prior)
}
let tested=0,multi=0
for(const [id,data] of Object.entries(sports)){
 const raw=data.games.find(g=>g.state==='pre')||data.games.at(-1)||data.events?.find(g=>g.field?.length)||data.history.at(-1)
 const g={league:id,event:String(raw?.id||'pending'),a:raw?.a?.name||raw?.name||'Event pending',b:raw?.b?.name||'',start:raw?.start,state:raw?.state,score:'45–52'}
 const view=F.describe(g,data,raw)
 verify(view,g)
 if(raw?.field?.length)assert.ok(view.entries.length)
 if(view.points.length>1)multi++
 tested++
}
assert.equal(tested,33)
assert.ok(multi>=8)
const names=['<script>','"</button>']
const malicious=F.describe({...fixture,a:names[0],b:names[1],state:'in',score:'<svg onload=x>'})
const safe=F.content(malicious,null,0)
assert.doesNotMatch(safe,/<script>|<svg onload=x>|"<\/button>/)
const sim={f,outcomes,mix:{score:-1,kd1:1,fade0:35}}
for(const [w,h] of [[320,640],[393,852],[768,1024],[1440,900]]){
 window.innerWidth=w
 window.innerHeight=h
 assert.equal(F.sim(sim.f,sim.outcomes,sim.mix),true)
 assert.equal(document.body.child.open,true)
 assert.ok(document.documentElement.classList.has('mf-open'))
 assert.match(el('mf-content').innerHTML,/R3 edited/)
 F.choose(0)
 assert.equal(el('mf-p0').textContent,pct(F.simulation(sim,0).points[0].values[0]))
 assert.match(el('mf-reading').innerHTML,/Pre-fight/)
 F.choose(1)
 assert.match(el('mf-reading').innerHTML,/Both fighters reach R3/)
 F.switchFormat(1)
 assert.match(el('mf-content').innerHTML,/5 rounds/)
 F.highlight(1)
 assert.equal(document.body.child.dataset.highlight,'1')
 assert.equal(el('mf-expand').hidden,true)
 document.body.child.events.cancel({preventDefault(){}})
 assert.equal(document.body.child,null)
 assert.equal(document.documentElement.classList.has('mf-open'),false)
}
const saved=Arena.items
let game={id:'nba:test',league:'nba',event:'test',state:'in',a:'First',b:'Second',score:'40–30',stamp:new Date().toISOString()}
Arena.items=()=>[game]
assert.equal(F.open(game),true)
assert.match(el('mf-content').innerHTML,/40–30/)
game={...game,score:'45–38',status:'Q4'}
F.refresh()
assert.match(el('mf-content').innerHTML,/45–38/)
assert.doesNotMatch(el('mf-content').innerHTML,/40–30/)
game={...game,stale:true}
F.refresh()
assert.match(el('mf-updated').textContent,/saved/)
const old=Viewing.safe
Viewing.safe=()=>true
F.refresh()
assert.equal(document.body.child,null)
Arena.items=saved
assert.equal(F.open(fixture),false)
const privateView=F.describe({...fixture,state:'post',score:'45–52'})
assert.doesNotMatch(F.content(privateView,null,0),/45–52|Final/)
Viewing.safe=old
Viewing.blind=()=>true
assert.equal(F.open(fixture),false)
assert.equal(F.describe(fixture).points.length,0)
console.log('Focus checked UFC, mixed scenarios,',tested,'sports boards,',multi,'matched form charts, protected views and escaped labels.')
`
const elements=new Map()
const node=()=>({dataset:{},events:{},open:false,innerHTML:'',textContent:'',
 addEventListener(k,f){this.events[k]=f},setAttribute(){},querySelector(){return null},querySelectorAll(){return []},
 showModal(){this.open=true},close(){this.open=false;this.events.close?.({target:this})},remove(){doc.body.child=null}
})
const win={addEventListener(){},removeEventListener(){}}
const doc={
 getElementById(id){
  if(!id.startsWith('mf-'))return null
  if(!elements.has(id))elements.set(id,node())
  return elements.get(id)
 },createElement:node,querySelector:()=>null,
 documentElement:{classList:new class extends Set{remove(item){this.delete(item)}}},
 body:{child:null,appendChild(child){this.child=child}},
 addEventListener(){},removeEventListener(){}
}
const css=await (await worker.fetch(new Request('https://test/main.css'),{},{})).text()
for(const check of ['#mf-dialog','max-width:740px','max-width:380px','minmax(0,1fr)','100dvh','prefers-reduced-motion:no-preference']){
 assert.ok(css.slice(css.indexOf('#mf-dialog')).includes(check),check)
}
const seed=Object.fromEntries(Object.entries(read('team-seed')).map(([id,board])=>[id,teamSeed(board)]))
Function('document','payload','assert','sports','window',app.slice(0,app.indexOf('let sessionTimer'))+test)(doc,payload,assert,{...seed,...read('solo-seed')},win)
