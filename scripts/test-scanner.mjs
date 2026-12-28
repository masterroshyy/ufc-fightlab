// No browser state, server calls, credentials or recorded tickets. Every price
// in these synthetic fixtures is for the automated arithmetic tests only.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const code=name=>readFileSync(new URL('../src/'+name+'.js',import.meta.url),'utf8')
const scanEngine=Function('"use strict";'+code('money-math')+';'+code('scanner')+';return AlertScan')()
const now=Date.UTC(2026,11,23,23),stamp=delta=>new Date(now+delta).toISOString()
const event={id:'103',name:'Test card',date:stamp(86400000)}
const match={id:'321',aid:'15',bid:'17',a:'Fighter One',b:'Fighter Two'}
const quote={...match,book:'DraftKings',odds:[110,110],asof:stamp(-12000),source:'https://www.espn.com/mma/fightcenter/_/id/103/league/ufc'}
const alt={...quote,source:'https://www.bestfightodds.com/events/ufc-105'}
const other={...alt,book:'FanDuel',odds:[210,230]}
const scan=(f=quote,quotes=[],card=event,t=now)=>scanEngine.scan({cards:[{...card,fights:[f]}]},{quotes},t)
const reject=(...args)=>assert.deepEqual(scan(...args).opportunities,[])
const first=scan()
assert.equal(first.checked,stamp(0))
assert.equal(first.upcoming,1)
assert.equal(first.priced,1)
assert.equal(first.conflicts,0)
assert.equal(first.opportunities.length,1)
const signal=first.opportunities[0]
assert.equal(signal.book,'DraftKings')
assert.equal(signal.market,'Two-way pre-fight moneyline')
assert.equal(signal.asof,quote.asof)
assert.equal(signal.source,quote.source)
assert.deepEqual(signal.fighters,[match.a,match.b])
assert.deepEqual(signal.prices,quote.odds)
assert.equal(signal.start,event.date)
assert.equal(signal.event,event.id)
assert.equal(signal.fight,match.id)
assert.deepEqual(signal.plans.map(p=>[p.budget,p.combinedCap,p.stakes,p.netByWinner,p.lowerWinnerNet,p.bothRefunded,p.worstSingleRejectionNet]),[
 [100,10,[5,5],[.5,.5],.5,0,-5],
 [250,25,[12.5,12.5],[1.25,1.25],1.25,0,-12.5]
])
// Independently enumerate every feasible two-ticket split, allowing unused
// bankroll. Integer cents and floor rounding are deliberately conservative.
const cents=x=>Math.round(100*x)
const gain=(s,o)=>Math.floor(o>0?s*o/100:s*100/(-o))
function floorFor([a,b],cap){
 let best=0
 const x=Array.from({length:cap+1},(_,i)=>gain(i,a))
 const y=Array.from({length:cap+1},(_,i)=>gain(i,b))
 for(let i=100;i<=cap-100;i++)for(let j=100;j<=cap-i;j++)best=Math.max(best,Math.min(x[i]-j,y[j]-i))
 return best
}
for(const odds of [[110,110],[-107,151],[202,-201],[501,-500],[-110,-110],[100,100]]){
 const plans=scan({...quote,odds}).opportunities[0]?.plans||[]
 for(const budget of [100,250]){
  const expected=floorFor(odds,budget*10),p=plans.find(t=>t.budget===budget)
  assert.equal(cents(p?.lowerWinnerNet??0),expected,odds+' at '+budget)
  if(!p)continue
  const [a,b]=p.stakes.map(cents)
  assert(a>=100&&b>=100&&a+b<=budget*10)
  assert.equal(cents(p.total),a+b)
  assert.deepEqual(p.netByWinner.map(cents),[gain(a,odds[0])-b,gain(b,odds[1])-a])
  assert.equal(p.bothRefunded,0)
  assert.equal(cents(p.worstSingleRejectionNet),-Math.max(a,b))
 }
}
assert.deepEqual(scan({...quote,odds:[202,-201]}).opportunities[0].plans.map(p=>p.budget),[250])
// No cross-book hit, parlay, prop-only price or conflicting quote is eligible.
reject(match,[other])
reject({...quote,book:'FanDuel'})
reject({...quote,odds:[110,-140]},[{...other,odds:[-140,110]}])
reject({...match,props:[[110,110]]},[])
assert.deepEqual(scan(quote,[other]).opportunities,first.opportunities)
assert.deepEqual(scan(match,[other,alt]).opportunities[0].prices,[110,110])
const conflict=scan(quote,[{...alt,odds:[105,110]},other,alt])
assert.equal(conflict.conflicts,1)
assert.equal(conflict.opportunities.length,0)
assert.equal(scan(quote,[alt,alt]).opportunities.length,1)
for(const update of [{aid:'99'},{bid:'200'},{id:'300'},{aid:match.bid,bid:match.aid},{book:'DraftKings Boost'},{book:'draftkings'}])reject(match,[{...alt,...update}])
for(const odds of [[110],[110,110,120],[120,93],[110,null],[110,'110'],[200,NaN],null])reject({...quote,odds})
for(const source of ['http://www.espn.com/','https://www.espn.com.fake.com/','https://www.espn.com@other.test/','javascript:alert(1)','',null])reject({...quote,source})
for(const asof of [stamp(-180000),stamp(-300000),stamp(6000),'bad timestamp',null])reject({...quote,asof})
assert.equal(scan({...quote,asof:stamp(-179999)}).opportunities.length,1)
for(const date of [stamp(-1),stamp(0),'bad timestamp'])reject(quote,[],{...event,date})
reject({...quote,bid:match.aid})
reject({...quote,b:match.a})
// Reject malformed markets on either route. A second stale input must
// neither block nor re-date a fresh quote from a verified independent source.
for(const patch of [{manual:true},{suspended:true},{isSuspended:true},{closed:true},{available:false},{active:false},{market:'props'},{method:0},{method:1},{method:2}]){
 reject({...quote,...patch})
 reject(match,[{...alt,...patch}])
}
for(const patch of [{suspended:true},{closed:true},{available:false},{active:false}])reject({...match,...patch},[alt])
for(const patch of [{id:null},{bid:null},{aid:null},{a:null},{b:null}])reject({...quote,...patch})
reject(quote,[],{...event,id:null})
const repeated=scanEngine.scan({cards:[{...event,fights:[quote,quote]}]},{quotes:[alt]},now)
assert.deepEqual(repeated.opportunities,[])
const duplicateEvent=scanEngine.scan({cards:[{...event,fights:[quote]},{...event,id:'403',fights:[quote]}]},null,now)
assert.deepEqual(duplicateEvent.opportunities,[])
const freshFallback=scan({...quote,asof:stamp(-200000)},[alt])
assert.equal(freshFallback.opportunities.length,1)
assert.equal(freshFallback.opportunities[0].source,alt.source)
assert.equal(freshFallback.opportunities[0].asof,alt.asof)
assert.equal(scan(quote,[{...alt,odds:[100,100],asof:stamp(-200000)}]).opportunities.length,1)
assert.equal(scan({...quote,method:-1,market:'moneyline'}).opportunities.length,1)
// Rechecking the same cached observation or changing identity, schedule or
// either side's number must never result in an alert.
const refreshed={...quote,asof:stamp(10000)}
const recheck=(f=refreshed,c=event)=>scanEngine.confirm(first,scan(f,[],c,now+11000))
assert.equal(recheck().rechecked,true)
assert.equal(recheck().discarded,0)
assert.equal(recheck().opportunities.length,1)
assert.equal(recheck().opportunities[0].asof,refreshed.asof)
for(const patch of [{asof:quote.asof},{asof:stamp(-16000)},{odds:[110,111]},{odds:[111,110]},{id:'303'},{bid:'98'},{a:'New fighter'},{book:'Other'}]){
 const result=recheck({...refreshed,...patch})
 assert.equal(result.opportunities.length,0)
 assert.equal(result.discarded,1)
}
for(const patch of [{id:'101'},{date:stamp(86400001)}])assert.equal(recheck(refreshed,{...event,...patch}).opportunities.length,0)
const empty=scanEngine.scan({cards:[]},null,now)
assert.equal(empty.upcoming,0)
assert.deepEqual(scanEngine.confirm(empty,first).opportunities,[])
console.log('Scanner checks passed. Two DK-only budgets, cent-exact worst-case payouts, ID/source/time gates, conflicting quotes, stale prices and independent confirmation.')

