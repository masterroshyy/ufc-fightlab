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
 console.log('Score masking, saved snapshots and floating score window lifecycle passed.')
 console.log('Verified command center, athlete queries, pre-bout statistics, historical prices and blind prediction form.')
})()`
const code=js.slice(0,js.indexOf('let sessionTimer')).replace('return {open,render,route,leave,tab,more,leagues,items:','return {testHome:home,testNormalize:normalize,testScores:xs=>{items=xs},testCard:card,testWidgets:boardWidgets,open,render,route,leave,tab,more,leagues,items:').replace("}catch{if(job===seq)box.innerHTML=note('The league","}catch(e){throw e;if(job===seq)box.innerHTML=note('The league")
const env={}
await Function('document','payload','fetch','assert','fs','window','env',code+test)(doc,payload,request,assert,fs,env,env)
