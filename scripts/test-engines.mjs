// Run from project root. Source-only checks exercise the exact numerical 
// code compiled into the browser and the worker. Network checks are opt-in.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {teamSeed} from '../src/team-feeds.mjs'
import {sportPlayer} from '../src/players-feed.mjs'
const read=(k,ext='js')=>fs.readFileSync('src/'+k+'.'+ext,'utf8')
const raw=k=>JSON.parse(read(k,'json'))
const {M,E}=Function(['engines','sport-model','irl-learn','irl-sports'].map(x=>read(x)).join(';\n')+';return {M:LeagueModel,E:SportEngines}')()
const leagues=raw('leagues'),teams=raw('team-seed'),solo=raw('solo-seed')
let n=0,margins=null
for(const c of leagues){
 const data=teams[c.id]?teamSeed(teams[c.id]):solo[c.id]
 assert(data)
 if(['racing','golf'].includes(c.kind)){
  const group=M.fieldForm(data.events,data.players).filter(p=>p.finishes.length).slice(0,24)
  assert(group.length>=5,c.id)
  const opts={c,manual:{cut:20}},runs=600
  const actual=M.fieldRace(group,runs,opts)
  assert.deepEqual(actual,M.fieldRace(group,runs,opts))
  const sum=k=>actual.reduce((s,x)=>s+x[k],0)
  for(const [column,limit] of [['win',1],['podium',3],['top',5],['ten',10],['twenty',20]])assert(Math.abs(sum(column)-Math.min(group.length,limit))<1e-8)
  if(c.kind==='golf'&&group.length>20)assert(Math.abs(sum('cut')-20)<1e-8)
  for(const x of actual)assert(x.win<=x.podium&&x.podium<=x.top&&x.top<=x.ten&&x.ten<=x.twenty)
  const pair=group.slice(0,2)
  const chance=d=>M.headToHead(pair,{c,runs:2000,manual:{[group[0].id]:d}}).probs[0]
  assert(chance({form:5,pace:10})>chance({form:-5,pace:-10}))
  const past={c,g:{start:'2030-01-01'}}
  const fake={date:'2031-01-01',n:200,r:1,relative:[12]}
  const changed=group.map(p=>({...p,finishes:[fake,...p.finishes]}))
  assert.deepEqual(M.fieldRace(group,runs,past).map(p=>p.win),M.fieldRace(changed,runs,past).map(p=>p.win))
  n++
  continue
 }
 if(process.env.PARTIAL&&!['football','baseball','hockey','basketball','soccer'].includes(c.kind))continue
 const s=M.build(c,data.history)
 const game=data.games.find(g=>g.state==='pre'&&M.forecast(s,g,{runs:2}))||data.history.find(g=>M.forecast(s,g,{runs:2}))
 assert.ok(game,c.id+' available games')
 const g={...game,state:'pre',start:'2032-06-04T00:00:00Z'}
 const model=M.forecast(s,g,{runs:2000})
 assert(model.engine?.readings?.length>0,c.id+' specialized engine')
 assert(Math.abs(model.probs.reduce((a,b)=>a+b,0)-1)<1e-9)
 assert.equal(Object.values(model.dist).reduce((a,b)=>a+b),model.runs)
 assert.deepEqual(model.probs,M.forecast(s,g,{runs:2000}).probs)
 for(const [name,v,unit] of model.engine.readings){
  assert(Number.isFinite(v)&&(!unit||unit!=='probability'||(v>=0&&v<=1)),c.id+' '+name+' '+v)
 }
 for(const score of Object.keys(model.dist))assert.match(score,/^\d+–\d+$/)
 for(const [key,,u,lo,hi,step,both] of E.specs(c)){
  const scenario={[key+(both?'':'0')]:hi}
  const test=M.forecast(s,g,{runs:80,scenario})
  assert(test.engine.scenario,c.id+' '+key)
  assert(test.probs.every(Number.isFinite))
  assert(!M.forecast(s,g,{runs:10,scenario:{[key+'0']:hi+1}}).engine.scenario)
 }
 const before=M.forecast(s,g,{runs:600,legacy:true})
 s.learning={rollback:true}
 assert.equal(M.forecast(s,g,{runs:600}).rollback,true)
 assert.deepEqual(M.forecast(s,g,{runs:600}).probs,before.probs)
 assert.ok(M.forecast(s,g,{runs:600,challenger:true}).engine)
 delete s.learning
 if(c.id==='nfl'){
  const replay=M.build(c,data.history,Date.now(),'compare')
  const mean=f=>M.avg(replay.tests.map(f))
  margins={n:replay.tests.length,actual:mean(x=>+[3,7].includes(x.actualMargin)),new:mean(x=>x.margins[0]+x.margins[1]),old:mean(x=>x.oldMargins[0]+x.oldMargins[1])}
  assert(Math.abs(margins.new-margins.actual)<Math.abs(margins.old-margins.actual))
  const high=M.forecast(s,g,{scenario:{pass0:6}}),low=M.forecast(s,g,{scenario:{pass0:-6}})
  assert(high.probs[0]>low.probs[0])
 }
 if(c.id==='mlb'){
  const strong=M.forecast(s,g,{runs:5000,scenario:{era0:2}}),weak=M.forecast(s,g,{runs:5000,scenario:{era0:8}})
  assert(strong.probs[0]>weak.probs[0])
  const a=M.forecast(s,g,{audit:true,runs:400}).probs
  assert.deepEqual(a,M.forecast(s,{...g,a:{...g.a,starter:{name:'Pitcher',stats:[{label:'ERA',value:7}]}}},{audit:true,runs:400}).probs)
 }
 if(c.kind==='soccer'){
  const r=M.forecast(s,g,{scenario:{xg0:0,xg1:0}})
  assert.equal(r.probs[2],1)
 }
 if(c.kind==='basketball')assert(M.forecast(s,g,{loss:[11,0]}).probs[0]<M.forecast(s,g).probs[0])
 n++
}
const starts=Array.from({length:64},(_,i)=>({id:String(i),rating:i*3+1400}))
const bracket=E.bracket(starts,{0:1})
assert.equal(bracket.length,64)
assert.equal(bracket[0].p,0)
assert.equal(bracket[1].advance[0],1)
for(let i=0;i<6;i++)assert(Math.abs(bracket.reduce((s,x)=>s+x.advance[i],0)-32/2**i)<1e-8)
assert.equal(E.bracket(starts.slice(1)).length,0)
assert.equal(E.tennisFormat({id:'atp'},{name:'Australian Open'}).bestOf,5)
assert.equal(E.tennisFormat({id:'wta'},{name:'Australian Open'}).bestOf,3)
assert.equal(E.tennisFormat({id:'atp'},{name:'Wimbledon',round:'Qualifying'}).bestOf,3)
assert.equal(E.tennisFormat({id:'atp'},{name:'Wimbledon'}).surface,'grass')
const logs=Array.from({length:12},(_,i)=>({date:new Date(Date.UTC(2023,1,1+i)).toISOString(),stats:[{label:'PTS',value:i},{label:'3PT',value:'2-4'}]}))
const rows=E.player({kind:'basketball'},{logs},Date.UTC(2023,1,8))
assert.equal(rows.length,2);assert.equal(rows[0].n,7);assert.equal(rows[1].mean,2)
assert(rows[0].mean>3&&rows[0].mean<4)
assert(E.over(rows[0],3).push>0);assert(E.over(rows[0],3.5).push===0)
assert.equal(E.player({kind:'basketball'},{logs:logs.slice(0,4)}).length,0)
if(process.env.LIVE){
 const players=raw('players-seed')
 for(const id of ['nfl','nba','mlb','nhl','epl']){
  const c=leagues.find(x=>x.id===id),p=players[id].players.find(x=>x.stats?.length)
  const detail=await sportPlayer(c,p.id,p.teamId)
  const projections=E.player(c,detail)
  assert(!detail.stale&&projections.length)
  console.log(id,detail.name,projections.map(x=>x.label+' '+x.n).join(', '))
 }
}
console.log({engines:n,margins})
