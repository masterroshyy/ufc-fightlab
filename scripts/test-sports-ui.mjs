// Offline smoke test of the built worker and its shipped application bundle.
// Run after the site build with node scripts/test-sports-ui.mjs.
import assert from 'node:assert/strict'
import {setImmediate as flush} from 'node:timers/promises'
import worker from './test-client.mjs'

globalThis.fetch=async()=>{throw Error('External requests disabled in the UI suite')}
async function local(path){
 const res=await worker.fetch(new Request('https://test/'+path),{},{})
 assert.equal(res.status,200,path+' HTTP '+res.status)
 return res
}
const nodes=new Map(),storage=new Map()
function element(id){
 if(!nodes.has(id))nodes.set(id,{
  id,innerHTML:'',open:false,dataset:{},style:{},
  classList:{add(){},remove(){},toggle(){}},
  setAttribute(){},contains(){return false},focus(){},querySelector(){return null},
  querySelectorAll(){return []},addEventListener(){},scrollIntoView(){},
  showModal(){this.open=true},close(){this.open=false}
 })
 return nodes.get(id)
}
const location={hash:''}
const document={getElementById:element,querySelector:element,body:element('body'),activeElement:null}
const window={innerWidth:1140,scrollTo(){},history:{pushState(_,__,url){location.hash=url}}}
const localStorage={getItem:key=>storage.get(key)??null,setItem:(key,v)=>storage.set(key,v)}
const main=element('main'),modal=element('modal')
const cache=new Map()
// Use the same cached snapshots for the UI's initial and refresh requests.
// Optional live-only game and athlete endpoints exercise the offline fallback.
async function clientFetch(path,options={}){
 assert(!options.method || options.method==='GET')
 const route=path.split('?')[0]
 const hit=cache.get(route)
 return {ok:!!hit,status:hit?200:503,json:async()=>hit||{error:'Offline'}}
}
const script=await (await local('app.js')).text()
const boundary=script.indexOf('let sessionTimer')
assert(boundary>0 && script.indexOf('const Sports=')<boundary)
const globals={document,window,location,localStorage,fetch:clientFetch,innerWidth:window.innerWidth,setInterval:()=>0,setTimeout:()=>0}
const {Sports,sportLeagues}=new Function(...Object.keys(globals),script.slice(0,boundary)+'\nreturn {Sports,sportLeagues}')(...Object.values(globals))

