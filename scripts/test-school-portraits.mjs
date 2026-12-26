// Offline tests use actual roster identities and wholly synthetic pages.
// No outgoing network requests, visitor credentials or cached user data.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8')
const seed=JSON.parse(read('src/players-seed.json'))
const init=Function('base','fetch',read('worker/school-portraits.js')+';return SchoolPortraits')
const sample=Object.fromEntries(['collegebase','lacrosse'].map(k=>[k,seed[k].players.filter(x=>x.id.startsWith('school-'))]))
const testLeague='collegebase',p=sample[testLeague][0]
const title=x=>'<title>'+x.name+' - Roster - School Athletics</title>'
const profile=(x,path)=>title(x)+'<img src="'+path+'" alt="'+x.name+'">'
const mocked=(body,status=200,type='text/html',extra={})=>new Response(body,{status,headers:{'Content-Type':type,...extra}})
const photo='/images/2026/12/1/official-headshot.webp'
const absolute=x=>new URL(photo,x.link).href
function setup(get,head=()=>mocked(null,200,'image/webp'),data={[testLeague]:[p]}){
 const calls=[],lookups=[]
 const service=init(async key=>{
  lookups.push(key)
  return {players:data[key.split('/')[1]]||[]}
 },async (link,o)=>{
  calls.push([link,o])
  return (o.method==='HEAD'?head:get)(link)
 })
 return {calls,lookups,service}
}
function check(calls,expected){
 assert.deepEqual(calls.map(x=>x[0]),expected)
 for(const [url,o] of calls){
  assert.equal(new URL(url).protocol,'https:')
  assert.equal(o.redirect,'manual')
  assert.equal(o.credentials,'omit')
  assert.equal(o.referrerPolicy,'no-referrer')
  assert.equal(o.headers,undefined)
  assert.ok(o.signal instanceof AbortSignal)
 }
}
// Every trusted roster entry is resolvable from its ID. Only a verified
// profile and a successful image metadata check yield a URL.
let total=0
for(const [league,players] of Object.entries(sample)){
 const index=new Map(players.map(row=>[row.link,row]))
 const {service,calls,lookups}=setup(link=>mocked(profile(index.get(link),photo)),undefined,sample)
 for(const row of players){
  assert.equal(await service.find(league,row.id),absolute(row),row.id)
  assert.equal(await service.find(league,row.id),absolute(row))
  check(calls.splice(0),[row.link,absolute(row)])
  total++
 }
 assert.deepEqual(lookups,['players-seed/'+league])
}
assert.equal(total,2364)
// Official roster pages use a shared Sidearm CDN and append the position
// to the athlete name. A logo or a different school must never qualify.
{
 const row=sample.lacrosse.find(x=>x.id==='school-2182-12059')
 const cdn='https://dxbhsrqyrr690.cloudfront.net/sidearm.nextgen.sites/'
 const photo=cdn+'drexeldragons.com/images/2026/10/15/_0028_24-Aaron-Goldstein.png'
 function page(url,alt){
  return '<head>'+title(row)+'<meta property="og:image" content="https://images.sidearmdev.com/resize?url='+
   encodeURIComponent(url)+'&amp;width=1600"><meta property="og:image:alt" content="'+alt+'"></head>'
 }
 const alt=row.name+' - Midfield'
 for(const [url,caption,expected] of [
  [photo,alt,photo],[photo,'Different Player - Midfield',null],
  [photo.replace('drexeldragons.com','goduke.com'),alt,null],
  [photo.replace('cloudfront.net','cloudfront.net.invalid'),alt,null],
  [photo.replace('Aaron-Goldstein','Jack-Goldstein'),alt,null],
  [photo.replace('Aaron-Goldstein','Spartan_Head_RGB'),alt,null]
 ]){
  const {service,calls}=setup(()=>mocked(page(url,caption),200,'text/html',{'Content-Length':'1700000'}),undefined,sample)
  assert.equal(await service.find('lacrosse',row.id),expected)
  check(calls,expected?[row.link,photo]:[row.link])
 }
}
{
 const {service,calls}=setup(()=>null)
 for(const [league,id] of [['nba',p.id],['constructor',p.id],['lacrosse',p.id],[null,p.id],[testLeague,'school-200-1'],[testLeague,p.link],[testLeague,'../'+p.id],[testLeague,p.id+'?id=2'],[testLeague,null]]){
  assert.equal(await service.find(league,id),null)
 }
 check(calls,[])
}
for(const bad of [
 [{...p,link:p.link.replace('https://','http://')}],
 [{...p,link:p.link.replace('.com/','.com.example/')}],
 [{...p,link:p.link+'/extra'}],[{...p,teamId:'99999'}],[{...p,link:p.link.replace('baseball','mens-lacrosse')}],[p,p]
]){
 const {service,calls}=setup(()=>null,undefined,{[testLeague]:bad})
 assert.equal(await service.find(testLeague,p.id),null)
 check(calls,[])
}
for(const html of [
 profile(p,photo),title(p)+'<img alt="Headshot of '+p.name+'" data-src="'+photo+'?width=300&amp;height=240">',
 title(p)+'<img alt="'+p.name+'" data-original="https://resize.example/image?url='+encodeURIComponent(absolute(p))+'&amp;width=400">',
 title(p)+'<meta content="'+photo+'" property="og:image"><meta property="og:image:alt" content="'+p.name+'">'
]){
 const {service,calls}=setup(()=>mocked(html))
 assert.equal(await service.find(testLeague,p.id),absolute(p))
 check(calls,[p.link,absolute(p)])
}
const wrong={...p,name:'Different Player'}
for(const html of [
 title(p),profile(wrong,photo),title(wrong)+profile(p,photo).slice(title(p).length),
 title(p)+'<img src="'+photo+'" alt="Different Player">',title(p)+'<meta property="og:image" content="'+photo+'">',
 profile(p,photo)+'<img alt="'+p.name+'" src="/images/another.jpg">',
 profile(p,photo)+'<meta property="og:title" content="Someone Else">',
 title(p)+'<!--<img alt="'+p.name+'" src="'+photo+'">-->',
 title(p)+'<script>ignore(\'<img alt="'+p.name+'" src="'+photo+'">\')</script>',
 ...['/images/team-photo.png','/images/sponsor.jpg','/images/default.png','/images/no_photo.jpg','/images/banner.webp',
 '/images/logo.png','/images/player.svg','/images/player.html','/news/player.jpg','//example.com/images/player.jpg',
 absolute(p).replace('https://','http://'),absolute(p).replace('https://','https://user:pass@'),
 '/images/resizer.jpg?url=https%3A%2F%2Fexample.com%2Fimages%2Fplayer.jpg'].map(path=>profile(p,path))
]){
 const {service,calls}=setup(()=>mocked(html))
 assert.equal(await service.find(testLeague,p.id),null)
 assert.equal(await service.find(testLeague,p.id),null)
 check(calls,[p.link])
}
for(const get of [()=>mocked(null,302),()=>mocked(null,401),()=>mocked(profile(p,photo),200,'text/plain'),
 ()=>mocked(profile(p,photo),200,'text/html',{'Content-Length':'1700000'}),
 ()=>mocked(' '.repeat(1500001)+profile(p,photo)),()=>{throw new Error('Offline')}]){
 const {service,calls}=setup(get)
 assert.equal(await service.find(testLeague,p.id),null)
 check(calls,[p.link])
}
for(const head of [()=>mocked(null,301,'image/png'),()=>mocked(null,404,'image/png'),
 ()=>mocked(null,200,'image/svg+xml'),()=>mocked(null,200,'text/html'),
 ()=>mocked(null,200,'image/jpeg',{'Content-Length':'0'}),()=>mocked(null,200,'image/jpeg',{'Content-Length':'9000000'}),
 ()=>{throw new Error('No data')}]){
 const {service,calls}=setup(()=>mocked(profile(p,photo)),head)
 assert.equal(await service.find(testLeague,p.id),null)
 check(calls,[p.link,absolute(p)])
}
console.log('School portrait resolver passed for',total,'manifest IDs with synthetic pages. Identity, allowlist, redirect, media, size, failure and caching checks passed.')
