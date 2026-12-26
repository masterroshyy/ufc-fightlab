import assert from 'node:assert/strict'
import fs from 'node:fs'
import worker from './test-client.mjs'
globalThis.fetch=async()=>{throw Error('offline')}
const request=async(url,options={})=>worker.fetch(new Request(new URL(url,'https://test'),options),{},{})
const html=await (await request('/')).text(), js=await (await request('/app.js')).text()
const doc={documentElement:{dataset:{account:'triage',owner:html.match(/data-owner="([a-f0-9]+)"/)[1]}},querySelector:()=>null,getElementById(id){return this[id]??={innerHTML:'',value:'',classList:{add(){},remove(){}},querySelector(){},setAttribute(){},close(){}}}}
const payload=['seed','history','matrix','roster','moves','rounds','news'].map(k=>JSON.parse(fs.readFileSync('src/'+k+'.json')))
const test=`
return (async()=>{
 ;[board,historyDB,matrix,directory,movement,roundDB,newsDB]=payload;sdIndex=extras.sdIndex;mapData()
 const rush=resolve('GSP')
 assert.equal(rush?.id,'6506c1d34da9c013')
 assert.equal(String(extras.archivePhotos[rush.id][0]),'2335659')
 assert.equal(rush.espn,undefined)
 rosterCfg.search='GSP'
 drawRoster()
 assert.match(el('roster').innerHTML,/From the archive/)
 assert.match(el('roster').innerHTML,/2335659.webp/)
 assert.match(el('roster').innerHTML,/Georges St-Pierre/)
 rosterCfg.search=''
 assert.ok(filterRoster('gsp').includes(rush))
 assert.ok(photo(rush).includes('/portraits/2335659.webp'))
 assert.ok(photo(rush).includes('/illustrations/ufc-6506c1d34da9c013.webp'))
 const safe=v=>assert.doesNotMatch(v,/NaN|undefined|Infinity|\\[object Object\\]/)
 console.log('pool',(await api('arena/slate?league=ufc')).rows.length)
 await Club.load()
 let html=el('ar-club').innerHTML
 assert.match(html,/Blind predictions/)
 assert.match(html,/Yair Rodriguez/)
 assert.doesNotMatch(html,/market favorite|DraftKings|model chance/)
 for(let k of ['week','season','all'])Club.set('scope',k)
 Club.set('rival','chris');assert.match(el('ar-club').innerHTML,/Share private challenge/)
 const types=['style','pace','gap','match','errors','slate','stat']
 for(const [i,q] of Analyst.examples.entries()){
  const p=Analyst.parse(q);assert.equal(p.intent,types[i],q)
  const out=await Analyst.answer(p);safe(out)
  if(i===2)assert.match(out,/7 of 51/)
  if(i===3)assert.match(out,/Sean Strickland vs Islam Makhachev/)
  if(i===4)assert.match(out,/No graded/)
  if(i===6)assert.match(out,/Control share/)
  console.log(q,out.slice(0,80))
 }
 const f=Analyst.parse('Only in 2025',Analyst.parse(Analyst.examples[0]))
 assert.equal(f.div,'lightweight');assert.equal(f.year,'2025');assert.equal(f.threshold,.8)
 assert.equal(Analyst.parse('After round two, which fighters slow down the most?').intent,'pace')
 assert.equal(Analyst.parse('What is the capital of France?').intent,'')
 const keys=Arena.leagues()
 assert.equal(keys.length,34)
 assert.equal(Arena.tab(),'home')
 const body=Arena.testHome();safe(body);assert.match(body,/Garcia/)
 const content=Arena.testWidgets();safe(content);assert.equal((content.match(/data-widget=/g)||[]).length,8)
 const team=JSON.parse(fs.readFileSync('src/team-seed.json')).nba
 const list=Arena.testNormalize('nba',team)
 assert.ok(list.length);assert.ok(list.every(g=>g.id.startsWith('nba:')))
 const w={cards:[{date:'2027-02-01',id:'c',fights:[{id:'1',state:'post',winner:0,names:['A','B']}]}]}
 assert.equal(Arena.testNormalize('ufc',w)[0].score,'A')
 const now=new Date().toISOString()
 const g={id:'nba:test',a:'Red',b:'Blue',state:'in',score:'45–52',status:'Game 2',stamp:now,league:'nba'}
 Arena.testScores([g])
 assert.match(Arena.testCard(g),/45–52/)
 assert.match(Arena.testWidgets(),/45–52/)
 Arena.testScores([{...g,stale:true}])
 assert.doesNotMatch(Arena.testWidgets(),/45–52/)
 Arena.testScores([g])
 function elem(){return {children:[],append(a){this.children.push(a)},replaceChildren(){this.children=[]}}}
 let closed=false
 const pip={head:elem(),body:elem(),createElement:elem}
 const mockWin={documentPictureInPicture:{requestWindow:async() => ({document:pip,addEventListener(){},close(){closed=true}})}}
 env.documentPictureInPicture=mockWin.documentPictureInPicture
 await Arena.picture()
 assert.equal(pip.body.children[1].children[1].textContent,'45–52')
 Arena.unfloat();assert(closed)
 const prev=document.getElementById;document.getElementById=()=>null
 Ringside.protect(true)
 assert.doesNotMatch(Arena.testCard(g),/45–52|Game 2/)
 assert.match(Arena.testCard(g),/Results hidden/)
 Ringside.protect(false)
 document.getElementById=prev
 // v40 regression checks use the public bundle, including its compiled clock.
 const soloFeeds=JSON.parse(fs.readFileSync('src/solo-seed.json'))
 let fieldCount=0,tournamentCount=0
 for(const id of ['pga','lpga','eur','liv','f1','nascar','indycar','atp','wta']){
  const data=soloFeeds[id],rows=Arena.testNormalize(id,data)
  assert.equal(rows.length,data.events.length)
  assert.equal(new Set(rows.map(g=>g.id)).size,rows.length)
  assert.ok(rows.filter(x=>x.state==='pre').every(x=>!x.score))
  if(['atp','wta'].includes(id)){
   assert.ok(rows.every(g=>g.tournament))
   tournamentCount+=rows.length
  }else fieldCount+=rows.length
 }
 assert.equal(fieldCount,142)
 assert.equal(tournamentCount,76)
 const tied=Arena.testNormalize('pga',{games:[],events:[{id:'tie',name:'Final',state:'post',start:now,
  field:[{rank:3,name:'Other'},{rank:1,name:'One'},{rank:1,name:'Two'}]}]})
 assert.equal(tied[0].score,'One / Two')
 const time='2027-02-01T20:00Z',late='2027-02-01T22:00Z'
 const card={id:'c',date:time,fights:[{id:1,state:'pre',names:['A','B'],boutStart:late}]}
 assert.equal(Arena.testNormalize('ufc',{cards:[card]})[0].start,late)
 card.fights.push({...card.fights[0],id:2})
 assert.equal(Arena.testNormalize('ufc',{cards:[card]})[0].start,time)
 assert.match(Arena.timeLabel({league:'ufc',start:time}),/Card start/)
 assert.doesNotMatch(Arena.timeLabel({dateOnly:true,start:time}),/:00/)
 const f0=all()[0],fav=sides(f0)[0].id
 Arena.testFavorite(fav)
 const live=Arena.testNormalize('ufc',{cards:[{id:f0.event,date:time,fights:[{id:f0.id,names:[f0.a,f0.b],state:'in'}]}]})
 assert.equal(live[0].favorite,true)
 const reference=Date.parse('2026-12-25T15:00:00Z')
 const shown={...g,start:'2026-12-26T01:00:00Z',favorite:true},other={...shown,league:'nfl',id:'nfl:test',a:'Wrong',favorite:false}
 Arena.testScores([other,shown])
 const picks=Analyst.parse('Who are my favorite teams playing tonight?')
 assert.equal(picks.intent,'slate')
 assert.equal(picks.stars,true)
 assert.equal(Analyst.selectSlate(picks,[other,shown,{...shown,dateOnly:true}],reference).length,1)
 assert.equal(Analyst.selectSlate(picks,[shown],reference+86400000).length,0)
 const askNBA=Analyst.parse('Show live NBA games')
 const reply=await Analyst.answer(askNBA)
 assert.match(reply,/45–52/)
 assert.doesNotMatch(reply,/Wrong|NFL/)
 assert.equal(Analyst.parse('Show live WNBA games').leagues.join(''),'wnba')
 assert.match(await Analyst.answer(Analyst.parse('Top welterweights by control time')),/Compare statistics/)
 const show=Club.testRecap()
 assert.match(show,/You called 1 of 1 correctly/)
 assert.doesNotMatch(show,/across 2 results/)
 assert.match(Arena.testWidgets(),/Today · Eastern time/)
 const prevGet=document.getElementById
 document.getElementById=()=>null
 Ringside.protect(true)
 assert.equal(Viewing.allowed('models'),false);assert.equal(Viewing.allowed('live'),true)
 assert.doesNotMatch(await Analyst.answer(askNBA),/45–52|Game 2/)
 assert.doesNotMatch(Arena.testWidgets(),/45–52|Game 2|Round model/)
 assert.doesNotMatch(Arena.testHome(),/Round model/)
 assert.match(await Analyst.answer(Analyst.parse(Analyst.examples[2])),/Results hidden/)
 Ringside.protect(false)
 document.getElementById=prevGet
 Viewing.testLock(true)
 assert.equal(Viewing.allowed('club'),true)
 for(const page of ['live','analyst','home','models','alerts','evidence','risk','ringside'])assert.equal(Viewing.allowed(page),false)
 assert.equal(Observatory.view(),'')
 await Club.load()
 assert.doesNotMatch(el('ar-club').innerHTML,/Forecast history|DraftKings|Standings|Classic picks/)
 Viewing.testLock(false)
 console.log('Fields',fieldCount,'tournaments',tournamentCount,'league filters, personal recap, clocks, comparisons and viewing gates verified.')
 console.log('Score masking, saved snapshots and floating score window lifecycle passed.')
 console.log('Verified command center, athlete queries, pre-bout statistics, historical prices and blind prediction form.')
})()`
const code=js.slice(0,js.indexOf('let sessionTimer')).replace('return {open,render,route,leave,tab,more,leagues,items:','return {testHome:home,testNormalize:normalize,testFavorite:id=>{config.fighters=[id]},testScores:xs=>{items=xs},testCard:card,testWidgets:boardWidgets,open,render,route,leave,tab,more,leagues,items:').replace("}catch{if(job===seq)box.innerHTML=note('The league","}catch(e){throw e;if(job===seq)box.innerHTML=note('The league")
 .replace('return {blind,safe,on,allowed,','return {testLock:x=>{locked=x},blind,safe,on,allowed,')
 .replace('return {view,load,set,slide,scores,',`return {testRecap:()=>{
  const prev={rows,filter};filter='nba'
  rows=['nba','nfl'].map((l,i)=>({league:l,grade:i?'b':'a',start:new Date(monday(Date.now())-d).toISOString(),votes:{[accountId]:{percent:80}}}))
  const out=board()
  rows=prev.rows;filter=prev.filter
  return out
 },view,load,set,slide,scores,`)
const env={}
await Function('document','payload','fetch','assert','fs','window','env',code+test)(doc,payload,request,assert,fs,env,env)
