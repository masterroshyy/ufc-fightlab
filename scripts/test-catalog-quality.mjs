// Offline only. Exercise each league through the same snapshot loader and
// statistical models as the dashboard. No accounts, live feeds or wagers.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {teamSeed,teamCompact} from '../src/team-feeds.mjs'
import {sportDirectory,sportTeam,sportPlayer} from '../src/players-feed.mjs'

const readFile=path=>fs.readFileSync(new URL('../'+path,import.meta.url),'utf8')
const load=key=>JSON.parse(readFile('src/'+key+'.json'))
const M=Function(readFile('src/sport-model.js')+';return LeagueModel')()
const IRL=Function('LeagueModel',readFile('src/irl-sports.js')+';return IRLSports')(M)
const leagues=load('leagues')
const files={}
for(const name of ['team','players','solo'])for(const [id,rows] of Object.entries(load(name+'-seed')))files[name+'-seed/'+id]=rows
// The worker normally obtains this context from the compiled bundle.
let now=0,cache=null
class SnapshotDate extends Date {static now(){return now}}
const fixtures={Date:SnapshotDate,files,sportLeagues:leagues,teamSeed,
 base:async key=>structuredClone(files[key]),read:async()=>cache,
 json:(data,status=200)=>{assert.equal(status,200,JSON.stringify(data?.error));return data}}
