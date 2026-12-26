// No network. Verify provider identity, roster joins and ranked-field portrait
// updates. A URL in a fixture is not proof that a remote image is available.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {sportTeam,sportPlayer} from '../src/players-feed.mjs'
import {teamGame} from '../src/team-feeds.mjs'
import {soloBoard} from '../src/solo-feed.mjs'

const source=name=>readFileSync(new URL('../src/'+name,import.meta.url),'utf8')
const leagues=JSON.parse(source('leagues.json'))
const config=key=>leagues.find(c=>c.id===key)
const head=id=>'https://a.espncdn.com/i/headshots/nba/players/full/'+id+'.png'
const person=(id,extra={})=>({id,displayName:'Athlete '+id,...extra})
const team={id:'4',displayName:'Hosts'}
const other={id:'8',displayName:'Visitors'}
const live=globalThis.fetch
const fixture=payload=>{globalThis.fetch=async()=>Response.json(payload)}
try{
 // Test the private readers exactly as bundled, without adding test exports.
 for(const module of ['players-feed','team-feeds','solo-feed']){
  const code=source(module+'.mjs').replace(/^import .*$/gm,'').replace(/^export /gm,'')
  const read=Function('"use strict";'+code+';return athletePhoto')()
  for(const example of [
   {photo:head(10)},{headshot:{href:head(10)}},{headshot:head(10)},{headshots:[{url:head(10)}]},
   {headshot:head(12),headshots:[{href:head(10)}]}
  ])assert.equal(read(person('10',example),'10'),head(10),module)
  for(const example of [
   {photo:head(11)},{id:'11',headshot:head(10)},{headshot:'javascript:alert(1)'},
   {headshots:[{href:'https://a.espncdn.com.invalid.example/photo.png'}]},
   {photo:'https://a.espncdn.com/i/teamlogos/soccer/500/10.png'}
  ])assert.equal(read(person('10',example),'10'),'',module)
 }

 const seed={teams:[{...team,stats:[]}],players:[
  {id:'10',name:'One',teamId:team.id,photo:head(10)},
  {id:'13',name:'Four',teamId:other.id,photo:head(13)}
 ]}
 fixture({team,athletes:[person('10'),person('11',{headshot:head(11)}),person('11'),person('13')]})
 const roster=await sportTeam(config('nba'),team.id,seed)
 assert.deepEqual(roster.players.map(p=>p.photo),[head(10),head(11),''])
 fixture({athlete:person('10',{team})})
 assert.equal((await sportPlayer(config('nba'),'10',team.id,seed)).photo,head(10))
 fixture({athlete:person('10',{team,headshot:head(13)})})
 assert.equal((await sportPlayer(config('nba'),'10',team.id,seed)).photo,head(10))

 const competitors=[team,other].map((t,i)=>({id:t.id,homeAway:i?'away':'home',score:'0',team:t}))
 const header={id:'4567',date:new Date(Date.now()+3600000).toISOString(),competitions:[{competitors,status:{type:{state:'pre'}}}]}
 const athletes=['10','11'].map(id=>({athlete:person(id),stats:['1']}))
 fixture({
  header,boxscore:{players:[{team,statistics:[{labels:['Points'],athletes}]}]},
  rosters:[{team,roster:[{athlete:person('10',{headshots:[{href:head(10)}]})}]}],
  injuries:[
   {team,injuries:[{athlete:person('10'),status:'Probable'}]},
   {team:other,injuries:[{athlete:person('11',{headshot:head(11)}),status:'Out'}]}
  ]
 })
 const game=await teamGame(config('nba'),header.id)
 assert.equal(game.players.find(p=>p.id==='10').photo,head(10))
 assert.equal(game.injuries.find(p=>p.id==='10').photo,head(10))
 assert.equal(game.players.find(p=>p.id==='11').photo,'','Different team must not supply a portrait')

 const status={type:{state:'pre',name:'STATUS_SCHEDULED'}}
 const event={id:'55',name:'Tournament',date:'2026-02-01T12:00Z',status}
 const entry=(id,extra)=>({id,athlete:person(id,extra)})
 const supplied='https://a.espncdn.com/photo/2026/fixture.png'
 const matches=[
  {...event,id:'101',timeValid:true,competitors:[entry('71'),entry('72')]},
  {...event,id:'102',timeValid:true,competitors:[entry('71',{headshot:{url:supplied}}),entry('73')]},
  {...event,id:'103',timeValid:true,competitors:[entry('71',{id:'99',headshot:head(99)}),entry('74')]}
 ]
 const calendar={events:[{...event,groupings:[{grouping:{slug:'mens-singles'},competitions:matches}]}]}
 const leaderboard={rankings:[{ranks:[{athlete:person('71'),current:5}]}]}
 globalThis.fetch=async url=>Response.json(url.includes('/scoreboard')?calendar:leaderboard)
 const tour=await soloBoard(config('atp'),'',Date.parse('2026-01-31T00:00Z'))
 assert.equal(tour.players.find(p=>p.id==='71').photo,supplied)
 assert.equal(tour.events[0].field.find(p=>p.id==='71').photo,supplied)
 assert.deepEqual(tour.games.map(g=>g.id),['101','102'])
 assert.ok(tour.games.every(g=>g.a.logo===supplied))
}finally{globalThis.fetch=live}
console.log('All three athlete feed readers passed 30 identity and source cases, plus roster, profile, lineup, injury, ranking and tournament joins.')
