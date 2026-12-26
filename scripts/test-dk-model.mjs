// Exercise the source model and actual historical predictions with synthetic
// future DraftKings quotes. No network, browser, private tickets or live odds.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const read=f=>readFileSync(new URL('../src/'+f,import.meta.url),'utf8')
const json=f=>JSON.parse(read(f+'.json'))
const files=['model','weight','endurance','app','directory','theory','weight-ui','replay','money-math','value-screen','settlements','dk-model']
const src=files.map(f=>read(f+'.js')).join('\n;')
const helpers={document:{getElementById:()=>({})},weights:json('weights'),extras:json('extras'),roundFit:json('round-fit'),replayData:json('replay'),scaleLedger:json('weighins')}
const init=`
;[board,historyDB,directory,matrix,roundDB]=payload
sdIndex=extras.sdIndex;mapData()
return {DKModel,ValueScreen,Settlement,dec,sides,forecast,all}
`
const load=code=>Function(...Object.keys(helpers),'payload',code+init)(...Object.values(helpers),['seed','history','roster','matrix','rounds'].map(json))
const {DKModel:D,ValueScreen,Settlement,dec,sides,forecast,all}=load(src)
const near=(x,y)=>assert(Math.abs(x-y)<1e-9,x+' vs '+y)
const time=ms=>new Date(Date.now()+ms).toISOString()
const fset=all().filter(f=>sides(f).every(z=>z?.s.n>=3)).slice(0,6).map(f=>({...f,event:'fixture',date:time(86400000)}))
assert.equal(fset.length,6)
const [f,g]=fset,now=time(0)
const q=(f,j,odds,method=-1)=>({id:f.id,aid:f.aid,bid:f.bid,j,odds,method,asof:now,source:'fixture',book:'DraftKings'})
const money=f=>[q(f,0,325),q(f,1,-350)]
const odds=fset.flatMap(money),funds=1000
const build=(rows=fset,quotes=odds,bank=funds,open=new Set(),overrides={})=>D.build(rows,bank,quotes,open,overrides)
const a=build()
assert.equal(a.singles.length,12)
assert(a.picks.length&&a.picks.length<=3)
assert(a.doubles.length&&a.trebles.length)
for(const t of [...a.doubles,...a.trebles]){
 assert(t.estimated&&!t.confirmed&&t.stake===0&&t.standalone===0)
 near(t.p,t.legs.reduce((p,l)=>p*l.p,1))
 near(t.low,t.legs.reduce((p,l)=>p*l.stress,1))
 near(t.d,t.legs.reduce((p,l)=>p*dec(l.odds),1))
 assert.equal(new Set(t.legs.flatMap(l=>[l.aid,l.bid])).size,2*t.legs.length)
}
for(const t of a.watch){
 assert(t.d==null&&t.odds==null&&t.stake===0&&t.roi==null&&t.legs[0].method!==-1)
 assert(t.low*dec(t.minOdds)>1)
 const worse=t.minOdds===100?-101:t.minOdds-1
 assert(t.low*dec(worse)<=1+1e-10)
}
for(const t of a.picks){
 assert(t.calibrated&&t.stake>=1&&t.stake<=funds*.01&&t.stress>0&&t.ev>0)
 near(t.roi,t.p*t.d-1)
 near(t.stress,t.low*t.d-1)
 const s=Settlement.evaluate([t])
 assert.equal(s.min,-t.stake)
 near(t.ev,t.p*s.max+(1-t.p)*s.min)
}
const pick=a.picks[0],bout=pick.legs[0].f
assert(!build(fset,odds,funds,new Set([bout.id])).singles.some(t=>t.legs[0].id===bout.id))
const raw=forecast(f).p,market=dec(-350)/(dec(-350)+dec(325))
near(a.singles.find(t=>t.legs[0].f===f&&!t.legs[0].j).p,ValueScreen.estimate({raw,market},ValueScreen.evidence().fit).p)
for(const cap of [null,NaN,0,99.99,Infinity,-1])assert.equal(build(fset,odds,cap).picks.length,0)
for(const bad of [{book:'FanDuel'},{aid:f.bid},{id:'different'},{j:'0'},{method:'-1'},{odds:99},{asof:time(-310000)},{asof:time(7000)}]){
 const x=build([f],[{...money(f)[0],...bad},money(f)[1]])
 assert(!x.picks.length&&x.singles.length===1&&!x.singles[0].calibrated)
}
const duplicate=build([f],[...money(f),money(f)[0]])
assert.equal(duplicate.conflicts,1);assert(!duplicate.picks.length)
assert(!build([f,f]).singles.length)
assert(!build([{...f,date:time(-1)}]).singles.length)
assert(!build([{...f,rounds:1}]).singles.length)
assert(!build([f,{...g,event:'other'}]).doubles.length)
assert(!build([f,{...g,aid:f.aid}],[...money(f),...money({...g,aid:f.aid})]).doubles.length)
const thin=all().find(f=>sides(f).some(z=>z.s.n<3))
assert(!build([{...thin,date:time(86400000)}],money(thin)).singles.length)
const unpriced=build([f],[])
assert(unpriced.watch.length&&!unpriced.picks.length)
const props=[q(f,2,400,4),q(f,2,400,5),q(f,0,850,3),q(f,1,800,2),q(f,1,850,10),q(f,1,190,11),q(f,0,700,12)]
const b=build([f],[...money(f),...props])
assert.equal(b.props.length,props.length)
near(b.props.filter(t=>t.legs[0].j===2).reduce((s,t)=>s+t.p,0),1)
for(const t of b.props){
 assert(t.low<=t.p-.075+1e-10||t.low===0)
 assert(t.paperOnly&&!t.calibrated&&t.stake===0&&t.standalone===0&&t.reason.includes('Paper only'))
}
const fair=fset.slice(0,3).flatMap(x=>[q(x,0,-140),q(x,1,-140)])
const base=build(fset.slice(0,3),fair)
for(const t of [base.doubles[0],base.trebles[0]]){
 const run=extra=>build(fset.slice(0,3),fair,funds,new Set(),{[t.key]:{odds:20000,asof:now,...extra}})
 const found=x=>[...x.doubles,...x.trebles].find(u=>u.key===t.key)
 const result=run({}),r=found(result)
 assert(r.confirmed&&!r.estimated&&r.odds===20000&&r.paperOnly&&!r.calibrated&&r.stake===0&&r.standalone===0)
 assert(found(run({asof:time(-301000)})).estimated)
 assert(found(run({book:'Other'})).estimated)
 assert(result.picks.every(t=>!t.paperOnly&&t.legs.length===1&&t.legs[0].method===-1))
 const ids=result.picks.flatMap(t=>t.legs.flatMap(l=>[l.aid,l.bid]))
 assert.equal(new Set(ids).size,ids.length)
 assert(result.picks.reduce((s,t)=>s+t.stake,0)<=30)
}
console.log('DK model passed freshness, fighter identity, calibration, prop targets, parlay overrides, exact returns and risk caps.')
