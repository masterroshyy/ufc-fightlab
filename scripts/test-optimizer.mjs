import assert from 'node:assert/strict'
import worker from './test-client.mjs'
const read=async path=>(await worker.fetch(new Request('https://test/'+path),{},{})).json()
const payload=await Promise.all(['markets','history','matrix','roster','moves','rounds','news'].map(n=>read('api/'+n)))
const script=await (await worker.fetch(new Request('https://test/app.js'),{},{})).text()
const parts={}
const doc={querySelector:()=>null,querySelectorAll:()=>[],getElementById:id=>(parts[id]??={innerHTML:'',value:'',style:{},setAttribute(){},showModal(){this.open=true},close(){this.open=false},querySelectorAll:()=>[],contains:()=>false})}
const tests=`
;[board,historyDB,matrix,directory,movement,roundDB,newsDB]=payload
sdIndex=extras.sdIndex;mapData()
active='journal';betPage='Profit Optimizer'
journal={budget:1000,tickets:[],version:0}
for(const f of all()){f.odds=null;f.date=new Date(Date.now()+86400000).toISOString()}
const bout=all()[0]
bout.book='DraftKings';bout.odds=[-110,-110];bout.asof=new Date().toISOString()
const html=()=>el('opStage').innerHTML
assert.match(ProfitDesk.view(),/No bet/)
ProfitDesk.bank({value:'1000'})
assert.match(html(),/104.76%/)
const quote=(book,a,b)=>{
 ProfitDesk.editQuote(false);el('opBout').value='0';el('opBook').value=book
 el('opSide0').value=String(a);el('opSide1').value=String(b);ProfitDesk.accept()
 assert.equal(modal.open,false)
}
ProfitDesk.editQuote(false);el('opBout').value='0';el('opBook').value='FanDuel';ProfitDesk.accept()
assert.match(el('opError').textContent,/Only DraftKings/);modal.close()
assert.match(html(),/104.76%/)
assert.match(html(),/Price targets/)
assert(html().includes('+111'))
quote('DraftKings',110,-140)
assert.match(html(),/No bet/)
quote('DraftKings',110,110)
assert.match(html(),/DK split to verify/)
assert(html().includes('+$5.00')&&html().includes('−$50.00')&&html().includes('$900.00 uncommitted'))
assert(html().includes('DraftKings')&&!html().includes('FanDuel')&&html().includes('Test which tickets stand'))
const target={},checks=[{checked:false},{checked:true}]
const owner={closest:()=>({querySelector:()=>target,querySelectorAll:()=>checks})}
OutcomeGrid.test(owner,0);assert.equal(target.textContent,'Accepted $50.00 · Net −$50.00')
OutcomeGrid.test(owner,1);assert.equal(target.textContent,'Accepted $50.00 · Net +$55.00')
checks[1].checked=false
OutcomeGrid.test(owner,0);assert.equal(target.textContent,'Accepted $0.00 · Net $0.00')
ProfitDesk.bank({value:'0'});assert.match(html(),/No bet/)
ProfitDesk.bank({value:'1000'})
ProfitDesk.mode('tickets')
TicketDesk.add(bout,0,{book:'DraftKings',odds:110,manual:true,asof:bout.asof},50);ProfitDesk.updated(true)
assert(html().includes('With hedge')&&html().includes('Hedge projection')&&html().includes('$900.00 uncommitted'))
TicketDesk.project(false)
assert(html().includes('No hedge included')&&html().includes('$950.00 uncommitted'))
TicketDesk.mark(0,'won')
assert(html().includes('No remaining legs')&&html().includes('+$55.00'))
assert.equal(journal.tickets.length,0)
ProfitDesk.mode('value')
assert(html().includes('How the singles rule performed'))
ProfitDesk.mode('cover')
journal.tickets=[{...ProfitDesk.single(bout,0,{book:'DraftKings',odds:110,manual:true,asof:bout.asof},25),id:5,status:'Open'}]
ProfitDesk.updated(true)
assert(html().includes('No bet')&&html().includes('$975.00 uncommitted'))
console.log('Optimizer integration passed · no bet, crossed prices, partial execution, hedge comparison, scores, reservation, empirical picks.')
`
Function('document','payload','assert',script.slice(0,script.indexOf('function trimBoard'))+tests)(doc,payload,assert)
