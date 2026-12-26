import fs from 'node:fs'
import assert from 'node:assert/strict'
import client,{mockBucket,config} from './test-client.mjs'
import worker from '../dist/server/index.js'
import {createHmac} from 'node:crypto'
const b=mockBucket(),env={BUCKET:b},path='irl/v1/nba.json'
const get=(p,opts={})=>client.fetch(new Request('https://test/api/'+p,opts),env,{})
const read=async p=>{const r=await get(p);assert.equal(r.status,200,p);return r.json()}
const raw=fs.readFileSync('dist/server/index.js','utf8')
const {IRLStore:store,IRLLearn:learn,IRLSports:sports,IRLView,web,sportLeagues}=Function(raw.replace('export default Access','return {IRLStore,IRLLearn,IRLSports,web,sportLeagues}'))()
const original=Date.now
let now=original()
Date.now=()=>now
globalThis.fetch=async()=>{throw Error('Offline fixture')}
const nba=sportLeagues.find(c=>c.id==='nba')
const date=t=>new Date(t).toISOString()
const game=(i)=>({id:'91000000'+i,name:'Test away at Test home',start:date(now+300000),state:'pre',
 a:{id:'91010',name:'Test home',abbr:'TH',record:'12-2'},b:{id:'91011',name:'Test away',abbr:'TA',record:'3-8'},
 odds:{book:'DraftKings',asof:date(now),a:-145,b:115,spread:-3.5,total:219,spreadA:-110,spreadB:-110,over:-110,under:-110}})
const games=Array.from({length:11},(_,i)=>game(i)),board={games,history:[]}
const props={rows:[{book:'DraftKings',match:'TA @ TH',name:'Test Player',team:'TH',start:games[0].start,label:'points',
 entries:['over','under'].map(side=>({price:-110,asof:date(now),line:15.5,side}))}]}
