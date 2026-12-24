import fs from 'node:fs'
import {execFileSync} from 'node:child_process'
let read=p=>fs.readFileSync('src/'+p,'utf8')
let db=JSON.parse(read('history.json')), weights=JSON.parse(read('weights.json'))
const {Model,LengthModel}=Function(read('model.js')+';'+read('length.js')+';return {Model,LengthModel}')()
let train=[],test=[]
Model.build(db,(a,b,f,t,m)=>{
 if(f.n!==5)return
 let row={y:+(f.w===1),x:LengthModel.input(a,b,t),base:Model.dot(Model.features(a,b,t),weights.win)}
 ;(t<'2024-01-01'?train:test).push(row)
})
let coefs=JSON.parse(execFileSync('python3',['-c',`
import numpy as np, json,sys
data=json.load(sys.stdin)
x=np.array([i['x'] for i in data])
y=np.array([i['y'] for i in data])
base=np.array([i['base'] for i in data])
b=np.zeros(x.shape[1])
for i in range(25):
 p=1/(1+np.exp(-base-x@b))
 h=(x.T*(p*(1-p)))@x+np.eye(len(b))*160
 b+=np.linalg.solve(h,x.T@(y-p)-160*b)
print(json.dumps(list(b)))
`],{input:JSON.stringify(train)}))
let brier=plus=>Model.sum(test.map(r=>(r.y-Model.sig(r.base+(plus?Model.dot(r.x,coefs):0)))**2))/test.length
let result={coefs,n:train.length,test:test.length,unadjusted:brier(false),adjusted:brier(true)}
console.log(result)
weights.lengthModel=result;fs.writeFileSync('src/weights.json',JSON.stringify(weights))
