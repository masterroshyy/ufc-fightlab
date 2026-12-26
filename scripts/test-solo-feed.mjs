// Run offline against the saved public snapshot. Add --live to check every circuit.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {soloBoard, soloPlayer} from '../src/solo-feed.mjs'
const load=name=>readFile(new URL('../src/'+name+'.json',import.meta.url),'utf8').then(JSON.parse)
const [leagues,seed]=await Promise.all([load('leagues'),load('solo-seed')])
const configs=leagues.filter(c=>['tennis','golf','racing','boxing'].includes(c.kind))
const roundTrip=board=>JSON.parse(JSON.stringify(board))
function verify(c,b){
 assert.ok(b&&Date.parse(b.checked),c.id)
 assert.ok(b.players.length>0,c.id)
 const ids=new Set(b.players.map(p=>p.id))
 assert.equal(ids.size,b.players.length)
 for(const p of b.players){
  assert.match(p.id,/^\d+$/)
  assert.ok(p.name&&!/\b(TBD|TBA|TBC)\b/i.test(p.name),p.name)
  assert.ok(p.link.startsWith('https://www.espn.com/'))
  assert.ok(p.logs.every(l=>Date.parse(l.date)&&l.opponent&&l.result))
 }
 const keys=new Set()
 for(const g of [...b.games,...b.history]){
  assert.ok(g.a.name&&g.b.name&&g.a.id!==g.b.id&&Date.parse(g.start))
  assert.ok(!keys.has(g.id),g.id)
  keys.add(g.id)
  if(g.odds){
   assert.equal(g.odds.book,'DraftKings')
   assert.ok(g.state==='pre'&&Date.parse(g.start)>Date.parse(b.checked))
  }
  if(g.state==='post'){
   assert.ok(Date.parse(g.start)<=Date.parse(b.checked))
   assert.ok(Number.isInteger(g.a.score)&&Number.isInteger(g.b.score))
   if(c.kind==='tennis')assert.equal(g.a.winner,g.a.score>g.b.score)
  }else assert.ok(ids.has(g.a.id)&&ids.has(g.b.id))
 }
 for(const e of b.events){
  assert.ok(e.name&&Date.parse(e.start))
  assert.ok(e.field.every(x=>ids.has(x.id)))
  assert.equal(e.field.length,new Set(e.field.map(x=>x.id)).size)
  if(e.state==='pre')assert.ok(e.field.every(x=>x.rank==null&&x.score==null))
  if(e.state==='post'&&c.kind==='racing'&&e.field.length)assert.ok(e.field.some(p=>p.rank===1))
 }
}
for(const c of configs){
 const b=seed[c.id]
 verify(c,b)
 assert.ok([...b.games,...b.history].every(g=>!g.odds))
 if(process.argv.includes('--live')){
  const board=roundTrip(await soloBoard(c))
  verify(c,board)
  const selected=board.players[0]
  const p=await soloPlayer(c,selected.id)
  assert.equal(p.id,selected.id)
  assert.ok(p.name&&p.stats.length,c.id)
  console.log(c.id,p.name,p.stats.length,'profile metrics')
 }
}
await assert.rejects(soloBoard(configs[0],'../bad'))
await assert.rejects(soloPlayer(configs[0],'../bad'))
const oldFetch=globalThis.fetch
try{
 const event={id:'55',name:'Illustrative match data',date:'2026-02-01T12:00Z',status:{type:{state:'pre'}}}
 const quote={provider:{name:'DraftKings'},homeAthleteOdds:{athlete:{id:'22'},moneyLine:-120},awayAthleteOdds:{athlete:{id:'11'},moneyLine:110}}
 const comp={...event,timeValid:true,odds:[quote],competitors:[{id:'11',homeAway:'away',athlete:{displayName:'Away'}},{id:'22',homeAway:'home',athlete:{displayName:'Home'}}]}
 const group={grouping:{slug:'mens-singles'},competitions:[comp]}
 globalThis.fetch=async()=>Response.json({events:[{...event,groupings:[group]}]},{headers:{Age:'240'}})
 const read=async()=> (await soloBoard(configs.find(c=>c.id==='atp'),'',Date.parse('2026-01-31T00:00Z'))).games
 const [game]=await read()
 assert.equal(Date.parse(game.odds.asof),Date.parse('2026-01-31T00:00Z')-240000)
 assert.equal(game.odds.a,110)
 assert.equal(game.odds.b,-120)
 quote.homeAthleteOdds.athlete.id='11'
 assert.equal((await read())[0].odds,null)
 quote.homeAthleteOdds.athlete.id='22'
 quote.provider.name='Other'
 assert.equal((await read())[0].odds,null)
 comp.competitors[0].id='-1'
 assert.equal((await read()).length,0)
 // These fixtures use a frozen clock. A March 8 local match can fall on
 // March 9 UTC after the US daylight saving transition.
 const cfg=id=>configs.find(c=>c.id===id)
 const now=Date.parse('2026-03-09T03:30:00Z')
 await assert.rejects(soloBoard(cfg('atp'),'20260229',now))
 const live={type:{state:'in',name:'STATUS_IN_PROGRESS',description:'In progress',shortDetail:'Set 2'}}
 const final={type:{state:'post',name:'STATUS_FINAL',description:'Final'}}
 const upcoming={type:{state:'pre',name:'STATUS_SCHEDULED',description:'Scheduled'}}
 const first={id:'1',athlete:{id:'1',displayName:'First Player'},linescores:[{value:6,winner:true},{value:2}]}
 const second={id:'2',athlete:{id:'2',displayName:'Second Player'},linescores:[{value:4},{value:3}]}
 const active={id:'40',date:'2026-03-09T02:30:00Z',status:live,timeValid:true,competitors:[first,second]}
 const done={...active,id:'41',status:final,competitors:[
  {...first,winner:true,linescores:[{value:6,winner:true},{value:6,winner:true}]},
  {...second,winner:false,linescores:[{value:4},{value:3}]}
 ]}
 const invalid={...done,id:'42',competitors:[done.competitors[0],{...second,linescores:[{value:1}]}]}
 const nextDay={...active,id:'43',date:'2026-03-09T04:00:00Z',status:upcoming}
 const postponed={...active,id:'44',status:{type:{state:'in',description:'Suspended'}}}
 const cancellation={id:'45',date:active.date,status:{type:{state:'post',description:'Cancelled'}}}
 const mismatch={...active,id:'46',competitors:[{...first,athlete:{id:'3',displayName:'Wrong'}},second]}
 const tour={id:'74',name:'March Open',date:'2026-03-04T12:00:00Z',status:live,
  groupings:[{grouping:{slug:'womens-singles'},competitions:[active,done,done,invalid,nextDay,postponed,cancellation,mismatch]}]}
 globalThis.fetch=async url=>{
  if(!url.includes('/scoreboard'))return Response.json({})
  assert(url.includes('dates=20260308-20260309'))
  return Response.json({events:[tour]},{headers:{'Age':'75'}})
 }
 const wta=await soloBoard(cfg('wta'),'20260308',now)
 assert.equal(Date.parse(wta.checked),now-75000)
 assert.deepEqual(wta.games.map(x=>x.id),['40','41'])
 assert.equal(wta.games[0].status,'Set 2')
 assert.equal(wta.games[0].a.score,1)
 assert.equal(wta.games[0].b.score,0)
 assert.deepEqual(wta.games[0].a.sets,[6,2])
 assert.deepEqual(wta.history.map(x=>x.id),['41'])
 assert.deepEqual(wta.cancelled.map(x=>x.id),['45'])
 assert(wta.players.every(p=>p.logs.length===1))
 // A race in progress supersedes the parent weekend's scheduled status.
 const race={id:'70',name:'Weekend',date:'2026-03-07T12:00Z',status:upcoming,competitions:[
  {type:{abbreviation:'Qual'},date:'2026-03-07T17:00Z',status:final,competitors:[{...second,order:1}]},
  {type:{abbreviation:'RACE'},date:'2026-03-09T02:30Z',status:{type:{state:'in',detail:'Lap 8 of 41'}},
   competitors:[{...first,order:1},{...first,order:1},{...second,order:2}]}
 ]}
 const practice={...race,id:'71',competitions:race.competitions.slice(0,1)}
 const cancelledRace={...race,id:'72',status:{type:{state:'post',detail:'Race canceled'}}}
 globalThis.fetch=async()=>Response.json({events:[race,practice,cancelledRace]})
 const f1=await soloBoard(cfg('f1'),'20260308',now)
 assert.equal(f1.events.length,1)
 assert.equal(f1.events[0].state,'in')
 assert.equal(f1.events[0].status,'Lap 8 of 41')
 assert.deepEqual(f1.events[0].field.map(p=>p.rank),[1,2])
 assert.equal(f1.cancelled[0].id,'72')
 assert.equal((await soloBoard(cfg('f1'),'20260307',now)).events.length,1)
 assert.equal((await soloBoard(cfg('f1'),'20260309',now)).events.length,0)
 const golf={id:'80',name:'Spring Invitational',date:'2026-03-05T05:00Z',endDate:'2026-03-08T05:00Z',status:upcoming,
  competitions:[{status:{type:{state:'in',shortDetail:'Round 4'}},competitors:[{...first,order:1,score:'-5'},{...second,order:2,score:'E'}]}]}
 globalThis.fetch=async()=>Response.json({events:[golf]})
 const pga=await soloBoard(cfg('pga'),'20260308',now)
 assert.equal(pga.events[0].state,'in')
 assert.equal(pga.events[0].status,'Round 4')
 assert.deepEqual(pga.events[0].field.map(p=>p.score),[-5,0])
 assert.equal((await soloBoard(cfg('pga'),'20260309',now)).events.length,0)
 // Boxing is date-only. An article with the result takes precedence over
 // a listing with the athletes reversed, and no live score is invented.
 const published='<meta name="DC.date.issued" content="2026-03-08T23:00:00Z">'
 const schedule=published+'Full schedule:<h3>March 8: New York</h3><li>Ben Boxer vs. Alan Boxer, 8 rounds</li><li>Carl Boxer vs. Don Boxer, 6 rounds</li>'
 const ranking=published+'<h2>1. Alan Boxer</h2><b>Record:</b> 8-1, 3 KOs<br><b>Last Fight:</b> W (TKO4) Ben Boxer, March 8<br>'
 globalThis.fetch=async url=>new Response(url.includes('boxing-schedule')?schedule:ranking,{headers:{Age:'240'}})
 const bouts=await soloBoard(cfg('boxing'),'',now)
 assert.equal(Date.parse(bouts.checked),now-240000)
 assert.equal(bouts.history.length,1)
 assert.equal(bouts.games.length,1)
 assert.equal(bouts.games[0].a.name,'Carl Boxer')
 assert(bouts.games[0].dateOnly&&bouts.games[0].state==='pre'&&!bouts.games[0].odds)
}finally{globalThis.fetch=oldFetch}
console.log(configs.length,'individual league boards passed, including score, athlete, and quote validation.')

