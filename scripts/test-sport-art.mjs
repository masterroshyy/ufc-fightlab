// Fork (BetLab): exercise the exact compiled badge route, including
// source-free badges, ambiguous names and photo metadata boundaries.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import app from './test-client.mjs'
const src=k=>JSON.parse(readFileSync('src/'+k+'.json','utf8'))
const script=await (await app.fetch(new Request('https://test/app.js'),{},{})).text()
const document={documentElement:{dataset:{}},getElementById:()=>({}),querySelector:()=>({})}
const {Sports,Headshots,extras}=Function('document','window','localStorage','location','innerWidth',
 script.slice(0,script.indexOf('let sessionTimer'))+';return {Sports,Headshots,extras}')(
 document,{innerWidth:900,addEventListener(){}},{getItem(){return null}},{hash:''},900)
const team=src('players-seed'),solo=src('solo-seed'),boards=src('team-seed')
let players=0,clubs=0,refs=0
for(const {id,kind} of src('leagues')){
 const list=(solo[id]||team[id]).players
 const index=new Map(list.map(x=>[String(x.id),x]))
 for(const x of list){
  const art=Sports.badge(id,x,true)
  assert.ok(art.includes('bl-kit bl-'+kind),id+' '+x.name)
  assert.ok(!art.includes('bl-shield'))
  assert.ok(!art.includes('/teamlogos/'))
  players++
 }
 for(const [code,[name,url,frame]] of Object.entries(extras.competitionPhotos[id]||{})){
  const p=index.get(code)
  assert.equal(p?.name,name)
  assert(Headshots.candidates(id,p).includes(url))
  assert(!Headshots.candidates(id,{...p,name:'Not this athlete'}).includes(url))
  assert(!Headshots.candidates(id,{...p,id:'000'}).includes(url))
  if(frame){
   assert.equal(frame.length,3)
   assert(frame.every(Number.isFinite))
   assert(frame[2]>0&&frame[2]<=3)
  }
  refs++
 }
 if(!boards[id])continue
 const teams=new Map(boards[id].teams.map(([id,name,abbr,logo])=>[id,{id,name,abbr,logo}]))
 for(const t of team[id].teams)teams.set(t.id,t)
 for(const t of teams.values()){
  const art=Sports.badge(id,t,false)
  assert(art.includes('bl-shield')&&!art.includes('data-athlete='))
  clubs++
 }
}
assert.equal(players,36628)
assert.equal(clubs,2770)
assert(refs>=247)
assert.match(Sports.competitor('atp','Alexander Zverev'),/data-athlete="atp\/2375"/)
assert.doesNotMatch(Sports.competitor('wta','Alexander Zverev'),/data-athlete=/)
assert.match(Sports.badge('nfl',{number:'0',name:'Zero Test'},true),/>0<\/b>/)
assert.doesNotMatch(Sports.badge('nba',{name:'<img src=x>',abbr:'<b>'},false),/<b>/)
assert.equal(Sports.competitor('no-league','Unknown'),'')
// Use a league whose name-only lookup has not yet been indexed.
extras.soloNames.liv=[['1','Namesake'],['2','Namesake']]
assert.doesNotMatch(Sports.competitor('liv','Namesake'),/data-athlete=/)
console.log({players,clubs,refs})
