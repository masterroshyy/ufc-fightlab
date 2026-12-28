import assert from 'node:assert/strict'
import worker from '../dist/server/index.js'
import {config,mockBucket} from './test-client.mjs'

// Exercise the built login with in-memory accounts. No browser or real PINs required.
const env={...config(),BUCKET:mockBucket()}
const request=(url,init)=>worker.fetch(new Request(url,init),env,{})
for(const method of ['GET','HEAD']){
 const r=await request('http://dashboard.example/?from=bookmark',{method})
 assert.equal(r.status,308)
 assert.equal(r.headers.get('location'),'https://dashboard.example/?from=bookmark')
}
const refused=await request('http://dashboard.example/api/access',{method:'POST',body:'{}'})
assert.equal(refused.status,403)
assert(!refused.headers.has('location')&&!refused.headers.has('set-cookie'))
assert.equal((await request('http://localhost:3000/')).status,200)
const root='https://dashboard.example/'
const script=(await (await request(root)).text()).match(/<script>([\s\S]*?)<\/script>/)[1]
const noop=()=>{}
async function run(mode){
 let cookie='',posts=0,checks=0,reloads=0,redirect
 const location=new URL(mode==='insecure'?'http://dashboard.example/':root)
 location.reload=()=>reloads++
 location.replace=url=>{redirect=url}
 const profile={dataset:{account:'triage'},querySelector:()=>({textContent:'SysAdmin'})}
 const nodes={}
 const el=id=>nodes[id]??={dataset:{},querySelectorAll:()=>[profile],focus:noop,
  setAttribute:noop,removeAttribute:noop}
 const document={getElementById:el,addEventListener:noop}
 async function fetch(path,options){
  assert.equal(options.credentials,'same-origin')
  assert.equal(options.cache,'no-store')
  assert.equal(options.redirect,'error')
  if(path==='/api/access'){
   posts++
   const r=await request(root+'api/access',options)
   cookie=r.headers.get('set-cookie')?.split(';')[0]
   return r
  }
  assert.equal(path,'/api/session')
  checks++
  if(mode==='server')return new Response('Busy',{status:503})
  if(mode==='other')return Response.json({account:'chris'})
  if(mode==='offline')throw Error('offline')
  if(mode==='html')return new Response('<html></html>')
  const omit=mode==='missing'||(mode==='delay'&&checks===1)
  const headers={cookie:omit?'':mode==='invalid'?cookie+'x':cookie}
  return request(root+'api/session',{headers})
 }
 const globals={document,location,fetch,history:{replaceState:noop},BroadcastChannel:undefined,setTimeout:f=>f()}
 Function(...Object.keys(globals),script)(...Object.values(globals))
 profile.onclick()
 el('code').value=mode==='wrong'?env.FIGHTLAB_CHRIS_PIN:env.FIGHTLAB_TRIAGE_PIN
 await el('login').onsubmit({preventDefault:noop})
 assert.equal(posts,mode==='insecure'?0:1,mode)
 assert.equal(reloads,Number(['success','delay'].includes(mode)),mode)
 if(mode==='insecure')assert.equal(redirect,root)
 if(!reloads&&mode!=='insecure')assert.equal(el('submit').disabled,false)
 return [checks,el('error').textContent||'']
}
for(const [mode,n,pattern] of [
 ['insecure',0,/^$/],['success',1,/^$/],['delay',2,/^$/],['wrong',0,/Incorrect passcode/],
 ['missing',2,/No sign-in cookie/],['invalid',2,/rejected the session/],
 ['server',2,/503/],['offline',2,/Unable to reach/],['html',1,/Unexpected session/],
 ['other',1,/profile changed/]
]){
 const [checks,message]=await run(mode)
 assert.equal(checks,n,mode)
 assert.match(message,pattern,mode)
}
console.log('Secure login, one submission, delayed cookies, server faults and profile mismatch passed.')
