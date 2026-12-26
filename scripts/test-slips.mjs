import assert from 'node:assert/strict'
import worker from './test-client.mjs'
const get=path=>worker.fetch(new Request('https://test/'+path),{},{})
const payload=await Promise.all(['markets','history','matrix','roster','moves','rounds','news'].map(async n=>(await get('api/'+n)).json()))
const script=await (await get('app.js')).text()
const html={},doc={querySelector:()=>null,querySelectorAll:()=>[],getElementById:id=>html[id]??={classList:{add(){},remove(){}},innerHTML:'',value:'',querySelectorAll:()=>[],showModal(){this.open=true},close(){this.open=false}}}
const clip={text:'',async writeText(t){this.text=t}}
const checks=`
;[board,historyDB,matrix,directory,movement,roundDB,newsDB]=payload
sdIndex=extras.sdIndex;mapData()
const rs=FightReplay.rows()
for(const [v,c,w,n] of [[80,444,302,429],[90,503,185,253],[95,530,103,144]]){
 const s=Conformal.summarize(rs,v)
 assert.equal(s.warm,305);assert.equal(s.base.n,571);assert.equal(s.base.wins,375)
 assert.equal(s.kept.n,n);assert.equal(s.kept.wins,w);assert.equal(s.covered,c)
 const ordered=rs.slice().sort((a,b)=>a.date.localeCompare(b.date))
 for(const r of s.sample){
  const prev=ordered.filter(x=>x.date<r.date).map(x=>x.y?1-x.p:x.p).sort((a,b)=>a-b)
  const record=Conformal.data(v).records.get(r.id)
  assert.equal(prev.length,record.n)
  assert.equal(prev[Math.ceil((prev.length+1)*v/100)-1],record.q)
 }
 if(v===90){
  const x=Conformal.money(s.sample),y=Conformal.money(s.sample,'all',250)
  console.log('DK replay',x,'All prices',y)
  assert.deepEqual(x.map(b=>[b.won,b.count,b.net]),[[33,51,4.92],[15,21,1.9],[4,7,10.94],[1,2,2.64]])
  assert.deepEqual(y.map(b=>b.net),[35.29,27.29,65.2,39.59])
 }
}
assert.equal(Conformal.predict(.67,.67).size,2)
assert.equal(Conformal.predict(.33001,.67).size,2)
assert.equal(Conformal.predict(.68,.67).side,0)
assert.equal(Conformal.predict(.32,.67).side,1)
assert.equal(Conformal.predict(.5,.4).size,0)
assert.equal(Conformal.quantile([.1,.2],90),Infinity)
const now=new Date().toISOString()
for(const c of board.cards){
 c.date=new Date(Date.now()+86400000).toISOString()
 for(const f of c.fights)f.date=c.date
 const prices=c.fights.flatMap(f=>(f.odds||[]).map((odds,j)=>({id:f.id,aid:f.aid,bid:f.bid,book:'DraftKings',method:-1,j,odds,asof:now})))
 for(const k of [2,3])for(const bank of [0,99,100,250,1000])for(const qs of [[],prices]){
  const r=DKModel.build(c.fights,bank,qs)
  const list=SlipList.make(r,bank,k)
  if(bank<100){assert(!list.length);continue}
  assert(list.length&&list.length<=3)
  assert.equal(list.filter(x=>x.ready).length,r.picks.length)
  const ids=list.flatMap(t=>t.legs.flatMap(l=>[l.aid,l.bid]))
  assert.equal(new Set(ids).size,ids.length)
  assert(list.every(t=>t.legs.every(l=>l.event===c.id)))
  assert(list.reduce((s,t)=>s+t.amount,0)<=bank*.03+1e-8)
  if(bank===250&&k===2&&qs.length)console.log(c.name,list.map(t=>[t.legs.map(l=>l.name).join(' + '),t.amount,t.target,t.ready]))
  for(const t of list){
   assert(t.target!=null&&MoneyMath.valid(t.target))
   assert(t.low*dec(t.target)>1)
   if(t.ready)assert(t.d+1e-8>=dec(t.target))
   else assert(t.profit>0&&t.amount>=1)
  }
  if(!qs.length){
   if(!list.some(t=>t.legs.length===k)){
    const best=r.candidates.filter(t=>t.legs[0].method===-1&&t.p>.5).sort((a,b)=>b.p-a.p).slice(0,k)
    assert(best.length<k||SlipList.floor({legs:best.flatMap(t=>t.legs),low:best.reduce((p,x)=>p*x.low,1)},Math.max(100,Math.floor(bank*.25)),bank*100)===null)
   }
   assert(!list.some(t=>t.ready))
   const copy=SlipList.copyText(c,list)
   assert(!copy.includes('READY TO CHECK'))
   if(list.some(t=>t.paperOnly))assert(copy.includes('PAPER ONLY')&&copy.includes('No suggested cash stake.'))
   if(list.some(t=>!t.paperOnly))assert(copy.includes('WAIT FOR PRICE')&&copy.includes('Target'))
   assert(list.every(t=>!t.paperOnly||!t.ready&&!t.stake))
  }
 }
 const cutoff=Conformal.data(90).q
 const r=DKModel.build(c.fights,250,prices,new Set(),{},cutoff)
 const list=SlipList.make(r,250,2)
 assert(list.every(t=>t.legs.every(l=>l.raw>cutoff&&l.method===-1)))
}
active='journal';betPage='Card picks'
for(const [n,c] of board.cards.entries()){
 DKCards.choose(n)
 const html=el('dkBody').innerHTML
 assert(!/NaN|undefined|Infinity/.test(html));assert(html.includes('Copy target'))
 DKCards.copySlip('draft')
 assert(navigator.clipboard.text.includes(c.name))
}
DKCards.choose(0);DKCards.check(0)
assert(el('modal').innerHTML.includes('dkSide0_0'))
el('dkSide0_0').value='+200';el('dkSide0_1').value='-240';DKCards.accept()
assert(el('dkBody').innerHTML.includes('Copy slip'))
DKCards.copySlip('ready')
assert(navigator.clipboard.text.includes('READY TO CHECK'))
console.log('Slip checks passed for every card, both parlay sizes, exposure, review, pricing and copy.')
`
try{Function('document','navigator','payload','assert','setTimeout',script.slice(0,script.indexOf('function trimBoard'))+checks)(doc,{clipboard:clip},payload,assert,()=>{})}catch(e){console.error(e.message,e.stack.slice(0,490));process.exitCode=1}
