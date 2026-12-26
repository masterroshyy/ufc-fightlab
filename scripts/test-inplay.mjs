import fs from 'node:fs'
import assert from 'node:assert/strict'
import {teamGame,teamSeed} from '../src/team-feeds.mjs'
import {sportPlayer} from '../src/players-feed.mjs'
const src=f=>fs.readFileSync(new URL('../src/'+f,import.meta.url),'utf8')
const configs=JSON.parse(src('leagues.json'))
const seeds=JSON.parse(src('team-seed.json'))
const model=Function(src('sport-model.js')+';return LeagueModel')()
const create=Function('c','state','profileData',src('engines.js')+`
const e=s=>String(s).replaceAll('<','&lt;'),table=(headers,rows)=>JSON.stringify([headers,rows])
const N=(n,d=1)=>Number(n).toFixed(d),pct=n=>N(n*100)+'%'
const getId=o=>String(o.id),sides=g=>[g.a,g.b],el=()=>null
const freshStamp=t=>Date.now()-Date.parse(t)<180000
const sameGame=(g,r)=>getId(g)===getId(r.game)&&['a','b'].every(k=>getId(g[k])===getId(r.game[k]))
`+src('inplay.js')+';return liveEstimates')
const mode=process.argv[2]
for(const [league,file,id] of [['nba','nbasd','401909099'],['nfl','nfld','401873142']]){
 const c=configs.find(v=>v.id===league),basket=league==='nba'
 const state={model:model.build(c,teamSeed(seeds[league]).history)}
 const now=new Date().toISOString(),source=globalThis.fetch
 if(mode!=='--live'){
  const selected=mode==='--recorded'?JSON.parse(fs.readFileSync(process.argv[3]+'/'+file+'.json')):null
  const status={period:2,displayClock:'0.0',type:{state:'in',shortDetail:'Half'}}
  const teams=[{id:'13',abbreviation:'A',displayName:'Home'},{id:'20',abbreviation:'B',displayName:'Away'}]
  const competitors=teams.map((team,j)=>({id:team.id,team,homeAway:j?'away':'home',score:j?'21':'24'}))
  const plays=[{id:'11',type:{text:'Substitution'},period:{number:1},clock:{displayValue:'3:10'},text:'Substitution'},
    {id:'12',type:{text:'Injury Timeout'},period:{number:1},clock:{displayValue:'2:19'},text:'Injury timeout'},
    {id:'13',type:{text:basket?'Foul':'Penalty'},period:{number:1},clock:{displayValue:'2:01'},text:basket?'Foul':'Penalty'}]
  const fixture=selected||{header:{id,competitions:[{date:now,competitors,status}]},format:{regulation:{periods:4,clock:basket?720:900},overtime:{clock:300}},
   boxscore:{players:teams.map((team,i)=>({team,statistics:[{name:basket?'':'passing',labels:[basket?'PTS':'YDS'],athletes:[{athlete:{id:String(i+100),displayName:'Sample '+i},stats:['20']}]}]}))},
   winprobability:[{playId:'11',homeWinPercentage:.4},{playId:'12',homeWinPercentage:.45},{playId:'13',homeWinPercentage:.3}],
   ...(basket?{plays}:{drives:{previous:[{plays}],current:{plays}}})}
  globalThis.fetch=async()=>Response.json(fixture,{headers:{date:new Date().toUTCString()}})
 }
 let r
 try{r=await teamGame(c,id)}finally{globalThis.fetch=source}
 if(r.game.state!=='in'){console.log(league,'no longer live');continue}
 const obj=create(c,state,async x=>x),g=r.game
 if(!mode)for(const team of [g.a,g.b])state.model.ratings.set(team.id,{form:Array.from({length:8},()=>({date:'2025-08-08',for:basket?102:24,against:basket?106:27}))})
 const t=obj.parseClock(g,r),x=obj.pace(g,t)
 assert(t&&x)
 assert(x.means[0]>=g.a.score&&x.means[1]>=g.b.score&&x.tied>=0&&x.tied<=1)
 assert.equal(obj.parseClock({...g,clock:'20:99'},r),null)
 const ot=obj.parseClock({...g,period:5,clock:'2:00'},r)
 assert(ot.ot&&ot.remaining===120)
 const tied={...g,clock:'0.0',period:4,a:{...g.a,score:21},b:{...g.b,score:21}}
 assert.equal(obj.pace(tied,obj.parseClock(tied,r)).tied,1)
 for(const mean of [0,4,20,75,125]){
  const p=obj.distribution(mean,basket)
  assert(Math.abs(p.reduce((s,v)=>s+v,0)-1)<.0001)
  assert(Math.abs(p.reduce((s,v,i)=>s+v*i,0)-mean)<.01)
 }
 const display=obj.view(g,r)
 assert(display.includes('Projected regulation score')&&display.includes('Biggest win probability swings')&&display.includes('Player projections'))
 assert(!/NaN|undefined|Infinity/.test(display))
 assert.equal(obj.view({...g,b:{...g.b,score:g.b.score+2}},r),'')
 assert.equal(obj.view(g,{...r,origin:'saved'}),'')
 assert.equal(obj.view(g,{...r,checked:'2000-01-01'}),'')
 assert.equal(obj.view({...g,verification:{state:'checking'}},r),'')
 const leaders=obj.leaders(g,r)
 assert(leaders.length>=2)
 const p=leaders[0].p
 if(!mode){
  assert.equal(r.inplay.events.length,3)
  assert.equal(r.inplay.swings[0].text,basket?'Foul':'Penalty')
  const logs=Array.from({length:6},(_,i)=>({date:'2025-01-01',id:i===0?id:String(i),stats:[{label:basket?'PTS':'Pass YDS',value:i===0?'700':'20'}]}))
  const v=obj.prior(g,p,{...p,logs})[0]
  assert.equal(v.n,5);assert(Math.abs(v.mean-20)<1e-8)
  assert.equal(obj.prior(g,p,{...p,teamId:'other',logs}).length,0)
 }
 if(mode==='--live'){
  const athlete=await sportPlayer(c,p.id,p.teamId,{})
  const rates=obj.prior(g,p,athlete)
  console.log(p.name,rates.map(x=>x.label).slice(0,4),rates[0]?.n)
  assert(rates.length>0&&rates.every(v=>Date.parse(v.at)<Date.parse(g.start)))
 }
 console.log(league,g.id,g.status,'teams',g.a.score,g.b.score,'leaders',leaders.length,'swings',r.inplay.swings.length,'events',r.inplay.events.length)
}
