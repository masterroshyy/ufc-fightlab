// Offline synthetic data only. No requests or site state changes in these tests.
import assert from 'node:assert/strict'
import {fetchDKProps} from '../src/dk-props.mjs'
const now=Date.parse('2026-12-24T03:00:00Z'),date='2027-01-16T23:00:00Z'
const f={id:'74',a:'Benoît Saint Denis',b:'Sample Fighter',aid:'22',bid:'23'}
const board={cards:[{id:'99',date,fights:[f]}]}
const fighter=(id,dspNm)=>({id,dspNm,bets:{provider:{name:'DraftKings'},odds:[
 {type:'moneyline',displayName:'Moneyline',values:[{odds:'-155'}]},
 {type:'knockout',displayName:'By KO/TKO/DQ',values:[{odds:'OFF'}]},
 {type:'submission',displayName:'By Submission',values:[{odds:'OFF'}]},
 {type:'points',displayName:'By Points',values:[{odds:'OFF'}]}
]}})
const fixture={id:f.id,status:{state:'pre'},dt:date,awy:fighter(f.bid,f.b),hme:fighter(f.aid,f.a)}
const bfo='<div class="table-header"><a href="/events/ufc-test-21">UFC</a><span class="table-header-date">January 17th</span>'+
 '<table class="odds-table"><thead><th data-b="21"><a href="#">Test</a></th><th scope="col" data-b="22"><a href="#">DraftKings</a></th></thead><tbody>'+
 '<tr><th scope="row" data-admin-matchup="572"><a href="/fighters/fixture-b"><span class="t-b-fcc">Sample Fighter</span></a></th></tr>'+
 '<tr><th scope="row"><a href="/fighters/fixture-a"><span class="t-b-fcc">Benoit Saint-Denis</span></a></th></tr>'+
 '<tr class="pr"><th scope="row">Saint-Denis wins by decision</th><td class="but-sgp" data-li="[21,1,572,11,2]"><span id="o1">+100</span></td>'+
 '<td class="but-sgp" data-li="[22,1,572,11,2]"><span id="o2">+215</span><span class="ard arage-3">▼</span></td></tr></tbody></table>'
let m=structuredClone(fixture),page=bfo,age=25,ev={id:'99',status:'pre',dt:date}
const oldFetch=global.fetch
global.fetch=async url=>{
 const h=JSON.stringify({page:{content:{gamepackage:{hdr:{evt:ev},cardSegs:[{mtchs:[m]}]}}}})
 const html=url==='https://www.bestfightodds.com/'?page:"<script>window['__espnfitt__']="+h+";</script>"
 return new Response(html,{headers:{age:String(age)}})
}
const run=async()=>await fetchDKProps(board,{now})
try{
 let out=await run()
 assert.equal(out.quotes.length,0,'OFF suppresses conflicting secondary prices')
 m.hme.bets.odds[3].values[0].odds='+215'
 m.awy.bets.odds[2].values[0].odds='+450'
 m.hme.bets.odds[1].values[0].odds='+200'
 out=await run()
 assert.equal(out.quotes.length,3)
 assert(out.quotes.every(q=>q.book==='DraftKings'&&q.id===f.id&&q.aid===f.aid&&q.bid===f.bid&&q.asof===new Date(now-25000).toISOString()))
 assert.deepEqual(out.quotes.sort((a,b)=>a.method-b.method).map(q=>[q.j,q.method,q.odds]),[[0,0,200],[1,1,450],[0,2,215]])
 m.hme.bets.odds[3].values[0].odds='+205'
 assert.equal((await run()).quotes.length,2,'same-book disagreement')
 m=structuredClone(fixture)
 m.hme.bets.odds=[]
 out=await run()
 assert.equal(out.quotes.length,1)
 assert(out.quotes[0].source.endsWith('/events/ufc-test-21'))
 for(const [a,b] of [['Fighter','Replacement'],['January 17th','January 18th'],['Saint-Denis wins','Fighter wins'],['[22,1,572,11,2]','[22,1,572,11,1]'],['[22,1,572,11,2]','[22,1,572,9,2]'],['[22,1,572,11,2]','[22,1,573,11,2]'],['DraftKings','FanDuel'],['wins by decision','wins by decision or KO'],['/events/ufc-','/events/future-events-']]){
  page=bfo.replace(a,b)
  assert.equal((await run()).quotes.length,0,a+' -> '+b)
 }
 page=''
 for(const change of [
  x=>x.status.state='in',x=>x.hme.id='40',x=>x.awy.dspNm='Replacement',
  x=>x.awy.bets.provider.name='Elsewhere',x=>x.awy.bets.odds[1].values[0].suspended=true,
  x=>x.awy.bets.odds[1].values.push({odds:'+140'}),x=>x.awy.bets.odds[1].displayName='By KO in R1',
  x=>x.awy.bets.odds[1].values[0].odds='+5',x=>x.awy.bets.odds[1].available=false
 ]){
  m=structuredClone(fixture);m.awy.bets.odds[1].values[0].odds='+180';change(m)
  assert.equal((await run()).quotes.length,0)
 }
 m=structuredClone(fixture);m.hme.bets.odds[3].values[0].odds='+215'
 ev.id='21'
 assert.equal((await run()).quotes.length,0,'mismatched UFC event')
 ev.id='99';age=300;page=bfo
 out=await run()
 assert.equal(out.quotes.length,0)
 assert(out.feeds.every(x=>!x.ok))
 console.log('DraftKings prop feed checks passed. Price, market, timestamp, orientation, OFF, conflicting, suspended and stale lines verified.')
}finally{global.fetch=oldFetch}
