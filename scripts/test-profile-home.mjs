// Run the shipped account picker and dashboard against isolated sessions and offline fixtures.
import assert from 'node:assert/strict'
import worker from '../dist/server/index.js'
import {config,mockBucket} from './test-client.mjs'

const env={...config(),BUCKET:mockBucket()}
const noop=()=>{}
const feeds={markets:{cards:[]},history:{fighters:[],fights:[]},matrix:[],roster:{fighters:[]},moves:[]}
async function test(account,pin,previous,home,link,linked){
 const location=new URL('https://test/'+previous)
 let cookie='',reloaded=false
 location.reload=()=>{reloaded=true}
 const history={replaceState(state,_,url){this.state=state;location.href=new URL(url,location).href}}
 const window={location,history,innerWidth:1024,scrollTo:noop,addEventListener:noop}
 const nodes=new Map()
 function el(id){
  if(!nodes.has(id))nodes.set(id,{id,dataset:{},style:{},classList:{add:noop,remove:noop},
   innerHTML:'',querySelector:()=>null,querySelectorAll:()=>[],contains:()=>false,
   addEventListener:noop,removeAttribute:noop,setAttribute:noop,focus:noop,close:noop})
  return nodes.get(id)
 }
 const document={getElementById:el,querySelector:()=>null,querySelectorAll:()=>[],hidden:true,
  addEventListener:noop,documentElement:el('html'),body:el('body')}
 async function request(path,opts={}){
  const r=await worker.fetch(new Request(new URL(path,location),{...opts,headers:{...opts.headers,cookie}}),env,{})
  if(r.headers.has('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0]
  return r
 }
 const globals={window,document,location,history,fetch:request,BroadcastChannel:undefined,
  localStorage:{getItem:()=>null},setTimeout:noop,setInterval:noop}
 const run=body=>Function(...Object.keys(globals),body)(...Object.values(globals))
 const page=await (await request('/')).text()
 const profile={dataset:{account},querySelector:()=>({textContent:account})}
 el('picker').querySelectorAll=()=>[profile]
 run(page.match(/<script>([\s\S]*?)<\/script>/)[1])
 profile.onclick()
 el('code').value=pin
 await el('login').onsubmit({preventDefault:noop})
 assert(reloaded,'Login must reload the dashboard')
 const html=await (await request('/')).text()
 document.documentElement.dataset.account=html.match(/data-account="([a-z]+)"/)[1]
 document.documentElement.dataset.owner=html.match(/data-owner="([0-9a-f]{64})"/)[1]
 assert.equal(document.documentElement.dataset.account,account)
 // The animation belongs to the successful login only, never a refresh or another profile.
 const marker=history.state
 assert.equal(marker.arrival,account)
 const arrival=html.match(/<script>([\s\S]*?)<\/script>/)[1]
 const layer=el('fl-arrival')
 layer.querySelector=el
 const duration=Number(html.match(/--arrival-duration:([\d.]+)s/)?.[1])*1000
 assert(duration>=2000&&duration<=2400,'Expected a gradual sign-in transition')
 const events={}
 let shown=false,cleanupDelay
 layer.classList.add=()=>{shown=true}
 layer.remove=()=>{shown=false}
 layer.addEventListener=(name,listener)=>{events[name]=listener}
 globals.setTimeout=(_,delay)=>{cleanupDelay=delay}
 globals.matchMedia=()=>({matches:true})
 run(arrival)
 assert.equal(shown,true)
 assert.equal(history.state,null)
 assert.equal(el('img').src,'/avatars/'+account+'.webp?v='+(account==='triage'?3:2))
 assert.equal(el('strong').textContent,account==='triage'?'SysAdmin':account[0].toUpperCase()+account.slice(1))
 if(account==='zach'){
  assert(html.includes('class="fl-diamond"')&&html.includes('fl-fastball'))
  assert.equal(html.match(/class="fl-base"/g)?.length,4)
 }
 assert(cleanupDelay>duration,'Fallback must allow time for the full fade')
 events.animationend({animationName:'fl-line'})
 assert.equal(shown,true)
 events.animationend({animationName:'fl-out'})
 assert.equal(shown,false)
 history.state=marker
 run(arrival)
 assert.equal(shown,true)
 events.click()
 assert.equal(shown,false)
 globals.setTimeout=noop
 run(arrival)
 assert.equal(shown,false)
 history.state=marker
 globals.matchMedia=()=>({matches:false})
 run(arrival)
 assert.equal(shown,false)
 assert.equal(history.state,null)
 const script=await (await request('/app.js')).text()
 const feed=await (await request('/feed.json')).json()
 globals.fetch=async path=>{
  if(path==='/api/session')return request(path)
  if(path==='/feed.json')return Response.json(feed)
  return Response.json(feeds[path.slice(5)]||{})
 }
 async function boot(league){
  for(const id of ['sportBar','nav','main'])el(id).innerHTML=''
  await run(script.replace(/\ninit\(\)\s*$/,'\nreturn init()'))
  const ufc=league==='card'
  assert.equal(document.documentElement.dataset.scheme,({triage:'oxblood',chris:'slate',zach:'gold'})[account])
  // Fork (BetLab): the shared landing loads the bundled paper feed asynchronously.
  if(league==='engine'){
   await new Promise(setImmediate)
   assert(el('sportBar').innerHTML.includes('data-pick="engine" aria-current="page"'))
   assert(el('nav').innerHTML.includes('nav-engine active'))
   assert(el('main').innerHTML.includes('<h1>Best Bets</h1>'))
   assert(el('main').innerHTML.includes('class="tp-tabs eng-bettabs"'))
   return
  }
  assert(el('sportBar').innerHTML.includes('data-pick="'+league+'" aria-current="true"'),account+' → '+league)
  assert(el('nav').innerHTML.includes(ufc?'nav-card active':'sp-nav-board active'))
  assert(el('main').innerHTML.includes(ufc?'No confirmed matchups':'<h1>Scoreboard</h1>'))
 }
 assert.equal(location.hash,'')
 await boot('engine')
 location.hash=home==='card'?'#card':'#sport/'+home+'/board'
 await boot(home)
 location.hash=link
 await boot(linked)
}
await test('chris',env.FIGHTLAB_CHRIS_PIN,'#sport/nba/odds','nfl','#card','card')
await test('triage',env.FIGHTLAB_TRIAGE_PIN,'#sport/nfl/board','card','#sport/nba/board','nba')
await test('zach',env.FIGHTLAB_ZACH_PIN,'#sport/nfl/board','mlb','#sport/nhl/board','nhl')
console.log('All profiles land on Best Bets and retain their home sport and explicit routes when signed in.')