const service=Function(...Object.keys(fixtures),readFile('worker/sports.js')+';return LeagueService')(...Object.values(fixtures))
const route=(id,path)=>service.route(new URL('https://offline/api/sports/'+id+'/'+path+'?cached=1'),null,{method:'GET'})
const clean=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\W/g,'')
const validId=x=>typeof x==='string'&&/^[a-zA-Z0-9_.:-]{1,70}$/.test(x)
const validDate=x=>Number.isFinite(Date.parse(x))
const unit=p=>Number.isFinite(p)&&p>=0&&p<=1
const sum=values=>values.reduce((s,v)=>s+v,0)
const close=(left,right,tag)=>assert(Math.abs(left-right)<1e-7,tag+' '+left+' vs '+right)
function index(rows,tag){
 const byId=new Map()
 for(const x of rows){
  assert(validId(x.id)&&x.name?.trim(),tag+' missing ID or name')
  assert(!byId.has(x.id),tag+' duplicate '+x.id)
  byId.set(x.id,x)
 }
 return byId
}
const stats=x=>Object.fromEntries((x.stats||[]).map(v=>[v.label,v.value]))
function checkStats(x,tag){
 for(const s of x.stats||[])assert(s.label&&String(s.value??'').trim()&&!/^(?:NaN|undefined|null)$/i.test(s.value),tag+' '+x.name+' '+s.label)
 if(x.rank!=null)assert(Number.isFinite(x.rank)&&x.rank>0,tag+' rank')
}
function verifyPrice(game,tag){
 const q=game.odds
 if(!q)return
 assert.equal(game.state,'pre',tag)
 assert.equal(q.book,'DraftKings',tag)
 assert(Date.parse(q.asof)<=now&&Date.parse(q.asof)<Date.parse(game.start),tag+' price timestamp')
 for(const k of ['a','b','draw','spreadA','spreadB','over','under','openA','openB','openDraw','openSpreadA','openSpreadB','openOver','openUnder']){
  if(q[k]!=null)assert(Number.isInteger(q[k])&&Math.abs(q[k])>=100,tag+' price '+k)
 }
 if(q.spreadA!=null||q.spreadB!=null)assert(Number.isFinite(q.spread),tag+' spread')
 if(q.over!=null||q.under!=null)assert(q.total>0,tag+' total')
}
function verifyProbs(ps,tag){
 assert(ps.every(unit),tag+' probabilities')
 close(sum(ps),1,tag+' total probability')
}
function checkField(c,events,people){
 const completed=events.filter(e=>e.state==='post')
 assert(completed.length,c.id+' no completed fields')
 for(const e of completed){
  assert(Date.parse(e.start)<now&&e.field.length>1,e.name+' data')
  const ranks=index(e.field,e.name)
  assert(e.field.some(x=>+x.rank===1),e.name+' no winner')
  for(const row of ranks.values()){
   assert.equal(clean(row.name),clean(people.get(row.id)?.name),e.name+' field ID '+row.id)
   if(row.rank!=null)assert(+row.rank>=1&&+row.rank<=ranks.size,e.name+' finish')
  }
 }
 const pool=M.fieldForm(events,[...people.values()]).filter(x=>x.finishes.length)
 assert(pool.length>=2&&pool.every(x=>unit(x.formScore)),c.id+' field form')
 const result=M.fieldRace(pool,100)
 verifyProbs(result.map(x=>x.win),c.id)
 close(sum(result.map(x=>x.top)),Math.min(5,pool.length),c.id+' top 5')
 verifyProbs(M.headToHead(pool.slice(0,2),{window:12,runs:1000,seed:1,adjust:0}).probs,c.id)
 return completed.length
}
// UCL knockout legs may list the tie winner instead of the match winner.
// Require replay and forward grading to agree on the single regulation leg.
{
 const c=leagues.find(x=>x.id==='ucl')
 const g=teamSeed(files['team-seed/ucl']).history.find(x=>x.id==='401862892')
 assert.deepEqual([g.a.score,g.b.score,g.a.winner],[1,2,true])
 const ticket={id:g.id,sides:[g.a.id,g.b.id],rows:['a','b','draw'].map((s,side)=>({market:'Moneyline',key:'ml-'+s,side}))}
 const statuses=x=>IRL.grade(c,ticket,IRL.results(c,{games:[x]})[0]).map(r=>r.status)
 assert.equal(M.final(g,c),0)
 assert.deepEqual(statuses(g),['miss','hit','miss'])
 const tied={...g,b:{...g.b,score:g.a.score}}
 assert.equal(M.final(tied,c),.5)
 assert.deepEqual(statuses(tied),['miss','miss','hit'])
 for(const changed of [{...g,status:'FT after penalties'},{...g,status:'AET'},{...g,a:{...g.a,score:null}}]){
  assert.equal(M.final(changed,c),null)
  assert.deepEqual(statuses(changed),['pending','pending','pending'])
 }
 // Keep rejecting a conflicting winner flag where aggregate ties do not apply.
 assert.equal(M.final(g,{kind:'basketball'}),null)
 const [aet]=teamSeed(teamCompact({history:[{...g,status:'AET'}]})).history
 assert.equal(aet.status,'AET')
 assert.equal(M.final(aet,c),null)
 assert.deepEqual(statuses(aet),['pending','pending','pending'])
}
const scoreLimit={football:150,basketball:220,baseball:60,hockey:25,soccer:25,lacrosse:50,cricket:400,rugby:150,tennis:3,boxing:1}
function checkResults(c,b,players,teams){
 const seen=index(b.history,c.id+' history')
 const expected=new Map()
 for(const g of [...b.history,...b.games]){
  const tag=c.id+' '+g.id
  assert(validDate(g.start),tag+' start')
  assert(['pre','in','post'].includes(g.state),tag+' phase')
  assert.notEqual(g.a.id,g.b.id,tag)
  for(const side of [g.a,g.b]){
   assert(validId(side.id)&&side.name,tag+' side')
   const row=(M.individual(c.kind)?players:teams).get(side.id)
   if(row)assert.equal(clean(side.name),clean(row.name),tag+' competitor ID '+side.id)
   if(g.state==='post')assert(Number.isInteger(side.score)&&side.score>=0&&side.score<=scoreLimit[c.kind],tag+' score')
   if(g.state==='pre')assert(side.score==null,tag+' pregame score')
  }
  verifyPrice(g,tag)
  if(seen.has(g.id)){
   const prior=seen.get(g.id)
   assert.equal(g.state,'post',tag+' result still open')
   for(const side of ['a','b']){
    assert.equal(g[side].id,prior[side].id,tag+' participant')
    assert.equal(g[side].score,prior[side].score,tag+' result')
   }
  }
  if(g.state!=='post')continue
  assert(Date.parse(g.start)<now&&!/walkover|cancel|postpon|retir|suspend/i.test(g.status),tag+' invalid final')
  assert(!(g.a.winner&&g.b.winner),tag+' two winners')
  // Rain-adjusted cricket uses the official result. For multi-leg soccer,
  // the winner flag may refer to the aggregate rather than this match.
  const expectedFinal=c.kind==='cricket'?(g.a.winner?1:g.b.winner?0:null):
   g.a.score===g.b.score?(['soccer','football','rugby'].includes(c.kind)?.5:null):+(g.a.score>g.b.score)
  assert.equal(M.final(g,c),expectedFinal,tag+' outcome')
  if(expectedFinal!=null)expected.set(g.id,expectedFinal)
 }
 const model=M.build(c,[...b.history,...b.games],now,true)
 assert.equal(model.history.length,expected.size,c.id+' history size')
 const ratings=[...model.ratings.values()]
 assert.equal(sum(ratings.map(x=>x.n)),2*expected.size,c.id+' appearances')
 assert.equal(sum(ratings.map(x=>x.w+x.d/2)),expected.size,c.id+' wins and draws')
 close(sum(ratings.map(x=>x.rating)),1500*ratings.length,c.id+' rating conservation')
 for(const t of ratings){
  assert(t.n>=t.w+t.d&&t.form.length===Math.min(24,t.n),c.id+' form')
  const sample=M.sample(model,t.team)
  assert([sample.attack,sample.defense,sample.rating,sample.league].every(Number.isFinite),c.id+' model inputs')
  assert(unit(sample.recent)&&unit(sample.season),c.id+' sample')
 }
 for(const row of model.tests){
  verifyProbs(row.p,c.id)
  assert(unit(row.brier),c.id+' Brier')
  assert.equal([1,0,.5][row.result],expected.get(row.g.id),c.id+' replay result')
 }
 let forecasts=0
 for(const game of b.games.filter(g=>g.state==='pre'&&Date.parse(g.start)>now)){
  const m=M.forecast(model,game,{runs:250})
  if(!m)continue
  verifyProbs(m.probs,c.id+' '+game.id)
  assert(m.scores.every(x=>Number.isFinite(x)&&x>=0),c.id+' simulated scores')
  assert.equal(sum(Object.values(m.dist)),250,c.id+' score sample')
  forecasts++
 }
 return {results:model.history.length,replays:model.tests.length,forecasts}
}
assert.equal(leagues.length,33)
assert.equal(new Set(leagues.map(c=>c.id)).size,leagues.length)
const rows=[]
for(const c of leagues){
 const id=c.id,individual=M.individual(c.kind),field=['racing','golf'].includes(c.kind)
 const seed=files[(individual?'solo':'team')+'-seed/'+id]
 assert(seed&&validDate(seed.checked),id+' missing board')
 now=Date.parse(seed.checked)
 const b=await route(id,'board'),d=await route(id,'directory')
 assert.equal(b.origin,'saved',id)
 assert(validDate(d.checked)&&b.source.startsWith('https://'),id+' attribution')
 assert(b.games.length||b.events?.length,id+' schedule')
 index(b.games,id+' games')
 index(b.events||[],id+' events')
 const teams=index(d.teams,id+' teams')
 const people=index(individual?b.players:d.players,id+' athletes')
 assert(people.size>0&&(individual||teams.size>0),id+' directory')
 for(const row of people.values()){
  checkStats(row,id)
  if(!individual){
   const t=teams.get(row.teamId)
   assert(t,id+' '+row.name+' missing team')
   if(row.team)assert([t.name,t.abbr].map(clean).includes(clean(row.team)),id+' '+row.name+' team mismatch')
  }
  for(const log of row.logs||[])assert(validDate(log.date)&&Date.parse(log.date)<=now+86400000,id+' athlete log')
 }
 for(const team of teams.values()){
  checkStats(team,id)
  const x=stats(team),gp=+x.GP,record=/^(\d+)-(\d+)(?:-(\d+))?(?:, [0-9]+ PTS)?$/.exec(team.record)
  if(gp>0&&record)assert.equal(gp,+record[1]+ +record[2]+ +(record[3]||0),id+' '+team.name+' GP')
  if(x['Win %']!=null)assert(unit(parseFloat(x['Win %'])/100),id+' win percentage')
  if(x['PF/G']!=null&&x['PA/G']!=null&&x.Diff!=null&&gp>0)
   assert(Math.abs((x['PF/G']-x['PA/G'])*gp-x.Diff)<=Math.max(1,gp*.11),id+' '+team.name+' score differential')
 }
 const paired=checkResults(c,b,people,teams)
 const events=field?checkField(c,b.events,people):0
 assert(events||paired.results,id+' model coverage')
 rows.push({id,teams:teams.size,standings:d.teams.filter(t=>t.stats?.length).length,athletes:people.size,
  details:[...people.values()].filter(p=>p.stats?.length||p.logs?.length).length,
  ...paired,events,dk:b.games.filter(g=>g.odds).length})
}
// Simulate a previously stored directory and a team profile with conflicting
// source fields. The read path should omit those fields without mutating cache.
const team={id:'12',name:'Fixture',record:'8-2-1',stats:[{label:'GP',value:'10'},{label:'PF/G',value:'0.0'},{label:'PA/G',value:'0.0'},{label:'Diff',value:'+11'}]}
cache={stored:now,data:{teams:[team]}}
const saved=(await route('collegebase','directory')).teams[0]
assert.deepEqual(stats(saved),{GP:'11',Diff:'+11'})
assert.equal(stats(team).GP,'10')
cache={stored:now,data:{team}}
assert.deepEqual((await route('collegebase','team/12')).team,saved)
cache={stored:now,data:{teams:[{...team,record:'10-0',stats:[team.stats[0],{label:'Win %',value:'90%'}]}]}}
assert(!Object.hasOwn(stats((await route('cbb','directory')).teams[0]),'Win %'))
const live=globalThis.fetch
try{
 const c=leagues.find(x=>x.id==='nfl')
 globalThis.fetch=async()=>Response.json({standings:{entries:[{team:{id:'1',displayName:'Home'},stats:[
  {name:'overall',displayValue:'5-0'},{name:'winPercent',displayValue:' '},{name:'pointsFor',displayValue:''},{name:'pointsAgainst',value:0}
 ]}]}})
 assert.deepEqual(stats((await sportDirectory(c)).teams[0]),{GP:'5','PA/G':'0.00'})
 globalThis.fetch=async url=>Response.json(url.endsWith('/statistics')?{team:{id:'2'},results:{stats:{categories:[{stats:[{displayName:'Other',displayValue:'100'}]}]}}}:{team:{id:'1',displayName:'Home'}})
 assert.deepEqual((await sportTeam(c,'1',{teams:[{id:'1',stats:[]}]})).team.stats,[])
 globalThis.fetch=async url=>Response.json(url.endsWith('/overview')?{athlete:{id:'2'},statistics:{labels:['TD'],splits:[{displayName:'Regular season',stats:['54']}]}}:{athlete:{id:'1',displayName:'Player'}})
 assert.deepEqual((await sportPlayer(c,'1')).stats,[])
}finally{globalThis.fetch=live}
const totals=Object.fromEntries(Object.keys(rows[0]).slice(1).map(k=>[k,sum(rows.map(x=>x[k]))]))
console.table(rows)
console.log('Offline catalog checks passed for',rows.length,'leagues.',totals)
console.log('Snapshot DK coverage only:',rows.filter(x=>x.dk).map(x=>x.id).join(', '))
