import assert from 'node:assert/strict'
import fs from 'node:fs'
import {irlFightModel} from '../worker/irl-fight-model.js'
import {recentResults} from '../src/results.mjs'
const read=k=>fs.readFileSync(new URL('../'+k,import.meta.url),'utf8')
const data=k=>JSON.parse(read('src/'+k+'.json'))
const now=Date.parse('2026-12-25T12:00:00Z')
class Clock extends Date {static now(){return now}}
const code=['money-math','irl-learn','irl-mma'].map(k=>read('src/'+k+'.js')).join('\n;\n')+';\n'+irlFightModel(read)
const {mma,init,learn}=Function('Date','"use strict";'+code+';return {mma:IRLMMA,init:irlFightModel,learn:IRLLearn}')(Clock)
const board=data('seed'),historyDB=data('history'),roundDB=data('rounds'),matrix=data('matrix'),directory=data('roster')
for(const c of board.cards)for(const f of c.fights)if(f.book==='DraftKings')f.asof=new Date(now-1000).toISOString()
const model=init({board,historyDB,roundDB,matrix,directory})
const snapshots=mma.forecasts(board,model,[])
assert.equal(snapshots.length,board.cards.length)
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' and '+b+' differ')
const total=rows=>rows.reduce((a,b)=>a+b,0)
const markets=['Moneyline','Winner by method','Method','Distance','Finish round']
const learning={markets:Object.fromEntries(markets.map((key,i)=>[key,{n:80,events:5,hits:40,rawExpected:i%2?20:60}]))}
for(const [i,event] of snapshots.entries()){
 assert.equal(event.bouts.length,board.cards[i].fights.length)
 assert.equal(event.rows.length,new Set(event.rows.map(x=>x.key)).size)
 assert.ok(event.rows.every(x=>x.p>=0&&x.p<=1&&x.pick&&x.market))
 for(const f of board.cards[i].fights){
  const rows=event.rows.filter(r=>r.fight===f.id)
  for(const market of markets){
   const choices=rows.filter(r=>r.market===market)
   close(total(choices.map(r=>r.p)),1)
   assert.equal(choices.filter(r=>!r.secondary).length,1)
   assert.equal(choices.find(r=>!r.secondary).p,Math.max(...choices.map(r=>r.p)))
  }
  const raw=model.forecast(f),adjusted=mma.calibrate(raw,learning)
  assert.equal(mma.calibrate(raw,{}),raw)
  close(adjusted.p,learn.adjust(learning,'Moneyline',raw.p))
  close(adjusted.remaining[0],adjusted.p)
  close(total(adjusted.methods),1)
  close(total(adjusted.timing)+adjusted.methods[2],1)
  close(total(adjusted.wins[0]),adjusted.p)
  close(total(adjusted.wins[1]),1-adjusted.p)
  const outcomes=[0,0,0,0]
  let live=1
  for(const h of adjusted.hazards){
   close(total(h),1)
   h.slice(0,4).forEach((v,j)=>outcomes[j]+=v*live)
   live*=h[4]
  }
  close(live,adjusted.methods[2])
  for(const j of [0,1])for(const k of [0,1])close(outcomes[2*j+k],adjusted.wins[j][k])
 }
}
const event=snapshots[0],first=event.bouts[0]
assert.ok(event.rows.some(x=>x.market==='DK blend ML'))
assert.ok(snapshots.some(e=>e.rows.some(x=>x.market==='Parlay')))
assert.equal(mma.forecasts({cards:[{...board.cards[0],date:new Date(now).toISOString()}]},model).length,0)
assert.equal(mma.results({historyDB,events:snapshots}).length,0)
assert.ok(mma.history(historyDB).every(x=>x.summary&&!x.rows))
const start='2026-12-24T20:00:00Z',ev={...event,start}
const fixture={events:[{id:'abc',date:start.slice(0,10)}],fighters:first.names.map((name,i)=>({name,id:first.uids[i]})),fights:[]}
const score=(fields={})=>{
 fixture.fights=[{e:0,a:1,b:0,w:1,method:'Submission',n:first.n,r:2,t:43,...fields}]
 const [result]=mma.results({historyDB:fixture,events:[ev]})
 assert.equal(result.historyId,'stats-abc')
 const rows=mma.grade(ev,result)
 assert.deepEqual(rows.map(x=>x.key),ev.rows.map(x=>x.key))
 assert.ok(rows.filter(x=>x.fight&&x.fight!==first.id).every(r=>r.status==='pending'))
 return rows.filter(x=>x.fight===first.id)
}
const get=(rows,market,method,j)=>rows.find(r=>r.market===market&&r.method===method&&j===r.j)?.status
const win=score()
assert.equal(get(win,'Moneyline',-1,1),'hit')
assert.equal(get(win,'Moneyline',-1,0),'miss')
assert.equal(get(win,'Winner by method',1,1),'hit')
assert.equal(get(win,'Distance',5),'hit')
assert.equal(get(win,'Win in round',11,1),'hit')
assert.equal(get(win,'Win in round',10,1),'miss')
assert.equal(get(win,'Finish round',11),'hit')
const draw=score({method:'Decision - Majority',w:0,r:first.n,t:300})
assert.equal(get(draw,'Moneyline',-1,0),'push')
assert.equal(get(draw,'Distance',4),'hit')
assert.equal(get(draw,'Winner by method',2,0),'miss')
assert.ok(score({w:null}).every(r=>r.status==='void'))
assert.ok(score({method:'Overturned'}).every(r=>r.status==='void'))
const technical=score({method:'Decision - Technical'})
assert.equal(get(technical,'Winner by method',2,1),'hit')
assert.equal(get(technical,'Finish round',11),'void')
assert.equal(get(technical,'Distance',5),'hit')
assert.equal(get(score({method:'DQ'}),'Winner by method',0,1),'hit')
assert.equal(get(score({method:'Unknown'}),'Winner by method',0,1),'pending')
fixture.fighters[1]={name:'Replacement',id:'other'}
assert.equal(mma.results({events:[ev],historyDB:fixture}).length,0)
const status={type:{state:'post',completed:true,name:'STATUS_FINAL'}}
const competition={id:first.id,status,competitors:first.ids.map((id,j)=>({id,winner:!!j}))}
const source={events:[{id:ev.id,date:start,status,competitions:[competition]}]}
const original=globalThis.fetch
try{
 globalThis.fetch=async()=>Response.json(source)
 const scoreboard=await recentResults(now)
 assert.equal(scoreboard.rows[0].winner,first.ids[1])
 const [post]=mma.results({scoreboard,events:[ev]})
 const rows=mma.grade(ev,post)
 assert.equal(get(rows,'Moneyline',-1,1),'hit')
 assert.equal(get(rows,'Winner by method',1,1),'pending')
 // The ESPN post-event card supplies method and time while UFCStats updates.
 const fight={id:first.id,status:{state:'post',det:'Final',rd:'R2',dspClk:'3:17'},
  awy:{id:first.ids[0],isWin:false},hme:{id:first.ids[1],isWin:true},dec:{shrtDspNm:'Sub'}}
 const pkg={hdr:{evt:{id:ev.id,dt:start,status:'post'}},cardSegs:[{mtchs:[fight]}]}
 competition.format={regulation:{periods:first.n}}
 globalThis.fetch=async url=>url.includes('fightcenter')?
  new Response("window['__espnfitt__']="+JSON.stringify({page:{content:{gamepackage:pkg}}})+";</script>"):Response.json(source)
 const enriched=async()=>mma.results({scoreboard:await recentResults(now,[ev.id]),events:[ev]})[0]
 const detailed=mma.grade(ev,await enriched())
 assert.equal(get(detailed,'Winner by method',1,1),'hit')
 assert.equal(get(detailed,'Finish round',11),'hit')
 assert.equal(get(detailed,'Distance',5),'hit')
 fight.awy.id='unrelated'
 assert.equal(get(mma.grade(ev,await enriched()),'Winner by method',1,1),'pending')
 competition.competitors[1].id='replacement'
 const [swap]=mma.results({scoreboard:await recentResults(now),events:[ev]})
 assert.equal(get(mma.grade(ev,swap),'Moneyline',-1,1),'void')
 source.events[0].status={type:{name:'STATUS_CANCELED'}}
 const [cancelled]=mma.results({scoreboard:await recentResults(now),events:[ev]})
 assert.ok(mma.grade(ev,cancelled).every(r=>r.status==='void'))
}finally{globalThis.fetch=original}
console.log('UFC comparison passed for',snapshots.length,'cards and',snapshots.reduce((s,e)=>s+e.bouts.length,0),'bouts. Model probabilities, calibration, winner, methods, rounds, partial results, replacement, cancellation and no contest verified.')
