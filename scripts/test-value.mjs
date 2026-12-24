// Run after the normal build. Exercise the real app helpers, pre-fight replay and snapshots.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import worker from './test-client.mjs'
const read=async path=>worker.fetch(new Request('https://test/'+path),{},{})
const payload=await Promise.all(['markets','history','matrix','roster','moves','rounds','news'].map(async key=>(await read('api/'+key)).json()))
const script=await (await read('app.js')).text()
const app=script.slice(0,script.indexOf('function trimBoard'))
const source=readFileSync('src/value-screen.js','utf8')
const moduleForTest=source.replace('return {scan,estimate,evidence}','return {scan,audit,choice,blend,evidence,pricePair}')
const doc={querySelector:()=>null,getElementById:id=>({innerHTML:'',value:''})}
const test=`
;[board,historyDB,matrix,directory,movement,roundDB,newsDB]=payload
sdIndex=extras.sdIndex;mapData()
{
 const v=ValueScreen,stats=v.evidence()
 console.log('Walk-forward evidence',stats)
 assert(stats.fit.n>700&&stats.n>400&&stats.n<stats.fit.n)
 assert(stats.fit.weight>0&&stats.fit.weight<1)
 assert(stats.count>0&&stats.won<=stats.count)
 assert(stats.brier>=0&&stats.brier<.25)
 assert.equal(v.evidence(),stats)
 // Independently fit the daily blend from strictly earlier observations.
 const ledger=FightReplay.rows().sort((a,b)=>a.date.localeCompare(b.date))
 const quotes=new Map(weights.cases.map(([id,,a,b])=>[id,[a,b]]))
 let xx=0,xy=0,loss=0,n=0,current='',w=0
 const observed=[]
 for(const r of ledger){
  const odds=quotes.get(r.id)
  if(!odds)continue
  const market=dec(odds[1])/(dec(odds[0])+dec(odds[1]))
  const diff=r.p-market
  if(current!==r.date){w=xx?Math.max(0,Math.min(1,xy/xx)):0;current=r.date}
  if(r.date>='2025-01-01'){loss+=(market+w*diff-r.y)**2;n++}
  xy+=diff*(r.y-market);xx+=diff**2
  observed.push({raw:r.p,market,y:r.y,date:r.date,prices:odds.map(odds=>({odds}))})
 }
 assert.equal(n,stats.n)
 assert(Math.abs(loss/n-stats.brier)<1e-10)
 assert(Math.abs(xy/xx-stats.fit.weight)<1e-10)
 assert.equal(v.blend(observed.slice(0,50)),null)
 assert.equal(v.pricePair([110,110]),null)
 assert.equal(v.pricePair([0,-110]),null)
 const row=f=>({f,prices:[{book:'A',odds:250,asof:new Date().toISOString()},{book:'B',odds:-280,asof:new Date().toISOString()}]})
 const future=new Date(Date.now()+86400000).toISOString()
 const fixtures=all().filter(f=>sides(f).every(z=>z.s.n>=3)).map(f=>row({...f,date:future}))
 const results=v.scan(fixtures,1000)
 const {picks,html}=results
 assert(picks.length===3)
 assert(!/NaN|undefined|Infinity/.test(html))
 assert.equal(new Set(picks.map(x=>x.f.id)).size,picks.length)
 assert(picks.reduce((a,v)=>a+v.stake,0)<=30)
 for(const x of picks){
   assert(x.j===0)
   assert(x.quote.book==='A')
   assert(x.stake>=1&&x.stake<=10)
   assert(x.stress<x.p&&x.p-x.stress>=.05-1e-10)
   assert(x.stress*x.win>(1-x.stress)*x.stake*100)
   assert(x.ev>0)
 }
 const f=picks[0].f,one=row(f)
 assert.equal(v.scan([one,one],1000).picks.length,1)
 for(const amount of [0,50,99.99,-5,null,undefined,NaN,Infinity]){
   assert.equal(v.scan([one],amount).picks.length,0)
 }
 const fresh=v.scan([one],777.91).picks[0]
 assert(fresh.stake<=7.77)
 assert.equal(v.scan([row({...f,date:'2022-01-01'})],1000).picks.length,0)
 assert.equal(v.scan([row({...f,rounds:null})],1000).picks.length,0)
 assert.equal(v.scan([{f,prices:[null,null]}],1000).picks.length,0)
 const stale=row(f);stale.prices[1].asof=new Date(Date.now()-301000).toISOString()
 assert.equal(v.scan([stale],1000).picks.length,0)
 const arb=row(f);arb.prices[1].odds=110
 assert.equal(v.scan([arb],1000).picks.length,0)
 const thin=all().find(f=>sides(f).some(z=>z.s.n<3))
 if(thin)assert.equal(v.scan([row({...thin,date:future})],1000).picks.length,0)
 const xss=row(f);xss.prices[0].book='<scr'+'ipt>'
 assert(!v.scan([xss],0).html.includes('<scr'+'ipt>'))
 console.log('Verified prior-date calibration, fixture filters, stake limits and quote safety.')
}
`
try{
 const code=app.includes(source)?app.replace(source,()=>moduleForTest):app+'\n;'+moduleForTest
 Function('document','payload','assert',code+test)(doc,payload,assert)
}catch(error){
 console.error(error.message, String(error.stack).split('\n').slice(1,4).join('\n'));process.exitCode=1
}
