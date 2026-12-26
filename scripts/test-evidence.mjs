// Offline synthetic fixtures, ephemeral account state, no external requests.
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8')
const now=Date.parse('2031-02-03T17:00Z'),stamp=(d=0)=>new Date(now+d).toISOString()
class Clock extends Date {static now(){return now}}
const store=new Map()
const bucket={get:async k=>store.get(k),put:async(k,val,{onlyIf}={})=>{
 if(onlyIf?.etagMatches&&store.get(k)?.etag!==onlyIf.etagMatches||onlyIf?.etagDoesNotMatch==='*'&&store.has(k))return null
 const x={json:async()=>JSON.parse(val),etag:String(Math.random())}
 store.set(k,x);return x
}}
const framework=read('src/scanner.js')+';'+read('src/irl-mma.js')+';'+read('worker/evidence.js')+';'+read('worker/pulse.js')
const {E,P}=Function('Date','sportLeagues','read','json',framework+';return {E:EvidenceStore,P:PulseStore}')(Clock,[],async(b,k)=>(await b.get(k+'.json'))?.json(),o=>o)
const x={id:'21',aid:'10',bid:'11',a:'Blue',b:'Red',rounds:3,book:'DraftKings',odds:[-120,103],open:[-115,100],
 asof:stamp(),boutStart:stamp(7200000),source:'ESPN',propsAsOf:stamp(),props:[[325,400],[550,400],[225,500]],
 total:{round:1.5,book:'DraftKings',prices:[-110,-110],asof:stamp()}}