const end=(g,i)=>({...g,state:'post',status:'Final',a:{...g.a,score:98},b:{...g.b,score:i?120:121}})
const first=games[0],code=first.id
const initial=await store.sports(b,nba,{board:{games:[first]},props})
const firstSnap=initial.events['event:'+code]
assert(firstSnap.rows.some(r=>r.benchmark))
assert.equal((await get('irl/nba?id='+code)).status,404)
assert.equal((await get('irl/nba',{method:'POST',body:'{}',headers:{'Content-Type':'application/json'}})).status,405)
assert.equal((await worker.fetch(new Request('https://test/api/irl/nba'),{...config(),BUCKET:b},{})).status,401)
now+=5000
await Promise.all([store.sports(b,nba,{board:{games:games.slice(1,5)},force:true}),store.sports(b,nba,{board:{games:games.slice(5)},force:true})])
let stored=await(await b.get(path)).json()
assert(games.every(g=>stored.events['event:'+g.id]))
now+=600000
const finals=games.map(end)
const post={games:finals,history:finals}
await b.put('sport-v1/nba/game/'+code+'.json',JSON.stringify({stored:now,data:{game:finals[0],players:[{name:'Test Player',teamId:'91010',stats:[{label:'PTS',value:'17'}]}]}}))
const settled=await store.sports(b,nba,{board:post})
const r=await read('irl/nba?id='+code)
assert.equal(r.event.rows.find(x=>x.benchmark&&x.side===0).status,'hit')
assert.equal(r.event.rows.find(x=>x.key==='over').status,'push')
assert.equal(r.event.capturedAt,firstSnap.capturedAt)
assert.equal(r.learning.markets.Moneyline.n,11)
assert.equal(r.learning.markets.Moneyline.hits,0)
assert.equal(r.learning.totalEvents,11)
assert(!r.learning.markets['Player prop'])
assert(!r.learning.markets['Score projection'])
const future=game(12)
const next=sports.forecasts(nba,{games:[future]},null,{},r.learning)[0]
const top=next.rows.find(x=>x.market==='Moneyline'&&!x.secondary)
assert(top.p<top.raw&&top.raw-top.p<=.05000001)
const replay=await store.sports(b,nba,{board:post})
assert.deepEqual(replay.learning,settled.learning)
now+=3600000
await store.sports(b,nba,{board:{games:[{...first,start:date(now+100000)}]},force:true})
const fixed=await read('irl/nba?id='+code)
assert.deepEqual(fixed.event.rows,r.event.rows,'no rewrite after kickoff')
const correction={...finals[0],a:{...finals[0].a,score:145}}
const corrected=await store.sports(b,nba,{board:{games:[correction]}})
assert.equal(corrected.learning.markets.Moneyline.n,11)
assert.equal(corrected.learning.markets.Moneyline.hits,1)
assert.equal(corrected.events['event:'+code].capturedAt,firstSnap.capturedAt)
assert.equal(corrected.events['event:'+code].rows.find(r=>r.benchmark&&r.side===0).status,'hit')
assert.equal((await read('irl/nba')).completed.filter(e=>e.id===code).length,1)
assert.equal((await get('irl/unknown')).status,404)
assert.equal(learn.adjust(r.learning,'Moneyline',.65),.6)
assert.equal(learn.adjust({markets:{Moneyline:{n:10,events:2,hits:2,expected:7}}},'Moneyline',.65),.65)
assert(learn.vector(r.learning,'Moneyline',[.5,.3,.2]).reduce((s,x)=>s+x,0)>.99999)
const ufc=await read('irl/ufc')
assert(ufc.completed.length>0)
const old=await read('irl/ufc?id='+ufc.completed[0].id)
assert(!old.event.capturedAt&&!old.event.rows.length)
Date.now=original
const tasks=[]
const clock=Math.floor(Date.now()/1000),endpoint='/api/refresh/news',setup={...config(),BUCKET:mockBucket()}
const sig=createHmac('sha256',setup.FIGHTLAB_JOBS).update(clock+'\nPOST\n'+endpoint).digest('hex')
await setup.BUCKET.put('checked-news.json',JSON.stringify({checked:new Date().toISOString()}))
const job=await worker.fetch(new Request('https://test'+endpoint,{method:'POST',headers:{'content-type':'application/json','X-FightLab-Job':clock+'.'+sig},body:'{}'}),setup,{waitUntil:p=>tasks.push(p)})
assert.equal(job.status,200)
assert.equal(tasks.length,5)
await Promise.all(tasks)
for(const league of ['collegebase','cfl','nwsl','ligue1','liv'])assert(await setup.BUCKET.get('irl/v1/'+league+'.json'))
const buckets=raw.match(/const batches=\{([\s\S]*?)\n \}/)[1].match(/'[-a-z0-9]+'/g).map(x=>x.slice(1,-1))
assert.deepEqual(buckets.sort(),sportLeagues.map(c=>c.id).sort())
console.log('Archive: isolation, concurrent capture, delayed props, corrections, no double-counting, learning and signed background refresh passed.')
if(process.argv[2]){
 const out=process.argv[2]
 fs.mkdirSync(out,{recursive:true})
 const code=web['/app.js'].split('let sessionTimer')[0]
 const fixture={event:{...r.event,title:'Preview • Example game',source:'Test fixture'},learning:r.learning}
 fs.writeFileSync(out+'/index.html','<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><meta charset="UTF-8"><link rel="stylesheet" href="/main.css"><main class="wrap" id="main"></main><dialog id="modal"></dialog><script src="/test.js"></script>')
 fs.writeFileSync(out+'/test.js',code+';const testCase='+JSON.stringify(fixture)+';main.innerHTML=IRLView.render(testCase.event,testCase.learning,"#irl/nba")')
 fs.writeFileSync(out+'/main.css',web['/main.css'])
 for(const f of fs.readdirSync('assets').filter(x=>x.endsWith('ttf')))fs.copyFileSync('assets/'+f,out+'/'+f)
}
// Run the same hash navigation and archive rendering as the shipped dashboard.
Date.now=()=>now
const parts=new Map()
const element=id=>{
 if(!parts.has(id))parts.set(id,{innerHTML:'',style:{},classList:{add(){},remove(){}},setAttribute(){},removeAttribute(){},querySelector(){return null},querySelectorAll(){return []},close(){},focus(){},addEventListener(){}})
 return parts.get(id)
}
const doc={getElementById:element,querySelector:element,querySelectorAll:()=>[],body:element('body')}
const location={hash:'#irl/nba'}
const ui=Function('document','window','location','fetch','localStorage',web['/app.js'].split('let sessionTimer')[0]+';return {IRL,Sports}')(doc,{scrollTo(){}},location,async path=>get(path.slice(5)),{getItem(){return null}})
const show=async(route,pattern)=>{
 assert(ui.Sports.route(route))
 for(let i=0;i<200&&!pattern.test(element('main').innerHTML);i++)await new Promise(resolve=>setTimeout(resolve,5))
 assert.match(element('main').innerHTML.slice(0,400000),pattern)
 assert(!/NaN|Invalid Date|\[object Object\]/.test(element('main').innerHTML))
}
assert.equal(ui.IRL.finalButton(nba,game(1)),'')
assert.match(ui.IRL.finalButton(nba,finals[0]),/Compare to IRL/)
await show('irl/nba',/Forecast vs. hit rate/)
assert.match(element('irla-list').innerHTML,/Compare to IRL/)
await show('irl/nba/'+code,/Prediction details/)
assert.match(element('main').innerHTML,/Score projections/)
await show('irl/ufc',/Results archive/)
await show('irl/ufc/'+old.event.id,/No pre-event forecast/)
console.log('Comparison routes, final-only action, trend and archive controls passed.')
Date.now=original
