import worker from './test-client.mjs'
import assert from 'node:assert/strict'
const get=async p=>(await worker.fetch(new Request('https://local/api/'+p),{},{})).json()
const [a,b,c,d,e,g]=await Promise.all(['markets','history','matrix','roster','moves','rounds'].map(get))
let js=await (await worker.fetch(new Request('https://local/app.js'),{},{})).text()
let doc={getElementById:n=>({innerHTML:'',value:({nrounds:0,trials:1e4,stand:0,grap:0,pace:0})[n]}),querySelector:()=>null}
const test=`
board=a;historyDB=b;matrix=c;directory=d;movement=e;roundDB=g;sdIndex=extras.sdIndex;mapData()
const field=roster.filter(isListed)
assert(field.length>650)
let pairs=0,sims=0
for(const [i,z] of field.entries()){
 let q=field[(i+1)%field.length]
 let f={pair:[z.i,q.i],date:'2026-12-23',division:divname(z)}
 assert(z.id&&q.id&&z.id!==q.id&&z.fm&&extras.priors[z.id],z.name)
 if(z.s.n<3)assert(sdIndex[z.id],z.name+' lacks second source')
 for(let len of [3,5]){
  let cfg={count:1000,u:0,v:0,t:0,extra:z.s.n>=3&&q.s.n>=3}
  const r=experiment(f,len,cfg,11),swapped=theoretical({...f,pair:f.pair.slice().reverse()},len,cfg.extra)
  assert(Math.abs(r.p+swapped.p-1)<1e-10)
  assert.equal(Model.sum(r.joint.flat(2)),r.count)
  let total=r.count
  for(let i=0;i<=len;i++){
   const at=clockNumbers(r,i)
   assert.equal(at.total,total);assert.equal(Model.sum(at.wins),total)
   if(i<len)total-=r.ends[i];else assert.equal(total,r.decisions)
  }
  const html=clockView(f,[r],cfg,11)
  assert(!/NaN|undefined/.test(html),z.name)
  sims+=cfg.count
 }
 pairs++
}
for(let [x,y] of [['Max Holloway','Alexander Volkanovski'],['Hu Yong','Mateus Soares'],['Islam Makhachev','Ilia Topuria']]){
 let u=resolve(x),v=resolve(y)
 assert(u&&v)
 simPair=[u.i,v.i];simF=null
 let view=simView()
 for(let k of Object.keys(paceMetrics)){
  paceMetric=k
  assert(!/undefined|NaN/.test(paceChart(u,v,g)))
 }
 simulate()
 assert.equal(clocks.length,2)
 assert(!/undefined|NaN/.test(view))
 if(x==='Max Holloway')assert(view.includes('Previous meetings'))
}
let t=performance.now()
for(let len of [3,5]){
 const r=experiment(simulated(),len,{count:1000000,u:0,v:0,t:0,extra:false},123)
 assert.equal(Model.sum(r.ends)+r.decisions,1000000);assert.equal(Model.sum(r.wins),1000000)
 console.log(len,r.wins,r.ends,r.decisions)
}
console.log('Milliseconds for two million trials',Math.round(performance.now()-t))
console.log({pairs,sims,thin:field.filter(z=>z.s.n<3).length,debutants:field.filter(z=>z.bouts.length===0).length,rank:field.filter(z=>z.current.rank===0).length})
`
Function('a','b','c','d','e','g','document','assert',js.slice(0,js.indexOf('function trimBoard'))+test)(a,b,c,d,e,g,doc,assert)
