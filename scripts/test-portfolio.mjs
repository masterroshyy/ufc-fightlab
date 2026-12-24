import assert from 'node:assert/strict'
import worker from './test-client.mjs'
const read=async path=>(await worker.fetch(new Request('https://test/'+path),{},{})).json()
const payload=await Promise.all(['markets','history','matrix','roster','moves','rounds','news'].map(n=>read('api/'+n)))
const script=await (await worker.fetch(new Request('https://test/app.js'),{},{})).text()
const parts={}
const doc={querySelector:()=>null,getElementById:id=>(parts[id]??={innerHTML:'',value:'',style:{},setAttribute(){},showModal(){},close(){}})}
const tests=`
;[board,historyDB,matrix,directory,movement,roundDB,newsDB]=payload
sdIndex=extras.sdIndex;mapData()
assert.ok(newsDB.articles.length>=10)
for(const page of [newsView,marketsView,movementView,simView,auditView,hedgeView,journalView]){
 const html=page()
 assert(html.length>200&&!/NaN|undefined/.test(html),page.name)
}
{
 const safe=html=>assert.ok(!/(?:NaN|undefined|Infinity|Invalid Date)/.test(html),html.slice(0,1000))
 for(const [route,names] of [
  ['sim/d661ce4da776fc20/9e8f6c728eb01124',['Petr Yan','Justin Gaethje']],
  ['sim/275aca31f61ba28c/0d8011111be000b2',['Islam Makhachev','Sean Strickland']]
 ]){
  assert.equal(readRoute(route),'sim')
  const f=simulated()
  assert.deepEqual(sides(f).map(x=>x.name),names)
  safe(StyleMap.view(f))
  safe(simView())
  const cfg={count:10000,t:0,u:0,v:0},r=[3,5].map(n=>experiment(f,n,cfg,23))
  const output=weightHeadline(f,r,cfg)
  safe(output)
  assert(output.includes('What favors each fighter'))
  console.log('Baseline',output.split('UFC baseline?</p>')[1].split('<small>')[0].replace(/<[^>]*>/g,' '))
 }
 const replay=FightReplay.rows()
 for(const sample of [replay,replay.slice(0,1),replay.filter(r=>r.n===5)]){
  if(!sample.length)continue
  safe(ResultsPlot.build(sample))
  for(const k of ['accuracy','reliability','error']){
   ResultsPlot.set(k);safe(el('reportPlot').innerHTML)
  }
 }
 const now=Date.now()
 const rows=[['Draft',20,2],['Open',5,2],['Won',30,2.2],['Lost',10,2],['Won',8,1.75],['Void',45,5]]
 journal={budget:250,tickets:rows.map(([status,stake,d],i)=>({id:now-i*3600000,status,stake,d,legs:[{name:'Test fighter <a>'}]}))}
 betPage='Journal'
 const bank=journalView()
 safe(bank)
 assert(bank.includes(dollars(250+36-10+6-5)))
 assert(bank.includes(dollars(250+36-10+6)))
 assert(!bank.includes('Test fighter <a>'))
 const list=BankrollView.build(journal.tickets.filter(x=>x.status==='Won'||x.status==='Lost'),journal.budget)
 assert.deepEqual(list.map(pt=>pt.value),[250,256,246,282])
 BankrollView.inspect(2);assert(el('tb-read').innerHTML.includes(dollars(246)))
 for(const pair of [[0,0],[10,5],[-10,1],[5,-9],[-1,-2]]){
  safe(tradeOutcomes('Net','First','Second',...pair))
 }
 for(const [k,v] of Object.entries({hs:100,hg:250,ho:'110',hh:'',ht:'.01'}))el(k).value=v
 hedge();assert(el('hx').innerHTML.includes('Conditional example'));el('hc').checked=el('hc2').checked=true;hedge();safe(el('hx').innerHTML);assert(el('hx').innerHTML.includes('Both outcomes positive'))
 stake=10;slip=[{odds:150,p:.6}];reprice();safe(el('pricing').innerHTML);assert(el('pricing').innerHTML.includes(dollars(15)));assert(el('pricing').innerHTML.includes(dollars(-10)))
 marketPage='Line movement';let lines=marketsView();assert.ok(lines.includes('Seven-day heatmap'));assert(lines.indexOf('dc-plot')<lines.indexOf('ml-stats'))
 FightLines.update('search','Garcia');assert(el('movement-rows').innerHTML.includes('Yair Rodriguez'))
 FightLines.update('search','no such fighter');assert(el('movement-rows').innerHTML.includes('No matching prices'))
 for(const k of ['dk','bfo']){FightLines.source(k);assert(!el('movement').outerHTML.includes('Seven-day heatmap'))}
 marketPage='Prices';marketFilter='all';let odds=marketsView();safe(odds);assert.equal((odds.match(/<tbody>/g)||[]).length,all().length)
 for(const group of ['Singles','Props','2 legs','3 legs','Prop watch']){TicketLab.state.group=group;safe(TicketLab.view());TicketLab.set('book','50% market');safe(el('ti-replay').innerHTML);safe(el('ideaResults').innerHTML)}
 console.log('Deep market tests passed')
}
`
Function('document','payload','assert',script.slice(0,script.indexOf("if(typeof window!=='undefined'&&window.addEventListener)window.addEventListener('hashchange'"))+tests)(doc,payload,assert)
