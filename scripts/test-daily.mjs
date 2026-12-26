// Exercise the actual worker endpoints with in-memory R2 and a stubbed ESPN feed.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const text=['src/irl-learn.js','worker/irl-store.js','worker/index.js'].map(f=>readFileSync(new URL('../'+f,import.meta.url),'utf8')).join('\n;\n')
const seed=JSON.parse(readFileSync(new URL('../src/seed.json',import.meta.url)))
let next
const worker=Function('seed','fetchMarkets','web','files',text.replace('export default','return'))(seed,async()=>structuredClone(next),{},{})
const objects=new Map()
const env={BUCKET:{get:async k=>objects.has(k)?{json:()=>JSON.parse(objects.get(k))}:null,put:async(k,v)=>objects.set(k,v)}}
async function request(post=false){
 if(post)objects.delete('checked-markets.json')
 const req=new Request('https://local/api/'+(post?'refresh/':'')+'markets',post?{method:'POST',headers:{'content-type':'application/json'},body:'{}'}:{})
 const res=await worker.fetch(req,env,{})
 assert.equal(res.status,200)
 return res.json()
}
const base={id:'1',aid:'2',bid:'3',a:'A',b:'B',division:'Featherweight',book:'DraftKings'}
const key='1-2-3'
const game=(time,a=105,b=-125,extra={})=>({...base,asof:time,odds:[a,b],...extra})
const events=(...fights)=>({checked:1,cards:[{date:'2027-05-09T02:00:00Z',name:'Example',fights}]})
async function save(...fights){
 next=events(...fights)
 await request(true)
 const data=await request()
 assert.deepEqual(data.daily,JSON.parse(objects.get('markets.json')).daily)
 return data
}
// Seed-only GET has daily data for quoted fights, without adding writes on read.
const first=await request(),seeded=seed.cards.flatMap(c=>c.fights.filter(f=>f.odds))
assert(seeded.length)
for(const f of seeded)assert.deepEqual(first.daily[[f.id,f.aid,f.bid].join('-')],[[f.asof,...f.odds]])
assert.equal(objects.size,0)
// Migrate a saved change log. Same UTC date, different days in winter in NY.
const a='2026-12-24T04:59:00Z',b='2026-12-24T05:00:00Z',c='2026-12-25T02:30:00Z'
const old=events(game(c,105,-125,{open:[110,-140]}))
old.history={[key]:[[a,115,-140],[b,105,-125]]}
objects.set('markets.json',JSON.stringify(old))
let board=await request()
assert.deepEqual(board.daily[key],[[a,115,-140],[c,105,-125]])
assert.deepEqual(board.history,old.history)
assert.equal(board.daily[key].length,2)
// Unchanged quote, missed days and late same-day changes.
const d='2026-12-25T05:00:00Z'
board=await save(game(d))
assert.equal(board.daily[key].length,3)
assert.deepEqual(board.history,old.history)
const e='2026-12-25T23:00:00Z'
board=await save(game(e,125,-155))
assert.equal(board.daily[key].length,3)
assert.deepEqual(board.daily[key].at(-1),[e,125,-155])
assert.equal(board.history[key].length,3)
const before=board.daily[key]
board=await save(game(d,150,-170))
assert.deepEqual(board.daily[key],before)
assert.deepEqual(board.history[key].at(-1),[e,125,-155])
board=await save(game('2026-12-26T23:00:00Z',120,-145,{book:'Other'}))
assert.deepEqual(board.daily[key],before)
board=await save(game('2026-12-27T23:00:00Z',null,-130))
assert.deepEqual(board.daily[key],before)
board=await save(game(null))
assert.deepEqual(board.daily[key],before)
board=await save()
assert.deepEqual(board.daily[key],before)
assert.deepEqual(board.tracked[key].open,[110,-140])
const f='2026-12-28T23:00:00Z'
board=await save(game(f,115,-135),game(f,155,-185,{bid:'4',b:'C'}))
assert.deepEqual(board.daily[key],[...before,[f,115,-135]])
assert.deepEqual(board.daily['1-2-4'],[[f,155,-185]])
assert.deepEqual(board.cards[0].fights[0].open,[110,-140])
assert(!board.cards[0].fights[1].open)
// Daylight time uses 04:00 UTC for midnight, with no invented intermediate dates.
const g='2027-04-21T03:59:00Z',h='2027-04-21T04:00:00Z'
await save(game(g,115,-135))
board=await save(game(h,115,-135))
assert.deepEqual(board.daily[key].slice(-2),[[g,115,-135],[h,115,-135]])
assert.equal(board.daily[key].length,6)
assert.equal(board.history[key].length,4)
// The change log is capped at 300 rows. Daily observations have their own lifetime.
const current=Date.parse(h)+12*3600000
for(let i=0;i<305;i++){
 const stamp=new Date(current+(i+1)*86400000).toISOString()
 board=await save(game(stamp,120+i,-150-i))
}
assert.equal(board.history[key].length,300)
assert.equal(board.daily[key].length,311)
assert.deepEqual(board.daily[key][0],[a,115,-140])
console.log('Daily markets passed. GET migration, POST persistence, NY calendar boundaries, date gaps, missing markets, identity and log retention.')