const c={id:'987',date:stamp(3600000),name:'Fight night',fights:[x,{...x,id:'22',a:'Gold',b:'Silver',aid:'12',bid:'13',boutStart:stamp(5400000)}]}
const board={updated:stamp(),calendarAsOf:stamp(),cards:[c]}
const ev={start:c.date,id:c.id,bouts:c.fights.map(f=>({id:f.id,n:f.rounds,names:[f.a,f.b],ids:[f.aid,f.bid],shadow:{Elo:.47}})),rows:[]}
for(const f of c.fights){
 const fight=f.id
 for(const j of [0,1]){
  ev.rows.push({fight,key:'ml'+j,pick:j?f.b:f.a,j,p:j?.4:.6,market:'Moneyline',method:-1})
  ev.rows.push({fight,key:'by'+j,pick:'By KO',j,p:j?.1:.3,market:'Winner by method',method:0})
  for(const method of [10,11,12])ev.rows.push({fight,key:method+'-'+j,pick:'Finish',market:'Win in round',p:method===10?.15:.05,method,j})
 }
}
ev.rows.push({key:'combo',pick:'Blue plus Gold',p:.36,market:'Parlay',legs:c.fights.map(f=>({fight:f.id,method:-1,j:0}))})
const base={board,forecasts:[ev],now},doc={}
assert(E.update(doc,base))
assert(!E.update(doc,base))
const data=Object.values(doc.records),by=k=>data.find(r=>r.kind===k)
assert.equal(data.length,9)
assert.equal(by('Moneyline').entry.price,-120)
assert.equal(by('Moneyline').last,null)
assert.equal(by('Moneyline').shadow.Elo,.47)
assert.equal(by('Moneyline').p,.6)
assert.equal(by('Method').entry.price,325)
assert.equal(by('Round').entry,null)
assert(!by('Parlay').entry)
assert.equal(by('Total').line,1.5)
assert(Math.abs(by('Total').p-Math.sqrt(.7*.6))<1e-8)
assert.equal(E.fair([100,100],0),.5)
assert.equal(E.fair([100,null],0),null)
assert.equal(E.fair([200,200],0),null)
for(const patch of [{saved:true},{asof:stamp(1)},{asof:stamp(-180000)},{manual:true},{book:'Other'},{odds:[100,null]},{suspended:true},{state:'in'}]){
 const safe=structuredClone(base)
 safe.board.cards[0].fights=safe.board.cards[0].fights.map(f=>({...f,...patch}))
 assert.equal(E.update({},safe),false)
}
assert.equal(E.update({},{...base,now:now+3600000}),false)
const newBoard=structuredClone(board)
newBoard.updated=stamp(60000)
newBoard.cards[0].fights[0].asof=newBoard.updated;newBoard.cards[0].fights[0].odds=[-140,115]
const later=structuredClone(ev)
later.rows[0].p=.2
assert(E.update(doc,{...base,board:newBoard,forecasts:[later],now:now+60000}))
assert.equal(by('Moneyline').p,.6);assert.equal(by('Moneyline').entry.price,-120)
assert.equal(by('Moneyline').last.price,-140)
await Promise.all([E.record(bucket,base),E.record(bucket,base),E.record(bucket,base)])
assert.equal((await E.route(bucket)).rows.length,9)
const sub=structuredClone(board)
sub.cards[0].fights[0].bid='19'
const changed=structuredClone(doc)
E.update(changed,{board:sub,now:now+30000})
assert.equal(Object.values(changed.records).filter(r=>r.status==='void').length,5)
const finals={id:c.id,start:c.date,outcomes:{'21':{j:0,k:0,r:1,n:3,elapsed:122,actual:'Blue KO'},'22':{j:0,k:2,r:3,n:3,elapsed:900,actual:'Gold DEC'}}}
assert(E.update(doc,{results:[finals],now:now+12000000}))
assert.equal(by('Moneyline').status,'hit');assert.equal(by('Method').status,'hit')
assert.equal(by('Total').status,'miss');assert.equal(by('Round').status,'hit')
assert.equal(by('Parlay').status,'hit')
assert(!E.update(doc,{results:[finals],now:now+12500000}))
finals.outcomes['21'].elapsed=450
assert(E.update(doc,{results:[finals],now:now+12600000}))
assert.equal(by('Total').status,'push')
finals.outcomes['21']={void:true,actual:'Result corrected'}
assert(E.update(doc,{results:[finals],now:now+12610000}))
assert.equal(by('Round').status,'void');assert.equal(by('Parlay').status,'void')
const during={updated:stamp(),calendarAsOf:stamp(),cards:[],remaining:[{...c,date:stamp(-1800000),fights:[x]}]}
const event=P.fixtures('ufc',during)[0]
assert.equal(event.boutStart,x.boutStart)
assert.equal(P.matchQuote(event,{key:'a',line:null}).price,-120)
assert(!P.matchQuote({...event,boutStart:null},{key:'a',line:null}))
const keys=E.clocks({},during,now)
assert.equal(keys['21-10-11'].current,true)
assert.equal(E.clocks(keys,{...during,calendarAsOf:stamp(-181000)},now)['21-10-11'].current,false)
const clockCode=read('src/markets.mjs').replaceAll('export ','')
const upcoming=Function(clockCode+';return upcoming')()
const comp=(id,time)=>({id,date:time,status:{type:{state:'pre'}},competitors:[{id:'1',athlete:{displayName:'One'}},{id:'2',athlete:{displayName:'Two'}}]})
const fixture={id:'123',date:stamp(-60000),status:{type:{state:'in'}},competitions:[comp('50',stamp(600000))]}
assert.equal(upcoming(fixture,now,true).fights[0].boutStart,stamp(600000))
fixture.competitions.push(comp('51',stamp(600000)))
assert.equal(upcoming(fixture,now,true),null)
fixture.competitions[1].date=stamp(-60000);fixture.competitions[0].timeValid=false
assert.equal(upcoming(fixture,now,true),null)
console.log('Frozen DK observations, late quotes, five market types, voids, corrections, concurrent capture, stale feeds and per-bout clocks passed.')
const elements=new Map(),el=id=>{
 if(!elements.has(id))elements.set(id,{innerHTML:'',querySelectorAll:()=>[],style:{}})
 return elements.get(id)
}
const document={getElementById:el,documentElement:{dataset:{owner:'1'.repeat(64),account:'triage'}}}
const app=['app','bets','bank','evidence'].map(k=>read('src/'+k+'.js')).join('\n;')
const ui=Function('document','fixture','Date','queueMicrotask',app+`
 const Sports={bankBook:()=>({tickets:[],budget:100})}
 popup=(title,body)=>({title,body})
 AccountJournal.load=async k=>k
 AccountJournal.ready=()=>true
 api=async()=>fixture
 return {M:Evidence,B:BankDesk,install:v=>{journal=v},setBoard:v=>{board=v}}`)(document,{rows:data,updated:stamp()},Clock,()=>{})
