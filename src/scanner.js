// No journal or device data is accessed. The two public examples are
// reference amounts, calculated from a single matched, pre-event DK quote.
const AlertScan=(()=>{
 const names=['DraftKings']
 function readBoard(board,feed,now){
  const bouts=board.cards.flatMap(c=>c.fights.map(f=>({...f,event:c.id,card:c.name,date:c.date})))
  const valid=q=>q&&!q.manual&&!q.suspended&&!q.isSuspended&&q.available!==false&&!q.closed&&q.active!==false&&
   (q.method==null||q.method===-1)&&(q.market==null||q.market==='moneyline')&&MoneyMath.fresh(q.asof,now)&&now-Date.parse(q.asof)<180000
  const ids=new Set(),dup=new Set()
  for(const f of bouts){if(ids.has(f.id))dup.add(f.id);ids.add(f.id)}
  const keep=bouts.filter(f=>f.id&&f.event&&!dup.has(f.id)&&!f.suspended&&!f.isSuspended&&!f.closed&&f.active!==false&&f.available!==false)
  const data=MoneyMath.gather(keep.map(f=>valid(f)?f:{...f,odds:null}),{quotes:(feed?.quotes||[]).filter(valid)},[],{},now)
  const verified=MoneyMath.dkRows(data).rows.filter(r=>{
   const q=r.quotes[0],f=r.f
   return r.sum!=null&&q&&!q.manual&&names.includes(q.book)&&f.aid&&f.bid&&f.aid!==f.bid&&f.a&&f.b&&f.a!==f.b&&
     now-Date.parse(q.asof)<180000&&/^https:\/\/(?:www\.espn\.com|sports\.core\.api\.espn\.com|www\.bestfightodds\.com|the-odds-api\.com)\//.test(q.source)
  })
  return {verified,data}
 }
 function scan(board,feed,now=Date.now()){
  const {verified,data}=readBoard(board,feed,now)
  const matches=new Map()
  for(const budget of [100,250]){
   const combinedCap=budget/10
   for(const p of MoneyMath.dkPairs(verified,combinedCap)){
    const {f,prices}=p,key=[f.id,f.aid,f.bid,prices[0].odds,prices[1].odds].join('/')
    const item=matches.get(key)||{key,event:f.event,card:f.card,fight:f.id,start:f.date,asof:prices[0].asof,source:prices[0].source,
       book:'DraftKings',market:'Two-way pre-fight moneyline',fighters:[f.a,f.b],prices:prices.map(q=>q.odds),plans:[]}
    item.plans.push({budget,combinedCap,stakes:p.stakes,total:p.total,netByWinner:p.net,lowerWinnerNet:p.floor,bothRefunded:0,
      worstSingleRejectionNet:-Math.max(...p.stakes)})
    matches.set(key,item)
   }
  }
  return {checked:new Date(now).toISOString(),priced:verified.length,upcoming:data.rows.length,
    trackedBooks:[...new Set(data.rows.flatMap(r=>r.quotes.map(q=>q.book)))],conflicts:data.conflict,
    partialRequests:board.failed||0,opportunities:[...matches.values()].sort((a,b)=>b.plans.at(-1).lowerWinnerNet-a.plans.at(-1).lowerWinnerNet)}
 }
 function confirm(first,second){
  const results=second.opportunities.filter(x=>first.opportunities.some(y=>y.key===x.key&&y.event===x.event&&y.start===x.start&&
    String(x.fighters)===String(y.fighters)&&Date.parse(x.asof)>Date.parse(y.asof)))
  return {...second,opportunities:results,rechecked:true,discarded:first.opportunities.length-results.length}
 }
 return {scan,confirm}
})()
