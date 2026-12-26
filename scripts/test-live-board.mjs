// Controlled scoreboard clock. No production users, provider calls or writes.
import assert from 'node:assert/strict'
import {setImmediate as flush} from 'node:timers/promises'
import client from './test-client.mjs'
const source=await (await client.fetch(new Request('https://test/app.js'),{},{})).text()
const nodes=new Map()
function element(id){
 if(!nodes.has(id))nodes.set(id,{id,innerHTML:'',open:false,dataset:{},style:{},
  classList:{add(){},remove(){},toggle(){}},contains(){return false},
  setAttribute(){},querySelector(){return null},querySelectorAll(){return []},addEventListener(){},scrollIntoView(){},close(){}})
 return nodes.get(id)
}
const document={getElementById:element,querySelector:element,body:element('body'),activeElement:null}
const location={hash:''},window={innerWidth:390,scrollTo(){},history:{pushState(_,__,v){location.hash=v}}}
const main=element('main')
const real=Date.now
let now=Date.parse('2026-12-25T21:27:00Z'),tick,feed,calls=[]
const iso=()=>new Date(now).toISOString()
const side=(id,name,score=null)=>({name,id,abbr:name,score})
const first={id:'21',start:'2026-12-25T18:00Z',a:side('1','Home A',21),b:side('2','Visitors A',19),state:'post',status:'Final'}
const second={id:'22',start:'2026-12-25T21:30Z',a:side('3','Home B'),b:side('4','Visitors B'),state:'pre'}
const third={id:'23',start:'2026-12-26T01:15Z',a:side('5','Home C'),b:side('6','Visitors C'),state:'pre'}
const data=(g,origin='feed')=>({origin,checked:iso(),games:[first,g,third],history:[]})
async function fetch(path){
 if(!path.startsWith('/api/sports/nfl/board'))return Response.json({error:'No detail'},{status:503})
 calls.push(path)
 if(!feed)throw Error('Network error')
 return Response.json(feed)
}
const globals={window,document,location,fetch,innerWidth:390,setTimeout:()=>0,setInterval(fn,ms){if(ms===30000)tick=fn;return 0}}
try{
 Date.now=()=>now
 const Sports=Function(...Object.keys(globals),source.split('let sessionTimer')[0]+';return Sports')(...Object.values(globals))
 feed=data(second)
 let finish
 const entrance=element('fl-arrival')
 entrance.finished=new Promise(done=>{finish=done})
 Sports.open('nfl');await flush()
 assert.ok(calls.length>=2,'The cached and current board requests start during login')
 assert.doesNotMatch(main.innerHTML,/Visitors B/,'Keep heavy row rendering out of the entrance')
 delete entrance.finished
 finish();await flush()
 assert.match(main.innerHTML,/Visitors B/)
 Sports.filter('in');await flush()
 assert.match(main.innerHTML,/No games live right now/)
 assert.match(main.innerHTML,/Up next.*4:30 PM ET/s)
 assert.match(main.innerHTML,/Last final.*Visitors A/s)
 assert.doesNotMatch(main.innerHTML,/No matches|No listed games|sp-hero-date/)
 assert.match(calls.at(-1),/live=1&sync=1/)
 assert.equal(typeof tick,'function')
 const count=calls.length
 now+=180000;document.hidden=true;tick();assert.equal(calls.length,count)
 document.hidden=false;feed=data(second);tick();await flush()
 assert.match(main.innerHTML,/No live scores confirmed/)
 assert.match(main.innerHTML,/Awaiting update/)
 const playing={...second,state:'in',status:'12:12 - 1st',a:side('3','Home B',0),b:side('4','Visitors B',7)}
 now+=30000;feed=data(playing);tick();await flush()
 assert.match(main.innerHTML,/1 live/)
 assert.match(main.innerHTML,/12:12 - 1st/)
 assert.doesNotMatch(main.innerHTML,/sp-standby|Visitors C/)
 Sports.pick('22',true)
 assert.match(main.innerHTML,/aria-pressed="true" onclick="Sports.filter\('in'\)"/)
 now+=30000;feed=data(playing,'saved');tick();await flush()
 assert.match(main.innerHTML,/No live scores confirmed/)
 assert.doesNotMatch(main.innerHTML,/1 live|12:12 - 1st/)
 Sports.clearFilters()
 assert.match(main.innerHTML,/Last score/)
 feed=data({...playing,checked:new Date(now-210000).toISOString()})
 Sports.filter('in');await flush()
 assert.doesNotMatch(main.innerHTML,/1 live/)
 now+=30000;feed=null;tick();await flush()
 assert.match(main.innerHTML,/No live scores confirmed/)
 now+=30000;feed=data({...playing,state:'post',status:'Final'});tick();await flush()
 assert.match(main.innerHTML,/No games live right now/)
 assert.match(main.innerHTML,/Last final.*Visitors B/s)
 assert.match(main.innerHTML,/Up next.*Visitors C/s)
 Sports.clearFilters();Sports.findGame('XYZ123')
 assert.match(main.innerHTML,/Clear search/)
 Sports.clearFilters();Sports.filter('post')
 assert.match(main.innerHTML,/Visitors B/)
 assert.doesNotMatch(main.innerHTML,/Visitors C/)
 Sports.changeDate('2026-12-25');await flush()
 assert.match(calls.at(-1),/day=20261225/)
 Sports.filter('stars');assert.match(main.innerHTML,/No favorites on this schedule/)
 Sports.clearFilters()
 assert.match(main.innerHTML,/value="2026-12-25"/)
 assert.doesNotMatch(main.innerHTML,/undefined|NaN|Invalid Date/)
 feed=null
 Sports.changeDate('2026-12-26');await flush()
 assert.match(main.innerHTML,/Feed unavailable/)
 assert.match(main.innerHTML,/value="2026-12-26"/)
 assert.match(main.innerHTML,/Retry/)
 feed=data(second)
 Sports.refreshAll();await flush()
 assert.doesNotMatch(main.innerHTML,/Feed unavailable/)
 console.log('Live board passed kickoff gap, delayed start, live, saved, stale, outage, final, filters and date tests.')
}finally{Date.now=real}
