import {readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8')
const src=f=>read('src/'+f+'.js'),data=f=>JSON.parse(read('src/'+f+'.json'))
const {Model,FightWeight,Endurance,math,feed}=Function(['model','weight','endurance','octagon'].map(src).join('\n;')+';\n'+read('worker/octagon.js')+';return {Model,FightWeight,Endurance,math:OctagonMath,feed:OctagonFeed}')()
const history=data('history'),rounds=data('rounds'),fit=data('round-fit'),weights=data('weights'),scales=data('weighins')
const train={win:[],finish:[],context:[]},test={win:[],finish:[],context:[]}
const fittable=process.argv.includes('--fit')
Model.build(history,(a,b,f,date,method)=>{
 if(![3,5].includes(f.n)||method<0||!f.w||/road to ufc/i.test(history.events[f.e].name))return
 const old=date<'2024-01-01'
 if(old!==fittable||!old&&Math.min(a.s.n,b.s.n)<3)return
 const y=+(f.w===1),cap=FightWeight.limit(f.div),base=Model.forecast(a,b,f.n,f.div,date,weights)
 base.weight=FightWeight.context([a,b].map(z=>FightWeight.history(z,null,scales)),cap)
 const m=Endurance.predict([a,b].map(z=>Endurance.profile(z,rounds)),base,f.n,fit)
 const pair=[math.context(a,b,date,cap,rounds),math.context(b,a,date,cap,rounds)]
 if(old)train.context.push([m.p,y,pair[0].x.map((v,i)=>v-pair[1].x[i])])
 else test.context.push([m.p,y,Model.sig(Math.log(m.p/(1-m.p))+math.effect(...pair))])
 const rows=rounds[f.id]
 if(!rows||rows.length!==f.r) return
 for(let done=1;done<f.r;done++){
  const st=math.fromRows(rows.slice(0,done)),r=math.conditional(m,done),v=math.features(r,st,f.n,done)
  assert(Math.abs(r.p-m.remaining[done])<1e-8)
  if(old){
   train.win.push([r.p,y,v.win]);train.finish.push([r.finish,+(method<2),v.finish])
  }else{
   const t=math.update(m,done,st),a=math.update(m,done,st,1),b=math.update(m,done,st,-1)
   assert(a.p>b.p||Math.abs(a.p-b.p)<1e-8)
   assert(t.p>0&&t.p<1&&t.finish>0&&t.finish<1)
   test.win.push([r.p,y,t.p]);test.finish.push([r.finish,+(method<2),t.finish])
  }
 }
})
if(fittable){
 const cmd=`
import json,sys,numpy as np
from scipy.optimize import minimize
from scipy.special import expit,logit
for key,rows in json.load(sys.stdin).items():
 b,y,x=zip(*rows)
 offset=logit(b); X=np.array(x); Y=np.array(y)
 lam=140 if key=='context' else 38
 def f(w):
  z=offset+X@w
  return np.sum(np.logaddexp(0,z)-Y*z)+lam/2*(w@w),X.T@(expit(z)-Y)+lam*w
 res=minimize(f,np.zeros(X.shape[1]),jac=True,method='L-BFGS-B')
 assert res.success
 print(key,len(rows),json.dumps(np.round(res.x,9).tolist()))
`
 console.log(execFileSync('python',['-B','-c',cmd],{input:JSON.stringify(train),env:{...process.env,OPENBLAS_NUM_THREADS:'1'}}).toString())
 process.exit()
}
for(const [key,rows] of Object.entries(test)){
 const mse=i=>rows.reduce((s,r)=>s+(r[i]-r[1])**2,0)/rows.length
 console.log(key,rows.length,'Brier score, prior and conditional',mse(0),mse(2))
}
for(const [key,rows] of Object.entries(test)){
 assert.equal(rows.length,key==='context'?876:1390)
 const mse=i=>rows.reduce((s,r)=>s+(r[i]-r[1])**2,0)/rows.length
 assert(mse(2)<mse(0))
}
const {fetchMarkets,weighReport}=await import('../src/markets.mjs')
const modelSource=['model','weight','endurance','app','directory','analysis','weight-ui','theory','money-math','value-screen','replay','ufc-shortlist','octagon'].map(src).join('\n;')
const doc={getElementById:()=>null,querySelector:()=>null}
const league=data('seed'),date=new Date().toISOString()
const extras=data('extras'),replay=data('replay')
const ui=Function('document','data','weights','scaleLedger','roundFit','extras','replayData','check',modelSource+`
;[board,historyDB,roundDB,directory,matrix]=data
sdIndex=extras.sdIndex;mapData()
api=async()=>check.value
return {o:Octagon,match:forecast,z:resolve,experiment,theoretical}
`)
const matchup=league.cards[0].fights[0],card=league.cards[0],check={}
const {o,match,z,experiment,theoretical}=ui(doc,[league,history,rounds,data('roster'),data('matrix')],weights,scales,fit,extras,replay,check)
const assertMarkup=html=>assert(html.length>15&&!/NaN|undefined|Infinity|\[object Object\]/.test(html))
const m=match(matchup)
assertMarkup(o.humanCard(matchup,m))
assertMarkup(o.controls(matchup))
assertMarkup(o.history(z(matchup.a)))
const prices={...matchup,book:'DraftKings',odds:[118,-140],total:{book:'DraftKings',asof:date,round:2.5,prices:[120,-130]},asof:date}
assert.match(o.prices(prices,m),/Over 2.5 rounds/)
assert.match(o.prices(prices,m),/\+120/)
assert.doesNotMatch(o.prices({...prices,asof:'2000-01-01'},m),/>\+120<\/td><td><span/)
o.remember(league)
const replacement=structuredClone(league)
replacement.cards[0].fights[0].bid='1234'
o.remember(replacement)
assert.match(o.movement(matchup),/Opponent changed/)
const adjusted={use:true,alt:.8,cage:1,weight:1,adjust:[{short:.8,camp:-1,prep:-1},{short:0,camp:1,prep:1}]}
for(const len of [3,5]){
 const path=theoretical(matchup,len,{scenario:adjusted})
 assert(path.p>0&&path.p<1&&Math.abs(path.p-theoretical(matchup,len).p)>.001)
 assert(Math.abs(path.methods.reduce((s,t)=>s+t,0)-1)<1e-8)
 const cfg={count:35000,u:0,v:0,t:0,scenario:adjusted}
 const out=experiment(matchup,len,cfg,76128)
 assert(Math.abs(out.wins[0]/cfg.count-out.p)<.015)
 assertMarkup(o.contextPanel(matchup,out,cfg))
}
const sample={id:'9999',name:'Live card',date:new Date(Date.now()-400000).toISOString(),status:{type:{state:'in'}},competitions:[
 {id:'8989',type:{abbreviation:'Featherweight'},format:{regulation:{periods:5}},status:{period:2,displayClock:'1:24',type:{state:'in'}},
  competitors:[{id:matchup.aid,athlete:{displayName:matchup.a}},{id:matchup.bid,athlete:{displayName:matchup.b}}]}
]}
const live=feed.parse({events:[sample]},Date.now())
assert.equal(live[0].state,'in')
assert.equal(live[0].fights[0].winner,null)
const values={isPre:false,ctrl:'0:34',kd:1,sigstr:{val:22,tot:54},td:{val:0,tot:2},subatt:0}
const detail=(id='8989',fighter=matchup.bid)=>"window['__espnfitt__']="+JSON.stringify({page:{content:{gamepackage:{hdr:{evt:{id:sample.id,dt:sample.date}},cardSegs:[{mtchs:[{id,status:{state:'in',rd:'R2'},awy:{id:matchup.aid,stats:values},hme:{id:fighter,stats:values}}]}]}}}})+";</script>"
feed.details(live[0],detail('8989','404'),date)
assert.equal(live[0].fights[0].stats,null)
feed.details(live[0],detail(),date)
assert.equal(live[0].fights[0].stats[0].sig,22)
check.value={asof:date,cards:live}
await o.poll(true)
assertMarkup(o.board())
assert.match(o.board(),/Live estimate/)
assert.match(o.board(),/Cumulative totals/)
o.save('9999-8989-'+matchup.aid+'-'+matchup.bid+'-5',0,0,'1')
assert.match(o.board(),/10–9/)
check.value.stale=true
await o.poll(true)
assert.doesNotMatch(o.board(),/Live estimate</)
assert.match(o.board(),/paused/)
const url='https://www.ufc.com/news/official-weigh-in-results-ufc-335-oliveira-vs-lopes'
const mock={fights:[{id:1,a:'Charles Oliveira',b:'Diego Lopes'}]}
assert.equal(weighReport('<h4>Lightweight: Diego Lopes (154.5) vs Charles Oliveira (155.5)</h4>',mock,url),1)
assert.deepEqual(mock.fights[0].weigh.lb,[155.5,154.5])
assert.equal(weighReport('<h4>Lightweight: Diego Lopes (154.5) vs Other Athlete (155.5)</h4>',mock,url),0)
console.log('Passed UFC matchup UI, profile, scoring, late replacement, scenario mass, official scale joins and stale feed guards.')
if(process.argv.includes('--live')){
 const [recent,upcoming,html]=await Promise.all([feed.collect(),fetchMarkets(),fetch(url).then(r=>r.text())])
 const clean=recent.cards.every(c=>c.fights.every(f=>f.ids.length===2&&f.ids[0]!==f.ids[1]))
 assert(clean&&recent.cards.length)
 check.value=recent
 await o.poll(true)
 let tested=0,mapped=0
 for(const c of recent.cards){
  o.change('event',c.id)
  for(const f of c.fights){
   o.change('fight',f.id)
   const content=o.board()
   assertMarkup(content);tested++
   if(content.includes('Winner Brier score'))mapped++
   if(f.state!=='post')continue
   const ids=f.names.map(n=>z(n)?.i)
   const known=history.fights.filter(b=>ids.includes(b.a)&&ids.includes(b.b)&&Math.abs(Date.parse(history.events[b.e].date+'T12:00Z')-Date.parse(c.date))<129600000)
   if(known.length===1&&[0,1].includes(f.winner)&&known[0].w){
    const won=known[0].w===1?known[0].a:known[0].b
    assert.equal(won,ids[f.winner])
    if(f.r)assert.equal(f.r,known[0].r)
   }
  }
 }
 const prices=upcoming.cards.flatMap(c=>c.fights.filter(f=>f.odds))
 assert(prices.every(f=>f.book==='DraftKings'&&f.odds.every(v=>Math.abs(v)>=100)&&Date.now()-Date.parse(f.asof)<180000))
 const real=recent.cards.find(c=>c.id==='600061401')
 const scales=real&&{fights:real.fights.map(f=>({id:f.id,a:f.names[0],b:f.names[1]}))}
 const official=weighReport(html,scales||mock,url)
 assert(official>0)
 console.log({liveCards:recent.cards.map(c=>c.name),tested,mapped,totals:recent.cards.flatMap(c=>c.fights).filter(f=>f.stats).length,upcoming:upcoming.cards.length,bouts:upcoming.cards.flatMap(c=>c.fights).length,dk:prices.length,scales:official})
}
