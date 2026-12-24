import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const code=readFileSync(new URL('../src/settlements.js',import.meta.url),'utf8')
const {evaluate}=Function('"use strict";'+code+';return Settlement')()
const leg=(id,j,odds,method=-1,status='pending')=>({id,j,odds,method,status})
const ticket=(stake,...legs)=>({stake,legs})
const pair=o=>[0,1].map(j=>ticket(100,leg('f',j,o)))
const cash=x=>Math.round(x*100)
const a=evaluate(pair(110))
assert.deepEqual(a.states[0].options.map(o=>o.code),['A','B','draw','nc','void'])
assert.deepEqual(a.rows().map(x=>x.net),[10,10,0,0,0])
assert.deepEqual([a.stake,a.min,a.max,a.decisiveWorst.net,a.decisiveBest.net,a.stress.net],[200,0,10,10,10,-100])
assert.deepEqual(a.rows(1,2).map(x=>x.index),[1,2])
assert.deepEqual(a.rows(5),[])
assert.throws(()=>a.at(5),RangeError)
assert.throws(()=>a.rows(-1),RangeError)
assert.equal(evaluate(pair(-110)).min,-9.1)
assert.equal(evaluate(pair(100)).min,0)
assert.equal(evaluate([]).total,1)
assert.equal(evaluate([]).stress,null)
assert.equal(evaluate([ticket(.01,leg(11,0,101))]).max,.01)
assert.equal(evaluate([ticket(.04,leg(11,0,-200))]).max,.02)
assert.equal(evaluate([ticket(.15,leg(11,0,'−150'))]).max,.10)
assert.equal(evaluate([{stake:1,d:2.3,legs:[leg(1,0,null)]}]).max,1.3)
assert.equal(evaluate([{stake:1,d:2.01,legs:[leg(1,0,101)]}]).max,1.01)
assert.equal(evaluate([ticket(1,leg(1,0,101),leg(2,0,100))]).max,3.02)
const parlay=ticket(20,leg('past',0,400,-1,'won'),leg('last',0,100))
const cover=ticket(80,leg('last',1,150))
const hedge=evaluate([parlay,cover])
assert.equal(hedge.total,5)
assert.deepEqual(hedge.rows().map(r=>r.net),[100,100,80,80,80])
assert.equal(hedge.stress.net,-80)
const boost=evaluate([{...parlay,d:11},cover])
assert.equal(boost.at(0).net,120)
assert.equal(boost.at(0).estimated,false)
assert.equal(boost.at(2).net,80)
assert.equal(boost.at(2).estimated,true)
assert(boost.warnings.length)
const completed=evaluate([ticket(20,leg(7,0,400,-1,'Won'),leg(8,0,100,-1,'Void')),ticket(15,leg(9,0,null,-1,'Lost'))])
assert.deepEqual([completed.min,completed.max,completed.total,completed.stress.net],[65,65,1,-15])
assert.deepEqual(completed.at(0).returns,[100,0])
const prop=evaluate([ticket(10,leg(1,0,200,0)),ticket(5,leg(1,1,300,1)),ticket(10,leg(1,1,150)),ticket(2,leg(1,0,400,2))])
assert.equal(prop.total,11)
const result=(p,code)=>p.rows().find(r=>r.outcomes[0].code===code).returns
assert.deepEqual(result(prop,'A_DQ'),[30,0,0,0])
assert.deepEqual(result(prop,'B_SUB'),[0,20,25,0])
assert.deepEqual(result(prop,'A_DEC'),[0,0,0,10])
assert.deepEqual(result(prop,'draw'),[0,0,10,0])
assert.deepEqual(result(prop,'nc'),[10,5,10,2])
assert.deepEqual(result(prop,'void'),[10,5,10,2])
assert.equal(prop.at(0).outcomes[0].label,'A by KO/TKO')
const round=evaluate([
 ticket(5,{...leg(1,0,100,12),rounds:3}),ticket(1,leg(1,2,110,4)),ticket(1,leg(1,2,150,5)),
 ticket(1,leg(1,0,150,3)),ticket(1,leg(1,0,150,2))
])
assert.deepEqual(result(round,'A_KO_R3'),[10,0,2.5,2.5,0])
assert.deepEqual(result(round,'A_SUB_R2'),[0,0,2.5,2.5,0])
assert.deepEqual(result(round,'A_DQ_R3'),[10,0,2.5,2.5,0])
assert.deepEqual(result(round,'A_DEC'),[0,2.1,0,0,2.5])
assert.deepEqual(result(round,'A_TECH'),[0,0,2.5,0,2.5])
assert.deepEqual(result(round,'draw'),[0,2.1,0,0,0])
assert.deepEqual(result(round,'draw_early'),[0,0,2.5,0,0])
assert.deepEqual(result(round,'nc'),[5,1,1,1,1])
const facts=evaluate([ticket(10,leg('same',0,100,-1,'won')),ticket(10,leg('same',1,100))])
assert.equal(facts.total,1)
assert.deepEqual(facts.at(0).returns,[20,0])
for(const invalid of [
 [ticket(1,leg(1,0,50))],[ticket(1,leg(1,0,100,6))],[ticket(1,leg(1,0,100,10))],
 [ticket(1,leg(1,2,110,-1))],[ticket(1,leg('',1,110))],[ticket(1,leg(1,0,100,-1,'unknown'))],
 [ticket(NaN,leg(1,0,100))],[ticket(-1,leg(1,0,100))],[ticket(10.101,leg(1,0,100))],
 [ticket(1,leg(1,0,100),leg('1',1,150))],[ticket(1,leg(1,0,100,-1,'won')),ticket(1,leg(1,1,200,-1,'won'))],
 [ticket(1,{...leg(1,1,100,14),rounds:3})],[{...ticket(1,leg(1,0,null),leg(2,0,200)),d:3}],
 Array.from({length:7},(_,i)=>ticket(1,leg(i,0,100)))
])assert.throws(()=>evaluate(invalid))
const large=evaluate(Array.from({length:6},(_,id)=>[
 ticket(1,{...leg(id,1,200,14),rounds:5}),ticket(1,leg(id,0,200,2)),ticket(2,leg(id,2,100,4))
]).flat())
assert.equal(large.total,38**6)
assert.equal(large.at(large.total-1).net,0)
assert.equal(large.at(large.total-1).outcomes.every(o=>o.code==='void'),true)
assert.equal(large.min,-24)
// Independently settle integer-price portfolios, comparing dynamic program to
// direct enumeration. Every payout and execution stress must match to the cent.
let seed=137
const rand=n=>(seed=seed*16807%2147483647)%n
for(let roundIndex=0;roundIndex<75;roundIndex++){
 const n=1+rand(3)
 const tickets=Array.from({length:1+rand(5)},()=>{
  const legs=[]
  for(let i=0;i<n;i++)if(!i||rand(3)>0)legs.push(leg(i,rand(2),100+100*rand(6),rand(4)-1))
  return ticket((rand(5000)+1)/100,...legs)
 })
 const e=evaluate(tickets)
 let min=Infinity,max=-Infinity,dm=Infinity,dx=-Infinity,stress=Infinity
 const paid=tickets.map(t=>cash(t.stake))
 const outlay=paid.reduce((x,y)=>x+y,0)
 for(let i=0;i<e.total;i++){
  const row=e.at(i)
  const payouts=tickets.map((t,k)=>t.legs.reduce((subtotal,l)=>{
   const code=row.outcomes.find(o=>o.id===String(l.id)).code
   if(['nc','void'].includes(code)||code==='draw'&&l.method===-1)return subtotal
   const [fighter,how]=code.split('_')
   const win=(l.j?'B':'A')===fighter&&(l.method===-1||[['KO','DQ'],['SUB'],['DEC']][l.method].includes(how))
   return win?subtotal*(1+l.odds/100):0
  },paid[k]))
  const actual=payouts.reduce((x,y)=>x+y,0)-outlay
  assert.deepEqual(row.returns.map(cash),payouts)
  assert.equal(cash(row.net),actual)
  min=Math.min(min,actual)
  max=Math.max(max,actual)
  if(row.outcomes.every(o=>o.decisive)){
   dm=Math.min(dm,actual)
   dx=Math.max(dx,actual)
  }
  for(let k=0;k<tickets.length;k++)stress=Math.min(stress,actual-payouts[k]+paid[k])
 }
 assert.deepEqual([e.min,e.max,e.worst.net,e.best.net,e.decisiveWorst.net,e.decisiveBest.net,e.stress.net].map(cash),[min,max,min,max,dm,dx,stress])
}
console.log('Settlement tests passed. Moneylines, props, scorecards, shared fights, pending legs, execution risk, cents, late pages and 75 exhaustive comparisons.')
