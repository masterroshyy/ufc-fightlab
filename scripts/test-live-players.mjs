import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const livePlayers=Function(readFileSync('src/live-players.js','utf8')+'\nreturn livePlayers')()
const game={id:'123',state:'in',a:{id:'10',abbr:'ABC'},b:{id:'11',abbr:'XYZ'}}
const player=(name,teamId,stats)=>({name,teamId,stats:Object.entries(stats).map(([label,value])=>({label,value}))})
const lines=(kind,stats)=>livePlayers({kind},game,{game,players:[player('Test',10,stats)]}).map(x=>x.line)
assert.deepEqual(lines('football',{'passing YDS':'134','passing TD':1,'rushing YDS':12}),['134 pass yds · 1 pass TD · 12 rush yds'])
assert.deepEqual(lines('football',{'receiving TD':1,'receiving YDS':78,'receiving REC':4}),['78 rec yds · 1 rec TD · 4 REC'])
assert.deepEqual(lines('football',{'kicking FG':'2/3','kicking XP':'1/2'}),['2 FG'])
assert.deepEqual(lines('football',{'passing INT':'1','passing SACK':'3'}),[])
assert.deepEqual(lines('soccer',{G:'2',A:'1',GA:'4',SOG:'3'}),['2 goals · 1 assist · 3 SOG'])
assert.deepEqual(lines('hockey',{'forwards G':1,'forwards A':2,'forwards S':7}),['1 goal · 2 assists · 7 SOG'])
assert.deepEqual(lines('hockey',{'goalies SV%':'100','goalies SV':22}),['22 saves'])
assert.deepEqual(lines('baseball',{'batting H':3,'batting RBI':2,'batting HR':1,'batting SO':3}),['1 HR · 2 RBI · 3 H'])
assert.deepEqual(lines('baseball',{'pitching HR':1,'pitching H':2,'pitching IP':'4.2','pitching SO':3}),['4.2 IP · 3 K'])
assert.deepEqual(lines('cricket',{runs:'45',wickets:2,sixes:'2'}),['45 runs · 2 wickets · 2 sixes'])
assert.deepEqual(lines('rugby',{tries:2,conversions:1}),['2 tries · 1 conversion'])
assert.deepEqual(lines('basketball',{PTS:'12',points:13,REB:'0',PPG:'4',AST:'—'}),[])
const report={game,players:[
 player('One',10,{PTS:13,REB:4}), player('Two',10,{PTS:2}), player('Three',10,{'starters PTS':27,'starters REB':7,'starters AST':5}),
 player('Wrong',12,{PTS:50}), player('No data',11,{'Season Points':88,'Points per game':17}),
 {...player('Inactive',11,{PTS:55}),didNotPlay:true}
],leaders:[
 {name:'One',teamId:'10',label:'Points',value:15},
 {name:'Four',teamId:'11',label:'Points',value:21},
 {name:'Four',teamId:'11',label:'Assists',value:6}
]}
const original=structuredClone(report)
const get=d=>livePlayers({kind:'basketball'},game,d)
assert.deepEqual(get(report),[
 {name:'Three',team:'ABC',line:'27 PTS · 7 REB · 5 AST'},
 {name:'One',team:'ABC',line:'13 PTS · 4 REB'},
 {name:'Four',team:'XYZ',line:'21 PTS · 6 AST'}
])
assert.deepEqual(report,original)
for(const changed of [{state:'pre'},{id:'999'},{a:game.b},{state:'post'}])assert.deepEqual(get({...report,game:{...game,...changed}}),[])
assert.deepEqual(get(null),[])
console.log('Live player highlights passed sport, identity, rank and stat-scope checks.')
