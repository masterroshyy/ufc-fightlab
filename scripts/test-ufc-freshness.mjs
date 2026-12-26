// In-memory feeds and clocks only. Neither external requests nor real tickets.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const code=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8')
const start=Date.parse('2030-11-14T16:00:00Z')
let now=start
class Clock extends Date{static now(){return now}}
const stamp=(offset=0)=>new Date(now+offset).toISOString()
const tick=()=>new Promise(resolve=>setImmediate(resolve))
const fight=()=>({id:'5',a:'One',b:'Two',aid:'1',bid:'2',odds:[140,-150],asof:stamp(),book:'DraftKings',open:[135,-145],props:[[400,500]],dkLinks:['a','b']})
const sample=()=>({cards:[{id:'8',date:stamp(86400000),fights:[fight()]}],updated:stamp(),history:{one:[[stamp(),140,-150]]},daily:{one:[[stamp(),140,-150]]}})
const document={hidden:false,body:{hidden:false},activeElement:null,querySelectorAll:()=>[]}
const called=[],data={markets:sample(),status:{},news:{updated:stamp(),articles:[{}]},matrix:[{date:'2030-10-29'}],
 history:{fights:[{}]},rounds:{},moves:[{date:'2030-11-01'}],roster:{fighters:[{name:'One'}],updated:stamp()}}
const fail=new Set()
async function api(k){
 called.push(k)
 if(fail.has(k))throw Error('Feed unavailable')
 return structuredClone(data[k]||{})
}
const boot=code('src/boot.js')
const body=boot.slice(boot.indexOf('function trimBoard'),boot.indexOf('function readRoute'))
const app=Function('document','Date','api','data',code('src/money-math.js')+`
 let board=structuredClone(data.markets),newsDB=structuredClone(data.news),busy=false,lastCheck=0,marketFilter='priced',eventId='8',fightId='5',active='card'
 let historyDB=structuredClone(data.history),matrix=structuredClone(data.matrix),movement=structuredClone(data.moves),directory=structuredClone(data.roster),roundDB={}
 const modal={open:false},Sports={current:()=>active==='sport'}
 let maps=0,renders=0
 const mapData=()=>maps++,render=()=>renders++,all=()=>board.cards.flatMap(c=>c.fights)
 `+body+`
 return {trimBoard,refresh,checkUfcNews,checkUfcFeeds,updateRecords,modal,active:v=>active=v,
  get:()=>({board,newsDB,historyDB,matrix,directory,roundDB,maps,renders,eventId,fightId})}
`)(document,Clock,api,data)
const old=sample()
old.cards.push({date:stamp(-1),fights:[fight()]})
old.cards[0].fights[0].asof=stamp(-300000)
const saved=structuredClone(old)
const clean=app.trimBoard(old)
assert.equal(clean.cards.length,1)
const expired=clean.cards[0].fights[0]
assert.equal(expired.odds,null)
assert.equal(expired.asof,null)
assert.equal(expired.props,null)
assert.equal(expired.dkLinks,null)
assert.deepEqual(expired.open,[135,-145])
assert.deepEqual(clean.history,saved.history)
assert.deepEqual(clean.daily,saved.daily)
assert.equal(clean.expiredQuotes,1)
for(const patch of [{book:'Other'},{asof:stamp(1)},{asof:null},{odds:[null,-150]}]){
 const data=sample()
 Object.assign(data.cards[0].fights[0],patch)
 assert.equal(app.trimBoard(data).cards[0].fights[0].odds,null)
}
const seed=app.trimBoard({...sample(),origin:'saved'})
assert.equal(seed.cards[0].fights[0].odds,null)
assert.equal(app.trimBoard(sample()).cards[0].fights[0].event,'8')
data.markets.cards[0].fights[0].odds=[100,-110]
await app.refresh()
assert.equal(app.get().maps,0)
assert.deepEqual(app.get().board.cards[0].fights[0].odds,[100,-110])
assert.equal(app.get().renders,1)
document.activeElement={matches:()=>true}
data.markets.cards[0].fights[0].bid='40'
await app.refresh()
assert.equal(app.get().maps,1)
assert.equal(app.get().renders,1)
document.activeElement=null
now+=86400001
fail.add('refresh/markets')
await app.refresh()
assert.equal(app.get().board.origin,'saved')
assert.equal(app.get().board.cards.length,0)
assert.equal(app.get().fightId,null)
fail.clear()
data.markets=sample()
await app.refresh()
assert.equal(app.get().board.origin,undefined)
assert.equal(app.get().eventId,'8')
const fresh={checked:stamp()},stale={checked:stamp(-3600000)}
data.status={history:{...fresh,fights:1},matrix:stale,moves:{...fresh,changes:1},roster:{...fresh,checked:data.roster.updated}}
data.matrix=[{date:'2030-11-12'}]
data.news={articles:[{title:'New story'}],updated:stamp()}
called.length=0
document.hidden=true;app.checkUfcFeeds(true);document.hidden=false
app.active('sport');app.checkUfcFeeds(true)
app.active('card');app.modal.open=true;app.checkUfcFeeds(true);app.modal.open=false
assert.equal(called.length,0)
data.status.roster.checked=stamp()
app.checkUfcFeeds();app.checkUfcFeeds()
await tick()
assert(called.includes('refresh/matrix'))
assert(!called.includes('refresh/history'))
assert(!called.includes('refresh/moves'))
assert.equal(called.filter(x=>x==='refresh/news').length,1)
assert.equal(app.get().matrix[0].date,'2030-11-12')
assert.equal(app.get().newsDB.articles[0].title,'New story')
data.status={history:{...fresh,fights:2},matrix:fresh,moves:stale,roster:stale}
data.history={fights:[{},{}]};data.roster={updated:stamp(),fighters:[{name:'Renamed'}]}
fail.add('refresh/moves')
called.length=0
await app.updateRecords(true)
assert.equal(app.get().historyDB.fights.length,2)
assert(called.includes('rounds')&&!called.includes('refresh/history'))
assert.equal(app.get().directory.fighters[0].name,'Renamed')
fail.add('refresh/news')
data.news={articles:[],updated:stamp()}
await app.checkUfcNews()
assert.equal(app.get().newsDB.articles[0].title,'New story')
called.length=0
now+=120000
data.markets=sample()
app.checkUfcFeeds();app.checkUfcFeeds()
await tick()
assert.equal(called.filter(x=>x==='refresh/markets').length,1)
assert(!called.includes('refresh/news'))
console.log('UFC freshness passed price expiry, history preservation, recovery, repricing, active inputs, independent and external feed updates.')

