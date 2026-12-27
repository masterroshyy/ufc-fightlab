// Offline BetLab smoke test. Delay each API independently and verify that
// resolving a request does not erase the active field, tab, or current view.
import assert from 'node:assert/strict'
import {setImmediate as flush} from 'node:timers/promises'
import {harness,element,document,fetches,wait,paints,feed} from './engine-fixture.mjs'
const ui=harness()
ui.open()
await flush()
assert.deepEqual(fetches.sort(),['/api/slips','/feed.json'])
assert.match(element('main').innerHTML,/engSlipBody/)
const amount=element('amount')
amount.value='245';amount.focus()
const stable=paints
wait.shift().reply({slips:[]})
await flush()
assert.equal(document.activeElement,amount)
assert.equal(paints,stable)
assert.match(element('engPlaceActions').innerHTML,/Place these paper bets/)
// Every visible and expanded slip line should open the correct dialog
// without replacing the main page. Also exercise the carousel and glossary.
const dialog=element('modal')
const slip=element('main').innerHTML
for(const pick of feed.picks){
 assert.ok(slip.includes('data-kind="slip" data-id="'+pick.pick_id+'"'))
 for(const kind of ['slip','pick']){
  ui.Engine.whyBet(kind,String(pick.pick_id))
  assert.equal(dialog.open,true)
  for(const text of [pick.selection,pick.opponent,pick.why,'+150']){
   assert.ok(dialog.innerHTML.includes(text),text)
  }
  if(kind==='slip'){
   assert.match(dialog.innerHTML,/Paper stake.*\$25\.00/)
   assert.match(dialog.innerHTML,/Profit if it wins.*\$37\.50/)
  }
  dialog.close()
 }
}
const pass=feed.passes[0]
ui.Engine.searchQ(pass.selection)
assert.match(element('engSearchOut').innerHTML,/data-kind="pass" data-id="pass-1"/)
ui.Engine.simCard('pass',pass.event_id)
assert.match(element('engSimCard').innerHTML,/Why the model passed/)
ui.Engine.whyBet('pass',pass.event_id)
assert.equal(dialog.open,true)
assert.ok(dialog.innerHTML.includes(pass.reason))
assert.match(dialog.innerHTML,/Target price.*-109/)
assert.doesNotMatch(dialog.innerHTML,/NaN|undefined|eng-whatif/)
dialog.close()
ui.Engine.explain('slip')
assert.equal(dialog.open,true)
assert.match(dialog.innerHTML,/practice bet/)
dialog.close()
assert.equal(paints,stable)
const metrics={accounts:[],combined:{slips:0,settled_lines:0,wins:0,losses:0,profit:0,roi:null}}
ui.Engine.betsTab('metrics')
const request=wait.shift()
assert.equal(request.path,'/api/metrics')
const tab=document.activeElement,prior=paints
request.reply(metrics)
await flush()
assert.equal(document.activeElement,tab)
assert.equal(paints,prior)
assert.match(element('engGroupMetrics').innerHTML,/Everyone/)
assert.equal(wait.length,0)
ui.Engine.betsTab('metrics')
ui.Engine.betsTab('place')
const query=element('search')
query.value='search';query.focus()
wait.shift().reply(metrics)
await flush()
assert.equal(document.activeElement,query)
assert.equal(wait.length,0)
assert.equal(fetches.filter(p=>p==='/api/metrics').length,2)
// An incomplete response must fall back to the generated snapshot once.
const offline=harness({fetch:async path=>Response.json(path==='/feed.json'?{picks:[]}:{slips:[]})})
element('main').removeAttribute('data-page')
offline.open()
await flush()
assert.match(element('main').innerHTML,/saved engine feed/)
assert.match(element('main').innerHTML,/engSlipBody|No open engine picks/)
console.log('BetLab refresh, account slips, metrics focus, stale response and request counts passed.')

