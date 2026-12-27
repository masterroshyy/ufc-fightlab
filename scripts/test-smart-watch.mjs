// Deterministic client simulations, using the same account-scoped storage
// and time formatters as the published bundle. No live feeds or sessions.
import assert from 'node:assert/strict'
import fs from 'node:fs'

const source=fs.readFileSync('src/pulse.js','utf8')
const app=fs.readFileSync('src/app.js','utf8').split('function popup(')[0]
const sessions=new Map()
const local={getItem:k=>sessions.get(k),setItem:(k,v)=>sessions.set(k,v)}
let now=Date.parse('2027-01-08T04:58:00Z')
class Clock extends Date{static now(){return now}}
const moment=(offset=0)=>new Date(now+offset).toISOString()
const event={uid:'game',id:'51',league:'nfl',home:'A',away:'B',start:moment(3*86400000),key:'a',state:'pre',target:null}
const loc={league:'nfl',id:'51',a:'A',b:'B',start:event.start}
const price=(value,patch={})=>({...event,uid:'total',key:'over',line:45.5,target:110,price:value,at:moment(),hit:value>=110,...patch})
const client=(account='triage',storage=local)=>{
 const html={},log=[],state={list:[],blind:false,safe:false,log,html}
 const els={modal:{open:true,querySelector:()=>true},'px-save':{},'px-launch':{},'px-pin':{}}
 const document={documentElement:{dataset:{account,owner:(account==='triage'?'1':'2').repeat(64)}},getElementById:id=>els[id]}
 const api=async(path,body)=>{
  if(path==='pulse/remove'){state.list=state.list.filter(w=>w.uid!==body.uid);return {ok:true}}
  assert.ok(/^pulse\/me\b/.test(path))
  return {prefs:{},watches:structuredClone(state.list)}
 }
 const viewing={blind:()=>state.blind,safe:()=>state.safe}
 const popup=(title,value)=>html.text=value
 let pulse
 const arena={target:w=>log.push(pulse.reason(w))}
 pulse=Function('Date','localStorage','api','sportLeagues','document','Arena','Viewing','popup',app+'\n'+source+'\nreturn Pulse')(
  Clock,storage,api,[{id:'nfl',label:'NFL'}],document,arena,viewing,popup)
 return Object.assign(state,{pulse,els,async poll(...rows){state.list=rows;await pulse.show('me')}})
}

// A watch can rearm only from a newer, fresh observation on its exact line.
const a=client()
await a.poll(event,price(-110))
a.pulse.frequency('total','daily')
a.pulse.frequency('game','off')
assert.equal(a.pulse.allowEvent(loc),false)
assert.equal(a.pulse.allowEvent({...loc,start:moment(300000),previousStart:event.start}),false)
assert.equal(a.pulse.allowEvent({...loc,start:event.start.replace('.000Z','+00:00')}),false)
for(const change of [{start:moment()},{league:'nba'},{id:'52'},{a:'C'}])assert.equal(a.pulse.allowEvent({...loc,...change}),true)
now+=1000
await a.poll(event,price(125))
assert.equal(a.log.length,1)
assert.match(a.log[0],/A vs B · Over 45.5 · DraftKings \+125 met your \+110 target on Jan 7, 11:58 PM ET/)
assert.match(a.html.text,/Last crossing · \+125 met \+110/)
assert.match(a.html.text,/value="daily" selected/)
assert.match(a.html.text,/value="off" selected/)
assert.equal(a.pulse.reason(price(105,{key:'spreadB',line:3.5})).includes('B +3.5'),true)
assert.match(a.pulse.reason(price(120,{key:'a'})),/A moneyline/)
for(const patch of [{price:null,at:null},{at:moment(-180000)},{at:moment(5000)},{price:40},{at:moment(-1)},{at:moment()}]){
 await a.poll(event,price(-120,patch))
 now+=1000
 await a.poll(event,price(125))
}
assert.equal(a.log.length,1)
now+=1000
await a.poll(event,price(105))
now+=1000
await a.poll(event,price(150))
assert.equal(a.log.length,1)
assert.match(a.html.text,/Last crossing · \+150 met \+110/)
assert.deepEqual(a.pulse.watches().map(w=>w.frequency),['off','daily'])
const reload=client()
await reload.poll(event,price(150))
assert.equal(reload.log.length,0)
assert.equal(reload.pulse.allowEvent(loc),false)
assert.equal(reload.pulse.watches()[1].frequency,'daily')
now=Date.parse('2027-01-08T05:00Z')
await reload.poll(event,price(155))
assert.equal(reload.log.length,0)
now+=1000
await reload.poll(event,price(-125))
now+=1000
await reload.poll(event,price(110))
assert.equal(reload.log.length,1)
assert.match(reload.log[0],/Jan 8, 12:00 AM ET/)
await a.poll(event,price(110))
assert.equal(a.log.length,1,'a second tab should see the saved crossing')
reload.pulse.frequency('game','daily')
assert.equal(reload.pulse.allowEvent(loc),true)
assert.equal(reload.pulse.allowEvent(loc),false)
assert.equal(a.pulse.allowEvent(loc),false)
now+=86400000
assert.equal(a.pulse.allowEvent(loc),true)
reload.pulse.frequency('total','off')
now+=1000
await reload.poll(event,price(-120))
now+=1000
await reload.poll(event,price(125))
assert.equal(reload.log.length,1)
assert.doesNotMatch(reload.els['px-launch'].innerHTML,/<em>/)
reload.pulse.frequency('total','each')
await reload.poll(event,price(125))
assert.equal(reload.log.length,1)
now+=1000
await reload.poll(event,price(-120))
now+=1000
await reload.poll(event,price(125))
assert.equal(reload.log.length,2)
console.log('Exact thresholds, receipts, repeat suppression, two tabs, muted watches and Eastern midnight passed.')

