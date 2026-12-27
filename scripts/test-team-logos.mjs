// Verify the compiled directory, retry behavior and gated team-logo route offline.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import app,{config,mockBucket} from './test-client.mjs'
import worker from '../dist/server/index.js'
const get=path=>app.fetch(new Request('https://test'+path),{}, {})
const script=await (await get('/app.js')).text()
const document={documentElement:{dataset:{}},getElementById:()=>({}),querySelector:()=>({})}
const window={innerWidth:900,addEventListener(){}}
const storage={getItem(){return null}}
const sports=Function('document','window','localStorage','location','innerWidth',
 script.slice(0,script.indexOf('let sessionTimer'))+';return Sports')(document,window,storage,{hash:''},900)
const directory=JSON.parse(readFileSync(new URL('../src/players-seed.json',import.meta.url)))
let count=0
for(const league of ['nfl','nba','mlb','nhl','wnba','cfl']){
 for(const team of directory[league].teams){
  const art=sports.teamMark(league,{name:team.name})
  assert.equal(art.abbr,team.abbr)
  if(league==='cfl')assert.match(art.logo,/^https:\/\/content\.cfl\.ca\/logos\/[a-z]+-(primary|dark)\.svg$/)
  else assert.equal(art.logo,team.logo)
  assert.ok(sports.logoTag(art.logo).includes(art.logo))
  count++
 }
}
const boards=JSON.parse(readFileSync(new URL('../src/team-seed.json',import.meta.url)))
for(const [league,id,tail] of [['cfb','599','3163.png'],['cbb','6371','2323.png'],
 ['wcbb','5793','190.png'],['wcbb','112702','341.png'],['wcbb','110394','2850.png'],
 ['wcbb','109546','3243.png'],['wcbb','14','logo_main-mobile_only.svg'],['rugby','25899','Menu-Logo.svg']]){
 const team=directory[league].teams.find(x=>x.id===id)||boards[league].teams.map(([id,name,abbr,logo])=>({id,name,abbr,logo})).find(x=>x.id===id)
 const mark=sports.teamMark(league,team)
 assert.equal(mark.abbr,team.abbr)
 assert(mark.logo.endsWith('/'+tail))
 assert(sports.logoTag(team.logo||mark.logo).includes(mark.logo))
 assert.equal(sports.teamMark(league,{...team,id:'999999'}),null)
 assert.equal(sports.teamMark(league,{...team,name:'Wrong school'}),null)
 count++
}
const schools=new Set()
let schoolRows=0
for(const league of ['cfb','collegebase','cbb','wcbb']){
 const teams=new Map(boards[league].teams.map(([id,name,abbr])=>[id,{id,name,abbr}]))
 for(const team of directory[league].teams)teams.set(team.id,team)
 for(const team of teams.values()){
  const mark=sports.teamMark(league,team)
  if(!mark?.logo.endsWith('/images/logos/site/site.png'))continue
  assert.equal(mark.abbr,team.abbr)
  assert.equal(sports.teamMark(league,{...team,name:'Other school'}),null)
  assert.equal(sports.teamMark(league,{...team,id:'99999999'}),null)
  assert(sports.logoTag(mark.logo).includes(mark.logo))
  schools.add(mark.logo)
  schoolRows++
  count++
 }
}
assert.equal(schools.size,157)
assert.equal(schoolRows,196)
// Names are common in paper slips. Boards also supply the league-scoped
// team ID. Exercise both paths against every bundled team, including games
// between opponents absent from the main league directory.
let total=0,resolved=0,covered=0
const codes=new Set()
for(const [league,board] of Object.entries(boards)){
 const teams=new Map(board.teams.map(([id,name,abbr,logo])=>[id,{id,name,abbr,logo}]))
 for(const team of directory[league].teams)teams.set(team.id,team)
 let found=0
 for(const team of teams.values()){
  total++
  const art=sports.teamMark(league,team)
  if(team.logo)assert.ok(art,league+' '+team.name)
  if(!art)continue
  found++
  assert.equal(art.id,String(team.id))
  assert.equal(art.name,team.name)
  assert.ok(sports.logoTag(art.logo).includes(art.logo))
  assert.equal(sports.teamMark(league,{name:team.name,id:'wrong'}),null)
  if(art.logo.includes('ncaa.com/sites/default/files/'))codes.add(art.logo)
  const named=sports.teamMark(league,{name:team.name})
  if(league==='collegebase'&&team.name==='Boise State Broncos')assert.equal(named,null)
  else assert.deepEqual(named,art)
 }
 if(found)covered++
 if(!['cfb','cbb','wcbb','collegebase','wnba'].includes(league))assert.equal(found,teams.size,league)
 resolved+=found
}
assert.equal(covered,23)
assert.equal(codes.size,28)
assert.ok(resolved>=2728)
assert.equal(sports.teamMark('cfb',{name:'Avila University Eagles',id:2048}).logo,'https://www.kcacsports.com/images/2024/1/12/New_AU_Logo200x200_33.png')
assert.equal(sports.teamMark('wcbb',{name:'Avila Eagles',id:2048}),null)
assert.equal(sports.teamMark('cfb',{name:'Culver-Stockton College Wildcats'}).logo,sports.teamMark('wcbb',{name:'Culver Stockton Wildcats'}).logo)
console.log(resolved+' of '+total+' team records have a reference across '+covered+' competitions.')
assert.equal(sports.teamMark('seriea',{name:'Inter Milan'}).name,'Internazionale')
assert.equal(sports.teamMark('epl',{name:'Inter Milan'}),null)
assert.equal(sports.teamMark('epl',{name:'Manchester Utd',id:'382'}),null)
assert.equal(sports.teamMark('epl',{name:'Manchester Utd',id:'360'}).name,'Manchester United')
assert.equal(sports.teamMark('cbb',{name:'Thomas College Terriers',id:2645}).logo,'https://thomasathletics.com/images/logos/site/site.png')
assert.equal(sports.teamMark('wcbb',{name:'Thomas Night Hawks',id:2645}).logo,'https://tunighthawks.com/images/logos/site/site.png')
assert.equal(sports.teamMark('wcbb',{name:'Thomas College Terriers',id:2645}),null)
assert.equal(sports.teamMark('cbb',{name:'Tigers'}),null)
assert.equal(sports.teamMark('collegebase',{name:'TBD'}),null)
assert.equal(sports.teamMark('nba',{name:'Los Angeles Clippers'}).abbr,'LAC')
assert.equal(sports.teamMark('nba',{name:'Portland Trail Blazers'}).label,'Trail Blazers')
assert.equal(sports.teamMark('mlb',{name:'Boston Red Sox'}).label,'Red Sox')
assert.equal(sports.teamMark('nhl',{name:'St Louis Blues'}).abbr,'STL')
assert.equal(sports.teamMark('nba',{name:'Los Angeles Kings'}),null)
assert.equal(sports.teamMark('nfl',{name:'Philadelphia Eagles',id:'999999'}),null)
assert.equal(sports.teamMark('nba',{name:'Not the Washington Wizards'}),null)

