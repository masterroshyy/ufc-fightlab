// Isolated generated tickets and a RAM-only storage implementation.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8')
const leagues=JSON.parse(read('src/leagues.json'))
const at=Date.parse('2026-12-22T15:00:00Z')
const stamp=n=>new Date(at+n).toISOString()
const date=class extends Date{static now(){return at}}
const nodes=new Map(),storage=new Map()
function el(id){
 if(!nodes.has(id))nodes.set(id,{id,innerHTML:'',dataset:{},classList:{add(){}},style:{},showModal(){this.open=true},close(){this.open=false},setAttribute(){}})
 return nodes.get(id)
}
const doc={getElementById:el,documentElement:{dataset:{account:'triage',owner:'x'.repeat(64)}}}
const ufc={version:1,budget:250,tickets:[]}
const sports={version:2,budget:100,tickets:[]}
const models=['app','bets','top-plays','bank'].map(n=>read('src/'+n+'.js')).join('\n;')
const run=Function('Date','document','sportLeagues','ufc','sports','assert','at','stamp',models+`
 {journal=ufc
 var Sports={bankBook:()=>sports,bankLeague:()=>'nfl',refreshLedger(){}}
 var ViewPosition={capture:()=>null}
 AccountJournal.ready=()=>true
 const writes=[]
 AccountJournal.write=async(k,value)=>{writes.push(value);Object.assign(k?sports:ufc,value);return true}
 active='sport'
 const B=BankDesk
 const l={name:'A <script>',id:'1001',aid:'10',bid:'11',event:'100',date:stamp(-60000),a:'A',b:'B',method:-1,j:0,odds:120}
 const g={match:'C vs D',label:'C',league:'nfl',event:'nfl/44',key:'a',odds:120,aid:'3',bid:'4',start:stamp(-3600000)}
 const top={id:at-7200000,status:'Won',stake:12,d:2.2,legs:[l],settledAt:at-1200,paidCents:2420}
 const paper={...top,id:at-9000000,status:'Lost',paidCents:0}
 const game={id:at-7200000,status:'Open',stake:900,gross:1980,legs:[g]}
 const settled={...game,id:game.id-500,status:'Cashed out',paidCents:850,settledAt:at-1}
 ufc.tickets=[top];ufc.paper=[paper]
 sports.tickets=[game,settled]
 assert.equal(B.available(0).free,26220)
 assert.equal(B.available(1).free,9050)
 ufc.desk={linked:true,initial:25000,unit:100,weekly:5000,daily:4500,exposure:1500,loss:1000,single:700,auto:false,until:0}
 assert.equal(B.available(1).free,25270)
 assert.equal(B.available(0).free,25270)
 assert.equal(B.available(0).room,600)
 assert.equal(B.available(1).room,600)
 assert.equal(B.available(0).settled.length,2)
 assert.match(B.warnings(1,[g],7),/already depend|already.*depend/)
 assert.match(B.warnings(1,[g],7),/exceeds/)
 assert.equal(B.summarize([B.packed(0,paper,true)]).profit,-1200)
 assert.equal(B.limits([B.packed(1,game)],{...ufc.desk,until:at+500}).left,0)
 assert.equal(B.limits([B.packed(1,game)],{...ufc.desk,exposure:900}).left,0)
 assert.equal(B.limits([B.packed(1,settled)],{...ufc.desk,loss:50}).left,0)
 assert.equal(B.limits([B.packed(1,settled)],{...ufc.desk,loss:50},at+86400000).reason,'')
 assert.equal(B.returned(1001,[-115,130]),4304)
 assert.deepEqual(B.projected({...B.packed(1,game),legs:[g,{odds:-120}]},['won','void']),{status:'Won',value:1980})
 assert.equal(B.projected(B.packed(1,game),['pending']).status,'Open')
 assert.equal(B.projected(B.packed(1,game),['void']).value,900)
 const oct={asof:stamp(-3000),cards:[{id:l.event,date:l.date,fights:[{id:l.id,ids:[l.bid,l.aid],state:'post',winner:1,n:3,r:2,method:'KO'}]}]}
 assert.equal(B.liveFight(l,oct,at).grade,'won')
 assert.equal(B.liveFight({...l,method:11},oct,at).grade,'won')
 assert.equal(B.liveFight({...l,method:1},oct,at).grade,'lost')
 assert.equal(B.liveFight({...l,method:4,j:2},oct,at).grade,'lost')
 assert.equal(B.liveFight({...l,method:5,j:2},oct,at).grade,'won')
 assert.equal(B.liveFight({...l,bid:'wrong'},oct,at).grade,'pending')
 assert.equal(B.liveFight(l,{...oct,stale:true},at).grade,'pending')
 const result={id:'44',a:{id:'3',score:10},b:{id:'4',score:14},start:g.start,status:'Final',state:'post',checked:stamp(-5000)}
 assert.equal(B.sportResult(g,result,at).grade,'lost')
 assert.equal(B.sportResult({...g,key:'spreadA',line:4},result,at).grade,'void')
 assert.equal(B.sportResult({...g,key:'under',line:24.5},result,at).grade,'won')
 assert.equal(B.sportResult({...g,key:'over',line:24},result,at).grade,'void')
 for(const patch of [{aid:'7'},{start:stamp(-90000000)},{event:'nfl/55'},{prop:true},{manual:true}])assert.equal(B.sportResult({...g,...patch},result,at).grade,'pending')
 for(const patch of [{saved:true},{state:'in'},{status:'Cancelled'},{checked:stamp(-200000)}])assert.equal(B.sportResult(g,{...result,...patch},at).grade,'pending')
 board={cards:[],history:{'1001-10-11':[[stamp(-5000),-140,120],[stamp(-120000),-130,110],[stamp(-3600000),-170,140]]}}
 assert.equal(B.lastQuote(l,at).price,-130)
 assert.equal(B.lastQuote({...l,j:1},at).price,110)
 assert.equal(B.lastQuote({...l,method:1},at),undefined)
 assert.equal(B.lastQuote({...l,date:stamp(-4600000)},at),undefined)
 assert.ok(B.assess(B.packed(0,top),l,0,at).clv>0)
 assert.deepEqual(B.parse('A fighter +145\\nB fighter −125\\nStake $12.50\\nParlay +441'),{stake:'12.50',combined:'441',selections:[{label:'A fighter',price:145},{label:'B fighter',price:-125}]})
 const safe=html=>assert.ok(html.length>300&&!/(?:NaN|undefined|Infinity|Invalid Date|<script>)/.test(html),html.slice(0,500))
 for(const k of [0,1]){
  for(const paper of [false,true]){
   B.filter('paper',paper)
   for(const tab of ['risk','tickets','analytics']){
    B.filter('tab',tab)
    for(const group of ['market','model','week','league','type','price','source']){
     B.filter('group',group)
     safe(B.view(k))
    }
   }
  }
 }
 B.settings();safe(modal.innerHTML)
 B.review(0,top.id,false);safe(modal.innerHTML)
 B.review(1,game.id,false);safe(modal.innerHTML)
 B.importer(1);safe(modal.innerHTML)
 modal.close()
 const rows=[['Draft',20,2],['Open',5,2],['Won',30,2.2],['Lost',10,2],['Won',8,1.75],['Void',45,5]]
 journal={budget:250,tickets:rows.map(([status,stake,d],i)=>({id:at-i*3600000,status,stake,d,legs:[{name:'Test fighter <script>'}]}))}
 B.filter('paper',false); B.filter('tab','tickets')
 const bank=B.view(0);safe(bank)
 assert(bank.includes(dollars(277)));assert(bank.includes(dollars(282)))
 BankrollView.inspect(2);assert(el('tb-read').innerHTML.includes(dollars(246)))
 const signal={event:'nfl/44',market:'Moneyline',label:'Home',match:'Home vs Away',home:'Home',away:'Away',price:120,key:'a',p:.65,push:0,asof:stamp(-2000),start:stamp(120000),n:16}
 const opponent={...signal,key:'b',price:-130,p:.35,label:'Away'}
 const v={leagueId:'nfl',league:'NFL',rows:[signal,opponent]}
 assert.equal(TopPlays.rank(v,'likely').rows[0].label,'Home')
 assert.equal(TopPlays.rank(v,'avoid').rows[0].label,'Away')
 assert.equal(TopPlays.rank(v,'gap').rows.length,1)
 return true}
`)
assert(run(date,doc,leagues,ufc,sports,assert,at,stamp))
const store=Function('sportLeagues','json',read('worker/journal.js')+';return JournalStore')(leagues,(payload,status=200)=>({payload,status}))
const headers=new Headers({'X-FightLab-Account':'triage','X-FightLab-Owner':'test'})
const bucket={get:async k=>storage.has(k)?{json:async()=>JSON.parse(storage.get(k)),etag:'1'}:null,put:async(k,v)=>storage.set(k,v)}
const post=(body,sports=false)=>store.serve({headers,method:'POST',text:async()=>JSON.stringify(body)},bucket,'triage','test',sports)
const desk={...ufc.desk,until:Date.now()+86400000}
const data={...ufc,desk,version:0,owner:'test'}
assert.equal((await post(data)).status,200)
assert.equal((await post({...data,version:1,desk:{...desk,until:0}})).status,400)
assert.equal((await post({...data,version:1,desk:{...desk,unit:-1}})).status,400)
assert.equal((await post({...data,version:1,paper:[{...data.tickets[0],paidCents:-1}]})).status,400)
assert.equal((await post({...data,version:1,owner:'different'})).status,403)
const sportTicket={...sports.tickets[0],ticketOdds:135,date:stamp(0)}
assert.equal((await post({version:0,budget:250,tickets:[sportTicket],paper:[sportTicket],owner:'test'},true)).status,200)
assert.equal((await post({version:1,budget:250,tickets:[{...sportTicket,ticketOdds:60}],owner:'test'},true)).status,400)
console.log('Passed unified balances, separate paper, actual payouts, ET limits, cooldown, exact leg status, closing prices, review views, imports and top-play categories.')