const {M,B}=ui
const {open,settled,preview}=M.example()
const groups=M.dependencies(open)
assert.equal(groups[0].risk,1800);assert.deepEqual(groups[0].tickets,[0,1,2])
const states=new Map([['ufc/ex1',{result:'b0'}]])
const lost=M.scenario(open,states)
assert.equal(lost.locked,-1800);assert.equal(lost.remaining,700)
const protectedBook=M.scenario(open.concat(preview),states)
assert.equal(protectedBook.locked,-1667)
states.set('ufc/ex1',{result:'a2'})
assert.equal(M.scenario(open,states).locked,700)
states.set('ufc/ex1',{result:'void'});states.set('ufc/ex2',{result:'a'})
assert.equal(M.scenario(open,states).locked,300)
states.set('nfl/example',{result:'score',a:17,b:10})
states.set('nba/example',{result:'score',a:111,b:103})
const last=M.scenario(open,states)
assert.equal(last.partial,false)
assert.deepEqual(last.rows.map(r=>r.status),['Void','Void','Won','Won','Won'])
assert.equal(M.resolveLeg({j:0,method:10},{result:'a01'}),'won')
assert.equal(M.resolveLeg({j:0,method:0},{result:'a2'}),'lost')
assert.equal(M.resolveLeg({j:0,method:5},{result:'at'}),'won')
assert.equal(M.resolveLeg({key:'spreadB',line:7},{result:'score',a:17,b:10}),'void')
assert.equal(M.resolveLeg({key:'under',line:27},{result:'score',a:17,b:10}),'void')
assert.equal(M.resolveLeg({key:'a',threeWay:true},{result:'score',a:6,b:6}),'lost')
assert.equal(M.curve(settled.slice(0,4)).n,4)
const sims=M.curve(settled,30,500)
assert.equal(sims.bands.length,31);assert.equal(sims.bands[0][0],-500);assert(sims.adverse>=sims.median&&sims.median>=500)
assert.deepEqual(M.curve(settled,30,500),sims)
const report=M.report(Array.from({length:30},(_,i)=>({...by('Moneyline'),event:String(i),status:i%3===0?'miss':'hit'})))
assert.equal(report.n,30);assert.equal(report.accuracy,2/3);assert(report.accRange&&report.roiRange)
assert.equal(report.comparison[0].n,30)
assert.equal(M.report([...data]).comparison.length,3)
const safe=s=>{assert(s.length>250);assert(!/undefined|NaN|Invalid Date|Infinity|<script>/.test(s))}
safe(M.risk());safe(M.view())
M.demo()
safe(el('ev-risk').innerHTML)
M.setOutcome(0,'b0');M.setDays(90);M.stress(true);M.preview(-1)
safe(el('ev-risk').innerHTML);assert(el('ev-risk').innerHTML.includes('$18.00'))
M.demo()
ui.install({budget:100,tickets:[{status:'Open',id:now-500,stake:6,d:2,legs:[{...open[0].legs[0],a:'<script>',name:'<script>'}]}]})
safe(M.risk())
await M.reload(false)
for(const k of ['Moneyline','Round','Method','Total','Parlay']){M.filter('market',k);safe(el('ev-report').innerHTML)}
ui.setBoard({...during,boutClocks:keys})
M.follow(x.id,x.a,x.b,'a',-140)
assert(M.view().includes('Target still met'))
M.follow(x.id,x.a,x.b,'a',-101)
assert(M.view().includes('Price moved below target'))
M.follow(x.id,'Other',x.b,'a',-140)
assert(M.view().includes('The original matchup is no longer listed.'))
M.clearWatch()
const leg={id:x.id,aid:x.aid,bid:x.bid,method:-1,j:0,event:c.id,date:stamp(-1800000)}
const close={...keys['21-10-11'],boutStart:stamp(-100),last:{at:stamp(-2000),odds:[140,-155]}}
ui.setBoard({boutClocks:{'21-10-11':close}})
assert.equal(B.lastQuote(leg,now).basis,'bout')
assert.equal(B.lastQuote(leg,now).price,140)
assert.equal(B.lastQuote({...leg,bid:'33'},now),undefined)
console.log('Cross-sport portfolio, correlated fighters, partial void repricing, score projections, drawdown replay, intervals, empty and sample UI states passed.')

