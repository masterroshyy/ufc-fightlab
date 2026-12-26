// Explicit opt-in network smoke test. No player account or journal access.
import {teamBoard,teamGame} from '../src/team-feeds.mjs'
import {soloBoard} from '../src/solo-feed.mjs'
import {fetchMarkets} from '../src/markets.mjs'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const leagues=JSON.parse(fs.readFileSync('src/leagues.json'))
const ids=process.argv.slice(2)
if(!ids.length)throw Error('Specify all or one or more leagues')
const list=leagues.filter(c=>ids.includes('all')||ids.includes(c.id))
let errors=0,verified=0
if(ids.includes('all')||ids.includes('ufc')){
 try{const d=await fetchMarkets();assert.ok(d.cards.length);console.log('ufc',d.cards.length,'cards',d.cards.flatMap(x=>x.fights).length,'fights',d.cards.flatMap(x=>x.fights).filter(f=>f.odds).length,'pairs',d.failed,'failures');verified++}catch(err){console.log('ufc',err.message);errors++}
}
async function run(){
 while(list.length){
  const c=list.shift()
  const solo=['boxing','tennis','golf','racing'].includes(c.kind)
  try{
   const d=await (solo?soloBoard(c):teamBoard(c)),r=d.games||[]
   assert.ok(Date.parse(d.checked)&&Array.isArray(r))
   for(const g of r){
    assert.ok(g.id&&g.a?.id&&g.b?.id&&g.a.id!==g.b.id&&Date.parse(g.start))
    if(g.odds)assert.ok(g.state==='pre'&&g.odds.book==='DraftKings')
   }
   const active=[...r,...(d.events||[])].filter(g=>g.state==='in')
   const live=active[0]
   console.log(c.id,d.checked,r.length,'games',d.events?.length||0,'events',active.length,'live',d.partial?'partial':'',d.history?.length||0,'finals',r.filter(g=>g.odds).length,'DK')
   if(!solo&&live){
    const x=await teamGame(c,live.id)
    assert.equal(x.game.id,live.id)
    assert.equal(x.game.a.id,live.a.id);assert.equal(x.game.b.id,live.b.id)
    console.log(c.id,'matched event',live.id,live.verification?.state,'score',x.game.a.score===live.a.score&&x.game.b.score===live.b.score?'agrees':'changed',x.shots?.length,'shots',x.drives?.length,'drives',x.trend?.length,'observations')
   }
   verified++
  }catch(err){console.error(c.id,err.message);errors++}
 }
}
await Promise.all([run(),run(),run()])
console.log('Verified',verified,'errors',errors)
process.exitCode=errors?1:0
