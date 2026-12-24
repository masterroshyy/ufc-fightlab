// Isolated source-level test. No deployment, live feed or real journal access.
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const read=n=>readFileSync(new URL('../src/'+n+'.js',import.meta.url),'utf8')
const parts={}
const doc={getElementById:id=>parts[id]??={innerHTML:'',get value(){return this.v||''},set value(x){this.v=String(x)},checked:false,classList:{add(){},remove(){}},close(){},focus(){}},querySelector:()=>null}
const body=['model','app','bets','profit','tickets','money-math','settlements'].map(read).join('\n;\n')+`
let betPage='Card picks',hash='',renders=0
const DKCards={view(){return 'landing-page'}},TicketLab={valid:x=>Number.isInteger(+x)&&Math.abs(x)>=100}
render=()=>renders++
subLocation=x=>hash=x
const ProfitDesk={snapshotLeg:l=>l,single:(f,j,q,stake)=>({stake,d:dec(q.odds),book:q.book,legs:[{...l,odds:q.odds,j,name:f.b,other:f.a}]}),updated:()=>{}}
const f={id:'st',a:'Alpha',b:'Beta',odds:[-120,130],book:'DraftKings',date:new Date(Date.now()+360000).toISOString(),asof:new Date().toISOString()}
board={cards:[{fights:[f]}]}
byName=new Map()
const l={id:f.id,a:f.a,b:f.b,name:f.a,other:f.b,method:-1,odds:110,j:0}
const base={id:7,status:'Open',stake:50,d:2.1,legs:[l]}
const dk={...base,id:8,book:'DraftKings'}
const other={...base,id:9,book:'FanDuel'}
const foreignLeg={...dk,id:10,legs:[{...l,src:'Other'}]}
journal={budget:250,tickets:[base,dk,other,foreignLeg]}
assert(journalView().includes('landing-page'));assert(journalNav().indexOf('Card picks')<journalNav().indexOf('Profit Optimizer'))
for(const [tab,path] of [['Card picks','picks'],['Profit Optimizer','optimizer'],['Hedge saver','hedge'],['Slip','calculator'],['Ideas','ideas'],['Journal','journal']]){
 switchBets(tab);assert.equal(hash,path)
}
assert.deepEqual(journal.tickets.map(DKProjection.allowed),[false,true,false,false])
assert.match(journalView(),/Confirm DraftKings/);assert.match(journalView(),/Journal only/)
const original=JSON.stringify(journal)
const offer=book=>({book,odds:120,asof:f.asof})
const tickets=books=>TicketDesk.view({rows:[{f,sides:[[],books.map(offer)]}]},100,{})
assert.equal(tickets(['FanDuel']).newBets,undefined)
const good=tickets(['DraftKings']);assert.equal(good.newBets[0].book,'DraftKings')
assert.equal(good.tickets.length,2);assert(!good.head.includes('FanDuel'))
assert(!hedgeView().includes('FanDuel'));assert(hedgeView().includes('value="8"'));assert(!hedgeView().includes('value="9"'))
DKProjection.confirm(9);assert(!DKProjection.allowed(other))
DKProjection.confirm(7);assert(DKProjection.allowed(base));assert.equal(JSON.stringify(journal),original)
el('hleg').value=0
useHedgeSource('8');assert.equal(el('ho').value,'130')
f.book='Other';useHedgeSource('8');assert.equal(el('ho').value,'')
useHedgeSource('9');assert.equal(el('hs').value,'')
f.book='DraftKings';f.asof=new Date(Date.now()-3600000).toISOString()
useHedgeSource('8');assert.equal(el('ho').value,'')
assert.equal(tickets(['DraftKings']).newBets,undefined)
slip=[{...l,src:'FanDuel'}];quoted=140;assert(!calc().d)
slip=[{...l,book:'DraftKings',src:'DraftKings',manual:true}];assert(!!calc().d)
slip=[{odds:-150},{odds:-200},{odds:130}];quoted='';assert(Math.abs(calc().d*20-115)<1e-8)
return (async()=>{
 let next
 saveJournal=async value=>{next=value;return true}
 go=()=>{}
 stake=15;slip=[{...l,book:'FanDuel'}];quoted=150
 await saveTicket('Draft')
 assert.equal(next,undefined)
 quoted='';slip=[{...l,book:'DraftKings',src:'DraftKings',manual:true}]
 await saveTicket('Draft')
 assert.equal(next.tickets[0].book,'DraftKings')
 assert.equal(next.tickets[0].legs[0].book,'DraftKings')
 assert.deepEqual(next.tickets.slice(1),journal.tickets)
 assert.equal(JSON.stringify(journal),original)
})()
`
await Function('document','assert','setTimeout',body)(doc,assert,()=>{})
console.log('DK routing, journal, ticket, hedge and projection guards passed.')