// A delayed cloud poll must not write over newer results or re-date the news.
const worker=code('worker/index.js').split('// Multi-book observations')[0]
const store=new Map(),bucket={
 get:async key=>store.has(key)?{json:()=>structuredClone(store.get(key)),etag:'current'}:null,
 put:async(key,body,options)=>{
  if(key==='markets.json'){
   assert.equal(options.onlyIf.etagMatches,'current')
   if(conflict)return null
  }
  store.set(key,JSON.parse(body));return {etag:'next'}
 }
}
let conflict=false,pulls=0,remote=sample()
const workerApi=Function('Date','seed','fetchMarkets','fetchNews',worker+';return {snapshot,refresh}')(
 Clock,sample(),async()=>{pulls++;return structuredClone(remote)},async before=>({...before,updated:stamp(),sources:[{source:'UFCalendar · schedule',live:true}]}))
assert.equal((await workerApi.snapshot(bucket,'markets')).origin,'saved')
const oldBoard=sample();oldBoard.updated=stamp(-300000)
store.set('markets.json',oldBoard)
store.set('checked-markets.json',{checked:stamp(3600000)})
conflict=true
assert.equal((await workerApi.refresh(bucket,'markets')).status,200)
assert.equal(pulls,1)
assert.deepEqual(store.get('markets.json'),oldBoard)
conflict=false
assert.equal((await workerApi.refresh(bucket,'markets')).status,200)
assert.equal(pulls,2)
assert.equal(store.get('markets.json').updated,remote.updated)
const oldNews={articles:[{date:stamp(-6000000)}],events:[],updated:stamp(-5000000)}
store.set('news.json',oldNews)
assert.equal((await workerApi.refresh(bucket,'news')).status,200)
assert.equal(store.get('news.json').updated,oldNews.updated)
console.log('Cloud feed cache, conditional market writes, and headline timestamp checks passed.')
