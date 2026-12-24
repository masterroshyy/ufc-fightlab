// Offline fixtures exercise the exact production parser and cache routing.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {fetchBooks} from '../src/books.mjs'
const now=Date.parse('2026-12-24T03:00:00Z'),stamp=t=>new Date(t).toISOString()
const f={id:'7',a:'Benoît Saint Denis',b:'Other Fighter',aid:'21',bid:'22'}
const board={cards:[{date:'2027-01-16T22:00:00Z',fights:[f]}],daily:{}}
const header=(id,book)=>'<th scope="col" data-b="'+id+'"><a href="#">'+book+'</a></th>'
const row=(side,who,odd,id=2)=>'<tr><th scope="row"'+(side===1?' data-admin-matchup="42"':'')+'><a href="/fighters/fixture"><span class="t-b-fcc">'+who+'</span></a></th>'+
 '<td class="but-sg" data-li="[1,'+side+',42]"><span id="o1">+130</span></td><td class="but-sg" data-li="['+id+','+side+',42]"><span id="o2">'+odd+'</span><span class="ard arage-3">▼</span></td></tr>'
const fixture='<div class="table-header"><a href="/events/ufc-100">UFC</a><span class="table-header-date">January 17th</span>'+
 '<table class="odds-table"><thead>'+header(1,'Kalshi')+header(2,'Caesars')+'</thead><tbody>'+
 row(1,'Other Fighter','-150')+row(2,'Benoit Saint-Denis','+125')+'</tbody></table>'
const api=[{sport_key:'mma_mixed_martial_arts',home_team:f.a,away_team:f.b,commence_time:board.cards[0].date,bookmakers:[
 {key:'fanduel',last_update:stamp(now-3000),markets:[{key:'h2h',outcomes:[{name:f.b,price:-164},{name:f.a,price:128}]}]}
]}]
let calls=0,source=fixture,feed=api,age=30
const oldFetch=global.fetch,oldNow=Date.now
global.fetch=async url=>{
 calls++
 if(url==='https://www.bestfightodds.com/')return new Response(source,{headers:{age:String(age)}})
 assert(url.startsWith('https://api.the-odds-api.com/'))
 return Response.json(feed)
}
try{
 const load=(params={},events=board)=>fetchBooks(events,{now,...params})
 const result=await load()
 const one={id:'7',aid:'21',bid:'22',book:'Caesars',odds:[125,-150],asof:stamp(now-30000),source:'https://www.bestfightodds.com/events/ufc-100'}
 assert.deepEqual(result.quotes,[one])
 assert.deepEqual(result.feeds,[{name:'BestFightOdds',ok:true,n:1}])
 for(const [a,b] of [['Other Fighter','Other Person'],['January 17th','January 18th'],['January 17th','January 17th, 2026'],['+125','-99'],['+125','Suspended'],['[2,2,42]','[2,1,42]'],['[2,1,42]','[2,1,43]'],['[2,1,42]','[3,1,42]'],['/events/ufc-','/events/future-events-']]){
  source=fixture.replace(a,b)
  assert.equal((await load()).quotes.length,0,a+' -> '+b)
 }
 source=fixture
 assert.equal((await load({},{cards:[...board.cards,...board.cards]})).quotes.length,0)
 assert.equal((await load({now:Date.parse(board.cards[0].date)+5000})).quotes.length,0)
 age=200
 assert.equal((await load()).feeds[0].ok,false)
 age=30
 const auth={apiKey:'fixture-key'}
 const multi=await load(auth)
 assert.equal(multi.quotes.length,2)
 assert(!JSON.stringify(multi).includes(auth.apiKey))
 assert.deepEqual(multi.quotes[1].odds,[128,-164])
 assert.equal(multi.quotes[1].asof,stamp(now-3000))
 feed=structuredClone(api)
 feed[0].bookmakers[0].key='williamhill_us'
 assert.equal((await load(auth)).quotes.length,0,'conflicting quotes')
 feed=structuredClone(api)
 feed[0].bookmakers[0].markets[0].outcomes.push({name:'Draw',price:800})
 assert.deepEqual((await load(auth)).quotes,[one])
 feed=structuredClone(api)
 feed[0].bookmakers[0].last_update=stamp(now-180001)
 assert.deepEqual((await load(auth)).quotes,[one])
 const script=fs.readFileSync(new URL('../worker/index.js',import.meta.url),'utf8')
 const deps=['money-math','book-history'].map(k=>fs.readFileSync(new URL('../src/'+k+'.js',import.meta.url),'utf8')).join('\n;')
 const worker=Function('fetchBooks','web','files','seed',deps+'\n;'+script.replace('export default {async fetch','return {async fetch'))(fetchBooks,{},{},board)
 const store=new Map([['markets.json',JSON.stringify(board)]])
 const BUCKET={get:async k=>store.has(k)?{json:async()=>JSON.parse(store.get(k))}:null,put:async(k,v)=>store.set(k,v)}
 const read=async(post=false)=>{
  const req=new Request('https://test/api/'+(post?'refresh/':'')+'books',{method:post?'POST':'GET',headers:{'content-type':'application/json'}})
  const r=await worker.fetch(req,{BUCKET},{})
  assert.equal(r.status,200)
  return await r.json()
 }
 calls=0
 Date.now=()=>now
 const live=await read()
 assert.deepEqual(live.quotes,[one])
 assert(live.history[one.id+'/'+one.aid+'/'+one.bid][one.book].daily.length===1)
 assert.deepEqual(await read(true),live)
 assert.equal(calls,1)
 Object.assign(board.cards[0].fights[0],{b:'Replacement',bid:'23'})
 store.set('markets.json',JSON.stringify(board))
 assert.equal((await read()).quotes.length,0)
 assert.equal(calls,2)
 Date.now=()=>now+140000
 source='unavailable'
 const failed=await read()
 assert.equal(failed.feeds[0].ok,false)
 assert.equal(failed.quotes.length,0)
 assert.equal(calls,3)
 console.log('Multi-book tests passed. Date rollover, name/side/book matching, source failures, stale data, quote conflicts, card replacements and cache expiry.')
}finally{global.fetch=oldFetch;Date.now=oldNow}
