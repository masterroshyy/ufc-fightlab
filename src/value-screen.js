// Optional paper singles only. Market information is used at the time a quote
// is assessed. The pre-fight outcome predictor remains frozen and unmodified.
const ValueScreen=(()=>{
 const sum=items=>items.reduce((s,x)=>s+x,0)
 const clip=x=>Math.max(0,Math.min(1,x))
 const validPrice=x=>Number.isInteger(x)&&Math.abs(x)>=100&&Math.abs(x)<=1000000
 const pricePair=odds=>{
  if(odds?.length!==2||!odds.every(validPrice))return null
  const implied=odds.map(o=>1/dec(o)),total=sum(implied)
  // Leave underrounds to the separate arbitrage scanner.
  return total<1-1e-10?null:implied[0]/total
 }
 // Constrained one-parameter least squares: p = market + w*(model-market).
 // A date cluster contributes a single score, even with several cards that day.
 function blend(prior){
  if(prior.length<100)return null
  let xx=0,xy=0
  for(const r of prior){
   const x=r.raw-r.market
   xx+=x*x;xy+=x*(r.y-r.market)
  }
  if(xx<1e-8)return null
  const slope=xy/xx,dates=new Map()
  for(const r of prior){
   const x=r.raw-r.market
   dates.set(r.date,(dates.get(r.date)||0)+x*(r.y-r.market-x*slope))
  }
  const k=dates.size
  if(k<20)return null
  const se=Math.sqrt(k/(k-1)*sum([...dates.values()].map(x=>x*x)))/xx
  return {weight:clip(slope),se,n:prior.length,k}
 }
 function estimate(r,fit){
  const disagreement=r.raw-r.market
  const p=r.market+fit.weight*disagreement
  // A stress test, not a confidence bound on the specific matchup.
  const margin=Math.max(.05,1.96*fit.se*Math.abs(disagreement))
  return {p,margin}
 }
 function choice(r,fit,cap){
  const {p,margin}=estimate(r,fit)
  const options=r.prices.map((quote,j)=>{
   const d=dec(quote.odds),pr=j?1-p:p,breakEven=1/d,stress=clip(pr-margin)
   const frac=Math.min(.01,Math.max(0,(stress*d-1)/(4*(d-1))))
   const cents=Math.floor(cap*100*frac)
   const a=quote.odds,win=Math.floor(cents*(a>0?a:100)/(a>0?100:-a))
   const viable=cents>=100&&stress*win>(1-stress)*cents
   const risk=viable?cents/(cap*100):0
   const growth=viable?stress*Math.log1p(win/(cap*100))+(1-stress)*Math.log1p(-risk):0
   return {f:r.f,j,quote,stake:viable?cents/100:0,p:pr,raw:j?1-r.raw:r.raw,
    ev:pr*d-1,stress,breakEven,edge:stress-breakEven,growth,win}
  })
  return options.sort((a,b)=>b.growth-a.growth||b.edge-a.edge)[0]
 }
 const best=arr=>arr.filter(v=>v.stake>0&&v.growth>0).sort((a,b)=>b.growth-a.growth).slice(0,3)
 function audit(records,bank=1000){
  const dates=new Map()
  for(const r of records){
   if(!dates.has(r.date))dates.set(r.date,[])
   dates.get(r.date).push(r)
  }
  const prior=[],test=[],bets=[]
  for(const [date,group] of [...dates].sort(([a],[b])=>a.localeCompare(b))){
   const fit=date>='2025-01-01'?blend(prior):null
   if(fit){
    const pool=[]
    for(const r of group){
     const {p}=estimate(r,fit)
     test.push({...r,p})
     pool.push({...choice(r,fit,bank),date,y:r.y})
    }
    for(const b of best(pool)){
     const net=(b.j===0?b.y:1-b.y)?b.win/100:-b.stake
     bets.push({...b,net})
    }
   }
   // No result can enter its own blend or that of another fight that day.
   prior.push(...group)
  }
  const fit=blend(prior)
  const brier=key=>test.length?sum(test.map(r=>(r[key]-r.y)**2))/test.length:null
  const net=sum(bets.map(b=>b.net)),spent=sum(bets.map(b=>b.stake))
  const roi=spent?net/spent:null,daily=new Map()
  for(const b of bets)daily.set(b.date,(daily.get(b.date)||0)+b.net-b.stake*roi)
  const k=daily.size
  const error=k>=20?1.96*Math.sqrt(k/(k-1)*sum([...daily.values()].map(x=>x*x)))/spent:null
  return {bets,fit,through:prior.at(-1)?.date,n:test.length,count:bets.length,won:bets.filter(b=>b.net>0).length,
    k,net,spent,roi,error,raw:brier('raw'),market:brier('market'),brier:brier('p')}
 }
 let saved,liveCache=new WeakMap()
 function evidence(bank=1000){
  const today=new Date().toISOString().slice(0,10)
  if(saved&&saved.db===historyDB&&saved.day===today&&saved.cases===weights.cases&&saved.rows===replayData.rows){
   if(!saved.results.has(bank))saved.results.set(bank,audit(saved.data,bank))
   return saved.results.get(bank)
  }
  const odds=new Map((weights.cases||[]).map(([id,,a,b])=>[id,[a,b]])),data=[]
  for(const r of FightReplay.rows()){
   const row=odds.get(r.id),market=pricePair(row)
   if(market==null||(r.f&&![1,-1].includes(r.f.w))||r.date>=today||!(r.p>0&&r.p<1))continue
   data.push({f:{id:r.id},date:r.date,raw:r.p,market,y:r.y,prices:row.map(odds=>({odds}))})
  }
  saved={db:historyDB,cases:weights.cases,rows:replayData.rows,day:today,data,results:new Map([[bank,audit(data,bank)]])}
  return saved.results.get(bank)
 }
 function rawForecast(f){
  const old=liveCache.get(f)
  const key=[f.date,f.aid,f.bid,f.a,f.b,f.division,f.rounds].join('/')
  if(old&&old.key===key&&old.list===roster&&old.rounds===roundDB)return old.p
  const athletes=sides(f)
  if(!roundDB||athletes.some(z=>!z||z.s.n<3)||athletes[0]===athletes[1]||![3,5].includes(f.rounds))return null
  const p=forecast(f)?.p
  liveCache.set(f,{key,list:roster,rounds:roundDB,p})
  return p
 }
 function details(a){
  const interval=a.error==null?'Too few betting dates':pct(a.roi-a.error)+' to '+pct(a.roi+a.error)
  return '<details class="valueStudy"><summary>How the singles rule performed</summary>'+
   kv('Blended model weight today',pct(a.fit.weight))+
   kv('Historical openings used today',num(a.fit.n))+
   kv('Later test fights',num(a.n))+
   kv('Brier · blended / market / model',[a.brier,a.market,a.raw].map(x=>N(x,4)).join(' / '))+
   kv('Wins / bets · betting dates',a.won+' / '+a.count+' · '+a.k)+
   kv('Total staked / net',dollars(a.spent)+' / '+dollars(a.net))+
   kv('Return on stakes',pct(a.roi))+kv('Approx. 95% ROI interval',interval)+
   sub('The blend minimizes squared probability error (Brier, lower is better) using the UFC model and both prices with the margin removed. The test starts in 2025 after 2024 calibration and updates only after each fight date, through '+when(a.through)+'.')+
   sub('The screen subtracts at least 5 percentage points from each win estimate, or 1.96 times the uncertainty from the fitted weight if larger. This stress test cannot bound the true probability. Stakes use one-quarter Kelly after stress, capped at 1% each and rounded down. The top three by stressed log growth qualify at most. Minimum stake $1.')+
   sub('Replay uses a fresh $1,000 budget per date and recorded BestFightOdds or DraftKings opening lines. Today’s best quotes can differ. Dates are grouped for uncertainty. Repeated fighters, previously inspected data, line availability and selection effects can change results. Draws, no contests and unsupported methods were excluded.')+'</details>'
 }
 function scan(rows,cap){
  const a=evidence()
  if(!a.fit||!a.n)return {picks:[],html:note('No stake. Too little dated pricing and outcome history to assess the singles rule.')}
  const amount=Number.isFinite(cap)&&cap>0?Math.min(cap,1e8):0
  const pool=[],now=Date.now(),used=new Set()
  for(const {f,prices} of rows){
   if(!f?.id||used.has(f.id)||!(Date.parse(f.date)>now)||prices?.length!==2)continue
   if(prices.some(q=>!q?.book||!Number.isFinite(Date.parse(q.asof))||now-Date.parse(q.asof)>300000||Date.parse(q.asof)>now+5000))continue
   const market=pricePair(prices.map(q=>q.odds))
   if(market==null)continue
   const raw=rawForecast(f)
   if(!(raw>0&&raw<1))continue
   used.add(f.id)
   pool.push(choice({f,raw,market,prices},a.fit,amount))
  }
  const picks=best(pool)
  const uncertain=a.error==null||a.roi-a.error<=0
  let html=sub('Risk mode · '+pool.length+' eligible fights. '+(uncertain?'Historical results do not establish a profitable edge. ':'')+'Every single can lose.')
  if(!picks.length){
   const near=pool.sort((a,b)=>b.edge-a.edge)[0]
   html+=near?sub('Closest line · '+esc(near.j?near.f.b:near.f.a)+' at '+am(near.quote.odds)+' on '+esc(near.quote.book)+'. Stressed chance '+pct(near.stress)+' vs '+pct(near.breakEven)+' break-even. '+(near.edge<=0?'No edge after stress.':'No stake clears the $1 minimum and cent rounding.')):sub('Need a future three- or five-round fight, three measured UFC bouts each and two fresh prices. Arbitrage pairs are screened separately.')
  }
  html+=details(a)
  return {picks,html}
 }
 return {scan,estimate,evidence}
})()
