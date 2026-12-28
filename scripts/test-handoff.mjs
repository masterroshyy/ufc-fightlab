// Run after the local build. All HTTP is handled by the fixture or in-memory worker.
import assert from 'node:assert/strict'
import test from 'node:test'
import {setImmediate as flush} from 'node:timers/promises'
import {harness,element,feed} from './engine-fixture.mjs'
import worker from './test-client.mjs'
const start=Date.parse('2031-12-30T22:00:00Z')
const lines=feed.picks.slice(0,2).map(p=>({...p,stake:25}))
const slip={id:'receipt1',lines,total_in:50,feed_generated_at:feed.generated_at,placed_at:new Date(start-1e3).toISOString()}
async function open({picks=feed.picks,saved=slip}={}){
 let now=start
 const requests=[]
 const ui=harness({Date:class extends Date{static now(){return now}},fetch:async(path,opts={})=>{
   if(path==='/feed.json')return Response.json({...feed,picks})
   if(path==='/api/slips'&&!opts.method)return Response.json({slips:[saved]})
   return new Promise(resolve=>requests.push({path,method:opts.method,body:JSON.parse(opts.body),reply:(data,status=200)=>resolve(Response.json(data,{status}))}))
 }})
 ui.open();await flush()
 const dialog=element('modal')
 return {E:ui.Engine,requests,advance:ms=>now+=ms,show:()=>{dialog.close();ui.Engine.dkOpenSlip(saved.id);return dialog.innerHTML},gen:()=>{dialog.close();ui.Engine.dkOpenGen();return dialog.innerHTML}}
}
test('Crossing kickoff cannot silently place stale picks',async()=>{
 const picks=[{...feed.picks[0],starts_at:new Date(start+1000).toISOString()},feed.picks[1]]
 const {E,requests,advance}=await open({picks})
 assert.ok(element('main').innerHTML.includes('data-kind="slip" data-id="100"'))
 advance(2000)
 E.whyBet('slip','100')
 assert.match(element('modal').innerHTML,/Team 0/)
 element('modal').close()
 const before=E.placeSlip();await flush()
 assert.equal(requests.length,0,'Changed stakes require a new confirmation')
 await before
 assert.ok(!element('main').innerHTML.includes('data-kind="slip" data-id="100"'))
 const reviewed=E.placeSlip();await flush()
 assert.deepEqual(requests[0].body.lines.map(l=>l.pick_id),[101])
 requests[0].reply({});await reviewed
})
test('Duplicated feed IDs cannot enter paper slips',async()=>{
 const picks=[feed.picks[1],feed.picks[1]]
 const {E,requests}=await open({picks})
 const before=E.placeSlip();await flush()
 const ids=requests[0]?.body?.lines.map(l=>l.pick_id)||[]
 if(requests.length)requests[0].reply({});await before
 assert.deepEqual(ids,[101])
})
test('Generated handoff ticks do not migrate when amounts change',async()=>{
 const {E,gen}=await open()
 assert.ok(gen().includes('0 of 8 placed'))
 E.dkTick(100,true)
 assert.ok(gen().includes('1 of 8 placed'))
 E.amtSet(400)
 assert.ok(gen().includes('0 of 8 placed'))
})
test('Started handoff rows exclude stakes and retain historic placed state',async()=>{
 const saved={...slip,dk:{100:{placed:true,got_price:150}},lines:[{...lines[0],starts_at:new Date(start-1).toISOString()},lines[1]]}
 const {show}=await open({saved})
 const html=show()
 assert.ok(html.includes('Already started'))
 assert.ok(html.includes('Total stake</small><b>$25.00'))
 assert.equal((html.match(/class="eng-dk-link"/g)||[]).length,1)
 assert.ok(/<input type="checkbox" (?=[^>]*disabled)(?=[^>]*checked)/.test(html))
})
test('A kickoff while the checklist is open disables further writes',async()=>{
 const saved={...slip,lines:[{...lines[0],starts_at:new Date(start+1000).toISOString()},lines[1]]}
 const {show,requests,advance,E}=await open({saved})
 show();advance(1000);E.dkTick(100,true);await flush()
 assert.equal(requests.length,0)
 assert.ok(element('dk-row-100').outerHTML.includes('Already started'))
 assert.ok(element('dkHead').innerHTML.includes('Total stake</small><b>$25.00'))
})
test('Rapid edits are serialized and pending changes survive earlier replies',async()=>{
 const {E,show,requests}=await open()
 show();E.dkTick(100,true);E.dkTick(101,true);E.dkGot(100,'-120');await flush()
 const first={100:{placed:true,got_price:null}},both={100:{placed:true,got_price:-120},101:{placed:true,got_price:null}}
 assert.equal(requests.length,1)
 assert.deepEqual(requests[0].body.lines,[{pick_id:100,...first[100]}])
 requests[0].reply({slip:{...slip,dk:first}})
 await flush()
 assert.equal(requests.length,2)
 assert.deepEqual(requests[1].body.lines,[{pick_id:100,...both[100]},{pick_id:101,...both[101]}])
 assert.ok(show().includes('2 of 2 placed'))
 requests[1].reply({slip:{...slip,dk:both}})
 await flush()
 const html=show()
 assert.ok(html.includes('2 of 2 placed'))
 assert.ok(html.includes('value="-120"'))
})
test('Failed writes do not appear as saved',async()=>{
 const {E,show,requests}=await open()
 show(); E.dkTick(100,true);await flush()
 assert.equal(requests.length,1)
 requests[0].reply({error:'Failed'},500);await flush()
 assert.ok(show().includes('0 of 2 placed'))
})
test('Prices must be valid American odds within API limits',async()=>{
 const {E,show,requests}=await open({saved:{...slip,dk:{100:{placed:true,got_price:150}}}})
 show()
 for(const input of ['100001','-1+10','1e4','++110'])E.dkGot(100,input)
 await flush()
 assert.equal(requests.length,0)
})
test('Worker validates IDs and duplicates, and preserves stakes after PATCH',async()=>{
 let doc=null
 const env={SLIPS_KV:{get:async()=>doc&&JSON.parse(doc),put:async(_,v)=>doc=v}}
 const send=(method,path,body)=>worker.fetch(new Request('https://test/api/slips'+path,{method,headers:{'Content-Type':'application/json'},...body&&{body:JSON.stringify(body)}}),env,{})
 const posted=await (await send('POST','',slip)).json()
 assert.ok(posted.slip)
 assert.equal((await (await send('POST','',slip)).json()).duplicate,true)
 const path='/'+posted.slip.id+'/dk'
 const body={lines:[{pick_id:100,placed:true,got_price:150}]}
 assert.equal((await send('PATCH','/unknown/dk',body)).status,404)
 assert.equal((await send('PATCH',path,{lines:[{...body.lines[0],pick_id:999}]})).status,400)
 assert.equal((await send('PATCH',path,{lines:body.lines.concat(body.lines)})).status,400)
 assert.equal((await send('PATCH',path,body)).status,200)
 const rows=(await (await send('GET','')).json()).slips
 assert.equal(rows.length,1);assert.deepEqual(rows[0].lines,posted.slip.lines)
 assert.deepEqual(rows[0].dk,{100:{placed:true,got_price:150}})
})
test('Missing times and ambiguous picks stay off the paper slip',async()=>{
 const picks=[feed.picks[0],{...feed.picks[0],odds_decimal:1.9},{...feed.picks[2],starts_at:null},feed.picks[1]]
 const {E,requests}=await open({picks})
 const placing=E.placeSlip()
 await flush()
 assert.deepEqual(requests[0].body.lines.map(l=>l.pick_id),[101])
 requests[0].reply({})
 await placing
})
test('Late POSTs fail but retries return the original receipt',async()=>{
 const expired={...slip,lines:slip.lines.map(l=>({...l,starts_at:'2020-01-01T00:00:00Z'}))}
 let doc=null
 const env={SLIPS_KV:{get:async()=>doc,put:async(_,v)=>{doc=JSON.parse(v)}}}
 const post=body=>worker.fetch(new Request('https://test/api/slips',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),env,{})
 assert.equal((await post(expired)).status,409)
 assert.equal(doc,null)
 const receipt=(await (await post(slip)).json()).slip
 const retry=await (await post(expired)).json()
 assert.equal(retry.duplicate,true)
 assert.equal(retry.slip.id,receipt.id)
 assert.equal(doc.slips.length,1)
})
test('Overlapping edits in one KV worker return a conflict and allow retry',async()=>{
 let doc={version:1,slips:[slip]},resume,signal
 const reading=new Promise(r=>signal=r),release=new Promise(r=>resume=r)
 const env={SLIPS_KV:{
  async get(){const copy=structuredClone(doc);signal();await release;return copy},
  async put(_,v){doc=JSON.parse(v)}
 }}
 const patch=pick_id=>worker.fetch(new Request('https://test/api/slips/'+slip.id+'/dk',{
  method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({lines:[{pick_id,placed:true,got_price:150}]})
 }),env,{})
 const first=patch(100)
 await reading
 // Wait for the other request to pass through the asynchronous gate.
 const timeout=setTimeout(resume,5000)
 const second=await patch(101)
 clearTimeout(timeout)
 resume()
 assert.equal((await first).status,200)
 assert.equal(second.status,409)
 assert.equal((await patch(101)).status,200)
 assert.deepEqual(Object.keys(doc.slips[0].dk),['100','101'])
})
test('A game entering the next 48 hours refreshes the slip even when the original list was empty',async()=>{
 const picks=[{...feed.picks[0],starts_at:new Date(start+48*3600000+1000).toISOString()}]
 const {E,advance}=await open({picks})
 E.poolWhen('2days')
 const selection='data-kind="slip" data-id="100"'
 assert.ok(!E.view().includes(selection))
 advance(1000)
 assert.ok(E.view().includes(selection),'Game became eligible at the boundary')
})
test('Tonight rolls forward at Eastern midnight without changing filters',async()=>{
 const picks=[feed.picks[0]]
 const {E,advance}=await open({picks})
 E.poolWhen('tonight')
 const selection='data-kind="slip" data-id="100"'
 assert.ok(!E.view().includes(selection))
 advance(7*3600000)
 assert.ok(E.view().includes(selection),'New Eastern day includes its scheduled evening game')
})
test('This week includes the next day of games after the calendar rolls over',async()=>{
 const picks=[{...feed.picks[0],starts_at:new Date(start+7*86400000).toISOString()}]
 const {E,advance}=await open({picks})
 E.poolWhen('week')
 const selection='data-kind="slip" data-id="100"'
 assert.ok(!E.view().includes(selection))
 advance(7*3600000)
 assert.ok(E.view().includes(selection))
})
test('Newly eligible picks require review before saving a revised paper slip',async()=>{
 const picks=[feed.picks[0],{...feed.picks[1],starts_at:new Date(start+48*3600000+1000).toISOString()}]
 const {E,requests,advance}=await open({picks})
 E.poolWhen('2days')
 assert.ok(!element('main').innerHTML.includes('data-kind="slip" data-id="101"'))
 advance(1000)
 const placing=E.placeSlip()
 await flush()
 if(requests.length)requests[0].reply({})
 await placing
 assert.equal(requests.length,0)
 assert.ok(element('main').innerHTML.includes('data-kind="slip" data-id="101"'))
})
test('Six older opponents cannot hide an upcoming pick in Best Bets search',async()=>{
 const upcoming=feed.picks[6]
 const past=feed.picks.slice(0,6).map(p=>({...p,opponent:upcoming.selection,starts_at:new Date(start-1).toISOString()}))
 const {E}=await open({picks:[...past,upcoming]})
 E.searchQ(upcoming.selection)
 const hits=element('engSearchOut').innerHTML
 assert.equal(hits.match(/data-id="(\d+)"/)?.[1],String(upcoming.pick_id))
 assert.equal((hits.match(/data-kind="pick"/g)||[]).length,6)
})
test('Custom amounts show leftover cents without changing any paper stake',async()=>{
 const {E,requests}=await open()
 const save=async amount=>{
  E.amtSet(amount)
  const placing=E.placeSlip()
  await flush()
  const req=requests.at(-1)
  req.reply({})
  await placing
  return req.body
 }
 const whole=await save(102)
 const custom=await save('102.85')
 assert.equal(requests.length,2)
 assert.deepEqual(custom,whole)
 assert.equal(custom.total_in,100)
 assert.ok(custom.lines.every(l=>l.stake>=5&&l.stake%5===0))
 assert.ok(E.view().includes('$2.85 left over.'))
})
test('Invalid custom amounts cannot create negative or infinite budgets',async()=>{
 const {E}=await open()
 for(const input of ['-7.55','1e309']){
  E.amtSet(input)
  assert.ok(E.view().includes('$0.00 left over.'))
 }
})
