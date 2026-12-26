// Bundled historical results and synthetic prices. No requests or real account storage.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {teamSeed} from '../src/team-feeds.mjs'
const read=n=>readFileSync(new URL('../src/'+n,import.meta.url),'utf8')
const teams=JSON.parse(read('team-seed.json'))
const models=['weather-venues','weather-model','sport-model','irl-learn','irl-sports'].map(n=>read(n+'.js')).join('\n;')
const sports=read('sports.js')
 .replace('/* LIVE RECAP */',()=>read('live-players.js')+'\n'+read('live-recap.js'))
 .replace('/* WEATHER */',()=>read('weather-ui.js'))
 .replace('/* DETAILS */',()=>read('sport-detail.js'))
 .replace('/* WAGER */',()=>read('sport-wager.js'))
 .replace('return {archiveNav',`
  renderPage=()=>{}
  wxShow=id=>events.push(id)
  return {sportPlays,edges,slip,logs:journalRows,mode:()=>betsMode,load(id,d){
   c=leagues.get(id);tab='bets';betsMode='plays';setData(d)
  },archiveNav`)
let now=Date.parse('2030-05-05T12:00:00Z')
const time=(n=0)=>new Date(now+n).toISOString()
const events=[],DateForTest=class extends Date {static now(){return now}}
const app=Function('Date','events','sportLeagues',`
 const TopPlays={view:v=>v},esc=String,N=(x,n)=>x.toFixed(n),pos=x=>x>0?'+':''
 const dec=o=>Math.abs(o)>=100?(o>0?1+o/100:1-100/o):null,am=String
 const notify=t=>events.push(t),accountStorage={getItem:()=>null,setItem(){}}
 let active='sport'
 `+models+';\n'+sports+';return Sports')(DateForTest,events,JSON.parse(read('leagues.json')))
assert.equal(app.mode(),'plays')
const load=(id='nfl',overrides={},changes={},board={})=>{
 const {history,games}=teamSeed(teams[id])
 const first=games[0]
 const g={...first,state:'pre',status:'Scheduled',dateOnly:false,start:time(8*86400000),...changes,
  odds:{book:'DraftKings',asof:time(-60000),a:-120,b:105,spread:-3.5,spreadA:-110,spreadB:-110,total:45,over:-110,under:-110,...overrides}}
 app.load(id,{origin:'feed',checked:time(),history,games:[g],...board})
 return {g,view:app.sportPlays()}
}
const {view}=load()
assert.deepEqual([view.leagueId,view.upcoming,view.priced,view.fresh,view.rows.length],['nfl',1,1,1,6])
const by=(v,k)=>v.rows.find(r=>r.key===k)
for(const x of view.rows){
 assert(x.n>=5&&x.p>0&&x.p+x.push<=1)
 assert(x.home&&x.away&&x.homeAbbr&&x.awayAbbr&&x.reason&&!/NaN|undefined/.test(x.reason))
 assert(x.push>=0&&!x.inSlip&&!x.logged)
}
assert.equal(by(view,'spreadA').line,-3.5)
assert.equal(by(view,'spreadB').line,3.5)
assert.equal(by(view,'a').line,null)
assert.equal(by(view,'over').line,45)
assert(by(view,'over').push>0)
assert(Math.abs(by(view,'over').p+by(view,'under').p+by(view,'over').push-1)<1e-8)
assert.equal(by(view,'spreadA').push,0)
const edge=app.edges()[0]
assert.equal(by(view,edge.key).p,edge.p)
assert.equal(by(view,edge.key).push,edge.push)
view.rows[0].details()
assert.equal(events.pop(),view.rows[0].event.split('/')[1])
assert.equal(load('mlb',{total:8,spread:1.5},{},{origin:'cache'}).view.rows.length,6)
assert.equal(load('epl',{a:120,b:225,draw:250}).view.rows.length,7)
assert.equal(load('epl').view.rows.filter(r=>r.market.includes('moneyline')).length,0)
for(const args of [
 [{asof:time(-180000)}],[{asof:time(1)}],[{book:'Other'}],[{manual:true}],[{saved:true}],
 [{suspended:true}],[{closed:true}],[{},{status:'Postponed'}],[{},{status:'TBD'}],
 [{},{start:time(-1)}],[{},{state:'in'}],[{},{dateOnly:true}],[{},{saved:true}],
 [{},{},{origin:'saved'}],[{},{},{history:[]}],[{},{},{stale:true}],
 [{a:120,b:130,spreadA:null,total:2.25}]
])assert.equal(load('nfl',...args).view.rows.length,0,JSON.stringify(args))
assert.equal(load('nfl',{asof:time(-179999)}).view.rows.length,6)
assert.equal(load('nfl',{b:null,under:null}).view.rows.length,2)
for(const id of ['pga','f1','boxing','cfl']){
 app.load(id,{origin:'feed',games:[],events:[]})
 assert.match(app.sportPlays().emptyReason,/DraftKings/)
}
const stale=load().view.rows[0]
now+=180000
stale.add()
assert.equal(app.slip.length,0)
const changed=load()
changed.g.odds.a=-125
changed.view.rows[0].add()
assert.equal(app.slip.length,0)
const fresh=load().view.rows[0]
app.logs.push({status:'Open',legs:[{event:fresh.event}]})
assert(app.sportPlays().rows.every(r=>r.logged))
fresh.add()
assert.equal(app.slip.length,0)
app.logs[0].status='Won'
assert(app.sportPlays().rows.every(r=>!r.logged))
fresh.add()
assert.equal(app.mode(),'slip')
assert.equal(app.slip.length,1)
assert.equal(app.slip[0].event,fresh.event)
app.setBets('plays')
const alternative=app.sportPlays().rows[1]
assert(alternative.inSlip)
alternative.add()
assert.equal(app.slip[0].key,fresh.key)
assert.equal(app.logs.length,1)
console.log('Sports shortlist passed price, freshness, model, spread, push, slip and journal checks.')
