import assert from 'node:assert/strict'
import {createHmac} from 'node:crypto'
import worker from '../dist/server/index.js'
import {config,mockBucket} from './test-client.mjs'
const env={...config(),BUCKET:mockBucket()}
const get=(path,cookie='',extra={})=>worker.fetch(new Request('https://local'+path,{headers:{cookie,...extra}}),env,{})
const post=(path,value={},headers={})=>worker.fetch(new Request('https://local'+path,{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(value)}),env,{})
assert.equal((await worker.fetch(new Request('https://local/'),{},{})).status,503)
const page=await (await get('/')).text()
assert.match(page,/Unlock dashboard/)
assert(!page.includes('app.js')&&!page.includes(env.FIGHTLAB_PIN))
for(const path of ['/api/rounds','/api/journal','/api/markets','/api/arbitrage','/app.js','/main.css','/api/news','/api/session','/api/history','/api/roster','/api/books','/api/status','/api/dk-props','/portraits/3155420.webp']){
 assert.equal((await get(path)).status,401,path)
}
assert.equal((await post('/api/refresh/markets')).status,401)
const input={pin:env.FIGHTLAB_PIN}
assert.equal((await post('/api/access',input,{'sec-fetch-site':'cross-site'})).status,403)
assert.equal((await post('/api/access',{pin:'abc'})).status,400)
const wrong={pin:'000000'}
assert.equal((await post('/api/access',wrong)).status,401)
const access=await post('/api/access',input)
assert.equal(access.status,200)
const h=access.headers.get('set-cookie'),cookie=h.split(';')[0]
assert(h.includes('Secure')&&h.includes('HttpOnly')&&h.includes('SameSite=Lax')&&h.includes('Max-Age=43200'))
assert.match(await (await get('/',cookie)).text(),/app.js/)
assert.equal((await get('/api/status',cookie)).status,200)
assert.equal((await get('/api/journal',cookie)).status,403)
assert.equal((await get('/api/status',cookie+'x')).status,401)
const orig=Date.now,t=Math.floor(Date.now()/1000)
const sign=(path,stamp=t)=>stamp+'.'+createHmac('sha256',env.FIGHTLAB_JOBS).update(stamp+'\nGET\n'+path).digest('hex')
for(const [p,time,status] of [['/api/status',t,200],['/api/status',t-130,401],['/api/journal',t,401],['/app.js',t,401],['/api/session',t,401]])assert.equal((await get(p,'',{'X-FightLab-Job':sign(p,time)})).status,status)
assert.equal((await get('/api/markets','',{'X-FightLab-Job':sign('/api/status')})).status,401)
assert.equal((await post('/api/lock',{},{cookie})).status,200)
assert.equal((await get('/api/status',cookie)).status,401)
const second=(await post('/api/access',input)).headers.get('set-cookie').split(';')[0]
for(let n=0;n<3;n++)assert.equal((await post('/api/access',wrong)).status,401)
assert.equal((await post('/api/access',input)).status,429)
Date.now=()=>orig()+43201*1000
assert.equal((await get('/api/session',second)).status,401)
assert.equal((await post('/api/access',input)).status,200)
Date.now=orig
console.log('Access checks passed including expiry, lock, throttling, missing config and restricted scheduled access.')