// The same clock and freshness guards apply to scanner, watches and evidence.
for(const delta of [{updated:stamp(-180000)},{calendarAsOf:stamp(-180000)},{stale:true},{origin:'saved'}]){
 const snapshot={...during,...delta}
 assert(!P.fixtures('ufc',snapshot)[0].q)
 assert(!E.clocks({},snapshot,now)['21-10-11']?.current)
}
for(const patch of [{cancelled:true},{state:'in'},{saved:true},{status:'Postponed'},{boutStart:null},{boutStart:stamp(14*3600000)}]){
 const snapshot={...during,remaining:[{...during.remaining[0],fights:[{...x,...patch}]}]}
 assert(!P.fixtures('ufc',snapshot)[0].q)
 assert(!E.clocks({},snapshot,now)['21-10-11']?.current)
}
const inactive={...board,scores:{cards:[{id:c.id,fights:[{id:x.id,state:'in'}]}]}}
assert(!E.inputRows(ev,c,now,inactive).some(r=>r.fight===x.id))
const entry={at:stamp(-240000),price:110,p:.46}
const priced={event:'demo',start:stamp(300000),entry,last:entry,status:'hit',p:.5}
for(const at of [stamp(-240000),stamp(-360000),stamp(1000),null]){
 const stats=M.report([{...priced,last:{...entry,at}}])
 assert.equal(stats.clvN,0)
 assert.equal(stats.comparison[2].n,0)
 assert.equal(stats.entryOnly,1)
}
const observed={...entry,at:stamp(-60000)}
const recaptured=M.report([{...priced,last:observed}])
assert.equal(recaptured.clvN,1)
assert.equal(recaptured.clv,0)
assert.equal(recaptured.within15,1)
assert.equal(recaptured.medianGap,6)
assert.equal(recaptured.comparison[2].n,1)
assert.equal(M.report([{...priced,start:stamp(-60000),last:observed}]).clvN,0)
assert.equal(M.report([{...priced,start:stamp(-120000),boutStart:stamp(300000),last:observed}]).clvN,1)
console.log('Shared clocks and entry-only, unchanged-price, late and expired proxy observations passed.')

