// Offline rendering and interaction checks. No user data, network or built worker.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const source=readFileSync(new URL('../src/studio.js',import.meta.url),'utf8')
const create=new Function('document','localStorage','modal',`
 const num=String,esc=String,sub=String,last=String,sides=f=>f,when=t=>t
 const dec=x=>x>0?1+x/100:1-100/x, pct=x=>(x*100).toFixed(1)+'%'
 ${source}
 return Studio
`)
const button=pref=>({dataset:{pref},setAttribute(name,value){this[name]=value}})
const prefs=['volt','ice','gold','compact','normal'].map(button)
const memory=new Map(),store={setItem:(k,v)=>memory.set(k,v),getItem:k=>memory.get(k)}
function open(){
 const documentElement={dataset:{}}
 const app=create({documentElement},store,{querySelectorAll:()=>prefs})
 return {app,view:documentElement.dataset}
}
const {app,view}=open()
assert.deepEqual(view,{scheme:'volt',density:'normal'})
for(const key of ['ice','gold','compact','invalid'])app.choose(key)
assert.deepEqual(view,{scheme:'gold',density:'compact'})
assert.deepEqual(prefs.filter(p=>p['aria-pressed']==='true').map(p=>p.dataset.pref),['gold','compact'])
assert.deepEqual(open().view,view)
app.choose('normal')
assert.equal(open().view.density,'normal')
for(const value of ['{','{"key":"bogus","compact":"true"}']){
 memory.set('fightlab-appearance',value)
 assert.deepEqual(open().view,{scheme:'volt',density:'normal'})
}

const asof='2026-12-01T14:00:00Z'
const odds={book:'DraftKings',a:100,b:200,draw:250,asof}
const model={probs:[.47,.31,.22],runs:10000,draws:true}
const team=(q,m=model,sim=false)=>app.teamProb({odds:q},m,sim)
for(const q of [null,{...odds,a:null},{...odds,b:-99},{...odds,b:120.5},{...odds,draw:undefined},{...odds,asof:'bad'},{...odds,book:'Other'}])assert.equal(team(q),'')
assert.equal(team(odds,model,true),'')
assert.equal(team(odds,{...model,draws:false}),'')
for(const q of [[],[110],[110,-130,220],[110,0],[110,NaN]])assert.equal(app.moneyline(.6,q,asof),'')
function check(html,expected,rounded){
 const dataset=Object.fromEntries([...html.matchAll(/data-(model|book|source|caption)="([^"]*)"/g)].map(m=>[m[1],m[2]]))
 const book=dataset.book.split(',').map(Number)
 const close=(a,b)=>assert(Math.abs(a-b)<1e-10)
 close(book.reduce((a,b)=>a+b),1)
 expected.forEach((p,i)=>close(p,book[i]))
 const bars=[...html.matchAll(/data-i="(\d+)"/g)].map(m=>({dataset:{i:m[1]},style:{}}))
 assert.deepEqual(bars.map(x=>+x.dataset.i),expected.length===3?[0,2,1]:[0,1])
 const buttons=[button(),button()],numbers=[{},{}],draw=book.length===3?{}:null,origin={}
 const root={querySelectorAll:q=>q==='.ds-number'?numbers:bars,querySelector:q=>q==='.ds-draw'?draw:origin}
 const wrap={dataset,closest:()=>root,querySelectorAll:()=>buttons}
 for(const mode of [1,0]){
  app.switchBasis({closest:()=>wrap},mode)
  const values=(mode?dataset.book:dataset.model).split(',').map(Number)
  bars.forEach(x=>close(parseFloat(x.style.width),values[x.dataset.i]*100))
  assert.equal(buttons[mode]['aria-pressed'],'true')
  assert.equal(origin.textContent,mode?dataset.source:dataset.caption)
  assert.deepEqual(numbers.map(x=>x.textContent),mode?rounded.slice(0,2):values.slice(0,2).map(x=>(100*x).toFixed(1)+'%'))
  if(draw)assert.equal(draw.textContent,mode?'Draw '+rounded[2]:'Draw 22.0%')
 }
}
check(app.moneyline(.621,[-150,135],asof),[141/241,100/241],['58.5%','41.5%'])
check(team(odds),[21/47,14/47,12/47],['44.7%','29.8%','25.5%'])
check(team({...odds,a:-110,b:-110,draw:null},{...model,draws:false,probs:[.56,.44]}),[.5,.5],['50.0%','50.0%'])

const html=app.methodsDisplay(['A','B'],{p:.6,m:[[.5,.3,.2],[.25,.25,.5]]})
const totals=[...html.matchAll(/data-percent="([\d.]+)%"/g)].map(m=>+m[1])
assert.deepEqual(totals,[68,40,28,32])
assert.equal(totals.slice(1).reduce((a,b)=>a+b),100)
const rows=[...html.matchAll(/<b>([\d.]+)%<\/b><b>([\d.]+)%<\/b>/g)]
assert.deepEqual([1,2].map(i=>rows.reduce((n,m)=>n+Number(m[i]),0)),[60,40])
assert.deepEqual(rows.map(m=>+m[1]+ +m[2]),totals.slice(1))
assert.match(app.methodsDisplay([],null),/unavailable/i)
console.log('Studio preferences, normalized two- and three-way prices, exclusions and method probabilities passed.')
