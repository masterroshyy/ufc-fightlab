import assert from 'node:assert/strict'
import worker from './test-client.mjs'
const read=async path=>(await worker.fetch(new Request('https://test/'+path),{},{})).json()
const payload=await Promise.all(['markets','history','matrix','roster','moves','rounds','news'].map(n=>read('api/'+n)))
const script=await (await worker.fetch(new Request('https://test/app.js'),{},{})).text()
const doc={querySelector:()=>null,getElementById:id=>({innerHTML:'',value:''})}
const tests=`
;[board,historyDB,matrix,directory,movement,roundDB,newsDB]=payload
sdIndex=extras.sdIndex;mapData()
assert.ok(newsDB.articles.length>=10)
for(const page of [newsView,marketsView,movementView,simView,auditView,hedgeView,journalView]){
 const html=page()
 assert(html.length>200&&!/NaN|undefined/.test(html),page.name)
}
const testSet=FightReplay.rows()
assert.equal(testSet.length,replayData.rows.length)
const samples=[0,3,5].map(n=>FightReplay.score(testSet.filter(r=>!n||r.f.n===n)))
console.log('Winner counts',samples.map(t=>[t.correct,t.n]))
const scored=returnTest().summary
console.log('Moneyline test',scored)
let earlier=0,changed=0,longer=0,shorter=0
const byId=new Map(testSet.map(r=>[r.id,r]))
Model.build(historyDB,(a,b,f,t)=>{
 const expected=byId.get(f.id)
 if(!expected)return
 const base=Model.forecast(a,b,f.n,f.div,t,weights)
 const pair=[a,b].map(z=>Endurance.profile(z,roundDB))
 base.weight=FightWeight.context([a,b].map(z=>FightWeight.history(z,null,scaleLedger)),FightWeight.limit(f.div))
 assert(base.weight.history.every(h=>h.readings.every(r=>r.date<t)))
 const pred=Endurance.predict(pair,base,f.n,roundFit)
 assert(Math.abs(expected.p-pred.p)<1e-10)
 assert(Math.abs(expected.base-base.p)<1e-10)
 earlier++
})
assert.equal(earlier,testSet.length)
for(const f of all()){
 const x=theoretical(f,3),y=theoretical(f,5)
 if(Math.abs(x.p-y.p)>1e-7)changed++
 if(x.p>y.p)shorter++;else longer++
 assert.equal(y.weight.limit,FightWeight.limit(f.division))
 for(const m of [x,y]){
  assert(m.hazards.every(h=>Math.abs(Model.sum(h)-1)<1e-10))
  assert(Math.abs(Model.sum(m.methods)-1)<1e-10)
  assert(Math.abs(Model.sum(m.timing)+m.methods[2]-1)<1e-10)
 }
}
console.log('Different 3/5 forecasts for booked pairs',changed,all().length,shorter,longer)
assert(changed>0&&shorter>0&&longer>0)
const f={date:'2026-12-23',pair:['Merab Dvalishvili','Sean OMalley'].map(x=>resolve(x).i)}
for(const len of [3,5]){
 const r=experiment(f,len,{count:100000,u:0,v:0,t:0},319)
 console.log('Merab',len,r.p,r.m.remaining.map(n=>pct(n)).join('/'))
 assert(Math.abs(r.wins[0]/r.count-r.p)<.009)
 assert(r.ends.every((v,i)=>Math.abs(v/r.count-r.m.timing[i])<.009))
}
const target={date:f.date,pair:['Islam Makhachev','Ilia Topuria'].map(x=>resolve(x).i)}
const scenario=(s)=>theoretical(target,5,{weight:s})
const opp=(p)=>scenario({kind:'open',mass:p}).p
assert(opp([200,155])>opp([155,200]))
assert(scenario({kind:'155'}).p!==scenario({kind:'170'}).p)
assert.equal(scenario({kind:'custom',cap:161}).weight.limit,161)
for(let n of [100,-120,250,-300,125,-111,1600,-2300])for(let gross of [100.1,105.01,125.5,210,302.4,400.9]){
 const h=hedgeMath(100,gross,n,null,.01)
 let best=-Infinity
 for(let c=0;c<=gross*100+1;c++)best=Math.max(best,Math.min(Math.round(gross*100)-10000-c,Math.floor(c*(n>0?n:100)/(n>0?100:-n))-10000))
 assert(Math.abs(h.possible-best/100)<1e-8)
 assert.equal(h.range,h.possible>=.01)
}
assert.equal(hedgeMath(100,250,110,null,.01).minimum,30.95)
assert(hedgeMath(100,150,-180,null,.01).minimum<0)
assert(!hedgeMath(50,100,75,null))
for(const size of [2,3]){
 TicketLab.state.group=size+' legs'
 const z=TicketLab.candidates([1,2,3,4].flatMap(id=>[.51,.6].map(p=>({id,p,d:2}))))
 assert(z.length>0)
 for(const s of z)assert(new Set(s.legs.map(l=>l.id)).size===size)
}
console.log('Parity, mass, round, ticket and hedge checks passed.')
`
Function('document','payload','assert',script.slice(0,script.indexOf('function trimBoard'))+tests)(doc,payload,assert)

