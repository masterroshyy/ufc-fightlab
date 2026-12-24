// Pure tests. No network, browser, stored tickets or live prices are used.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const src=file=>readFileSync(new URL('../src/'+file+'.js',import.meta.url),'utf8')
const {Settlement,MoneyMath:M}=Function('"use strict";'+src('settlements')+';'+src('money-math')+';return {Settlement,MoneyMath}')()
const c=x=>Math.round(100*x),cash=x=>x/100
let state=81573
const rand=n=>(state=state*48271%2147483647)%n
const odds=()=>rand(10)<3?-100-rand(480):100+rand(480)
const quote=(book,odds,cap)=>({book,odds,max:cap==null?undefined:cash(cap)})
const leg=(id,j,odds,status='pending',method=-1)=>({id,j,odds,status,method})
const ticket=(stake,...legs)=>({stake,legs})
// Exhaustively enumerate both stakes including available, uncommitted cash.
// Use independent exact American price arithmetic precomputed per cent.
const gain=(stake,o)=>Number(BigInt(stake)*BigInt(o>0?o:100)/BigInt(o>0?100:-o))
function brute(a,b,x,y,bank){
 let floor=0
 const L=Array.from({length:x+1},(_,s)=>gain(s,a))
 const R=Array.from({length:y+1},(_,s)=>gain(s,b))
 for(let i=100;i<=x;i++)for(let j=100;j<=y&&i+j<=bank;j++){
  floor=Math.max(floor,Math.min(L[i]-j,R[j]-i))
 }
 return floor
}
function checkPair(a,b,x,y,bank){
 const floor=brute(a,b,x,y,bank)
 const r=M.pair(quote('A',a,x),quote('B',b,y),cash(bank))
 assert.equal(c(r?.floor||0),floor,JSON.stringify({a,b,x,y,bank,floor,r}))
 if(!r)return
 const [i,j]=r.stakes.map(c)
 assert(i>=100&&j>=100&&i<=x&&j<=y&&i+j<=bank)
 assert.equal(c(r.total),i+j)
 assert.deepEqual(r.net.map(c),[gain(i,a)-j,gain(j,b)-i])
 assert(Math.abs(r.roi-floor/(i+j))<1e-12)
 const scored=Settlement.evaluate(r.stakes.map((s,k)=>ticket(s,leg('test',k,k?b:a))))
 assert.equal(scored.decisiveWorst.net,r.floor)
 assert.equal(scored.min,0)
 assert.equal(scored.stress.net,-Math.max(...r.stakes))
}
for(const x of [99,100,101,117,160])for(const y of [99,100,111,120]){
 for(const [a,b] of [[110,105],[105,110],[100,100],[-110,-110],[-115,121],[-240,251],[251,-240],[100000,107]]){
  for(const bank of [199,200,201,230,281])checkPair(a,b,x,y,bank)
 }
}
for(let i=0;i<2500;i++)checkPair(odds(),odds(),90+rand(130),90+rand(115),180+rand(255))
const fixed=M.pair(quote('A',110),quote('B',110),200)
assert.deepEqual(fixed.stakes,[100,100])
assert.deepEqual(fixed.net,[10,10])
assert.equal(M.pair(quote('A',110),quote('A',110),200),null)
for(const x of [0,-10,1.99,Infinity,NaN,1e6+1])assert.equal(M.pair(quote('A',110),quote('B',110),x),null)
for(const o of [99,-20,'120',100001,160.5,NaN,0,null]){
 assert(!M.valid(o))
 assert.equal(M.pair(quote('A',o),quote('B',150),100),null)
}
console.log('3,300 exhaustive pair comparisons passed, including opposing stake limits.')

// A quoted two-way market must be an identity and timestamp match. A user's
// corrected price is specific to that book and pairing and replaces both sides.
const now=Date.UTC(2026,11,23,14)
const stamp=ms=>new Date(now+ms).toISOString()
const f={date:stamp(86400000),id:'777',aid:'11',bid:'22',a:'A',b:'B',book:'DraftKings',odds:[110,-130],asof:stamp(-6000)}
const bare={...f,odds:null}
const q={id:f.id,aid:f.aid,bid:f.bid,book:'FanDuel',odds:[-130,110],asof:stamp(-7000)}
const scan=(fight=f,quotes=[q],manual=[],settings={})=>M.gather([fight],{quotes},manual,settings,now)
let r=scan()
assert.deepEqual(r.rows[0].prices.map(x=>x.book),['DraftKings','FanDuel'])
assert.equal(M.opportunities(r.rows,200)[0].floor,10)
assert.equal(scan({...f,date:stamp(0)}).rows.length,0)
assert.equal(scan({...f,date:'not a date'}).rows.length,0)
for(const d of [-300000,-500000,5001]){
 const late=scan({...f,asof:stamp(d)},[{...q,asof:stamp(d)}],[{...q,asof:stamp(d)}])
 assert.equal(late.stale,3)
 assert.equal(late.rows[0].quotes.length,0)
 assert(!M.opportunities(late.rows,200).length)
}
assert(M.fresh(stamp(-299999),now))
for(const bad of [null,{...q,book:12},{...q,book:'  '},{...q,id:'67'},{...q,aid:f.bid,bid:f.aid},
 {...q,aid:'33'},{...q,bid:'34'},{...q,asof:'no timestamp'},...[[99,50],[],null,[120,105,200],[120]].map(odds=>({...q,odds}))]){
 assert.equal(scan(bare,[bad],[bad]).rows[0].quotes.length,0)
}
for(const odds of [[110,50],[-130,null],['-130',110]])assert.equal(scan(bare,[{...q,odds}]).rows[0].quotes.length,0)
const dkMismatch={...q,book:'DraftKings',odds:[108,-135]}
r=scan(f,[dkMismatch,q,dkMismatch])
assert.equal(r.conflict,1)
assert.deepEqual(r.rows[0].quotes.map(z=>z.book),['FanDuel'])
assert(!M.opportunities(r.rows,200).length)
const corrected={...dkMismatch,odds:[117,null],asof:stamp(-10)}
r=scan(f,[dkMismatch,q],[{...corrected,odds:[112,null]},corrected])
assert.equal(r.rows[0].prices[0].odds,117)
assert.equal(r.rows[0].prices[0].manual,true)
assert.deepEqual(r.rows[0].sides[1].map(z=>z.book),['FanDuel'])
assert(M.opportunities(r.rows,200)[0].floor>10)
r=scan(f,[q],[{...corrected,asof:stamp(-500000)}])
assert.equal(r.rows[0].prices[0].odds,110)
assert.equal(r.rows[0].prices[0].manual,false)
r=scan(f,[q,q],[],{FanDuel:0})
assert.equal(r.conflict,0)
assert.equal(r.rows[0].sides[0].length,1)
assert.equal(M.opportunities(r.rows,200).length,0)
r=scan(f,[q,{...q,book:'Caesars',odds:[130,-151]}],[],{Caesars:1})
assert.equal(r.rows[0].prices[0].book,'Caesars')
assert.deepEqual(M.opportunities(r.rows,200)[0].prices.map(x=>x.book),['DraftKings','FanDuel'])
console.log('Rejected stale, malformed, replaced and conflicting offers. Confirmed manual precedence and best feasible book.')

