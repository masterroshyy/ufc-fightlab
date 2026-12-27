// Keep the real account key format, clock policy and formatting functions.
import assert from 'node:assert/strict'
import fs from 'node:fs'
const source=name=>fs.readFileSync('src/'+name+'.js','utf8')
const code=source('app').split('function popup(')[0]+'\n'+source('scanner').split('const AlertScan=')[0]+'\n'+source('briefing')+'\nroster=mockRoster; return Briefing'
let now=Date.parse('2026-12-27T04:54Z')
const time=(delta=0)=>new Date(now+delta).toISOString()
class Clock extends Date{static now(){return now}}
const data=new Map()
const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)}
const watched=[],roster=[{id:'f',name:'José Aldo'}]
const watches={watches:()=>watched,reason:()=> 'Price confirmed'}
let hidden=false
const viewing={on:()=>hidden}
const engine={feed:{}}
const scope={paint(){},timeLabel:g=>g.start}
const create=(account='chris',local=storage)=>{
 const doc={documentElement:{dataset:{account,owner:(account==='chris'?'a':'b').repeat(64)}},getElementById:()=>null}
 return Function('Date','localStorage','document','Viewing','mockRoster','Pulse','Engine','Arena',code)(
  Clock,local,doc,viewing,roster,watches,engine,scope)
}
const b=create(),logs=[]
const add=(type,message,where,uid)=>logs.unshift({type,message,where,uid,at:now})
const first={id:'nba:1',league:'nba',event:'1',a:'Foxes',b:'Birds',start:time(300000),state:'pre',favorite:true,stamp:time()}
const next={...first,id:'nba:2',event:'2',a:'Next day',favorite:false,start:time(420000)}
const other={...first,id:'nba:3',event:'3',a:'Today',favorite:false,start:time(90000)}
const model={items:[next,first,other],alerts:logs,labels:[['nba','NBA']],topics:{odds:'Moves'},failures:[],config:{sports:['nba','ufc'],fighters:['f']},stories:[
 {title:'Jose Aldo in camp',source:'Source',date:time(),url:'https://example.org/camp'},
 {title:'Future',source:'Other',date:time(1),url:'https://example.org/future'},
 {title:'Bad',source:'Bad',date:time(),url:'javascript:alert(1)'}]}
assert.match(b.links(),/Beat the Model/)
assert.match(b.daily(model),/2<\/strong> left today/)
assert.match(b.daily(model),/José Aldo · Source/)
assert.doesNotMatch(b.daily(model),/Future|javascript:/)
b.pick('stars','yes')
assert.doesNotMatch(create().daily(model),/Next day/)
assert.match(create('zach').daily(model),/Next day/)
b.pick('stars','no')
assert(b.followed(first,[{id:1,league:'nba',start:first.start,home:'Foxes',away:'Birds'}]))
assert(!b.followed(first,[{id:1,league:'nba',start:next.start,home:'Foxes',away:'Birds'}]))
const q=(price,changes={})=>b.quote({...first,odds:{book:'DraftKings',a:price,b:-125,asof:time(),...changes}})
for(const bad of [{book:'other'},{asof:time(-180000)},{asof:time(1)},{suspended:true},{b:null},{draw:0}])assert.equal(q(105,bad),null)
assert.equal(q(105,{asof:time(-179999)}).a,105)
assert.equal(b.quote({...first,odds:null}),null)
assert.equal(b.quote({...first,start:time(),odds:{book:'DraftKings',a:100,b:-120,asof:time()}}),null)
b.visit(now-15000)
b.observe([{...first,quote:q(105)}],add)
now+=1000
const changed={...first,quote:q(170),stamp:time()}
create('zach').observe([changed],add)
assert.equal(logs.length,0)
const returning=create()
returning.observe([changed],add)
returning.observe([changed],add)
assert.equal(logs.length,1)
assert.match(logs[0].message,/\+105 → \+170/)
assert.match(b.changes(model),/Mark all reviewed/)
b.mark()
assert.doesNotMatch(create().changes(model),/Mark all reviewed/)
assert.match(create('zach').changes(model),/Mark all reviewed/)
now+=1000
returning.observe([{...changed,quote:q(120,{asof:time(-2000)}),stamp:time()}],add)
returning.observe([{...changed,quote:q(120),stale:true}],add)
assert.equal(logs.length,1)
now+=1000
const later={...first,stamp:time(),start:time(600000),quote:q(100)}
returning.observe([later],add)
assert.deepEqual(logs.map(a=>a.type),['schedule','odds'])
now+=1000
returning.observe([{...later,a:'New team',stamp:time(),quote:q(245)}],add)
assert.equal(logs.length,2)
const score={...first,id:'nfl:4',state:'in',score:'3–0',stamp:time()}
b.observe([score],add)
now+=1000
b.observe([{...score,score:'3–7',stamp:time()}],add)
assert.equal(logs[0].type,'score')
b.pick('category','prices')
assert.doesNotMatch(b.changes(model),/3–7/)
b.pick('category','all')
assert.match(b.changes(model),/3–7/)
const last=now
b.away()
now+=180000
assert(b.visit(0,true))
assert.equal(b.previous(),last)
assert.doesNotMatch(b.changes(model),/3–7/)
b.pick('period','new')
assert.match(b.changes(model),/3–7/)
assert.doesNotMatch(b.changes(model),/\+105 → \+170/)
b.pick('period','all')
add('odds','<img onerror="bad">',{},'"><script>')
assert.doesNotMatch(b.changes(model),/<img|<script>/)
watched.push({state:'pre',target:105,price:140,hit:true,at:time(),start:time(1000000)})
assert.match(b.daily(model),/Price confirmed/)
now+=180000
assert.doesNotMatch(b.daily(model),/Price confirmed/)
const move={book:'DraftKings',market:'Moneyline',sport:'NBA',starts_at:time(550000),selection:'Team',opponent:'A',movement:{first_seen:time(-20000),last_seen:time(-100),open_american:101,last_american:144}}
engine.feed={picks:[move]}
assert.match(b.daily(model),/\+101 → \+144/)
move.movement.last_seen=time(1000)
assert.doesNotMatch(b.daily(model),/Recorded price moves/)
const offline=create('chris',{getItem(){throw Error()},setItem(){throw Error()}})
assert.match(offline.daily(model),/My sports/)
hidden=true
assert.equal(b.changes(model)+b.daily(model)+b.links(),'')
console.log('Daily briefing, Eastern midnight, score and line changes, private filters, watch freshness, read position, storage failure and protections passed.')
