// Run after building. Test the delivered browser code and the actual bundled snapshots.
import worker from './test-client.mjs'
import assert from 'node:assert/strict'
const fetchPart=path=>worker.fetch(new Request('https://test/'+path),{},{})
const data=await Promise.all(['markets','history','matrix','roster','moves','rounds'].map(async key=>(await fetchPart('api/'+key)).json()))
const script=await (await fetchPart('app.js')).text()
const doc={getElementById:id=>({innerHTML:'',value:''}),querySelector:()=>null}
const tests=`
;{
 [board,historyDB,matrix,directory,movement,roundDB]=data
 sdIndex=extras.sdIndex;mapData()
 const exact=(p,q)=>assert(Math.abs(p-q)<1e-10,p+' vs '+q)
 const valid=html=>assert.ok(html&& !/NaN|undefined|Infinity/.test(html))
 const arg=(who,n)=>({date:'2026-12-23',pair:who.map(z=>resolve(z).i),rounds:n})
 const logit=q=>Math.log(q/(1-q))
 for(const who of [['Petr Yan','Justin Gaethje'],['Islam Makhachev','Sean Strickland']]){
  for(const n of [3,5]){
   const f=arg(who,n),flip={...f,pair:f.pair.slice().reverse()}
   const defaults=theoretical(f,n,{effects:true}),us=defaults.weight.usual
   const projected=mass=>theoretical(f,n,{weight:{kind:'open',mass},effects:true})
   const open=projected(us),reverse=theoretical(flip,n,{weight:{kind:'open',mass:us.slice().reverse()}})
   const matched=theoretical(f,n,{weight:{kind:String(Math.max(...us))},effects:true})
   const atBooking=theoretical({...f,id:'test',division:matched.weight.div},n)
   exact(atBooking.p,matched.p)
   const legacy=theoretical(f,n,{weight:{kind:'open',mass:us,elasticity:2}})
   assert(legacy.weight.k===2&&!legacy.weight.road)
   assert(open.weight.road&&open.weight.road.shift<0)
   exact(1-open.p,reverse.p)
   const neutral=projected([155,155])
   exact(logit(open.p)-logit(neutral.p),Math.log(1.06)*.45359237*(us[0]-us[1]))
   exact(open.p-open.effects.weight,neutral.p)
   assert(open.p<neutral.p&&projected(us.slice().reverse()).p>neutral.p)
   assert(projected([350,90]).weight.road.clamped)
   for(const half of [0,1])for(const method of [0,1,2]){
    exact(open.m[half][method],neutral.m[half][method])
    exact(open.wins[half][method],reverse.wins[1-half][method])
   }
   exact(Model.sum(open.methods),1)
   exact(Model.sum(open.timing)+open.methods[2],1)
   for(const h of open.hazards)exact(Model.sum(h),1)
   const cfg={count:150000,t:0,u:0,v:0}
   const r=experiment(f,n,cfg,8743),s=sizeCases(f,[r],cfg).series[0]
   exact(r.p,defaults.p)
   exact(s.old,legacy.p);exact(s.matched,matched.p);exact(s.transfer,open.p)
   assert(s.band[0]<s.transfer&&s.transfer<s.band[1])
   assert(Math.abs(r.wins[0]/cfg.count-r.p)<.008)
   assert(r.ends.every((num,i)=>Math.abs(num/cfg.count-r.m.timing[i])<.008))
   valid(weightHeadline(f,[r],cfg));valid(weightPanel(f,[r],cfg));valid(weightControls(f))
   console.log(who[0],n,'R selected',pct(s.selected,2),'matched',pct(s.matched,2),'open',pct(s.transfer,2),'sensitivity',s.band.map(v=>pct(v,2)),'prior open',pct(s.old,2))
  }
 }
 const analyzed=sizeReplay(FightReplay.rows())
 const {all,paired,full,below,wins,interval}=analyzed
 const basestats=FightReplay.score(all)
 const shrink=FightReplay.score(all,r=>Model.sig(.65*logit(r.p)))
 const blanket=FightReplay.score(all,r=>Model.sig(logit(r.p)+(r.usual[0]>r.usual[1] ? .4 : -.4)))
 console.log('Brier on all known limits · current / 65% logits / 0.4 larger-class boost', [basestats,shrink,blanket].map(x=>N(x.brier,4)))
 const names=['original','penalty']
 const record=entry=>names.map(k=>[entry[k].correct,entry[k].n,N(entry[k].brier,4)])
 console.log('Lighter-division wins',wins,all.length,'Wilson',pct(interval.lo),pct(interval.hi))
 console.log('Current vs extra penalty on prior medians',record(full),'excluding heavyweight',record(below))
 // Replay verified, using the same ordered feature extraction as the baseline.
 const sample=new Map(all.map(r=>[r.id,r]))
 let checked=0,nopen=0,nfresh=0,nfreshWins=0,nup=0,nupWins=0
 Model.build(historyDB,(a,b,f,date,m)=>{
  const expected=sample.get(f.id)
  if(!expected)return
  const base=Model.forecast(a,b,f.n,f.div,date,weights)
  const pair=[a,b].map(z=>Endurance.profile(z,roundDB))
  base.weight=FightWeight.context([a,b].map(z=>FightWeight.history(z,null,scaleLedger)),FightWeight.limit(f.div))
  const {usual,limit,history,medians}=base.weight
  assert(history.every(h=>h.readings.every(r=>r.date<date)))
  assert.deepEqual(expected.medians,medians)
  assert.deepEqual(expected.usual,usual)
  assert.equal(limit,expected.limit)
  const pred=Endurance.predict(pair,base,f.n,roundFit)
  exact(pred.p,expected.p)
  checked++
  if(!limit)nopen++
  if(limit!==Math.max(...usual))return
  const j=+(usual[0]>usual[1]),win=+(+(!j)===expected.y)
  nup++;nupWins+=win
  if(!history[j].prior.includes(limit)){nfresh++;nfreshWins+=win}
 })
 assert.equal(checked,all.length)
 assert.equal(nopen,0)
 console.log('Checked past-only features',checked,'at upper limit',nupWins,nup,'first time at upper limit',nfreshWins,nfresh)
 console.log('All size and transfer tests passed')
}
`
Function('document','data','assert',script.slice(0,script.indexOf('function trimBoard'))+tests)(doc,data,assert)