// A live card is eligible only with a verified, future, individual cutoff,
// a current calendar and a quote captured after the card started.
const afterCard={...event,date:stamp(-3600000)}
const late={...quote,state:'pre',boutStart:stamp(2700000)}
const lateBoard=(f,patch={})=>({cards:[],updated:stamp(-2500),calendarAsOf:stamp(-9000),remaining:[{...afterCard,fights:[f]}],...patch})
const later=(f=late,patch={},quotes=[])=>scanEngine.scan(lateBoard(f,patch),{quotes},now)
assert.equal(later().opportunities[0].start,late.boutStart)
assert.equal(later().opportunities[0].clock,'bout')
assert.equal(first.opportunities[0].clock,'card')
for(const value of [null,stamp(0),stamp(-2000),stamp(13*3600000),'not a time'])
 assert.equal(later({...late,boutStart:value}).priced,0)
for(const patch of [{calendarAsOf:null},{calendarAsOf:stamp(-180000)},{calendarAsOf:stamp(1)},{updated:stamp(-180000)},{updated:null},{origin:'saved'},{stale:true},
 {scores:{cards:[{id:event.id,fights:[{id:late.id,state:'in'}]}]}}])
 assert.equal(later(late,patch).priced,0)
for(const patch of [{saved:true},{cancelled:true},{status:'POSTPONED'},{state:'in'},{state:'post'},{status:'Final'},{suspended:true}]){
 assert.equal(later({...late,...patch},{},[alt]).priced,0)
 assert.equal(scan({...quote,...patch},[alt]).priced,0)
}
assert.equal(later({...late,asof:stamp(1)}).priced,0)
assert.equal(later(late,{cards:[{...event,fights:[quote]}]}).priced,0)
assert.equal(later(late,{remaining:[{...afterCard,date:stamp(-10000),fights:[late]}]}).priced,0)
assert.equal(later(late,{remaining:[{...afterCard,fights:[late,{...late,id:'different'}]}]}).priced,0)
const lateRechecked=scanEngine.scan(lateBoard({...late,asof:stamp(-500)}),null,now)
assert.equal(scanEngine.confirm(later(),lateRechecked).opportunities.length,1)
assert.equal(scanEngine.confirm(later(),{...lateRechecked,checked:stamp(170000)}).opportunities.length,0)
console.log('Late-card timing, status, quote freshness, separate recheck and ambiguous booking guards passed.')

