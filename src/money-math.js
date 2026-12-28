// Only two-way cash moneylines can be a covered pair. One shared bank limit.
// All caps and inputs are USD, internal arithmetic uses integer cents.
const MoneyMath=(()=>{
 const cent=x=>Math.round(x*100)
 const valid=x=>Number.isInteger(x)&&Math.abs(x)>=100&&Math.abs(x)<=100000
 const fresh=(t,now=Date.now())=>Number.isFinite(Date.parse(t))&&Date.parse(t)<=now+5000&&now-Date.parse(t)<300000
 const gain=(s,o)=>o>0?Math.floor(s*o/100):Math.floor(s*100/-o)
 const rate=o=>1+(o>0?o/100:100/-o)
 // Maximize the lower of the two net payouts, including actual cent rounding.
 // For each total n the two returns cross at A=n*dB/(dA+dB). Either
 // adjacent cent (clamped to the cash limits) achieves the best lower payout.
 function pair(a,b,bank,sameDK=false){
  if(!a||!b||(sameDK?(a.book!=='DraftKings'||b.book!=='DraftKings'):a.book===b.book)||![a.odds,b.odds].every(valid)||!(bank>0&&bank<=1000000))return null
  const cash=cent(bank),sa=Math.min(cash,cent(a.max??bank)),sb=Math.min(cash,cent(b.max??bank))
  if(Math.min(sa,sb)<100||cash<200)return null
  const x=rate(a.odds),y=rate(b.odds),q=1/x+1/y,edge=1/q-1
  if(!(q<1))return null
  const nMax=Math.min(cash,sa+sb,Math.max(Math.ceil(Math.min(x*sa,y*sb)*q),(x*sa<y*sb?sa:sb)+100))
  let best=0,solution=null
  // Larger totals after a book's stake cap binds can only lower the minimum.
  for(let n=nMax;n>=200&&n*edge+1e-7>=best+1;n--){
   const lo=Math.max(100,n-sb),hi=Math.min(sa,n-100)
   if(lo>hi)continue
   const pivot=n*y/(x+y)
   for(const i of [Math.floor(pivot),Math.ceil(pivot)]){
    const u=Math.max(lo,Math.min(hi,i)),v=n-u,L=gain(u,a.odds)-v,R=gain(v,b.odds)-u
    const floor=Math.min(L,R)
    if(floor>best){
     best=floor
     solution={stakes:[u/100,v/100],net:[L/100,R/100],floor:floor/100,total:n/100,roi:floor/n,prices:[a,b]}
    }
   }
  }
  return solution
 }
 // Find the first whole American price that leaves at least one cent
 // on both outcomes. A better quote cannot invalidate a feasible split.
 function trigger(fixed,other,bank,sameDK=false){
  if(!fixed||!other||(!sameDK&&fixed.book===other.book)||bank<2||!valid(fixed.odds)||!valid(other.odds))return null
  const line=k=>k<0?k-100:k+100
  const works=k=>pair(fixed,{...other,odds:line(k)},bank,sameDK)
  let lo=other.odds+(other.odds<0?100:-100),hi=99900
  if(works(lo)||!works(hi))return null
  while(hi-lo>1){
   const mid=Math.floor((lo+hi)/2)
   if(works(mid))hi=mid
   else lo=mid
  }
  return line(hi)
 }
 function closest(rows){
  let watch=null
  for(const {f,sides} of rows)for(const a of sides[0])for(const b of sides[1]){
   if(a.book===b.book)continue
   const sum=1/rate(a.odds)+1/rate(b.odds)
   if(!watch||sum<watch.sum)watch={f,sum,prices:[a,b]}
  }
  return watch
 }
 function gather(fights,feed,manual,settings,now=Date.now()){
  const allowed=book=>settings[book]!==0
  let stale=0,conflict=0
  const rows=fights.filter(f=>Date.parse(f.date)>now).map(f=>{
   const entries=new Map()
   // A third source cannot resolve two conflicting live ESPN quotes.
   if(f.dkMoneylineConflict){
    entries.set('DraftKings',null)
    conflict++
   }
   const add=(q,own=false)=>{
    if(!q||q.id!==f.id||q.aid!==f.aid||q.bid!==f.bid||typeof q.book!=='string'||!q.book.trim()||!Array.isArray(q.odds)||q.odds.length!==2||!(own?q.odds.some(valid):q.odds.every(valid)))return
    if(!fresh(q.asof,now)){stale++;return}
    const other=entries.get(q.book)
    if(!own&&other&&String(other.odds)!==String(q.odds)){entries.set(q.book,null);conflict++;return}
    if(own||other===undefined)entries.set(q.book,{...q,manual:own,max:settings[q.book]??1000000})
   }
   if(f.book==='DraftKings'&&f.odds)add({id:f.id,aid:f.aid,bid:f.bid,book:f.book,asof:f.asof,odds:f.odds,source:f.source})
   for(const q of feed?.quotes||[])add(q)
   for(const q of manual)add(q,true)
   const quotes=[...entries.values()].filter(Boolean)
   const sides=[0,1].map(j=>quotes.filter(q=>allowed(q.book)&&valid(q.odds[j])).map(q=>({...q,odds:q.odds[j]})).sort((u,v)=>rate(v.odds)-rate(u.odds)||v.max-u.max))
   const prices=sides.map(l=>l[0]||null)
   const sum=prices.every(Boolean)?prices.reduce((s,q)=>s+1/rate(q.odds),0):null
   return {f,quotes,sides,prices,sum}
  })
  rows.sort((a,b)=>(a.sum??2)-(b.sum??2)||b.quotes.length-a.quotes.length)
  return {rows,stale,conflict}
 }
 function dkRows(data){
  const rows=data.rows.map(r=>{
   const quotes=r.quotes.filter(q=>q.book==='DraftKings')
   const sides=r.sides.map(s=>s.filter(q=>q.book==='DraftKings')),prices=sides.map(s=>s[0]||null)
   const sum=prices.every(Boolean)?1/rate(prices[0].odds)+1/rate(prices[1].odds):null
   return {...r,quotes,sides,prices,sum}
  })
  return {...data,rows:rows.sort((a,b)=>(a.sum??2)-(b.sum??2))}
 }
 function dkPairs(rows,bank){
  const found=[]
  for(const r of rows){
   if(!(r.sum!=null&&r.sum<1)||r.quotes.length!==1)continue
   const [a,b]=r.prices,q=r.quotes[0]
   if(!a||!b||q.book!=='DraftKings'||a.asof!==q.asof||b.asof!==q.asof||a.odds!==q.odds[0]||b.odds!==q.odds[1])continue
   const v=pair(a,b,bank,true)
   if(v)found.push({...v,f:r.f})
  }
  return found.sort((a,b)=>b.floor-a.floor||b.roi-a.roi)
 }
 function opportunities(rows,bank){
  const out=[]
  for(const r of rows){
   if(r.sum==null||r.sum>=1)continue
   let candidate=null
   for(const a of r.sides[0])for(const b of r.sides[1]){
    const next=pair(a,b,bank)
    if(next&&(!candidate||next.floor>candidate.floor||next.floor===candidate.floor&&next.total<candidate.total))candidate=next
   }
   if(candidate)out.push({...candidate,f:r.f})
  }
  return out.sort((a,b)=>b.floor-a.floor||b.roi-a.roi)
 }
 // A one-fight portfolio may contain opposing positions, singles, props and
 // multiple parlays. Use the worst payout for each winner before adding a ML.
 function hedge(base,prices,cap){
  if(base.states.length!==1||base.warnings.length&&base.rows(0,base.total).some(r=>r.estimated))return null
  const rows=base.rows(0,base.total)
  const floors=[0,1].map(j=>Math.min(...rows.filter(r=>r.outcomes[0].j===j).map(r=>cent(r.net))))
  if(!floors.every(Number.isFinite)||floors[0]===floors[1])return null
  const j=+(floors[1]<floors[0]),gap=floors[1-j]-floors[j]
  let best=null
  for(const quote of prices[j]||[]){
   if(!valid(quote.odds))continue
   const limit=Math.min(cent(cap),cent(quote.max??cap))
   if(limit<100)continue
   const x=gap/rate(quote.odds)
   for(const trial of [Math.floor(x),Math.ceil(x)]){
    const s=Math.min(limit,Math.max(100,trial)),low=Math.min(floors[j]+gain(s,quote.odds),floors[1-j]-s)
    if(low>floors[j]&&(!best||low>best.low||low===best.low&&s<cent(best.stake)))best={j,stake:s/100,quote,low,net:low/100,prior:floors[j]/100}
   }
  }
  return best
 }
 return {valid,cent,rate,gain,fresh,pair,gather,opportunities,hedge,trigger,closest,dkRows,dkPairs}
})()
