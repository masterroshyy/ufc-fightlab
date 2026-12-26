// Synthetic names and numbers following public DK Network table layout.
// No sportsbook, service credentials, or real account records are used.
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const src=readFileSync(new URL('../worker/splits.js',import.meta.url),'utf8')
let count=0,now=Date.parse('2026-12-25T20:59:16Z'),body='',headers={}
class Clock extends Date {static now(){return now}}
const fetch=async url=>{
 count++
 assert.equal(new URL(url).hostname,'dknetwork.draftkings.com')
 return new Response(body,{headers:{'Content-Type':'text/html; charset=UTF-8',date:new Date(now).toUTCString(),...headers}})
}
const S=Function('fetch','Date',src+';return PublicSplits')(fetch,Clock)
const table=(text)=>`<script>Updated 9:42 AM ET</script><div>Updated 3:52 PM ET</div>
 <h5><a>Red A&amp;M @ Blue</a></h5> <time>Fri 12/25 &middot; 5:10 PM ET</time>
 <div>Selection</div><div>Odds</div><div>Handle</div><div>Bets</div>${text}`
const ml='<div>Moneyline</div><b>Blue</b> <a>&minus;135</a> 61% 42% Red A&amp;M <a>+115</a> 39% 58%'
const spread='Spread Red A&amp;M <span>+1.5</span> −111 68% 65% Blue -1.5 &#8722;109 32% 35%'
const total='Total Over 52.5 &#x2212;110 2% 88% Under 52.5 -110 98% 13%'
const games=table(ml+' '+spread+' '+total+' <p>Line movement 50% +115 54% 70%</p>')
const read=async (text,league='nfl',b=null)=>{body=text;return S.get(b,league)}
const sample=await read(games)
assert.equal(sample.rows.length,6)
assert.equal(sample.checked,'2026-12-25T20:52:00.000Z')
assert.deepEqual(sample.rows[0],{home:'Blue',away:'Red A&M',start:'2026-12-25T22:10:00.000Z',
 market:'moneyline',selection:'Blue',line:null,price:-135,handle:61,bets:42})
assert.deepEqual(sample.rows.map(r=>[r.market,r.selection,r.line]),[
 ['moneyline','Blue',null],['moneyline','Red A&M',null],['spread','Red A&M',1.5],['spread','Blue',-1.5],
 ['total','Over',52.5],['total','Under',52.5]])
for(const league of ['nfl','nba','nhl','cfb','cbb','mlb']){
 const name=league==='nhl'?'Puck Line':league==='mlb'?'Run Line':'Spread'
 const r=await read(table(spread.replace('Spread',name)),league)
 assert.equal(r.rows.length,2)
}
const fight=table(ml).replace(' @ ',' vs ').replaceAll('Red A&amp;M','Red Fighter').replaceAll('Blue','Blue Fighter')
const ufc=await read(fight,'ufc')
assert.equal(ufc.rows.length,2)
assert.equal(ufc.rows[0].home,'Red Fighter')
assert.equal((await read(fight)).rows.length,0)
for(const bad of [
 table(ml).replace('3:52','3:39'),table(ml).replace('3:52','4:15'),table(ml).replace('Updated','Other').replace('Updated','Other'),
 table(ml).replace('Fri','Mon'),table(ml).replace('5:10','2:10'),table(ml).replace('5:10','15:10'),
 table(ml).replace('Handle','Bets').replace('Bets</div><div>Bets','Bets</div><div>Handle'),
 table(ml.replace('39%','37%')),table(ml.replace('58%','102%')),table(ml.replace('61%','62')),
 table(ml.replace('+115','+202')),table(ml.replace('+115','+90')),table(ml.replace('Blue','Red A&amp;M')),
 table(ml.replace('Blue','Other')),table(ml+' Draw +310 0% 0%'),table(ml+' '+ml),
 table(ml)+table(ml),table(spread.replace('-1.5','+1.5')),table(total.replace('Over 52.5','Over 51.5')),
 table(total.replace('Over','Under')),table('No events')
])assert.equal((await read(bad)).rows.length,0,bad)
headers={age:'1400'}
assert.equal((await read(games)).rows.length,0)
headers={date:'Thu, 24 Dec 2026 20:59:16 GMT'}
assert.equal((await read(games)).rows.length,0)
headers={}
const bucket=new Map()
const b={get:async k=>bucket.has(k)?{json:async()=>JSON.parse(bucket.get(k))}:null,put:async(k,v)=>bucket.set(k,v)}
count=0
await read(games,'not-a-league',b);await read(games,'constructor',b)
assert.equal(count,0)
assert.equal((await read(games,'nfl',b)).rows.length,6)
assert.equal((await read('','nfl',b)).rows.length,6)
assert.equal((await read('','nba',b)).rows.length,0)
assert.equal(count,2)
now+=120000
assert.equal((await read('','nfl',b)).rows.length,0)
assert.equal(count,3)
const cutoff=games.replace('5:10','4:02')
assert.equal((await read(cutoff,'cfb',b)).rows.length,6)
now+=61000
assert.equal((await read(cutoff,'cfb',b)).rows.length,0)
now=Date.parse('2027-01-01T05:03:00Z')
const nextYear=games.replace('3:52 PM','11:59 PM').replace('12/25','1/1')
assert.equal((await read(nextYear)).checked,'2027-01-01T04:59:00.000Z')
now=Date.parse('2026-12-31T20:59:00Z')
assert.equal((await read(games.replace('12/25','1/1'))).rows[0].start,'2027-01-01T22:10:00.000Z')
now=Date.parse('2026-07-03T19:59:00Z')
assert.equal((await read(games.replace('12/25','7/3'))).rows[0].start,'2026-07-03T21:10:00.000Z')
now=Date.parse('2026-10-31T19:59:00Z')
assert.equal((await read(games.replace('Fri 12/25','Sun 11/1').replace('5:10 PM','1:10 AM'))).rows.length,0)
console.log('DK Network splits passed market and side checks, freshness, ET/DST, cache isolation and invalid-data tests.')
