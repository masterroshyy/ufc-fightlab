import assert from 'node:assert/strict'
import fs from 'node:fs'
import {teamSeed,teamGame,teamBoard} from '../src/team-feeds.mjs'
import {soloBoard} from '../src/solo-feed.mjs'
const read=f=>fs.readFileSync('src/'+f,'utf8')
const {IRLSports:S,IRLLearn:L,LeagueModel:M}=new Function(['irl-learn','sport-model','weather-model','irl-sports'].map(f=>read(f+'.js')).join(';\n')+';return {IRLSports,IRLLearn,LeagueModel}')()
const leagues=JSON.parse(read('leagues.json'))
const league=k=>leagues.find(x=>x.id===k)
const now=Date.now()
const t=i=>new Date(now+i*86400000).toISOString()
const side=(id,name,abbr,score=null)=>({id,name,abbr,record:'6-2',score})
const game={id:'1',name:'Visitors at Hosts',start:t(2),state:'pre',a:side('21','Hosts','NY'),b:side('31','Visitors','SA'),odds:{book:'DraftKings',a:110,b:-115,spread:-5,spreadA:-110,spreadB:-110,total:205,over:-110,under:-110}}
const final=(x,y,g=game)=>({...g,state:'post',status:'Final',a:{...g.a,score:x},b:{...g.b,score:y}})
const props=(stat='points',line=22.5,match='SAS @ NYK')=>({rows:[{
 book:'DraftKings',event:'bettingpros-game-id',name:'First Last',match,team:match.split(' @ ')[1],start:game.start,label:stat,
 entries:[{line,side:'over',price:-135,asof:t(-1)},{line,side:'under',price:108,asof:t(-1)}]
}]})
const result=(c,...games)=>S.results(c,{games})[0]
const detail=(g,items,teamId='21')=>({game:g,players:[{name:'Fírst Last',teamId,stats:Object.entries(items).map(([label,value])=>({label,value}))}]})
const board={games:[game],runs:3000,history:[]}
const c=league('nba')
const [nba]=S.forecasts(c,board,props())
assert.ok(nba)
assert.equal(new Set(nba.rows.map(r=>r.key)).size,nba.rows.length)
assert.equal(nba.rows.filter(x=>x.market==='Player prop').length,2)
assert.equal(nba.rows.filter(x=>x.benchmark).length,2)
assert.equal(nba.rows.filter(r=>r.market==='Moneyline'&&!r.secondary).length,1)
assert.equal(nba.rows.filter(r=>r.market==='Spread'&&!r.secondary).length,1)
assert.equal(nba.rows.filter(r=>r.market==='Total'&&!r.secondary).length,1)
assert.deepEqual(nba.rows.filter(r=>r.market==='Score projection').map(r=>r.key),['score-a','score-b','margin','combined','median'])
for(const market of ['Moneyline','Spread','Total','Player prop']){
 const p=nba.rows.filter(r=>r.market===market).reduce((sum,r)=>sum+r.p,0)
 assert.ok(Math.abs(p-1)<1e-8)
}
assert.equal(S.forecasts(c,{games:[{...game,start:t(-1)},{...game,state:'in'},final(120,110)]}).length,0)
assert.equal(S.forecasts(c,board,props('points',22.5,'NYK @ SAS'))[0].rows.some(r=>r.benchmark),false)
assert.equal(S.forecasts(c,{...board,games:[game,{...game,id:'2'}]},props()).some(ev=>ev.rows.some(r=>r.benchmark)),false)
assert.equal(S.forecasts(c,{...board,games:[{...game,a:{...game.a,record:''},b:{...game.b,record:''}}]}).length,0)
assert.equal(S.results(c,{games:[game,{...game,state:'in'}]}).length,0)
const g=final(105,100)
const post=result(c,g)
const rows=S.grade(c,nba,post,detail(g,{PTS:23}))
const find=k=>rows.find(r=>r.key===k)
assert.equal(find('ml-a').status,'hit')
assert.equal(find('ml-b').status,'miss')
for(const k of ['spreadA','spreadB','over','under'])assert.equal(find(k).status,'push')
for(const [k,x] of [['combined',205],['margin',5],['score-a',105],['score-b',100]]){
 const r=find(k)
 assert.equal(r.status,'measured')
 assert.equal(r.observed,x)
 assert.ok(Math.abs(r.estimate+r.error-x)<1e-8)
}
assert.equal(rows.find(r=>r.benchmark&&!r.secondary).status,'hit')
assert.equal(rows.filter(L.counted).length,1)
assert.deepEqual(S.grade(c,nba,result(c,{...g,a:g.b,b:g.a}),detail(g,{PTS:23})),rows)
assert.ok(S.grade(c,nba,result(c,{...g,a:{...g.a,id:'alien'}})).every(x=>x.status==='pending'))
assert.ok(S.grade(c,nba,result(c,{...g,state:'cancelled',status:'Canceled'})).every(x=>x.status==='void'))
assert.ok(S.grade(c,nba,post).filter(x=>x.benchmark).every(x=>x.status==='pending'))
assert.ok(S.grade(c,nba,post,detail(g,{PTS:23},'31')).filter(x=>x.benchmark).every(x=>x.status==='pending'))
assert.ok(S.grade(c,nba,post,{game:g,inactive:[{name:'First Last',teamId:'21'}]}).filter(x=>x.benchmark).every(x=>x.status==='void'))
const learning={markets:Object.fromEntries(['Moneyline','Total','Spread'].map(name=>[name,{n:100,events:100,hits:80,rawExpected:55}]))}
const [adjusted]=S.forecasts(c,board,props(),{},learning)
const original=M.forecast(M.build(c,[]),game,{runs:board.runs})
assert.equal(nba.rows[0].p,original.probs[0])
assert.equal(adjusted.rows[0].p,S.calibrate(original,learning).probs[0])
assert.equal(adjusted.rows[0].raw,nba.rows[0].p)
for(const market of ['Moneyline','Total','Spread']){
 const p=adjusted.rows.filter(r=>r.market===market)
 assert.ok(p.every(r=>r.raw!==r.p))
 assert.ok(Math.abs(p[0].p+p[1].p-1)<1e-8)
}
assert.deepEqual(nba.rows.filter(r=>r.benchmark),adjusted.rows.filter(r=>r.benchmark))
for(const [code,market,items,actual] of [
 ['nba','three pointers made',{'3PT':'3-6'},3],
 ['cbb','points rebounds assists',{PTS:25,REB:10,AST:8},43],
 ['wnba','rebounds',{DREB:5,OREB:6,REB:11},11],
 ['nba','points rebounds assists',{PTS:25,REB:10},null],
 ['nfl','passing yards',{'passing YDS':295,'rushing YDS':22},295],
 ['nfl','passing touchdowns',{'passing TD':3},3],
 ['nfl','receptions',{'receiving REC':0},0],
 ['cfb','rushing yards',{'rushing YDS':-3},-3],
 ['nfl','receiving yards',{'rushing YDS':38},null],
 ['mlb','total bases',{'batting H':4,'batting HR':1,'batting 2B':1,'batting 3B':0},8],
 ['mlb','strikeouts',{'batting SO':2,'pitching K':6},6],
 ['mlb','hits',{'pitching H':5},null],
 ['nhl','points',{'forwards G':1,'forwards A':2},3],
 ['nhl','shots on goal',{'defense S':4},4]
]){
 const l=league(code)
 const [ev]=S.forecasts(l,board,props(market,2,'SA @ NY'))
 const r=S.grade(l,ev,result(l,g),detail(g,items)).find(x=>x.benchmark&&!x.secondary)
 assert.equal(r.observed??null,actual,market)
 assert.equal(r.status,actual===null?'pending':actual===2?'push':actual>2?'hit':'miss')
}
const soccer=league('epl')
const [epl]=S.forecasts(soccer,board)
const draw=S.grade(soccer,epl,result(soccer,final(1,1)))
assert.equal(draw.find(r=>r.key==='ml-draw').status,'hit')
assert.ok(draw.some(r=>r.market==='Exact score'))
assert.ok(S.grade(soccer,epl,result(soccer,{...g,status:'AET'})).every(r=>r.status==='pending'))
const [wx]=S.forecasts(soccer,board,null,{1:{weather:{roof:'open',rows:[{wind:28,mm:2}]}}})
assert.ok(wx.weatherScale<1)
assert.notEqual(wx.rows[0].p,epl.rows[0].p)
const cricket=league('ipl')
const [ipl]=S.forecasts(cricket,board)
const dls=final(133,153)
dls.a.winner=true;dls.b.winner=false
assert.equal(ipl.rows.length,2)
assert.equal(S.grade(cricket,ipl,result(cricket,dls))[0].status,'hit')
const boxing=league('boxing')
const [bout]=S.forecasts(boxing,board)
const outcome=result(boxing,{...g,id:'changed',a:g.b,b:g.a})
assert.equal(outcome.id,bout.id)
assert.equal(S.grade(boxing,bout,outcome)[0].status,'hit')
const golf=league('pga')
const field=Array.from({length:8},(_,i)=>({name:'Player '+i,id:String(i+1),rank:i+1}))
const ev={name:'Tournament',start:t(3),id:'field',state:'pre',field:field.map(x=>({...x,rank:null}))}
const events=[{...ev,id:'past',start:t(-10),field,state:'post'},ev]
const [forecast]=S.forecasts(golf,{events})
assert.equal(forecast.rows.length,16)
assert.equal(forecast.rows.filter(r=>!r.secondary).length,6)
const fieldResults=S.results(golf,{events:[{...ev,state:'post',field}]})[0]
const grades=S.grade(golf,forecast,fieldResults)
assert.equal(grades.filter(r=>r.status==='hit').length,6)
assert.equal(S.forecasts(golf,{events:[ev]}).length,0)
assert.ok(S.forecasts(league('f1'),{events})[0].rows.length>0)
// A date-only placeholder may be later than actual start. Stop recording
// before any part of that day, even if the feed still says pregame.
assert.equal(S.forecasts(c,{games:[{...game,dateOnly:true,start:new Date(now+60000).toISOString()}]}).length,0)
assert.equal(S.forecasts(c,{games:[{...game,dateOnly:true,start:t(5)}]}).length,1)
const scores=M.forecast(M.build(soccer,[]),game,{runs:4000})
S.calibrate(scores,{markets:{'Exact score':{n:100,events:100,hits:60,rawExpected:10}}})
assert.ok(Math.abs(Object.values(scores.scoreProbs).reduce((s,p)=>s+p,0)-1)<1e-8)
assert.ok(Math.max(...Object.values(scores.scoreProbs))>Math.max(...Object.values(scores.rawScoreProbs)))
for(const hits of [1,99]){
 const [f]=S.forecasts(golf,{events},null,{}, {markets:{'Top 5':{n:100,events:20,hits,rawExpected:50}}})
 const top=f.rows.filter(x=>x.market==='Top 5')
 assert.ok(Math.abs(top.reduce((sum,x)=>sum+x.p,0)-5)<1e-8)
 assert.ok(top.every(x=>x.p>=0&&x.p<=1&&Math.abs(x.p-x.raw)<=.05000001))
}
// Mocks use provider-shaped payloads to exercise cancellation and DNP
// extraction without sending a request to any outside service.
const originalFetch=globalThis.fetch
try {
 const fixture={id:'1',name:'First vs Last',date:t(-1),competitions:[{
  status:{type:{name:'STATUS_CANCELED',description:'Canceled',state:'post'}},
  competitors:[{id:'21',homeAway:'home',score:'105',team:{id:'21',displayName:'Hosts'}},
   {id:'31',homeAway:'away',score:'100',team:{id:'31',displayName:'Visitors'}}]
 }]}
 globalThis.fetch=async()=>Response.json({events:[fixture]})
 const noGame=await teamBoard(c)
 assert.equal(noGame.history.length,0)
 assert.equal(noGame.games.length,0)
 assert.equal(S.results(c,noGame)[0].void,true)
 fixture.competitions[0].status.type={name:'STATUS_FINAL',description:'Final',state:'post'}
 globalThis.fetch=async()=>Response.json({header:fixture,boxscore:{players:[{team:{id:'21'},statistics:[{
  labels:['PTS'],athletes:[{athlete:{id:'99',displayName:'First Last'},didNotPlay:true,stats:[]}]
 }]}]}})
 const box=await teamGame(c,'1')
 assert.ok(S.grade(c,nba,post,box).filter(x=>x.benchmark).every(x=>x.status==='void'))
 const tennis=league('atp')
 globalThis.fetch=async()=>Response.json({events:[{
  id:'30',date:t(-2),name:'Test tournament',status:{type:{state:'post'}},
  groupings:[{grouping:{slug:'mens-singles'},competitions:[{
   id:'1',date:t(-1),status:{type:{state:'post',name:'STATUS_WALKOVER',description:'Walkover'}},
   competitors:[{id:'21',athlete:{displayName:'First'}},{id:'31',athlete:{displayName:'Last'}}]
  }]}]
 }]})
 const bracket=await soloBoard(tennis)
 assert.equal(bracket.history.length,0)
 assert.equal(S.results(tennis,bracket)[0].void,true)
} finally {globalThis.fetch=originalFetch}
// Exercise the production formats and each configured league.
const seeds=JSON.parse(read('team-seed.json')),solo=JSON.parse(read('solo-seed.json'))
for(const l of leagues){
 const source=seeds[l.id]?teamSeed(seeds[l.id]):solo[l.id]
 const history=S.results(l,source)
 assert.ok(history.every(x=>x.id&&x.start&&x.title))
 if(['racing','golf'].includes(l.kind))continue
 const [test]=S.forecasts(l,board)
 assert.equal(test.rows.filter(x=>x.market==='Moneyline'&&!x.secondary).length,1,l.id)
 assert.ok(test.rows.every(x=>x.p===null||x.p>=0&&x.p<=1),l.id)
}
console.log('IRL sports checks passed for '+leagues.length+' competitions, score/line grading, athlete stats, weather, field models and calibration.')
