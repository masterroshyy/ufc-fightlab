// Run after building. Use simulated reports, no live requests or persistent data.
import assert from 'node:assert/strict'
import {setImmediate as flush} from 'node:timers/promises'
import {gameHighlights} from '../src/live-events.mjs'
import client from './test-client.mjs'
const script=await (await client.fetch(new Request('https://test/app.js'),{},{})).text()
const nodes=new Map()
function el(id){
 if(!nodes.has(id))nodes.set(id,{id,innerHTML:'',open:false,dataset:{},style:{},classList:{add(){},remove(){},toggle(){}},
  contains(){return false},setAttribute(){},querySelector(){return null},querySelectorAll(){return []},addEventListener(){},scrollIntoView(){},close(){}})
 return nodes.get(id)
}
const document={getElementById:el,querySelector:el,body:el('body'),activeElement:null}
const location={hash:''},window={innerWidth:390,scrollTo(){},history:{pushState(_,__,v){location.hash=v}}}
const main=el('main')
const realNow=Date.now,realFetch=globalThis.fetch
let now=Date.now(),tick,feed,summary,reads=0
const stamp=(n=0)=>new Date(now+n).toISOString()
const start=stamp(-3600000)
const a={id:'1',name:'Home',abbr:'HOM',score:10},b={id:'2',name:'Visitors',abbr:'VIS',score:7}
const match={id:'88990012',a,b,start,state:'in',status:'6:23 - 2nd'}
const other={...match,id:'88990013',a:{...a,score:0},b:{...b,score:0}}
const board=(g)=>({origin:'feed',checked:stamp(),games:[structuredClone(g),other],history:[]})
const control=()=>main.innerHTML.includes('What’s happened so far?')
const body=()=>main.innerHTML.split('id="lc-body"')[1]?.split('<div class="sp-sub">')[0]||''
const box=()=>main.innerHTML.split('<div class="sp-sub">')[1]||''
const play=(id,period,time,text,fields={})=>({id,period:{number:period},clock:{displayValue:time},text,...fields})
const gameFeed={
 header:{id:match.id,date:start,competitions:[{
  status:{type:{state:'in',shortDetail:match.status}},
  competitors:[b,a].map(t=>({id:t.id,homeAway:t===a?'home':'away',team:{id:t.id,displayName:t.name,abbreviation:t.abbr},score:String(t.score)}))
 }]},
 scoringPlays:[
  play('p1',1,'10:25','First touchdown',{homeScore:0,awayScore:7,team:{id:'2'}}),
  play('p2',1,'3:45','Tying touchdown',{homeScore:7,awayScore:7}),
  play('p3',2,'8:50','Z. Smith made a 43-yard field goal',{homeScore:10,awayScore:7}),
  play('p6',2,'7:51','Corrected score to ignore',{homeScore:10,awayScore:14})
 ],
 drives:{previous:[{plays:[play('p3',2,'8:50','Duplicate scoring chart',{scoringPlay:true})]}],
  current:{plays:[play('p4',2,'8:21','Smith intercepted a pass'),play('p5',2,'7:32','Taylor left with an ankle injury'),
   play('p7',2,'6:11','Touchdown. NO PLAY',{scoringPlay:true}),play('p8',1,'2:15','Ordinary snap')]}},
 injuries:[{team:{id:'2',abbreviation:'VIS'},injuries:[
  {athlete:{id:'88',displayName:'Out Pregame'},status:'Out',date:stamp(-86400000)},
  {athlete:{id:'89',displayName:'Current Report'},status:'Questionable',date:stamp(-60000),details:{type:'Ankle'}},
  {athlete:{id:'90',displayName:'No Date'},status:'Out'}
 ]}],
 boxscore:{teams:[a,b].map(t=>({team:{id:t.id},statistics:[{name:'yards',label:'Total Yards',displayValue:t===a?'243':'148'}]})),
  players:[{team:{id:'1',abbreviation:'HOM'},statistics:[{name:'passing',labels:['YDS','TD'],athletes:[
   {athlete:{id:'71',displayName:'Quarterback <H>'},stats:['167','1']}]}]}]}
}
const receive=async url=>{
 if(url.startsWith('/api/sports/nfl/game/')){
  reads++
  const report=await summary
  return report?Response.json(report):Response.json({error:'No report'},{status:503})
 }
 if(url.includes('/board?'))return Response.json(feed)
 return Response.json({error:'No other endpoints'},{status:503})
}
const globals={document,location,window,innerWidth:390,fetch:receive,setTimeout:()=>0,setInterval(fn,ms){if(ms===30000)tick=fn;return 0}}
try{
 Date.now=()=>now
 globalThis.fetch=async(url)=>{
  assert.match(String(url),/\/summary\?event=88990012$/)
  return Response.json(gameFeed)
 }
 const response=await client.fetch(new Request('https://test/api/sports/nfl/game/'+match.id),{},{})
 assert.equal(response.status,200)
 const original=await response.json()
 assert.equal(original.game.a.score,10)
 assert.deepEqual(original.highlights.high,[3,7])
 assert.deepEqual(original.highlights.moments.map(x=>x.text),['Smith intercepted a pass','Z. Smith made a 43-yard field goal','Tying touchdown','First touchdown'])
 assert.equal(original.highlights.injuries.length,1)
 const Sports=Function(...Object.keys(globals),script.split('let sessionTimer')[0]+';return Sports')(...Object.values(globals))
 feed=board(match);summary=original
 Sports.open('nfl');await flush()
 assert.ok(control())
 assert.match(main.innerHTML,/sp-mid.*lc-toggle.*sp-sub/s)
 assert.match(main.innerHTML,/id="lc-toggle"[^>]*aria-expanded="false"/)
 const beforeOpen=reads
 assert.ok(beforeOpen>0)
 Sports.toggleRecap()
 assert.equal(reads,beforeOpen,'Opening the recap must reuse the selected game report')
 assert.match(body(),/HOM leads VIS 10–7 after trailing by 7 points/)
 assert.match(body(),/total yards, 243–148/)
 assert.match(body(),/Quarterback &lt;H&gt;.*167 pass yds · 1 pass TD/s)
 assert.match(body(),/Injury updates.*Taylor left with an ankle injury.*Team report · Current Report — Questionable/s)
 assert.doesNotMatch(body(),/Out Pregame|No Date|Duplicate|Ordinary snap|NO PLAY|Corrected score|<H>/)
 assert.match(body(),/Q2 · 8:50.*Z. Smith/s)
 assert.match(body(),/Checked \d+:\d\d:\d\d [AP]M ET/)
 const run=play('p9',2,'6:23','A. Runner for 4 yards')
 const current=gameHighlights({kind:'football'},match,{...gameFeed,drives:{current:{plays:[run]}}})
 assert.equal(current.latest.text,run.text)
 assert.ok(current.moments.length)
 const next=gameHighlights({kind:'football'},match,{header:{competitions:[{situation:{lastPlay:{text:'J. Wide for 9 yards'}}}]}})
 // The board may arrive before the updated box score. Hold the report until
 // both the table and expanded recap have been checked in the pending state.
 Sports.focusView('box')
 const priorReads=reads,priorStamp=body().match(/Checked [^<]+? ET/)[0]
 let releaseReport
 now+=30000;feed=board({...match,highlights:next})
 summary=new Promise(resolve=>{releaseReport=resolve})
 tick();await flush()
 assert.equal(reads,priorReads+1,'The table and recap should share a single refresh')
 assert.match(box(),/Team statistics.*<td>243<\/td>.*Total Yards.*<td>148<\/td>.*Quarterback &lt;H&gt;.*<td>167<\/td>/s)
 assert.doesNotMatch(box(),/Loading game details|Event details unavailable/)
 assert.ok(body().includes(priorStamp+' · Updating…'))
 assert.match(body(),/HOM leads VIS 10–7.*total yards, 243–148.*J. Wide for 9 yards.*167 pass yds/s)
 assert.doesNotMatch(body(),/Checking game details|out of sync|Runner for 4/)
 summary={...structuredClone(original),checked:stamp(),highlights:current}
 summary.stats.find(x=>x.label==='Total Yards').a='252'
 summary.players[0].stats.find(x=>x.value==='167').value='176'
 releaseReport(summary);await flush()
 assert.equal(reads,priorReads+1)
 assert.match(box(),/Team statistics.*<td>252<\/td>.*Total Yards.*Quarterback &lt;H&gt;.*<td>176<\/td>/s)
 assert.match(body(),/HOM leads VIS 10–7.*total yards, 252–148.*176 pass yds · 1 pass TD/s)
 assert.doesNotMatch(body(),/Updating…|243–148|167 pass yds|out of sync/)
 assert.ok(!body().includes(priorStamp))
 assert.match(body(),/Last play.*J. Wide for 9 yards.*Key plays.*Z. Smith/s)
 assert.doesNotMatch(body(),/Runner for 4/)
 now+=30000;feed=board(match);summary.checked=stamp();tick();await flush()
 assert.match(body(),/Last play.*Q2 · 6:23.*Runner for 4/s)
 assert.doesNotMatch(body(),/Wide for 9/)
 const injured=gameHighlights({kind:'football'},match,{drives:{current:{plays:[play('p10',2,'6:20','Taylor left injured')]}}})
 assert.ok(!injured.latest&&injured.injuries.length===1)
 Sports.focusView('form')
 assert.match(body(),/Key plays/)
 // A fresh board can arrive while its game summary is one play behind.
 now+=30000
 const updated={...match,a:{...a,score:17}}
 const behind=summary
 summary=new Promise(resolve=>{releaseReport=resolve})
 feed=board(updated);tick();await flush()
 assert.match(body(),/HOM leads VIS 17–7.*Checking game details…/s)
 assert.doesNotMatch(body(),/Quarterback|total yards|Runner for 4|Z\. Smith/)
 releaseReport(behind);await flush()
 assert.match(body(),/HOM leads VIS 17–7/)
 assert.match(body(),/out of sync/)
 assert.doesNotMatch(body(),/Quarterback/)
 now+=30000;feed=board(updated)
 summary={...original,game:updated,checked:stamp(),highlights:{moments:[{text:'New scoring play',time:'Q3'}]}}
 tick();await flush()
 assert.match(body(),/New scoring play/)
 for(const detail of [{origin:'saved'},{game:{...updated,id:'unexpected'}},{game:{...updated,b:{...b,id:'wrong'}}},{game:{...updated,state:'pre'}},{checked:stamp(-180000)}]){
  now+=30000;feed=board(updated)
  summary={...original,game:updated,checked:stamp(),...detail}
  tick();await flush()
  assert.match(body(),/out of sync/);assert.doesNotMatch(body(),/Quarterback/)
 }
 summary=null
 Sports.pick(other.id,true);await flush()
 assert.doesNotMatch(body(),/Key players|Quarterback|New scoring play/)
 Sports.toggleRecap();await flush()
 assert.match(body(),/still scoreless.*Waiting for player stats/s)
 Sports.toggleRecap();assert.doesNotMatch(body(),/scoreless/)
 Sports.pick(match.id,true)
 for(const phase of ['pre','post','in']){
  now+=90000;feed=board({...match,state:phase,start:phase==='pre'?stamp(300000):start})
  if(phase==='in')feed.origin='saved'
  Sports.refreshAll();await flush();assert.ok(!control())
 }
 const soccer=gameHighlights({id:'epl',kind:'soccer'},match,{keyEvents:[
  {type:{text:'Goal'},clock:{displayValue:"58'"},athletesInvolved:[{displayName:'Ball Striker'}]},
  {time:{displayValue:"77'"},text:'Red card for Goalkeeper'},
  {time:{displayValue:"90+1'"},type:{text:'Goal'},text:'Goal ruled out for offside'},
  {time:{displayValue:"90+2'"},text:'Three minutes of injury time'}
 ]})
 assert.match(soccer.moments.at(-1).text,/Ball Striker/)
 assert.equal(soccer.moments[0].kind,'major')
 assert.equal(soccer.injuries.length,0)
 const routineReturn=gameHighlights({kind:'basketball'},match,{plays:[{text:'A. Player returns to the court'}]})
 assert.equal(routineReturn.injuries.length,0)
 assert.equal(routineReturn.moments.length,1)
 const hoops=gameHighlights({id:'cbb',kind:'basketball'},match,{plays:Array.from({length:55},(_,i)=>
  play(i,2,'1:02','Made jumper '+i,{scoringPlay:true,sequenceNumber:i}))})
 assert.equal(hoops.moments.length,5)
 assert.equal(hoops.moments[0].time,'H2 · 1:02')
 assert.equal(hoops.moments[0].text,'Made jumper 54')
 feed={origin:'feed',checked:stamp(),games:[{...match,a:{...a,score:1,sets:[6,3]},b:{...b,score:0,sets:[4,4]}}],events:[],history:[]}
 Sports.open('atp');await flush();Sports.toggleRecap()
 assert.match(body(),/Home took set 1 6–4. Visitors leads set 2 4–3./)
 feed={origin:'feed',checked:stamp(),games:[],events:[{id:'9',name:'Tournament',state:'in',start,field:[{...a,rank:1,score:-5},{...b,rank:2,score:-4}]}],history:[]}
 Sports.open('pga');await flush();Sports.toggleRecap()
 assert.match(body(),/P1 · Home \(-5\)/)
 console.log('Recap passed worker-to-UI, delayed report, 30s refresh, mismatch, timestamp, injury, play, fallback, tennis and field checks.')
}finally{Date.now=realNow;globalThis.fetch=realFetch}