// Even a tight independent recheck budget must reach the remaining fights.
const {fetchMarkets}=await import('../src/markets.mjs')
const comp=(id,time)=>({id,date:time,status:{type:{state:'pre'}},competitors:[{id:'15',athlete:{displayName:'One'}},{id:'17',athlete:{displayName:'Two'}}]})
const card=(id,state,time,fight)=>({id,date:time,status:{type:{state}},competitions:[fight]})
const events=[card('103','in',afterCard.date,comp('321',late.boutStart)),card('104','pre',event.date,comp('322',event.date))]
const calls=[]
const odds={items:[{provider:{name:'DraftKings'},homeAthleteOdds:{athlete:{id:'15'},moneyLine:110},awayAthleteOdds:{athlete:{id:'17'},moneyLine:110}}]}
const original=globalThis.fetch
try{
 globalThis.fetch=async url=>{
  calls.push(url)
  return Response.json(calls.length===1?{events}:odds)
 }
 const limited=await fetchMarkets({now,maxRequests:2})
 assert.equal(calls.length,2)
 assert.match(calls[1],/events\/103\/competitions\/321\/odds$/)
 assert.equal(scanEngine.scan(limited,null,now).opportunities.length,1)
}finally{globalThis.fetch=original}
console.log('Budgeted fetch reserves late-card checks before future schedules.')
const probes=[]
try{
 globalThis.fetch=async url=>{
  probes.push(url)
  return Response.json(probes.length===1?{events}:odds)
 }
 const reviewed=await fetchMarkets({now,maxRequests:2,recheck:['322']})
 assert.equal(probes.length,2)
 assert.match(probes[1],/events\/104\/competitions\/322\/odds$/)
 assert.equal(scanEngine.scan(reviewed,null,now).opportunities[0].fight,'322')
}finally{globalThis.fetch=original}
console.log('Independent recheck prioritizes a candidate even during another card.')

