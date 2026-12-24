import fs from 'node:fs'
import {execFileSync} from 'node:child_process'
const M=Function(fs.readFileSync('src/model.js','utf8')+';return Model')()
const db=JSON.parse(fs.readFileSync('src/history.json'))
let train=[],test=[]
let {list}=M.build(db,(a,b,f,date,m)=>{
 let z=f.w===1?a:b,q=z===a?b:a
 ;(date<'2024-01-01'?train:test).push({date,x:M.features(a,b,date),y:+(f.w===1),m,mx:M.methodFeatures(z,q,f.n,f.div,date),experience:Math.min(a.s.n,b.s.n),id:f.id})
})
const out=JSON.parse(execFileSync('python3',['-c',`
import numpy as np, json,sys
from sklearn.linear_model import LogisticRegression
tr=json.load(sys.stdin)
x=np.array([i['x'] for i in tr])
y=np.array([i['y'] for i in tr])
w=LogisticRegression(C=.04,fit_intercept=False,tol=1e-9).fit(x,y).coef_[0]
tr=[i for i in tr if i['m']>=0]
k=LogisticRegression(C=.08,fit_intercept=False,tol=1e-8).fit([i['mx'] for i in tr],[i['m'] for i in tr]).coef_
print(json.dumps({'win':w.tolist(),'method':k.tolist()}))
`],{input:JSON.stringify(train),maxBuffer:20e6}))
let summarize=cases=>{
 let n=cases.length,w=0,brier=0,log=0,right=0,cm=0,confidence=0,elo=0
 for(let {x,y,mx,m} of cases){
  let p=M.sig(M.dot(x,out.win)),u=out.method.map(c=>M.dot(mx,c)); w+=+(p>=.5)===y?1:0
  if(m>=0){right+=+(u.indexOf(Math.max(...u))===m);cm++}
  brier+=(p-y)**2;log-=Math.log(y?p:1-p);confidence+=Math.max(p,1-p);elo+=+(x[0]>=0)===y?1:0
 }
 return {n,correct:w,acc:w/n,brier:brier/n,log:log/n,conf:confidence/n,methodAcc:right/cm,elo:elo/n}
}
let stats={total:summarize(test),trained:train.length,through:test.at(-1).date,byYear:[2024,2025,2026].map(y=>summarize(test.filter(z=>z.date.startsWith(y)))),bins:[50,55,60,65,70,75].map((i,k)=>summarize(test.filter(z=>{let p=M.sig(M.dot(z.x,out.win)),c=100*Math.max(p,1-p);return c>=i&&(k===5||c<i+5)}))),low:summarize(test.filter(z=>z.experience<3)),high:summarize(test.filter(z=>z.experience>=3))}
console.log(stats);out.stats=stats
fs.writeFileSync('src/weights.json',JSON.stringify(out))
const older=JSON.parse(fs.readFileSync('src/benchmark.json')),dk=JSON.parse(fs.readFileSync('src/benchmarkDK.json')),all={...older,...dk}
let matches=test.filter(z=>all[z.id]).map(z=>{let p=M.sig(M.dot(z.x,out.win));return [z.id,+p.toFixed(6),...all[z.id],dk[z.id]?1:0]})
out.cases=matches;fs.writeFileSync('src/weights.json',JSON.stringify(out));console.log(matches.length,'opening odds')
let n=0,profit=0,fav=0,bs=0,ours=0
for(let [id,p,o,y] of matches){let w=db.fights.find(z=>z.id===id).w===1,da=o>0?1+o/100:1-100/o,dbb=y>0?1+y/100:1-100/y,pr=dbb/(da+dbb);fav+=+(w===(pr>.5));bs+=(pr-w)**2;ours+=(p-w)**2;if(p-1/da>=.05||1-p-1/dbb>=.05){n++;profit+=((p-1/da>=.05?w*da:(!w)*dbb)-1)}}
console.log({n,profit,fav,bs:bs/matches.length,ours:ours/matches.length})