// Last-leg payouts, including re-priced voids, must agree with the settlement
// engine and with the mathematical maximum over every feasible hedge cent.
const parlay=ticket(20,leg('done',0,400,'won'),leg('live',0,100))
const open=Settlement.evaluate([parlay]),opp=quote('B',150)
const h=M.hedge(open,[[],[opp]],100)
assert.deepEqual([h.stake,h.j,h.net,h.prior],[80,1,100,-20])
const insured=Settlement.evaluate([parlay,ticket(h.stake,leg('live',h.j,h.quote.odds))])
assert.deepEqual(insured.rows().map(x=>x.net),[100,100,80,80,80])
assert.equal(insured.stress.net,-80)
assert.equal(M.hedge(open,[[],[opp]],.99),null)
assert.equal(M.hedge(open,[[],[{...opp,max:10}]],100).net,-5)
assert.equal(M.hedge(open,[[],[quote('B',150,100),quote('C',125)]],100).quote.book,'C')
assert.equal(M.hedge(open,[[],[quote('B',-94)]],100),null)
assert.equal(M.hedge(Settlement.evaluate([{...parlay,d:11}]),[[],[opp]],100),null)
assert.equal(M.hedge(Settlement.evaluate([ticket(20,leg('done',0,400),leg('live',0,100))]),[[],[opp]],100),null)
assert.equal(M.hedge(Settlement.evaluate([ticket(20,leg('done',0,400,'won'))]),[[],[opp]],100),null)
// A KO-only exposure can lose even when the chosen fighter wins.
assert.equal(M.hedge(Settlement.evaluate([ticket(10,leg('live',0,150,'pending',0))]),[[],[opp]],100),null)
for(let t=0;t<400;t++){
 const favorite=rand(2),stake=100+rand(730)
 const slips=[ticket(cash(stake),leg('live',favorite,odds()))]
 if(t%2)slips.push(ticket(cash(100+rand(80)),leg('live',rand(2),odds(),'pending',rand(3))))
 if(t%3===1)slips.push(ticket(cash(100+rand(230)),leg('live',1-favorite,odds())))
 const base=Settlement.evaluate(slips),available=100+rand(520)
 const offers=[0,1].map(j=>[quote('A',odds(),70+rand(600)),quote('B',odds(),75+rand(600))])
 const floors=[0,1].map(j=>Math.min(...base.rows().filter(x=>x.outcomes[0].j===j).map(x=>c(x.net))))
 const before=Math.min(...floors)
 let best=before
 for(const [j,list] of offers.entries())for(const q of list)for(let i=100;i<=Math.min(available,c(q.max));i++){
  best=Math.max(best,Math.min(floors[j]+gain(i,q.odds),floors[1-j]-i))
 }
 const pick=M.hedge(base,offers,cash(available))
 assert.equal(pick?c(pick.net):before,best)
 if(!pick)continue
 assert(best>before&&pick.stake>=1&&c(pick.stake)<=available&&pick.stake<=pick.quote.max)
 const combined=Settlement.evaluate([...slips,ticket(pick.stake,leg('live',pick.j,pick.quote.odds))])
 assert.equal(combined.decisiveWorst.net,pick.net)
}
console.log('Last-leg, refund, execution-stress and 400 brute-force single-fight portfolio checks passed.')

assert.equal(M.trigger(quote('A',-280),quote('B',270),25),281)
assert.equal(M.trigger(quote('B',270),quote('A',-280),25),-269)
assert.equal(M.trigger(quote('A',-280),quote('B',270),2),null)
assert.equal(M.trigger(quote('A',-280),quote('A',270),25),null)
for(let s=0;s<170;s++){
 const a=odds(),x=100+rand(200),y=100+rand(200),bank=200+rand(250),p=quote('A',a,x),q=quote('B',-1000,y)
 const price=M.trigger(p,q,bank/100)
 if(price!=null){
  const prior=price===100?-101:price-1
  assert(brute(a,price,x,y,bank)>0&&brute(a,prior,x,y,bank)===0)
 }else assert.equal(brute(a,100000,x,y,bank),0)
}
console.log('Checked line thresholds against 170 exhaustive cent splits, including book and bankroll limits.')
