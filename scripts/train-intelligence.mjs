// Run from repository root after training the existing pre-2024 survival model.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
const read=k=>fs.readFileSync('src/'+k,'utf8'), data=k=>JSON.parse(read(k+'.json'))
const code=['model','weight','endurance'].map(k=>read(k+'.js')).join('\n;')
const first=read('intelligence.js').split('// TRAINING BOUNDARY')[0]
const {Model,Endurance,I}=Function(code+';'+first+'return {inputs,components,optimize,noMargin,tree}})();return {Model,Endurance,I:Intelligence}')()
const history=data('history'),rounds=data('rounds'),replay=data('replay'),weights=data('weights')
const matched=new Map(weights.cases.map(r=>[r[0],r]))
const roundPs=new Map(replay.rows.map(r=>[r.id,r.p])), training=[],dev=[],test=[]
Model.build(history,(a,b,f,t,m)=>{
 if(![3,5].includes(f.n)||m<0||/road to ufc/i.test(history.events[f.e].name))return
 assert(a.bouts.every(r=>r.date<t)&&b.bouts.every(r=>r.date<t))
 const x={...I.inputs(a,b,t,f.n,[a,b].map(z=>Endurance.profile(z,rounds))),y:+(f.w===1)}
 if(t<'2024-01-01')return training.push(x)
 if(Math.min(a.s.n,b.s.n)<3)return
 const q=matched.get(f.id)
 const age=z=>Math.floor(Model.age(z,t)??-1),style=z=>['Unclassified','Striker','Balanced','Grappler'].indexOf(z.style)
 const z={...x,id:f.id,ids:[a.id,b.id],meta:[Math.min(a.s.n,b.s.n),age(a),age(b),style(a),style(b)],t,p:roundPs.get(f.id),m:q?I.noMargin(q[2],q[3]):null}
 assert.ok(z.p>0&&z.p<1)
 ;(t<'2025-01-01'?dev:test).push(z)
})
const fit=JSON.parse(execFileSync('python3',['scripts/fit-intelligence.py'],{input:JSON.stringify(training),env:{...process.env,OPENBLAS_NUM_THREADS:'1',OMP_NUM_THREADS:'1'},maxBuffer:2e7}))
for(const [i,p] of fit.check.entries())assert(Math.abs(p-Model.sig(Model.sum(fit.trees.map(tree=>I.tree(tree,training[i].x)))))<1e-8)
delete fit.check
const scored=dev.map(r=>({p:I.components(r,r.p,fit),y:r.y,m:r.m}))
const priced=scored.filter(r=>r.m!=null).map(r=>({...r,p:[...r.p,r.m]}))
Object.assign(fit,{version:'2.0',released:'2026-12-25',trained:training.length,tuned:dev.length,priced:priced.length,
 offline:I.optimize(scored),open:I.optimize(priced)})
// Cache strictly pre-fight values for the original replay. Rebuild new bouts on archive refresh.
fit.frozen={}
const check=test.map(r=>{const v=I.components(r,r.p,fit)
 fit.frozen[r.id]=[...r.ids,...r.meta,...v.filter((_,j)=>j!==4).map(p=>Math.round(p*1e9))]
 return {...r,raw:Model.dot(v,fit.offline),blend:r.m==null?null:Model.dot([...v,r.m],fit.open)}})
const score=rs=>Object.fromEntries(['p','raw','m','blend'].map(k=>[k,rs.every(r=>r[k]!=null)?Model.sum(rs.map(r=>(r[k]-r.y)**2))/rs.length:null]))
console.log('Pre-2024',training.length,'2024',dev.length,priced.length,'2025+',test.length,'weights',fit.offline,fit.open)
console.log('Held-out Brier',score(check),'same priced fights',score(check.filter(r=>r.m!=null)))
fs.writeFileSync('src/intelligence-data.json',JSON.stringify(fit)+'\n')
