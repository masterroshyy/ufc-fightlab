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
