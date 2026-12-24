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
 globalThis.fetch=async()=>Response.json({events:[{...event,groupings:[group]}]})
 const read=async()=> (await soloBoard(configs.find(c=>c.id==='atp'),'',Date.parse('2026-01-31T00:00Z'))).games
 const [game]=await read()
 assert.equal(game.odds.a,110)
 assert.equal(game.odds.b,-120)
 quote.homeAthleteOdds.athlete.id='11'
 assert.equal((await read())[0].odds,null)
 quote.homeAthleteOdds.athlete.id='22'
 quote.provider.name='Other'
 assert.equal((await read())[0].odds,null)
 comp.competitors[0].id='-1'
 assert.equal((await read()).length,0)
}finally{globalThis.fetch=oldFetch}
console.log(configs.length,'individual league boards passed, including score, athlete, and quote validation.')