// Use exactly the same fixture identifiers from a separate signed profile.
const b=client('chris')
await b.poll(event,price(125,{owner:'private',account:'chris'}))
assert.equal(b.log.length,1)
assert.equal(b.pulse.allowEvent(loc),true)
const copy=b.pulse.watches()[1]
assert.equal(copy.frequency,'each')
assert.equal(copy.owner,undefined)
assert.equal(copy.account,undefined)
copy.home='X'
assert.equal(b.pulse.watches()[1].home,'A')
for(const shield of ['blind','safe']){
 b[shield]=true
 assert.deepEqual(b.pulse.watches(),[])
 assert.deepEqual(await b.pulse.refresh(),[])
 assert.equal(b.pulse.allowEvent(loc),false)
 await b.poll(event,price(115))
 assert.doesNotMatch(b.html.text,/45\.5|DraftKings|A vs B/)
 b[shield]=false
}
const inactive=client('zach')
for(const patch of [{at:null},{at:moment(-180000)},{at:moment(1)},{state:'post'},{state:'in'},{start:moment()},{start:'invalid'},{price:-145},{price:null},{line:null},{target:10},{price:100001},{key:'a'}]){
 await inactive.poll(price(125,patch))
 assert.equal(inactive.log.length,0)
}
await inactive.poll(price(125,{home:'A <b>name</b>'}))
assert.equal(inactive.log.length,1)
assert.match(inactive.html.text,/A &lt;b&gt;name&lt;\/b&gt;/)
const ufc={...event,league:'ufc',card:'card1',uid:'fight'}
await b.poll(ufc,event)
b.pulse.frequency('fight','off')
assert.equal(b.pulse.allowEvent({...loc,league:'ufc',a:'B',b:'A'}),false)
assert.equal(b.pulse.allowEvent({league:'ufc',card:'card1',start:event.start}),false)
assert.equal(b.pulse.allowEvent({league:'ufc',card:'other',start:event.start}),true)
await b.poll(event,ufc)
await b.pulse.act({closest:()=>({dataset:{watch:'fight'}})},'remove')
assert.deepEqual(b.pulse.watches().map(w=>w.uid),['game'])
assert.equal(b.pulse.allowEvent({league:'ufc',card:'card1',start:event.start}),true)
const blocked=client('chris',{getItem(){throw Error()},setItem(){throw Error()}})
await blocked.poll(event)
blocked.pulse.frequency('game','off')
assert.match(blocked.els['px-save'].textContent,/Storage unavailable/)
assert.equal(blocked.pulse.allowEvent(loc),false)
console.log('Isolated profiles, protected viewing, timing, stable removal, UFC cards and storage failure passed.')