// Simulate both ESPN feeds for one booking with no direct sportsbook calls.
// Keep the odds oriented by athlete ID even if the feeds swap home and away.
const lineup={...event,status:{type:{state:'pre'}},competitions:[comp(match.id,event.date)]}
const fightSide=(id,dspNm,odds)=>({
 id,dspNm,bets:{provider:{name:'DraftKings'},odds:[{type:'moneyline',values:[{odds}]}]}
})
const center={hdr:{evt:{id:event.id,dt:event.date,status:'pre'}},cardSegs:[{mtchs:[{
 id:match.id,dt:event.date,status:{state:'pre'},awy:fightSide(match.aid,'One',115),hme:fightSide(match.bid,'Two',-135)
}]}]}
const fightHtml=gamepackage=>"<script>window['__espnfitt__']="+JSON.stringify({page:{content:{gamepackage}}})+";</script>"
async function readSources(prices,centerAge,coreAge,card=center,duplicateCore=false){
 const item={
  provider:{name:'DraftKings'},
  homeAthleteOdds:{athlete:{id:match.aid},moneyLine:prices[0],open:{moneyLine:{american:120}}},
  awayAthleteOdds:{athlete:{id:match.bid},moneyLine:prices[1],open:{moneyLine:{american:-140}}}
 }
 globalThis.fetch=async url=>{
  if(url.includes('/scoreboard?'))return Response.json({events:[lineup]})
  if(url.includes('/fightcenter/'))return new Response(fightHtml(card),{headers:{age:String(centerAge)}})
  if(url.endsWith('/odds'))return Response.json({items:duplicateCore?[item,item]:[item]},{headers:{age:String(coreAge)}})
  throw Error('Unexpected request')
 }
 const board=await fetchMarkets({now})
 assert.equal(board.failed,0)
 return board.cards[0].fights[0]
}
try{
 const mismatch=await readSources([110,110],20,5)
 assert.equal(mismatch.odds,null,'conflicting current prices must be withheld')
 assert.deepEqual(mismatch.open,[120,-140])
 assert.equal(scan(mismatch,[alt]).conflicts,1)
 reject(mismatch,[alt])
 const repeated=structuredClone(center)
 const rows=repeated.cardSegs[0].mtchs
 rows.push(structuredClone(rows[0]))
 assert.deepEqual((await readSources([115,-135],12,4,repeated)).odds,[115,-135])
 rows[1].awy.bets.odds[0].values[0].odds=110
 const duplicate=await readSources([115,-135],12,4,repeated)
 assert.equal(duplicate.odds,null)
 reject(duplicate,[alt])
 assert.deepEqual((await readSources([110,110],180,4,repeated)).odds,[110,110])
 const ambiguous=structuredClone(center)
 ambiguous.cardSegs[0].mtchs[0].awy.bets.odds[0].values.push({odds:130})
 const twoPrices=await readSources([110,110],12,4,ambiguous)
 assert.equal(twoPrices.odds,null)
 reject(twoPrices,[alt])
 const coreDuplicate=await readSources([115,-135],10,2,center,true)
 assert.equal(coreDuplicate.odds,null)
 reject(coreDuplicate,[alt])
 const fallback=await readSources([110,110],10,180)
 assert.deepEqual(fallback.odds,[115,-135])
 assert.equal(fallback.asof,stamp(-10000))
 assert.deepEqual(fallback.open,[120,-140])
 const freshCore=await readSources([110,110],180,10)
 assert.deepEqual(freshCore.odds,[110,110])
 assert.equal(freshCore.asof,stamp(-10000))
 const agreement=await readSources([115,-135],15,10)
 assert.deepEqual(agreement.odds,[115,-135])
 assert.equal(agreement.asof,stamp(-10000))
}finally{globalThis.fetch=original}
console.log('Independent ESPN price conflict, alternate feed suppression, opening price and stale source checks passed.')
