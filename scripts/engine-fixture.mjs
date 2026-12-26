// Isolated app bundle with manually resolved network responses and a counter for page replacements.
import assert from 'node:assert/strict'
import worker from './test-client.mjs'
const local=path=>worker.fetch(new Request('https://test/'+path),{},{})
const js=await (await local('app.js')).text()
const response=await local('feed.json')
assert.match(response.headers.get('Content-Type'),/^application\/json/)
const feed=await response.json()
// A daily feed may have no current picks. Use deterministic examples for interaction tests.
feed.picks=Array.from({length:8},(_,i)=>({
 pick_id:100+i,selection:'Team '+i,opponent:'Rival '+i,book:'DraftKings',
 sport:'NFL',sport_key:'americanfootball_nfl',market:'Moneyline',stake:20,
 odds_american:150,odds_decimal:2.5,model_prob:.55,market_prob:.4,edge:.15,
 why:'Reason '+i,confidence:47,starts_at:'2031-12-31T23:00:00Z'
}))
feed.passes=[{event_id:'pass-1',selection:'Other team',opponent:'Opponent',sport:'NFL',
 odds_american:-142,model_prob:.59,market_prob:.587,edge:.003,target_american:-109,
 reason:'Price is below the model threshold'}]
const parts=new Map()
export let paints=0
function element(id){
 if(parts.has(id))return parts.get(id)
 const attrs=new Map(),classes=new Set()
 const node={id,tagName:'DIV',dataset:{},style:{},open:false,
  set innerHTML(v){this.html=v;if(this.id==='main'){paints++;document.activeElement=document.body}},
  get innerHTML(){return this.html||''},classList:{add:k=>classes.add(k),remove:k=>classes.delete(k),contains:k=>classes.has(k)},
  setAttribute:(k,v)=>attrs.set(k,v),getAttribute:k=>attrs.get(k),removeAttribute:k=>attrs.delete(k),
  querySelector(){return null},querySelectorAll(){return []},addEventListener(){},focus(){document.activeElement=this},
  close(){this.open=false},showModal(){this.open=true}}
 parts.set(id,node);return node
}
const document={getElementById:element,body:element('body'),querySelector:element,querySelectorAll:()=>[]}
const location={hash:'#engine'}
const window={innerWidth:390,location,history:{replaceState(_,__,hash){location.hash=hash}},scrollTo(){}}
const localStorage={getItem(){return null},setItem(){}}
const fetches=[],wait=[]
async function fetch(path){
 fetches.push(path)
 if(path==='/feed.json')return Response.json(feed)
 return new Promise(resolve=>wait.push({path,reply:data=>resolve(Response.json(data))}))
}
const env={document,window,location,localStorage,fetch,innerWidth:390,setTimeout:()=>0,setInterval:()=>0}
export {element,document,fetches,wait,feed}
export function harness(overrides={}){
 const globals={...env,...overrides}
 const bundle=js.slice(0,js.indexOf('let sessionTimer'))
 return Function(...Object.keys(globals),bundle+
  ';return {Engine,open(){active="engine";render()},leave(){active="sport"}}')(...Object.values(globals))
}
