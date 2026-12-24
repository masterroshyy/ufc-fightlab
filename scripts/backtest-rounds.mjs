// Refit with: node scripts/train.mjs && node scripts/backtest-rounds.mjs
// Python 3 with NumPy, scipy, scikit-learn. No network calls. The 2024+
// replay is scored once the stop and decision fits have been frozen.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
const read=n=>fs.readFileSync('src/'+n,'utf8'),parse=n=>JSON.parse(read(n+'.json'))
const {Model,Endurance,FightWeight}=Function(['model.js','weight.js','endurance.js'].map(read).join('\n;')+';return {Model,Endurance,FightWeight}')()
const scales=parse('weighins'),db=parse('history'),rounds=parse('rounds'),weights=parse('weights'),cut='2024-01-01'
const train={stops:[],decisions:[]},pending=[],excluded={},test=new Set()
let trained=0
const reason=(f,m)=>/road to ufc/i.test(db.events[f.e].name)?'Road to UFC':![3,5].includes(f.n)?'Other scheduled length':!f.w?'Draw or no contest':m<0?'DQ or other method':''
Model.build(db,(a,b,f,date,m)=>{
 if(reason(f,m))return
 if(date>=cut&&Math.min(a.s.n,b.s.n)<3)return
 assert(!a.bouts.some(r=>r.date>=date)&&!b.bouts.some(r=>r.date>=date))
 const base=Model.forecast(a,b,f.n,f.div,date,weights)
 base.weight=FightWeight.context([a,b].map(z=>FightWeight.history(z,null,scales)),FightWeight.limit(f.div))
 const pair=[a,b].map(z=>Endurance.profile(z,rounds))
 if(date>=cut){
  test.add(f.id);pending.push({f,base,pair})
  return
 }
 const data=Endurance.design(pair,base,f.n)
 for(let i=0;i<f.r;i++)train.stops.push([data.rows[i],i===f.r-1&&m<2?(f.w===1?m:m+2):4])
 if(m===2)train.decisions.push([data.decision,+(f.w===1)])
 trained++
})
const fit=JSON.parse(execFileSync('python3',['scripts/fit-rounds.py'],{input:JSON.stringify(train),env:{...process.env,OPENBLAS_NUM_THREADS:'1',OMP_NUM_THREADS:'1'},maxBuffer:130e6}))
console.log({trained,rounds:train.stops.length,cards:train.decisions.length})
for(const f of db.fights){
 if(db.events[f.e].date<cut||test.has(f.id))continue
 const k=reason(f,Model.classify(f.method))||'Under three prior measured bouts'
 excluded[k]=(excluded[k]||0)+1
}
const rows=pending.map(({f,base,pair})=>{
 const {p,remaining,methods,timing}=Endurance.predict(pair,base,f.n,fit)
 const swapped={p:1-base.p,m:base.m.slice().reverse(),weight:{vectors:base.weight.vectors.slice().reverse()}}
 const back=Endurance.predict(pair.slice().reverse(),swapped,f.n,fit)
 assert(Math.abs(back.p+p-1)<1e-10&&Math.abs(Model.sum(methods)-1)<1e-10)
 assert(Math.abs(Model.sum(timing)+methods[2]-1)<1e-10)
 const {usual,limit,medians}=base.weight
 return {id:f.id,p,base:base.p,methods,timing,remaining,usual,limit,medians}
})
const report={trained,excluded,through:db.events.at(-1).date,rows,atRisk:train.stops.length,decisions:train.decisions.length}
fs.writeFileSync('src/round-fit.json',JSON.stringify(fit))
fs.writeFileSync('src/replay.json',JSON.stringify(report))
console.log(excluded)
const info=new Map(db.fights.map(f=>[f.id,f]))
for(const [key,select] of Object.entries({all:()=>true,three:r=>info.get(r.id).n===3,five:r=>info.get(r.id).n===5,cross:r=>r.usual.every(Boolean)&&r.usual[0]!==r.usual[1]})){
 const sample=rows.filter(select), n=sample.length
 const score=name=>{
  const vals=sample.map(row=>({y:info.get(row.id).w===1,p:row[name]}))
  return {n,correct:vals.filter(r=>(r.p>=.5)===r.y).length,brier:Model.sum(vals.map(r=>(r.p-r.y)**2))/n}
 }
 console.log(key,score('p'),score('base'))
}