// The ledger price and the most recent observation can differ. A later
// quote must never reprice the paper receipt or the saved checklist.
const pick={...feed.picks[0],market_prob:.38,priced_at:'2026-12-25T17:35:00Z',
 locked_at:'2026-12-25T17:35:00Z',movement:{last_american:130,last_seen:'2026-12-26T17:24:00Z'}}
const passOnly={...feed.passes[0],market_prob:.56}
let next={...feed,picks:[pick],passes:[passOnly],generated_at:'2026-12-26T19:00:00Z'}
let now=Date.parse('2026-12-26T20:00:00Z'),reads=0
const saved={id:'saved',lines:[{...pick,stake:200}]}
const changes=harness({
 Date:class extends Date{static now(){return now}},
 fetch:async path=>{
  if(path==='/api/slips')return Response.json({slips:[saved]})
  assert.equal(path,'/feed.json')
  reads++
  return Response.json(next)
 }
})
element('main').removeAttribute('data-page')
changes.open()
await flush()
const engine=changes.Engine
for(const kind of ['slip','pick']){
 engine.whyBet(kind,pick.pick_id)
 assert.match(dialog.innerHTML,/Price recorded Dec 25.*12:35 PM ET/)
 assert.match(dialog.innerHTML,/Later observation <b>\+130<\/b>.*Dec 26.*12:24 PM ET/)
 assert.match(dialog.innerHTML,/40\.0%/)
 assert.match(dialog.innerHTML,/38\.0%/)
 if(kind==='slip')assert.match(dialog.innerHTML,/Profit if it wins.*\$300\.00/)
 dialog.close()
}
for(const open of [()=>engine.dkOpenGen(),()=>engine.dkOpenSlip('saved')]){
 open()
 assert.match(dialog.innerHTML,/Paper odds <b>\+150/)
 assert.match(dialog.innerHTML,/Later observation <b>\+130/)
 assert.match(dialog.innerHTML,/Verify the current moneyline/)
 dialog.close()
}
engine.whyBet('pass',passOnly.event_id)
assert.match(dialog.innerHTML,/Break-even at -142.*58\.7%/)
assert.match(dialog.innerHTML,/Market without margin.*56\.0%/)
dialog.close()

// Re-entering Best Bets or resuming a phone must preserve the user's
// in-progress review until they opt into the new daily picks.
const moved={...pick,selection:'Replacement',movement:{last_american:160,last_seen:'2026-12-24T09:00:00Z'}}
next={...next,picks:[moved],generated_at:'2026-12-27T00:00:00Z'}
const previous=paints
query.focus()
await engine.load()
assert.equal(reads,1)
now+=180001
await engine.load()
assert.equal(reads,2)
assert.equal(document.activeElement,query)
assert.equal(paints,previous)
assert.equal(engine.feed.picks[0].selection,pick.selection)
assert.match(element('engFeedNotice').innerHTML,/Review updated picks/)
engine.reviewFeed()
assert.equal(engine.feed.picks[0].selection,'Replacement')
engine.whyBet('slip',pick.pick_id)
assert.doesNotMatch(dialog.innerHTML,/Later observation/)
dialog.close()
engine.dkOpenSlip('saved')
assert.doesNotMatch(dialog.innerHTML,/Price recorded|Later observation/)
dialog.close()
for(const update of [{...feed,generated_at:'2026-12-24T00:00:00Z'},{picks:[]}]){
 now+=180001
 next=update
 await engine.load()
 assert.equal(engine.feed.picks[0].selection,'Replacement')
 assert.doesNotMatch(element('engFeedNotice').innerHTML,/Review updated picks/)
}
next={...feed,generated_at:'2026-12-28T00:00:00Z',picks:[{...pick,starts_at:'bad timestamp'}]}
now+=180001
await engine.load()
engine.reviewFeed()
assert.match(element('main').innerHTML,/No upcoming picks match/)
assert.doesNotMatch(element('main').innerHTML,/Simulate upcoming picks/)
console.log('Price timestamps, paper returns, break-even, empty schedules and feed resumption passed.')
