// Offline rendering and interaction checks. No user data, network or built worker.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const source=readFileSync(new URL('../src/studio.js',import.meta.url),'utf8')
const create=new Function('document','accountStorage','modal',`
 const popup=(title,body)=>{modal.body=body},btn=(label)=>label
 const num=String,esc=String,sub=String,last=String,sides=f=>f,when=t=>t
 const dec=x=>x>0?1+x/100:1-100/x, pct=x=>(x*100).toFixed(1)+'%'
 ${source}
 return Studio
`)
const button=pref=>({dataset:{pref},setAttribute(name,value){this[name]=value}})
const groupIds=['classic','vivid','cyber','gothic','terra']
const additions=['afterglow','canopy','foundry','prism','noir',
 'miami','solar','nitro','sakura','arcade','regatta','dune','ultraviolet','racing','inferno',
 'ghostwire','terminal','overdrive','ionstorm','hologram','synthwave','reactor','lasergrid','mainframe','cryo',
 'bloodrose','cathedral','gargoyle','absinthe','reliquary','widow','vespers','ossuary','nightshade','candlelit',
 'aurora','alpenglow','tidepool','redwood','bluehour','firefly','lotus','mesa','alpine','saltflats']
const schemes=['oxblood','slate','volt','ice','gold',...additions]
// Check normal text and small labels against each base dashboard surface.
const distinct=new Set()
const styles=readFileSync(new URL('../src/studio.css',import.meta.url),'utf8')
function luminance(hex){
 const [r,g,b]=hex.match(/../g).map(pair=>parseInt(pair,16)/255)
  .map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4)
 return .2126*r+.7152*g+.0722*b
}
for(const scheme of ['oxblood','slate',...additions]){
 const rule=styles.split(':root[data-scheme='+scheme+']')[1].split('}')[0]
 const l=Object.fromEntries(Array.from(rule.matchAll(/--([\w-]+):#([a-f0-9]{6})\b/gi),m=>[m[1],luminance(m[2])]))
 for(const ink of ['fg','soft','m','sp-pale'])for(const surface of ['bg','panel','card','ds-light','ds-glass']){
  assert((l[ink]+.05)/(l[surface]+.05)>=7,scheme+' '+ink+' on '+surface)
 }
 if(additions.includes(scheme)){
  assert(rule.includes('.ds-scheme[data-pref='+scheme+']'))
  const pair=[l.g,l.p].sort().join('-')
  assert(!distinct.has(pair),scheme+' repeats an existing chart pair')
  distinct.add(pair)
  if(schemes.indexOf(scheme)>=20){
   assert.equal(l.sky,l.p,scheme+' preview must match its sports matchup colors')
   assert(styles.slice(styles.indexOf(':root:is([data-scheme=afterglow]'),styles.indexOf('/* Sports use')).includes('[data-scheme='+scheme+']'))
  }
  const draw=styles.split(':root[data-scheme='+scheme+'] .sp{--p:#')[1]?.slice(0,6)
  assert(draw,scheme+' sports draw color')
  l.draw=luminance(draw)
  assert.equal(new Set([l.g,l.sky,l.draw]).size,3,scheme+' three distinct outcomes')
  for(const accent of ['g','p','sky','red','draw'])for(const surface of ['bg','panel','card','ds-light','ds-glass']){
   const ratio=(l[accent]+.05)/(l[surface]+.05)
   assert(ratio>=4.5,scheme+' '+accent+' on '+surface+' = '+ratio)
  }
  assert((l.g+.05)/(luminance('0a131c')+.05)>=7,scheme+' primary button')
 }
}
const prefs=[...schemes,'compact','normal'].map(button)
const memory=new Map(),store={setItem:(k,v)=>memory.set(k,v),getItem:k=>memory.get(k)}
function open(account,storage=store){
 const documentElement={dataset:account?{account}:{}}
 const modal={querySelectorAll:()=>prefs}
 const app=create({documentElement},storage,modal)
 return {app,view:documentElement.dataset,modal}
}
for(const [account,scheme] of [['chris','slate'],['triage','oxblood'],['zach','gold']]){
 assert.deepEqual(open(account).view,{account,scheme,density:'normal'})
 assert.equal(open(account,{getItem:()=>{throw Error('Storage unavailable')}}).view.scheme,scheme)
 const saved={getItem:()=>'{"key":"ice","compact":true}'}
 assert.deepEqual(open(account,saved).view,{account,scheme:'ice',density:'compact'})
}
const {app,view,modal}=open()
app.settings()
assert.deepEqual([...modal.body.matchAll(/class="ds-scheme"[^>]*data-pref="([^"]+)"/g)].map(m=>m[1]),schemes)
assert.deepEqual(view,{scheme:'oxblood',density:'normal'})
assert.match(modal.body,/data-group="classic" aria-label="Classic colors">/)
assert.match(modal.body,/data-group="vivid" aria-label="Vivid colors" hidden>/)
assert.equal(new Set(schemes).size,50)
const lists=[...modal.body.matchAll(/data-group="([a-z]+)" aria-label="[^"]+"( hidden)?>([\s\S]*?)<\/div>/g)]
assert.deepEqual(lists.map(m=>m[1]),groupIds)
for(const [index,list] of lists.entries()){
 assert.equal(!!list[2],index!==0)
 assert.deepEqual([...list[3].matchAll(/data-pref="([^"]+)"/g)].map(m=>m[1]),schemes.slice(index*10,index*10+10))
 assert.equal((list[3].match(/class="ds-preview"/g)||[]).length,10)
}
const tabs=groupIds.map(id=>({...button(),dataset:{collection:id}}))
const groups=groupIds.map(id=>({dataset:{group:id}}))
const selectors=modal.querySelectorAll
modal.querySelectorAll=q=>q==='[data-collection]'?tabs:groups
for(const id of [...groupIds.slice(1),'classic']){
 app.showCollection(id)
 assert.deepEqual(groups.filter(g=>!g.hidden).map(g=>g.dataset.group),[id])
 assert.deepEqual(tabs.filter(t=>t['aria-pressed']==='true').map(t=>t.dataset.collection),[id])
 assert.equal(view.scheme,'oxblood')
}
modal.querySelectorAll=selectors
for(const key of schemes){
 app.choose(key)
 const again=open()
 assert.deepEqual(again.view,{scheme:key,density:'normal'})
 again.app.settings()
 const visible=again.modal.body.match(/data-group="([a-z]+)" aria-label="[^"]+">/)[1]
 assert.equal(visible,groupIds[Math.floor(schemes.indexOf(key)/10)])
 assert.deepEqual([...again.modal.body.matchAll(/class="ds-scheme" aria-pressed="true" data-pref="([^"]+)"/g)].map(m=>m[1]),[key])
 app.choose('compact')
 assert.deepEqual(open().view,{scheme:key,density:'compact'})
 app.choose('normal')
}
for(const key of ['ice','gold','compact','invalid'])app.choose(key)
assert.deepEqual(view,{scheme:'gold',density:'compact'})
assert.deepEqual(prefs.filter(p=>p['aria-pressed']==='true').map(p=>p.dataset.pref),['gold','compact'])
assert.deepEqual(open().view,view)
app.choose('normal')
assert.equal(open().view.density,'normal')
for(const value of ['{','{"key":"bogus","compact":"true"}']){
 memory.set('fightlab-appearance',value)
 assert.deepEqual(open().view,{scheme:'oxblood',density:'normal'})
 assert.equal(open('chris').view.scheme,'slate')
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
console.log('Five collections, 50 themes, contrast, preference persistence, normalized two- and three-way prices, exclusions and method probabilities passed.')
