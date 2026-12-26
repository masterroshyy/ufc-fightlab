// Dated, synthetic odds and account state. No external feeds or real profiles.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const src=['money-math','value-screen','optimizer','dk-model','ufc-shortlist']
 .map(f=>readFileSync(new URL('../src/'+f+'.js',import.meta.url),'utf8')).join('\n;')
const now=Date.parse('2030-05-05T11:00:00Z')
const time=(offset=0)=>new Date(now+offset).toISOString()
const stamp=time(-60000),date=time(86400000)
const fight={id:'101',event:'201',date,a:'Red',b:'Blue',aid:'11',bid:'12',rounds:3,
 book:'DraftKings',odds:[130,-150],asof:stamp,source:'https://www.espn.com/mma/fightcenter/_/id/201/league/ufc'}
const board={updated:time(),cards:[{id:'201',date,fights:[]}]}
const pair=[{espn:'11',s:{n:8}},{espn:'12',s:{n:5}}]
const model={p:.72,m:[[.3,.3,.4],[.4,.2,.4]],hazards:[]}
const journal={tickets:[]},slip=[],events=[]
const init=`
 const TopPlays={view:r=>r},sides=()=>pair,roundDB={},roster=[],rounds=f=>f.rounds
 const forecast=()=>model,propNames=['KO','Sub','Decision']
 const dec=x=>MoneyMath.rate(x),pct=p=>(p*100).toFixed(1)+'%',american=()=>100
 const pickCard=(...ids)=>events.push(ids),notify=msg=>events.push(msg),switchBets=name=>events.push(name)
 const go=name=>events.push(name),refresh=force=>events.push(force)
 let quoted='-180'
`
const app=Function('board','pair','model','journal','slip','events','Date',init+src+`
 ;ValueScreen.evidence=()=>({n:575,fit:{weight:.5,se:.12}})
 return {view:UFCShortlist.view,DKModel,override:()=>quoted}
`)(board,pair,model,journal,slip,events,{parse:Date.parse,now:()=>now})
function reset(diff={}){
 board.cards[0].fights=[{...fight,...diff}]
 return app.view()
}
const card=reset()
assert.deepEqual([card.league,card.leagueId,card.upcoming,card.priced,card.fresh,card.rows.length],['UFC','ufc',1,1,1,2])
const [a,b]=card.rows
assert.deepEqual([a.key,b.key,a.home,a.away,b.label,a.n,a.push],['a','b','Red','Blue','Blue',5,0])
assert.equal(a.p+b.p,1)
assert.match(b.reason,/5 vs. 8 measured UFC fights/)
const quotes=fight.odds.map((odds,j)=>({...fight,odds,j,method:-1}))
const expected=app.DKModel.build([fight],250,quotes).singles
for(const [j,r] of card.rows.entries()){
 const t=expected.find(t=>t.legs[0].j===j)
 assert.equal(r.p,t.p)
 assert.equal(r.low,t.low)
 assert.equal(r.price,t.odds)
}
a.details();card.browse();card.refresh()
assert.deepEqual(events.splice(0),[['201','101'],'markets',true])
for(const diff of [{book:'Other'},{manual:true},{odds:[100,null]},{odds:[130,150]},{asof:time(-180000)},
 {asof:time(1)},{suspended:true},{state:'in'},{saved:true},{rounds:2},{source:null},{aid:'999'},{bid:'11'}]){
 assert.equal(reset(diff).rows.length,0,JSON.stringify(diff))
}
assert.equal(reset({asof:time(-179999)}).rows.length,2)
assert.equal(reset({source:'https://sports.core.api.espn.com/v2/sports/mma/leagues/ufc/events/201/competitions/101/odds'}).rows.length,2)
pair[1].s.n=2
assert.equal(reset().rows.length,0)
pair[1].s.n=5
board.cards[0].fights.push(fight)
assert.equal(app.view().rows.length,0)
board.cards[0].date=time(-1000)
assert.equal(reset({date:time(-1000)}).upcoming,0)
board.cards[0].date=date
for(const diff of [{aid:'90'},{b:'Replacement'},{odds:[130,-160]},{asof:time(-180000)},{state:'in'}]){
 reset(diff);a.add()
 assert.equal(slip.length,0)
}
reset();model.p=.65
a.add()
assert.equal(slip.length,0)
model.p=.72
journal.tickets=[{status:'Open',legs:[{id:101}]}]
assert(app.view().rows.every(r=>r.logged))
a.add()
assert.equal(slip.length,0)
journal.tickets[0].status='Draft'
assert(app.view().rows.every(r=>!r.logged))
a.add()
assert.equal(events.at(-1),'Slip')
assert.equal(app.override(),'')
assert.equal(slip.length,1)
assert.deepEqual([slip[0].book,slip[0].p,slip[0].odds,slip[0].name,slip[0].other,slip[0].at],['DraftKings',a.p,130,'Red','Blue',stamp])
assert(app.view().rows.every(r=>r.inSlip))
b.add()
assert.equal(slip.length,1)
assert.equal(slip[0].name,'Red')
assert.equal(journal.tickets.length,1)
console.log('UFC shortlist passed calibration, source, freshness, identity, open ticket and slip checks.')