// Party-level aggregation includes opponents separately from direct choices.
// Duplicate participant appearances on a parlay must not double the stake.
const cash=(risk,...legs)=>({risk,legs})
const fighter={...open[0].legs[0],aid:'17',bid:'19',rounds:3}
const other={...fighter,j:1,name:'Red'}
const knockout={...fighter,method:0},submission={...fighter,method:1}
const crash=(l1,l2)=>M.contradictions([cash(900,l1),cash(600,l2)]).pairs.length
const winners=M.contradictions([cash(100,fighter),cash(200,fighter),cash(300,other)])
assert.equal(winners.pairs.length,1)
assert.equal(winners.pairs[0].risk,600)
assert.equal(winners.pairs[0].left.risk,300)
assert.equal(winners.pairs[0].right.risk,300)
assert.equal(crash(fighter,knockout),0)
assert.equal(crash(knockout,submission),1)
assert.equal(crash(knockout,{...fighter,method:10}),0)
assert.equal(crash({...fighter,method:10},{...fighter,method:11}),1)
assert.equal(crash({...fighter,method:4,j:2},knockout),1)
assert.equal(crash({...fighter,method:4,j:2},{...fighter,method:5,j:2}),1)
assert.equal(crash({...fighter,method:2},{...fighter,method:5,j:2}),0) // early technical decision
assert.equal(crash({...fighter,bid:'99'},other),0)
assert.equal(crash({...fighter,id:'unrelated'},other),0)
assert.equal(crash({...fighter,manual:true},other),0)
const team=open[3].legs[0],opponent={...team,key:'b'}
assert.equal(crash(team,opponent),1)
assert.equal(crash(team,{...team,key:'draw'}),1)
assert.equal(crash({...team,key:'spreadA',line:4},{...opponent,key:'spreadB',line:-4}),1)
assert.equal(crash({...team,key:'spreadA',line:4},{...opponent,key:'spreadB',line:-3}),0)
const over=open[4].legs[1],under={...over,key:'under'}
assert.equal(crash(over,under),1)
assert.equal(crash(over,{...under,line:213.5}),0)
assert.equal(crash(over,{...under,line:210}),1)
const prop=(side,name='Example',stat='Points')=>({...over,prop:true,label:name+' · '+stat+' '+side+' 12.5',key:side})
assert.equal(crash(prop('over'),prop('under')),1)
assert.equal(crash(prop('over'),prop('under','Other')),0)
assert.equal(crash(prop('over'),prop('under','Example','Steals')),0)
assert.equal(crash(prop('over'),under),0)
assert.equal(M.resolveLeg(prop('over'),{result:'score',a:110,b:105}),'pending')
assert.equal(M.resolveLeg({...fighter,method:70},{result:'b2'}),'pending')
assert.equal(M.resolveLeg({...fighter,manual:true},{result:'a2'}),'pending')
const closed={...cash(200,fighter),grades:['won']}
assert.equal(M.contradictions([closed,cash(300,other)]).pairs.length,0)
const roll=M.exposure([cash(500,fighter,{...fighter,id:'repeat'}),cash(200,other),closed,cash(100,team),cash(400,prop('over')),cash(100,{manual:true})])
const person=name=>roll.rows.find(x=>x.name===name)
assert.equal(person('Blue').direct,500);assert.equal(person('Blue').risk,700)
assert.equal(person('Red').direct,200);assert.equal(person('Red').risk,700)
assert.equal(person('Blue').events.size,2)
assert.equal(person('East').direct,100);assert.equal(person('West').direct,0)
assert.equal(person('Example').direct,400);assert.equal(roll.unknown.length,1)
assert.match(M.before(0,[cash(100,fighter)],[other],1),/opposing selection/)
const liveTicket={id:now-5000,status:'Lost',stake:2,d:2,legs:[{...fighter,name:'Personal alert'}]}
const paperTicket={...liveTicket,id:now-5001,legs:[other]}
ui.install({budget:100,tickets:[liveTicket,{...liveTicket,status:'Open',id:now-4999,legs:[fighter]}],paper:[paperTicket]})
const own=await M.ticket(0,liveTicket.id)
assert.match(own.body,/Personal alert/);assert.match(own.body,/Lost/)
assert.match((await M.ticket(1,liveTicket.id)).body,/no longer available/)
assert.match((await M.ticket(0,paperTicket.id)).body,/no longer available/)
const risk=M.risk()
assert.match(risk,/Opposing selections · 0/);assert.match(risk,/Athlete and team exposure/)
assert.doesNotMatch(risk,/Personal alert/)
M.demo()
assert.match(el('ev-risk').innerHTML,/Opposite winners/)
assert.doesNotMatch(el('ev-risk').innerHTML,/Personal alert/)
console.log('Conflict matrix, participant concentration, ticket-alert routing, previews and paper isolation passed.')
