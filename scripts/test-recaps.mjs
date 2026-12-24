// Run after the build. Test the compiled display with the real roster and pro snapshots.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import worker from './test-client.mjs'
const read=path=>worker.fetch(new Request('https://test/'+path),{},{})
const data=await Promise.all(['markets','history','matrix','roster','moves','rounds','news'].map(async k=>(await read('api/'+k)).json()))
const pro=JSON.parse(readFileSync('src/pro.json','utf8'))
const sd=JSON.parse(readFileSync('src/sherdog.json','utf8'))
const script=await (await read('app.js')).text(),doc={querySelector:()=>null,getElementById:()=>({innerHTML:'',value:''})}
const test=`
;[board,historyDB,matrix,directory,movement,roundDB,newsDB]=data
sdIndex=extras.sdIndex;mapData()
const check=html=>assert.ok(html&&!/Invalid Date|undefined|NaN|Infinity|\\bnull\\b/.test(html),html.slice(0,250))
const champions=directory.fighters.filter(z=>z.rank===0)
assert.equal(champions.length,11)
let ranks=0,profiles=0,thin=0,dated=0
for(const z of roster){
 const c=z.current
 for(const x of c?.ranks||[]){
  const r=ufcRank(z,x.div)
  assert.equal(r.rank,x.rank)
  assert.equal(r.div,x.div)
  assert(rankChip(z,x.div,'hero').includes(x.rank?'#'+x.rank:'Champ'))
  ranks++
 }
 if(!c||c.conflict&&c.rank==null)assert(!rankChip(z))
 if(c?.p4p)assert(poundBadge(z).includes('P4P #'+c.p4p))
 if(c?.ranks?.length>1)assert(c.ranks.every(t=>rankStrip(z,'','bio').includes('#'+t.rank)))
 const summary=fighterRecap(z)
 check(summary);check(recentRecap(z));profiles++
 if(c&&z.bouts.length<3){
  thin++
  const before=JSON.stringify(preData(z))
  const fm=pro[z.fm?.url],s=sd[z.id]
  if(fm?.length||s?.history?.length)recapHistory.set(z,{source:fm?.length?'FightMatrix':'Sherdog',rows:fm?.length?fm:s.history})
  const recap=recentRecap(z)
  check(recap)
  if(recentProRows(z).rows.length){dated++;assert(recap.includes('<article>'))}
  assert.equal(before,JSON.stringify(preData(z)))
 }
}
assert.equal(ranks,directory.fighters.flatMap(z=>z.ranks||[]).length)
assert.equal(rankCode('W Flyweight'),rankCode("Women's Flyweight"))
assert.equal(ufcRank(resolve('Diego Lopes'),'Featherweight').rank,2)
assert.equal(ufcRank(resolve('Diego Lopes'),'Lightweight').rank,4)
assert.equal(ufcRank(resolve('Alex Pereira'),'Heavyweight').rank,3)
assert.equal(ufcRank(resolve('Alex Pereira'),'Light Heavyweight').rank,4)
const nr=roster.find(z=>isListed(z)&&z.current.rank==null)
assert(rankChip(nr).includes('NR'))
assert(rankStrip(nr).includes('Unranked'))
for(const f of all()){
 check(hero(f));check(tape(...sides(f),f))
}
console.log({profiles,ranks,thin,dated,champions:champions.length})
for(const name of ['Petr Yan','Islam Makhachev','Kennedy Freeman']){
 const z=resolve(name)
 console.log(name,fighterRecap(z).replace(/<[^>]*>/g,' ').replace(/ +/g,' '))
 console.log(recentRecap(z).replace(/<[^>]*>/g,' ').replace(/ +/g,' '))
}
`
Function('document','data','assert','pro','sd',script.slice(0,script.indexOf('function trimBoard'))+test)(doc,data,assert,pro,sd)
