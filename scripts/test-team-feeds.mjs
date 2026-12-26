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
// Conflicting day, week and month scoreboards. Synthetic scores only.
const actualNow=Date.now,clock=Date.parse('2026-12-25T21:27:00Z')
const nfl=leagues.find(x=>x.id==='nfl'),cfl=leagues.find(x=>x.id==='cfl')
const kickoff='2026-12-25T18:00:00Z',next='2026-12-25T21:30:00Z'
const liveGame=(id,state,at=kickoff,detail='',score=17)=>({id,date:at,competitions:[{
 status:{type:{state,shortDetail:detail}},odds:[odds],
 competitors:[{...sides[0],score:{value:score}},{...sides[1],score:{displayValue:'21'}}]
}]})
const queried=[]
const pages=(day,week,month,age=12)=>{
 globalThis.fetch=async url=>{
  const date=new URL(url).searchParams.get('dates')
  queried.push(date)
  const events=date==='20261225'?day:date?month:week
  return Response.json({events},{headers:{age:String(date==='20261225'?age:0)}})
 }
}
try{
 Date.now=()=>clock
 pages([liveGame('1','in',kickoff,'2:10 - 4th'),liveGame('2','post')],
       [liveGame('1','pre'),liveGame('2','in')],
       [liveGame('1','pre'),liveGame('2','pre'),liveGame('3','pre',next)])
 const board=await teamBoard(nfl)
 assert(queried.includes('20261225'))
 assert.equal(board.games.length,3)
 const [playing,ended,upcoming]=board.games
 assert.deepEqual([playing.state,playing.status,playing.a.score,playing.b.score],['in','2:10 - 4th',21,17])
 assert.equal(playing.checked,new Date(clock-12000).toISOString())
 assert.equal(playing.odds,null)
 assert.deepEqual([ended.state,ended.odds,board.history.length,board.history[0].id],['post',null,1,'2'])
 assert.equal(upcoming.odds.asof,upcoming.checked)
 // No live tag between games. The earlier final and both remaining
 // kickoffs are visible even when one is after midnight UTC.
 pages([liveGame('1','post'),liveGame('2','pre',next),liveGame('3','pre','2026-12-26T01:15Z')],[],[liveGame('1','in')])
 const gap=await teamBoard(nfl,'20261225')
 assert.deepEqual(gap.games.map(g=>g.state),['post','pre','pre'])
 assert.equal(gap.games[0].odds,null)
 assert(gap.games[1].odds)
 // Same-age rows use the focused date rather than a broader stale score.
 pages([liveGame('1','in',kickoff,'1:20 - 4th',20)],[],[liveGame('1','in',kickoff,'Halftime',0)],0)
 assert.equal((await teamBoard(nfl)).games[0].b.score,20)
 // The week endpoint can be the only source with the matchup in progress.
 pages([], [liveGame('1','in')],[liveGame('1','pre')])
 const week=(await teamBoard(nfl,'20261225')).games[0]
 assert.equal(week.state,'in')
 assert.equal(week.status,'In progress')
 // A top-level live status must not be lost to a lagging competition.
 const layered=liveGame('1','pre')
 layered.status={type:{state:'in',shortDetail:'Halftime'}}
 pages([layered],[],[])
 assert.equal((await teamBoard(nfl)).games[0].status,'Halftime')
 globalThis.fetch=async()=>Response.json({header:layered})
 const summary=await teamGame(nfl,'1')
 assert.deepEqual([summary.game.state,summary.game.odds,summary.game.checked],['in',null,summary.checked])
 const cancelled=liveGame('4','pre')
 cancelled.status={type:{state:'post',description:'Canceled'}}
 pages([liveGame('1','pre'),liveGame('2','pre',next,'Time TBD'),cancelled],[],[liveGame('4','pre')],15000)
 const waiting=await teamBoard(nfl)
 assert.deepEqual(waiting.games.map(g=>[g.state,g.odds]),[['pre',null],['pre',null]])
 assert.equal(waiting.games[0].status,'Awaiting update')
 assert.equal(waiting.games[0].a.score,null)
 assert.deepEqual(waiting.cancelled.map(g=>g.id),['4'])
 // Primetime games can be on the next UTC day. No other game from the week
 // should leak through, including after the January calendar rollover.
 queried.length=0
 globalThis.fetch=async url=>{
  const key=new URL(url).searchParams.get('dates')
  queried.push(key)
  return Response.json({events:key==='20270101'?[liveGame('5','pre','2027-01-01T01:15Z'),liveGame('6','pre','2027-01-01T20:15Z')]:[]})
 }
 assert.deepEqual((await teamBoard(nfl,'20261231')).games.map(g=>g.id),['5'])
 assert(queried.includes('20270101'))
 await assert.rejects(teamBoard(nfl,'20260230'))
 // CFL's season page can contain a past start with no status update.
 const values=[null,'100','200','HOM','VIS','Home','Visitors','FC',kickoff,'Scheduled','In Progress','Finished',7,3,'10','11','12',
  {ID:1,abbreviation:3,name:7,region_label:5},{ID:2,abbreviation:4,name:7,region_label:6},
  ...[9,10,11].map((status,i)=>({ID:14+i,start_at:8,home_team_id:1,away_team_id:2,game_status:status,home_team_score:12,away_team_score:13}))]
 globalThis.fetch=async()=>new Response('<script>'+JSON.stringify(values)+'</script>')
 const canadian=await teamBoard(cfl)
 assert.deepEqual(canadian.games.map(g=>[g.state,g.a.score]),[['pre',null],['in',7],['post',7]])
 assert.equal(canadian.history.length,1)
}finally{globalThis.fetch=live;Date.now=actualNow}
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
