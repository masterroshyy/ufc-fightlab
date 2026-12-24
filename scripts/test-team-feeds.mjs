import assert from 'node:assert/strict'
import fs from 'node:fs'
import {teamBoard,teamCompact,teamGame,teamSeed} from '../src/team-feeds.mjs'
const leagues=JSON.parse(fs.readFileSync('src/leagues.json'))
const seeds=JSON.parse(fs.readFileSync('src/team-seed.json'))
const league=leagues.find(c=>c.id==='epl')
const live=globalThis.fetch
const future=new Date(Date.now()+3600000).toISOString()
const odds={provider:{name:'DraftKings'},
 moneyline:{home:{open:{odds:'+120'},close:{odds:'+140'}},away:{open:{odds:'+210'},close:{odds:'+190'}},draw:{open:{odds:'+230'},close:{odds:'+225'}}},
 pointSpread:{home:{close:{line:'-0.5',odds:'+105'}},away:{close:{line:'+0.5',odds:'-135'}}},
 total:{under:{close:{line:'u2.5',odds:'-105'}},over:{close:{line:'o2.5',odds:'-115'}}}}
const sides=[{id:'2',homeAway:'away',score:'0',team:{id:'2',displayName:'Visitors'}},{id:'1',homeAway:'home',score:'0',team:{id:'1',displayName:'Hosts'},curatedRank:{current:99}}]
const event={id:'4567',date:future,competitions:[{competitors:sides,odds:[odds],status:{type:{state:'pre'}}}]}
const c=event.competitions[0]
try{
 const mock=body=>{globalThis.fetch=async()=>Response.json(body,{headers:{age:'100'}})}
 mock({events:[event]})
 const first=await teamBoard(league)
 assert.equal(first.games.length,1)
 const g=first.games[0]
 assert.equal(g.a.id,'1')
 assert.equal(g.a.rank,null)
 assert.equal(g.a.score,null)
 assert.equal(g.b.id,'2')
 assert.equal(g.odds.book,'DraftKings')
 assert.deepEqual([g.odds.a,g.odds.b,g.odds.draw,g.odds.openA,g.odds.openB,g.odds.openDraw],[140,190,225,120,210,230])
 assert.deepEqual([g.odds.spread,g.odds.spreadA,g.odds.spreadB],[-0.5,105,-135])
 assert.deepEqual([g.odds.total,g.odds.over,g.odds.under],[2.5,-115,-105])
 assert.ok(Date.now()-Date.parse(g.odds.asof)>=100000)
 for(const rows of [[null],[{...odds,provider:{name:'Competitor'}}],[odds,odds],[{...odds,suspended:true}],[{...odds,homeTeamOdds:{team:{id:'2'}}}]]){
  c.odds=rows
  assert.equal((await teamBoard(league)).games[0].odds,null)
 }
 c.odds=[odds]
 c.date=new Date(Date.now()-7200000).toISOString()
 c.status.type.state='post'
 c.competitors[0].score='3'
 c.competitors[1].score='1'
 const archived=(await teamBoard(league)).history
 assert.equal(archived.length,1)
 assert.equal(archived[0].odds,null)
 const recovery=teamSeed(teamCompact({history:archived,games:[]}))
 assert.equal(recovery.history[0].b.score,3)
 assert.equal(recovery.history[0].a.score,1)
 const m={header:event,boxscore:{teams:[{team:{id:'1'},statistics:[{name:'shots',displayValue:'10'}]},{team:{id:'2'},statistics:[{name:'shots',displayValue:'15'}]}],
 players:[{team:{id:'1'},statistics:[{labels:['G','A'],athletes:[{athlete:{id:'777',displayName:'Striker'},stats:['1','0']}]}]}]},
 injuries:[{team:{id:'1'},injuries:[{athlete:{id:'222',displayName:'Winger'},status:'Out'}]}]}
 mock(m)
 const info=await teamGame(league,'4567')
 assert.deepEqual(info.stats,[{label:'shots',a:'10',b:'15'}])
 assert.equal(info.players[0].stats[0].value,'1')
 assert.equal(info.injuries[0].status,'Out')
 await assert.rejects(teamGame(league,'4568'))
 await assert.rejects(teamGame(league,'../'))
 await assert.rejects(teamBoard(league,'2026&invalid'))
}finally{globalThis.fetch=live}
let past=0,marketCount=0
for(const [key,seed] of Object.entries(seeds)){
 const decoded=teamSeed(seed)
 assert.ok(decoded.history.length>0,key)
 assert.equal(new Set(decoded.history.map(g=>g.id)).size,decoded.history.length)
 for(const g of decoded.history){
  assert.ok(g.a.id&&g.b.id&&g.a.id!==g.b.id)
  assert.ok(Number.isFinite(g.a.score)&&Number.isFinite(g.b.score))
  assert.equal(g.state,'post')
  assert.equal(g.odds,null)
  past++
 }
 for(const g of decoded.games){
  assert.notEqual(g.a.rank,99)
  if(!g.odds)continue
  assert.equal(g.state,'pre')
  assert.equal(g.odds.book,'DraftKings')
  assert.ok(Date.parse(g.start)>Date.parse(g.odds.asof))
  for(const field of ['a','b','draw','spreadA','spreadB','under','over']){
   const n=g.odds[field]
   if(n!=null)assert.ok(Number.isInteger(n)&&Math.abs(n)>=100)
  }
  marketCount++
 }
}
console.log(Object.keys(seeds).length+' leagues, '+past+' historical results, '+marketCount+' dated DraftKings matchups. Team feed checks passed.')
