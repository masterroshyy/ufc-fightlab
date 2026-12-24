import fs from 'node:fs'
import assert from 'node:assert/strict'
import {gzipSync} from 'node:zlib'
import {sportDirectory,sportTeam,sportPlayer,sportNews,sportSearch} from '../src/players-feed.mjs'
const seeds=JSON.parse(fs.readFileSync('src/players-seed.json'))
const leagues=JSON.parse(fs.readFileSync('src/leagues.json'))
const cfg=id=>leagues.find(c=>c.id===id)
const live=globalThis.fetch
let teams=0,players=0,stories=0,photos=0,snapshots=0,bytes=0
const people=new Set()
for(const league of leagues) {
  const entry=seeds[league.id]
  assert.ok(entry,league.id)
  bytes+=gzipSync(JSON.stringify(entry),{level:9}).length
  assert.ok(entry.articles.length>0,league.id+' news')
  assert.ok(entry.articles.every(r=>/^https:\/\//.test(r.link) && r.title && Date.parse(r.date)))
  const catalog=new Set(entry.teams.map(t=>t.id))
  assert.equal(catalog.size,entry.teams.length)
  const members=new Set()
  for(const p of entry.players) {
    assert.ok(p.id && p.name && catalog.has(p.teamId),league.id+' athlete')
    assert.ok(!members.has(p.id))
    members.add(p.id)
    people.add(league.sport+'/'+p.id)
    if (p.photo) photos++
    if (p.logs?.length) snapshots++
  }
  players+=entry.players.length
  teams+=entry.teams.length
  stories+=entry.articles.length
}
console.log({leagues:leagues.length,teams,players,stories,photos,snapshots,bytes})
for (const key of ['nfl','nba','wnba','mlb','nhl','epl','mls','ucl']) {
  const data=seeds[key]
  assert.ok(data.players.length>100 && data.teams.length>10)
  assert.ok(data.teams.some(t=>t.record && t.stats.length>0))
}
try {
  globalThis.fetch=async()=>{throw Error('Offline fixture')}
  const d=await sportDirectory(cfg('nba'),seeds.nba)
  assert.equal(d.stale,true)
  const saved=await sportPlayer(cfg('nba'),'1966','20',seeds.nba)
  assert.ok(saved.logs.length && saved.stats.length)
  assert.equal(saved.stale,true)
  await assert.rejects(sportTeam(cfg('nba'),'../foo'))
  await assert.rejects(sportPlayer(cfg('nba'),'https://example.org'))
  assert.equal((await sportSearch(cfg('nba'),'x')).players.length,0)
  const sample=seeds.ipl.players.find(p=>p.logs?.length)
  if(sample){
    const p=await sportPlayer(cfg('ipl'),sample.id,sample.teamId,seeds.ipl)
    const t=await sportTeam(cfg('ipl'),sample.teamId,seeds.ipl)
    assert.equal(Number(p.stats[0].value),p.logs.length)
    assert.ok(t.players.some(x=>x.id===p.id))
  }
  globalThis.fetch=async()=>Response.json({children:[{name:'East',standings:{seasonDisplayName:'2026',entries:[{
    team:{id:'8',displayName:'Team'},stats:[{name:'overall',displayValue:'6-2'},{name:'pointsFor',displayValue:'200'},{name:'pointsFor',displayValue:'110'}]
  }]}}]})
  const row=(await sportDirectory(cfg('nfl'))).teams[0]
  assert.equal(row.stats.find(s=>s.label==='PF/G').value,'25.00')
  globalThis.fetch=async()=>Response.json({articles:[{headline:'Invalid protocol',published:'2026-11-20',links:{web:{href:'javascript:alert(1)'}}}]})
  await assert.rejects(sportNews(cfg('nfl')))
}finally{globalThis.fetch=live}
console.log('Player data, snapshots, directories and offline checks passed')
