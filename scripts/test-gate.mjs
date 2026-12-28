import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHmac} from 'node:crypto'
import worker from '../dist/server/index.js'
import {config,mockBucket} from './test-client.mjs'
const brand=process.env.LAB_BRAND??'BetLab'
const env={...config(),BUCKET:mockBucket()}
const get=(path,cookie='',extra={})=>worker.fetch(new Request('https://local'+path,{headers:{cookie,...extra}}),env,{})
const post=(path,value={},headers={})=>worker.fetch(new Request('https://local'+path,{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(value)}),env,{})
const triage={account:'triage',pin:env.FIGHTLAB_TRIAGE_PIN}
const chris={account:'chris',pin:env.FIGHTLAB_CHRIS_PIN}
const zach={account:'zach',pin:env.FIGHTLAB_ZACH_PIN}
async function login(input){
 const access=await post('/api/access',input)
 assert.equal(access.status,200)
 const h=access.headers.get('set-cookie'),cookie=h.split(';')[0]
 assert(h.includes('Secure')&&h.includes('HttpOnly')&&h.includes('SameSite=Lax')&&h.includes('Max-Age=43200'))
 assert.equal(cookie.split('=')[1].split('.')[0],input.account)
 const session=await (await get('/api/session',cookie)).json()
 assert.equal(session.account,input.account)
 assert(session.seconds>0&&session.seconds<=43200)
 return cookie
}
assert.equal((await worker.fetch(new Request('https://local/'),{},{})).status,503)
for(const setting of [{FIGHTLAB_TRIAGE_PIN:''},{FIGHTLAB_CHRIS_PIN:''},{FIGHTLAB_CHRIS_PIN:triage.pin}]){
 const unavailable=await worker.fetch(new Request('https://local/'),{...env,...setting},{})
 assert.equal(unavailable.status,503)
}
const page=await (await get('/')).text()
assert.match(page,/Choose an account/)
const release=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8')).version
const versionTag='<meta name="application-version" content="'+release+'">'
assert(page.includes(versionTag))
assert(page.includes('<title>Choose an account · '+brand+'</title>'))
assert(page.includes('Unlock '+brand+'</button>'))
assert.match(page,/SysAdmin<\/span>.*Stable build/)
assert.match(page,/Chris<\/span>.*Beta build/)
assert.match(page,/Zach<\/span>.*Beta build/)
assert.match(page,/<button type="button" class="profile" data-account="zach">/)
for(const code of ['',triage.pin,chris.pin]){
 const config={...env,FIGHTLAB_ZACH_PIN:code}
 const r=await worker.fetch(new Request('https://local/api/access',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(zach)}),config,{})
 assert.equal(r.status,503)
 assert.equal(r.headers.get('set-cookie'),null)
 const picker=await worker.fetch(new Request('https://local/'),config,{})
 assert.equal(picker.status,200)
 assert.match(await picker.text(),/class="profile" data-account="zach" disabled/)
}
// Fork (BetLab): only the account picker uses the full animated SVG.
function checkPickerBrand(html){
 assert(html.includes('<link rel="icon" type="image/svg+xml" href="/access/fightlab.svg">'))
 const mark=html.match(/<svg class="fl-brand".*?<\/svg>/s)?.[0]
 assert(mark?.includes('aria-label="'+brand+'"'))
 assert(mark.includes('viewBox="0 0 '+(brand==='FightLab'?464:389)+' 100"'))
 assert.equal(mark.match(/rotate\(/g)?.length,6)
 assert.equal(mark.match(/class="fl-iris"/g)?.length,5)
 assert.equal(mark.match(/class="fl-sweep"/g)?.length,3)
 assert.match(mark,/class="fl-scroll"/)
 assert.match(mark,/class="fl-tip"/)
 assert.match(html,/prefers-reduced-motion:no-preference/)
 for(const effect of ['fl-orbit','fl-twist','fl-scroll','fl-tip']){
  assert(html.includes('@keyframes '+effect))
  assert.match(html,new RegExp('animation:'+effect+' [^}]*infinite'))
 }
 const trace=mark.match(/<polyline points="([^"]+)"/)[1].split(' ').map(p=>p.split(',').map(Number))
 assert.deepEqual(trace.slice(-6),trace.slice(0,6).map(([x,y])=>[x+56,y]))
}
checkPickerBrand(page)
const icon=await get('/access/fightlab.svg')
assert.equal(icon.headers.get('content-type'),'image/svg+xml')
const iconSvg=await icon.text()
assert.equal(iconSvg.match(/rotate\(/g).length,2)
assert.doesNotMatch(iconSvg,/@keyframes|animation:|<animate|class="fl-/)
assert.equal((await get('/access/other.svg')).status,401)
for(const font of ['display','text','mono']){
 const r=await get('/access/'+font+'.woff')
 assert.equal(r.headers.get('content-type'),'font/woff')
 assert.equal(Buffer.from(await r.arrayBuffer()).toString('ascii',0,4),'wOFF')
}
assert.equal((await get('/access/other.woff')).status,401)
assert(!page.includes('app.js'))
for(const {account,pin} of [triage,chris,zach]){
 assert(page.includes(account==='triage'?'SysAdmin':account[0].toUpperCase()+account.slice(1)))
 assert(!page.includes(JSON.stringify(pin))&&!page.includes("'"+pin+"'"))
 const avatar=await get('/avatars/'+account+'.webp')
 assert.equal(avatar.status,200)
 assert.match(avatar.headers.get('content-type'),/^image\/webp/)
 assert.equal(Buffer.from(await avatar.arrayBuffer()).toString('ascii',8,12),'WEBP')
}
for(const path of ['/feed.json','/api/slips','/api/metrics','/api/rounds','/api/journal','/api/markets','/api/arbitrage','/app.js','/main.css','/api/news','/api/session','/api/history','/api/roster','/api/books','/api/status','/api/dk-props','/portraits/3155420.webp']){
 assert.equal((await get(path)).status,401,path)
}
assert.equal((await post('/api/refresh/markets')).status,401)
assert.equal((await post('/api/access',triage,{'sec-fetch-site':'cross-site'})).status,403)
for(const body of [{pin:triage.pin},{...triage,account:'guest'},{...triage,pin:'abc'},{...triage,pin:Number(triage.pin)}]){
 assert.equal((await post('/api/access',body)).status,400)
}
for(const body of [{...triage,pin:chris.pin},{...chris,pin:triage.pin},{...zach,pin:chris.pin},{...zach,pin:triage.pin},{...triage,pin:zach.pin},{...chris,pin:zach.pin}]){
 const denied=await post('/api/access',body)
 assert.equal(denied.status,401)
 assert.equal(denied.headers.get('set-cookie'),null)
}
const cookie=await login(triage)
const dashboard=await (await get('/',cookie)).text()
assert(dashboard.includes(versionTag))
assert(dashboard.includes(brand+' v'+release+' ·'))
assert(dashboard.includes('<link rel="icon" type="image/svg+xml" href="/access/fightlab.svg">'))
assert(dashboard.includes(`<button class="logo" onclick="Sports.open(homeSport)" aria-label="${brand} home"><span class="fl-brand fl-compact" role="img" aria-label="${brand}">`))
const app=await (await get('/app.js',cookie)).text()
assert(app.includes('Best Bets • '+brand))
assert(app.includes('How to read '+brand))
assert.equal(await (await get('/feed.json',cookie)).text(),readFileSync(new URL('../src/feed.json',import.meta.url),'utf8'))
assert.match(dashboard,/#fl-arrival\.show ~ header \.fl-compact [^{]*\{animation-play-state:paused/)
assert.match(dashboard,/app\.js/)
assert.equal((await get('/api/status',cookie)).status,200)
assert.equal((await get('/api/journal',cookie)).status,403)
assert.equal((await get('/api/status',cookie+'x')).status,401)
assert.equal((await get('/api/session',cookie.replace('=triage.','=chris.'))).status,401)
// A still-valid signature in the previous account-free format cannot select a profile.
const [cookieName,token]=cookie.split('=')
const previousToken=token.split('.').slice(1,3).join('.')
const oldSig=createHmac('sha256',env.FIGHTLAB_SESSION).update('access.'+previousToken).digest('hex')
assert.equal((await get('/api/session',cookieName+'='+previousToken+'.'+oldSig)).status,401)

const orig=Date.now,t=Math.floor(Date.now()/1000)
const sign=(path,stamp=t)=>stamp+'.'+createHmac('sha256',env.FIGHTLAB_JOBS).update(stamp+'\nGET\n'+path).digest('hex')
for(const [p,time,status] of [['/api/status',t,200],['/api/status',t-130,401],['/api/journal',t,401],['/app.js',t,401],['/api/session',t,401]])assert.equal((await get(p,'',{'X-FightLab-Job':sign(p,time)})).status,status)
assert.equal((await get('/api/markets','',{'X-FightLab-Job':sign('/api/status')})).status,401)

// One platform user switches profiles. Only SysAdmin inherits the old journal.
const user={'oai-authenticated-user-id':'demo/user'}
const journalKey='journal/'+encodeURIComponent(user['oai-authenticated-user-id'])+'.json'
const existing={version:1,budget:387,tickets:[]}
await env.BUCKET.put(journalKey,JSON.stringify(existing))
async function headers(cookie,identity=user){
 const {owner,account}=await (await get('/api/session',cookie,identity)).json()
 return {...identity,cookie,'X-FightLab-Owner':owner,'X-FightLab-Account':account}
}
async function journal(session){
 const hdr=await headers(session)
 const {owner,...data}=await (await get('/api/journal',session,hdr)).json()
 assert.equal(owner,hdr['X-FightLab-Owner'])
 return data
}
async function update(session,budget){
 const h=await headers(session)
 return post('/api/journal',{...initial,budget,owner:h['X-FightLab-Owner']},h)
}
assert.deepEqual(await journal(cookie),existing)
assert.equal((await post('/api/lock',{},{cookie})).status,200)
assert.equal((await get('/api/status',cookie)).status,401)
assert.match(await (await get('/',cookie)).text(),/Choose an account/)
const other=await login(chris)
assert.equal((await get('/api/journal',other)).status,403)
// Use the shipped client with a single simulated device for all profiles.
const saved=new Map([['fl-journal','existing'],['fl2-history','existing'],['fightlab-appearance','existing']])
const storage={getItem:k=>saved.get(k)??null,setItem:(k,v)=>saved.set(k,v)}
const clientCode=(await (await get('/app.js',other)).text()).split('let sessionTimer')[0]
const client=Function('document','localStorage',clientCode+';return {accountControl,accountStorage}')
async function device(token,expected){
 const html=await (await get('/',token,user)).text()
 const account=html.match(/data-account="([a-z]+)"/)?.[1]
 assert.equal(account,expected)
 const {accountControl,accountStorage}=client({getElementById:()=>({}),documentElement:{dataset:{account,owner:html.match(/data-owner="([a-f0-9]+)"/)[1]}}},storage)
 assert(accountControl().includes('/avatars/'+account+'.webp'))
 return accountStorage
}
const chrisDevice=await device(other,'chris')
for(const key of ['fl-journal','fl2-history','fightlab-appearance']){
 assert.equal(chrisDevice.getItem(key),null)
 chrisDevice.setItem(key,'new')
}
const initial=await journal(other)
assert.deepEqual(initial,{version:0,budget:250,tickets:[]})
const stale={...user,'X-FightLab-Account':'triage'}
assert.equal((await get('/api/journal',other,stale)).status,401)
assert.equal((await post('/api/journal',{...initial,budget:999},{...stale,cookie:other})).status,401)
assert.deepEqual(await journal(other),initial)
assert.equal((await update(other,125)).status,200)
assert.equal((await journal(other)).budget,125)
const third=await login(zach)
assert.deepEqual(await journal(third),initial)
assert.equal((await get('/api/journal',third,{...user,'X-FightLab-Account':'chris'})).status,401)
assert.equal((await update(third,325)).status,200)
assert.equal((await journal(third)).budget,325)
assert.equal((await journal(other)).budget,125)
assert.equal((await get('/api/session',third.replace('=zach.','=chris.'))).status,401)
const zachDevice=await device(third,'zach')
for(const key of ['fl-journal','fl2-history','fightlab-appearance']){
 assert.equal(zachDevice.getItem(key),null)
 zachDevice.setItem(key,'zach only')
 assert.equal(chrisDevice.getItem(key),'new')
 assert.equal(saved.get(key),'existing')
}
assert.equal((await post('/api/lock',{},{cookie:third})).status,200)
assert.equal((await get('/api/session',third)).status,401)
assert.equal((await journal(await login(zach))).budget,325)
assert.deepEqual(await (await env.BUCKET.get(journalKey)).json(),existing)
assert.equal((await post('/api/lock',{},{cookie:other})).status,200)
const second=await login(triage)
assert.deepEqual(await journal(second),existing)
const triageDevice=await device(second,'triage')
for(const key of ['fl-journal','fl2-history','fightlab-appearance']){
 assert.equal(triageDevice.getItem(key),key==='fightlab-appearance'?'existing':null)
 triageDevice.setItem(key,'updated')
 assert.equal(chrisDevice.getItem(key),'new')
 assert.equal(zachDevice.getItem(key),'zach only')
}

// A fresh window allows six failures, even after a successful login.
try{
 Date.now=()=>orig()+601000
 await login(triage)
 const wrong={...triage,pin:'000000'}
 for(let n=0;n<6;n++)assert.equal((await post('/api/access',wrong)).status,401)
 assert.equal((await post('/api/access',triage)).status,429)
 await login(chris)
 Date.now=()=>orig()+1202000
 await login(triage)
 Date.now=()=>orig()+43201*1000
 assert.equal((await get('/api/session',second)).status,401)
}finally{Date.now=orig}
console.log('Account selection, PIN matching, journal separation, session integrity, lock, expiry, throttling and scheduled access passed.')
