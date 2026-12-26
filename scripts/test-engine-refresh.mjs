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