const url='https://a.espncdn.com/i/teamlogos/nba/500/gs.png'
const path='/team-logo/nba/gs.png'
const image={src:url,getAttribute(){return this.src},previousElementSibling:{hidden:true},remove(){this.removed=true}}
sports.failedLogo(image)
assert.equal(image.src,path)
assert.ok(sports.logoTag(url).includes(path))
sports.failedLogo(image)
assert.ok(image.removed&&!image.previousElementSibling.hidden)
assert.equal(sports.logoTag(url),'')
const calls=[]
globalThis.fetch=async (source,options)=>{
 calls.push(source)
 assert.equal(options.credentials,'omit')
 assert.equal(options.redirect,'error')
 assert.equal(options.headers,undefined)
 return new Response('fixture',{headers:{'Content-Type':'image/png'}})
}
const env={...config(),BUCKET:mockBucket()}
assert.equal((await worker.fetch(new Request('https://test'+path),env,{})).status,401)
for(const bad of ['/team-logo/unknown/lal.png','/team-logo/nba/example.org.png','/team-logo/nfl/abc.svg']){
 assert.equal((await get(bad)).status,404)
}
assert.equal(calls.length,0)
const result=await get(path)
assert.equal(result.status,200)
assert.equal(result.headers.get('content-type'),'image/png')
assert.deepEqual(calls,[url])
globalThis.fetch=async()=>new Response('<html>',{headers:{'Content-Type':'text/html'}})
assert.equal((await get(path)).status,404)
console.log(count+' team marks checked. League scoping, blocked images and authenticated retry passed.')