const failures=[],tabs=['board','sim','players','teams','odds','bets','news','report']
let views=0,interactions=0,profiles=0
function check(html){
 assert(html.length>60,'Empty page')
 const bad=html.match(/(?:\bNaN\b|\bundefined\b|\[object Object\]|Invalid Date)/)
 if(bad)assert.fail(html.slice(Math.max(0,bad.index-45),bad.index+60))
 for(const [,fn] of html.matchAll(/on\w+="Sports\.(\w+)\(/g))assert.equal(typeof Sports[fn],'function','Unknown Sports.'+fn)
}
async function test(id,step,action){
 try{await action();interactions++}
 catch(error){
  const line=[id,step,error.message,error.stack?.split('\n')[1]].join(' ')
  failures.push(line)
  if(failures.length<=12)console.error(line)
 }
}
assert(sportLeagues.length>0)
for(const {id,kind} of sportLeagues){
 if(process.env.VERBOSE) console.log('Testing',id)
 cache.clear()
 const [board,directory,news]=await Promise.all(['board','directory','news'].map(async key=>{
  const path='api/sports/'+id+'/'+key
  const data=await (await local(path+'?cached=1')).json()
  cache.set('/'+path,data)
  return data
 }))
 const field=['golf','racing'].includes(kind)
 const players=directory.players?.length?directory.players:board.players||[]
 for(const tab of tabs){
  await test(id,tab,async()=>{
   main.innerHTML=''
   Sports.open(id,tab)
   await flush()
   assert.equal(location.hash.split('/').slice(0,3).join('/'),'#sport/'+id+'/'+tab)
   assert(Sports.current())
   check(element('sportBar').innerHTML)
   check(element('nav').innerHTML)
   check(main.innerHTML)
   assert(!main.innerHTML.includes('sp-loading'),'Unfinished '+tab)
   if(tab==='news'&&news.articles.length)assert(main.innerHTML.includes('sp-story'),'Missing stories')
   views++
  })
  if(tab==='board')await test(id,'board filters',async()=>{
   if(field){
    const event=board.events?.find(x=>x.field?.length)
    if(event)Sports.chooseEvent(String(event.id))
   }else{
    for(const mode of ['in','stars','dk','pre','post','all']){
     Sports.filter(mode);await flush();check(main.innerHTML)
     assert(!main.innerHTML.includes('No listed games')&&!main.innerHTML.includes('>No matches<'))
     assert(main.innerHTML.includes('sp-feed-line')&&main.innerHTML.includes('Sports.filter(\''+mode+'\')'))
     interactions++
    }
    const game=board.games?.find(x=>x.a&&x.b)
    if(game){
     Sports.pick(String(game.id))
     for(const mode of ['form','prices','overview']){Sports.focusView(mode);check(main.innerHTML)}
    }
   }
   await flush()
   check(main.innerHTML)
  })
  if(tab==='sim'&&!field)await test(id,'factor scenarios',async()=>{
   if(!main.innerHTML.includes('wx-toggle'))return
   Sports.wxToggle()
   await flush()
   check(main.innerHTML)
   if(main.innerHTML.includes('Test a what-if')){
    Sports.wxChange('edit')
    Sports.wxChange('shift','0.50')
    check(main.innerHTML)
    assert(main.innerHTML.includes('Reset to model'))
    if(kind==='football'&&main.innerHTML.includes('id="wx-roof"')){
     Sports.wxChange('roof','open')
     Sports.wxChange('wind','25')
     assert(main.innerHTML.includes('Sustained wind -6.0%'))
     Sports.wxChange('roof','closed')
     assert(main.innerHTML.includes('Closed roof · weather excluded'))
     assert(!main.innerHTML.includes('Sustained wind -6.0%'))
    }
    Sports.wxChange('reset')
    assert(!main.innerHTML.includes('Reset to model'))
   }
   Sports.wxToggle()
  })
  if(tab==='sim')await test(id,'swap',()=>{
   Sports.updateSim('swap')
   check(main.innerHTML)
  })
  if(tab==='players'&&players.length)await test(id,'athlete profiles',async()=>{
   const [a,b]=players
   Sports.filterPlayers(a.name)
   check(element('sp-names').innerHTML)
   Sports.filterPlayers('')
   await Sports.player(String(a.id),a.teamId)
   assert(modal.open)
   check(modal.innerHTML)
   modal.close()
   profiles++
   if(b){
    Sports.comparePlayer(String(a.id))
    Sports.comparePlayer(String(b.id))
    await flush()
    assert(modal.open&&modal.innerHTML.includes('Athlete comparison'))
    check(modal.innerHTML)
    Sports.clearPair()
   }
  })
  if(tab==='teams'&&directory.teams?.length)await test(id,'team profile',async()=>{
   await Sports.team(String(directory.teams[0].id))
   assert(modal.open)
   check(modal.innerHTML)
   modal.close()
  })
  if(tab==='odds')await test(id,'market modes',async()=>{
   for(const mode of ['edge','watch','lines']){Sports.setMarket(mode);check(main.innerHTML)}
   if(id==='nba'){Sports.setMarket('props');await flush();check(main.innerHTML)}
  })
  if(tab==='bets')await test(id,'bet modes',()=>{
   for(const mode of ['plays','optimizer','hedge','log','slip']){Sports.setBets(mode);check(main.innerHTML);if(mode==='plays')assert(main.innerHTML.includes('id="fl-plays"'))}
   Sports.manual()
   check(modal.innerHTML)
   modal.close()
  })
  if(tab==='news')await test(id,'recap',()=>{
   Sports.changeNews('week')
   check(main.innerHTML)
   Sports.changeNews('latest')
  })
 }
 await test(id,'navigation',()=>{
  for(const action of ['allSports','more','sources']){
   Sports[action]()
   assert(modal.open)
   check(modal.innerHTML)
   modal.close()
  }
  assert(Sports.route('sport/'+id+'/board'))
  check(main.innerHTML)
 })
}
Sports.leave()
console.log({leagues:sportLeagues.length,views,profiles,checks:interactions,failures:failures.length})
assert.equal(failures.length,0)
assert.equal(views,sportLeagues.length*tabs.length)
