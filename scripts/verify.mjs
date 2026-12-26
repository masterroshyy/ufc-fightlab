import fs from 'node:fs'
import assert from 'node:assert/strict'
import worker,{mockBucket} from './test-client.mjs'
const env={BUCKET:mockBucket()}
const call=async(path,body,user='demo')=>{
 const headers={'oai-authenticated-user-id':user,'content-type':'application/json'}
 if(path==='api/journal'&&user){
  const res=await worker.fetch(new Request('https://example.org/api/session',{headers}),env,{})
  const who=await res.json()
  headers['X-FightLab-Account']=who.account
  headers['X-FightLab-Owner']=who.owner
 }
 return worker.fetch(new Request('https://example.org/'+path,{headers,...body?{method:'POST',body:JSON.stringify(body)}:{}}),env,{})
}
let get=async k=>(await call('api/'+k)).json()
let j=await get('journal');j.budget=420
assert.equal((await call('api/journal',j)).status,200)
assert.equal((await call('api/journal',j)).status,409)
assert.equal((await call('api/journal',null,'')).status,403)
assert.equal((await(await call('api/journal',null,'other')).json()).budget,250)
let [s,h,m,r]=await Promise.all(['markets','history','matrix','rounds'].map(get)),js=await (await call('app.js')).text()
assert.equal(new Set(h.fights.map(x=>x.id)).size,h.fights.length)
assert.equal(Object.keys(r).length,9029)
let dummy={classList:{add(){},remove(){}},showModal(){},close(){}}
let tests=`
board=s;historyDB=h;roundDB=rd;matrix=mx;directory=dir;movement=changes;sdIndex=extras.sdIndex;mapData()
const core=roster.filter(isListed),thin=core.filter(z=>z.s.n<3)
console.log('roster',directory.fighters.length,core.length,'active',thin.length,'thin',thin.filter(z=>!extras.priors[z.id]).length,'no prior')
assert(core.length>650&&core.length<780)
assert.equal(core.filter(z=>z.current.rank===0).length,11)
assert.equal(roster.filter(z=>z.current).length,directory.fighters.length)
for(let t of ['Current roster','Roster moves','Suspended','Check status','Archive']){currentTab=t;rosterView();drawRoster()}
for(let z of core){membership(z);proMain(z)}
const cfg={count:10000,u:0,v:0,t:0,extra:false}
for(let test of [all()[0],all().find(f=>sides(f).some(z=>!z.s.n)),{pair:thin.slice(0,2).map(z=>z.i),division:'Flyweight',date:'2027-01-01'}]){
 for(let len of [3,5]){let v=experiment(test,len,cfg,42);assert.equal(Model.sum(v.wins),cfg.count);assert.equal(Model.sum(v.ends)+v.decisions,cfg.count);assert.equal(Model.sum(v.joint.flat(2)),cfg.count);assert(Number.isFinite(v.p));formatSummary(test,v);perRound(test,v)}
}

let n=0,missing=0
for(let f of all()){
 let [a,b]=sides(f);assert(a.id&&b.id&&a.fm&&b.fm)
 assert(a!==b); const m=forecast(f)
 if(m){n++;assert(m.p>0&&m.p<1);assert(Math.abs(m.p+forecast({...f,pair:[b.i,a.i]}).p-1)<1e-9)}
 else missing++
 for(let v of ['Overview','Fight stats','Style matchups','History','Model factors']){
  view=v;const page=pane(f);assert(!page.includes('NaN')&&!page.includes('undefined'),[v,f.id,page.slice(0,100)])
 }
 for(const z of [a,b])if(z.s.n){summaryStats(z);career(z)}
}
view='Overview'
for(let page of [cardView,simView,rosterView,marketsView,journalView,auditView]){let t=page();assert(t.length>100);assert(!t.includes('NaN')&&!t.includes('undefined'),page.name)}
assert.equal(weights.stats.total.n,1275);assert.equal(weights.cases.length,1231)
slip=[{odds:-150,p:.7},{odds:-200,p:.66},{odds:130,p:.45}]
assert(Math.abs(calc().d*20-115)<1e-8)
console.log({n,missing,profiles:mx.length})
`
Function('rd','dir','changes','assert','h','mx','s','document',js.slice(0,js.indexOf('function trimBoard'))+tests )(r,await get('roster'),await get('moves'),assert,h,m,s,{querySelector:()=>dummy,getElementById:()=>dummy})
console.log('Validation passed')
