// Run after building. Exercise the exact delivered UI and matching worker with local fixtures.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import worker from './test-client.mjs'
import {irlFightModel} from '../worker/irl-fight-model.js'
const read=path=>fs.readFileSync(path,'utf8')
const data=k=>JSON.parse(read('src/'+k+'.json'))
const response=await worker.fetch(new Request('https://test/app.js'),{},{})
const app=await response.text()
const payload=['seed','history','matrix','roster','moves','rounds'].map(data)
const nodes=new Map()
const doc={getElementById(id){
 if(!nodes.has(id))nodes.set(id,{innerHTML:'',value:'',dataset:{},querySelector:()=>null,querySelectorAll:()=>[]})
 return nodes.get(id)
},querySelector:()=>null}
const test=String.raw`
;[board,historyDB,matrix,directory,movement,roundDB]=payload
sdIndex=extras.sdIndex
mapData()
const I=Intelligence,fit=intelligenceDB
const close=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)
const valid=x=>{assert.equal(typeof x,'string');assert.ok(x.length>50);assert.doesNotMatch(x,/NaN|undefined|Infinity|\[object Object\]/)}
assert.equal(fit.trained,5282)
assert.equal(fit.tuned,305)
assert.equal(fit.priced,293)
for(const w of [fit.open,fit.offline]){assert.ok(w.every(x=>x>=0));close(Model.sum(w),1)}
console.time('Latest test rows')
const rows=I.history()
console.timeEnd('Latest test rows')
assert.equal(I.history(),rows)
const old=rows.filter(r=>r.t<='2026-12-12')
const priced=old.filter(r=>r.market!=null)
assert.equal(old.length,571)
assert.equal(priced.length,555)
assert.equal(priced.filter(x=>x.dk).length,51)
const closeBrier=(rs,fn,b)=>close(I.score(rs,fn).brier,b)
closeBrier(old,r=>r.raw,0.21981581795695251)
closeBrier(old,r=>r.v[4],0.2185958442677335)
closeBrier(priced,r=>r.market,0.2105817050560492)
closeBrier(priced,r=>r.blend,0.2110546305542048)
assert.ok(I.paired(priced,r=>r.blend,r=>r.market).err>0)
assert.equal(I.paired(priced.slice(0,5),r=>r.blend,r=>r.market).err,null)
const fake=Array.from({length:100},(_,i)=>({v:[0,0,0,0,.7],t:String(i),raw:.3,y:1}))
assert.ok(I.watch(fake).flag)
assert.ok(!I.watch(fake.slice(1)).flag)
for(const source of ['all','priced','dk','bfo']){
 I.change('source',source)
 for(const group of ['division','age','experience','odds','length','year','style','spread']){
  I.change('group',group);valid(I.view())
 }
}
I.change('year','2025');I.change('source','dk')
assert.match(I.view(),/No matched/)
I.change('year','all');I.change('source','all')
for(const r of rows){
 assert(r.v.length===6&&r.v.every(p=>Number.isFinite(p)&&p>=0&&p<=1))
 assert(r.exp>=3&&r.t>='2025-01-01')
 const pair=[r.f.a,r.f.b].map(i=>I.earlier(roster[i],r.t,true))
 assert(pair.every(z=>z.bouts.every(b=>b.date<r.t)))
 const prof=pair.map(z=>Endurance.profile(z,roundDB))
 const back=I.components(I.inputs(pair[1],pair[0],r.t,r.n,prof.reverse()),1-r.v[4],fit)
 for(let i=0;i<6;i++)close(r.v[i]+back[i],1)
}
// New results without stored forecasts use the same date-cut model code.
const restored=fit.frozen,original=historyDB
fit.frozen={}
historyDB={...original}
const rebuilt=I.history()
assert.equal(rebuilt.length,rows.length)
for(const [i,item] of rows.entries())for(let j=0;j<6;j++)close(item.v[j],rebuilt[i].v[j])
fit.frozen=restored;historyDB=original
const eligible=all().filter(f=>sides(f).every(z=>z.s.n>=3))
assert(eligible.length>0)
board.origin='fresh';board.stale=false
const now=Date.now(),f={...eligible[0],asof:new Date(now-1000).toISOString(),date:new Date(now+86400000).toISOString(),book:'DraftKings',odds:[-125,110]}
const r=I.report(f)
assert(r.rows.length===7&&r.p>0&&r.p<1)
assert(r.flip.includes('%')||r.flip.includes('shift'))
assert.match(r.swing,/before the fight/)
assert.match(I.card(f),/Fight scenario/)
valid(I.card(f));valid(I.view())
assert.equal(I.report({...f,asof:new Date(now-181000).toISOString()}).market,null)
assert.equal(I.report({...f,odds:[100,0]}).market,null)
assert.equal(I.report({...f,book:'Unknown'}).market,null)
assert.equal(I.report({...f,manual:true}).market,null)
assert.equal(I.report({...f,source:'Unknown'}).market,null)
assert.equal(I.report({...f,aid:'999'}),null)
assert.equal(I.report({...f,state:'in'}).market,null)
assert.equal(I.report({...f,suspended:true}).market,null)
assert.equal(I.report({...f,saved:true}).market,null)
assert.equal(I.report({...f,odds:[118,151]}).market,null)
assert.equal(I.report({...f,date:new Date(now-10).toISOString()}).market,null)
for(const b of all())valid(I.card(b))
const live=init({board,historyDB,matrix,directory,roundDB})
const check=live.shadow(f,live.sides(f),live.forecast(f),now)
assert.equal(Object.keys(check).length,9)
for(const row of r.rows)close(check[row.name],row.p)
close(check['Fight-only blend'],r.raw)
close(check['Blend with market'],r.p)
const stale=live.shadow(f,live.sides(f),live.forecast(f),now+200000)
assert.equal(Object.keys(stale).length,7)
assert(!('Market' in stale))
const fight={pair:['Islam Makhachev','Justin Gaethje'].map(s=>resolve(s).i),date:'2026-12-25',rounds:3}
const classic=I.scenario(fight,['2019','2020']),peak=I.scenario(fight,['prime','prime'])
assert(peak.eraPair.every(z=>z.asOf===I.prime(roster[z.i])))
assert(classic.eraPair.every(z=>z.bouts.every(b=>b.date<=z.asOf)&&!z.current&&!z.fm))
assert.equal(classic.eraPair[0].asOf,'2019-12-31')
assert.equal(classic.eraPair[1].asOf,'2020-12-31')
assert.equal(post(peak),true)
function post(h){
 return h.eraPair.every(z=>Math.abs(z.elo-Math.max(...roster[z.i].bouts.map(b=>b.newElo)))<1e-8)
}
for(const z of [...classic.eraPair,...sides(fight)]){
 const d=I.dna(z)
 assert.equal(d.metrics.length,13)
 assert(d.metrics.every(m=>m.percentile==null||m.percentile>=0&&m.percentile<=1))
 valid(I.fighter(z))
}
const unavailable=roster.find(z=>!z.s.n)
assert.equal(I.dna(unavailable),null)
assert.equal(I.report({...fight,pair:[fight.pair[0],unavailable.i]}),null)
const pick=roster.find(z=>z.s.n===1)
assert.equal(I.report({...fight,pair:[fight.pair[0],pick.i]}).grade,'Limited')
const before=I.earlier(roster[fight.pair[0]],'2015-12-31')
assert.equal(preData(before).w,before.s.w)
// Validate prime snapshots for veterans across eras and weight classes, using
// independent earlier-only profiles. Reversing a pair must reverse the probability.
for(const whos of [['Petr Yan','Justin Gaethje'],['Islam Makhachev','Sean Strickland'],['Max Holloway','Alexander Volkanovski'],['Georges St-Pierre','Anderson Silva'],['Jon Jones','Daniel Cormier'],['Khabib Nurmagomedov','Conor McGregor']]){
 const g={...fight,pair:whos.map(w=>resolve(w).i)}
 const early=I.scenario(g,['prime','prime'])
 for(const a of early.eraPair){
  const reference=roster[a.i],expected=reference.bouts.filter(t=>t.date<=a.asOf)
  assert.deepEqual(a.s,Model.stats(expected))
  assert.deepEqual(a.recent,Model.stats(expected.slice(-5)))
  assert.equal(a.last,expected.at(-1).date)
  close(Model.age(a,g.date),Model.age(reference,a.asOf))
  assert(a.bouts.every(t=>t.date<=a.asOf))
 }
 for(const len of [3,5]){
  const m=theoretical(early,len),v=theoretical({...early,pair:early.pair.slice().reverse(),eraPair:early.eraPair.slice().reverse()},len)
  close(m.p+v.p,1)
  assert(m.p>0&&m.p<1)
  assert(m.weight.history.every((h,i)=>h.readings.every(q=>q.date<=early.eraPair[i].asOf)))
  const adj=theoretical(early,len,{scenario:{use:true,alt:.8,cage:1,weight:0,adjust:[{short:.75,camp:-1,prep:-1},{short:0,camp:1,prep:1}]}})
  assert(Math.abs(adj.p-m.p)>.0001)
 }
}
const a=theoretical(fight,3),b=theoretical(classic,3)
assert(Math.abs(a.p-b.p)>.001)
for(const candidate of [fight,classic,peak]){
 const cfg={count:10000}
 const m=[3,5].map(n=>experiment(candidate,n,cfg,17))
 valid(I.branches(candidate,m))
 for(const r of m){
  const back={...candidate,pair:candidate.pair.slice().reverse(),eraPair:candidate.eraPair?.slice().reverse()}
  const rev=theoretical(back,r.len)
  close(r.p+rev.p,1)
  for(const kind of ['lost','td','kd','combo','fade']){
   const state=I.applyRound(r.m,0,kind)
   const reversed=I.applyRound(rev,1,kind)
   close(state.p,reversed.p)
   assert(state.p>=0&&state.p<=1&&state.finish>=0&&state.finish<=1)
   if(kind==='lost'||kind==='fade')assert(state.p<state.prior)
  }
  // Check a mixed two-round scenario against the live model directly, not
  // just a mirrored invocation of the new wrapper.
  const mix={score:-1,score2:-2,td0:2,td1:4,kd0:1,kd1:2,fade0:55,fade1:15}
  const run=I.combine(r.m,mix)
  const expected=OctagonMath.update(I.fade(r.m,0,.4),2,[{td:2,kd:1},{td:4,kd:2}],-3)
  assert.equal(run.done,2)
  close(run.p,expected.p)
  close(run.finish,expected.finish)
  close(run.prior,OctagonMath.conditional(r.m,2).p)
  close(run.p+I.combine(rev,{score:1,score2:2,td0:4,td1:2,kd0:2,kd1:1,fade1:55,fade0:15}).p,1)
  close(I.combine(r.m,{fade0:35,fade1:35}).p,run.prior)
  close(I.combine(r.m,{score:-1,td1:2}).p,I.applyRound(r.m,0,'combo').p)
  close(I.combine(r.m,{score:-1,td1:2}).p,OctagonMath.update(r.m,1,[{td:0,kd:0},{td:2,kd:0}],-1).p)
  close(I.combine(r.m,{td1:99,kd0:-3,score:5}).p,OctagonMath.conditional(r.m,1).p)
  I.alter('reset')
  for(const [key,value] of Object.entries(mix))I.alter(key,String(value))
  assert.match(el('mi-states').innerHTML,/start of R3/)
  assert.ok(el('mi-states').innerHTML.includes(pct(run.p)))
  assert.match(el('mi-states').innerHTML,/Effect of each assumption/)
  I.alter('at','1')
  assert.match(el('mi-states').innerHTML,/start of R2/)
  assert.doesNotMatch(el('mi-states').innerHTML,/Round 2 score/)
  I.jump(1,'fade')
  assert.match(el('mi-states').innerHTML,/start of R3/)
  const faded=I.fade(r.m,0,.35)
  assert.deepEqual(faded.hazards.slice(0,2),r.m.hazards.slice(0,2))
  faded.hazards.forEach(row=>close(Model.sum(row),1))
 }
}
simPair=fight.pair
active='sim'
valid(simView())
for(const [key,value] of Object.entries({trials:1000,stand:0,grap:0,pace:0,nrounds:0,weightMode:'auto','mi-era-0':'prime','mi-era-1':'2019'}))el(key).value=String(value)
assert.equal(simulate(true),true)
valid(el('runs').innerHTML)
assert.match(el('runs').innerHTML,/Fighter DNA|What changes after the bell/)
assert.match(el('runs').innerHTML,/2019-12-31/)
assert(!el('runs').innerHTML.includes('Hypothetical matchups use age today'))
const q=I.comparable(fight,3,'Lightweight')
assert(q.length>0&&q.length<=5)
assert(q.every(({r})=>r.n===3&&r.div==='Lightweight'&&r.t<'2026-12-25'&&!fight.pair.includes(r.f.a)&&!fight.pair.includes(r.f.b)))
console.log('Intelligence verified',rows.length,'test bouts,',priced.length,'priced,',eligible.length,'current pairs,',q.length,'comparables. All models, slices, weights, evidence gates, 13 DNA dimensions, prime, era isolation and round scenarios passed.')
`
const init=Function(irlFightModel(read)+';return irlFightModel')()
Function('document','payload','assert','init',app.slice(0,app.indexOf('function trimBoard'))+test)(doc,payload,assert,init)
