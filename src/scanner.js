// Shared clock policy for the scanner, target checks and forward record.
// Only a fresh, positive pre-bout report can extend monitoring into a live card.
const BoutTiming=(()=>{
 const date=Date.parse
 const fresh=(stamp,now)=>date(stamp)<=now&&now-date(stamp)<180000
 const available=f=>!!f&&!f.manual&&!f.suspended&&!f.isSuspended&&!f.cancelled&&!f.canceled&&!f.closed&&!f.saved&&
  !f.stale&&f.active!==false&&f.available!==false&&(!f.state||f.state==='pre')&&
  !/cancel|postpon|withdraw|suspend|delay|scrapped|in progress|^final(?:$|[ /])/i.test(f.status?.type?.name||f.status||'')
 function inspect(board,c,f,now){
  const card=date(c.date),t=date(f.boutStart)
  const distinct=t>card&&t<=card+12*3600000&&f.timeValid!==false&&c.fights.filter(g=>date(g.boutStart)===t).length===1
  const boutStart=distinct?f.boutStart:null
  const cutoff=boutStart||c.date,during=card<=now
  const enabled=available(f)&&!c.cancelled&&!c.canceled&&!c.suspended&&!c.closed&&!c.saved&&
   (!c.state||c.state===(during?'in':'pre'))&&!board.stale&&board.origin!=='saved'&&
   !board.scores?.cards?.some(x=>String(x.id)===String(c.id)&&x.fights?.some(y=>String(y.id)===String(f.id)&&['in','post'].includes(y.state)))
  const active=enabled&&date(cutoff)>now&&(during?
   board.remaining?.includes(c)&&fresh(board.updated,now)&&fresh(board.calendarAsOf,now)&&date(board.calendarAsOf)>=card:
   board.cards?.includes(c)&&(!board.updated||fresh(board.updated,now)))
  const eligible=at=>!!active&&fresh(at,now)&&(!during||date(at)>=card)
  return {enabled,boutStart,cutoff,active,eligible}
 }
 return {inspect,fresh,available}
})()
// No journal or device data is accessed. The two public examples are
// reference amounts, calculated from a single matched, pre-event DK quote.
const AlertScan=(()=>{
 const names=['DraftKings']
 function readBoard(board,feed,now){
  const bouts=[...board.cards||[],...board.remaining||[]].flatMap(c=>(c.fights||[]).map(f=>{
   const clock=BoutTiming.inspect(board,c,f,now)
   return {...f,event:c.id,card:c.name,date:clock.cutoff,cardStart:c.date,boutStart:clock.boutStart,clock}
  }))
  const valid=q=>BoutTiming.available(q)&&(q.method==null||q.method===-1)&&(q.market==null||q.market==='moneyline')
  const ids=new Map(),dup=new Set()
  for(const f of bouts){const key=String(f.id);if(ids.has(key))dup.add(key);ids.set(key,f)}
  const keep=bouts.filter(f=>f.id&&f.event&&!dup.has(String(f.id))&&f.clock.active)
  const usable=q=>valid(q)&&ids.get(String(q.id))?.clock.eligible(q.asof)
  const data=MoneyMath.gather(keep.map(f=>usable(f)?f:{...f,odds:null}),{quotes:(feed?.quotes||[]).filter(usable)},[],{},now)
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
    const item=matches.get(key)||{key,event:f.event,card:f.card,fight:f.id,start:f.date,cardStart:f.cardStart,clock:f.boutStart?'bout':'card',asof:prices[0].asof,source:prices[0].source,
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
  const results=second.opportunities.filter(x=>first.opportunities.some(y=>y.key===x.key&&y.event===x.event&&y.start===x.start&&y.cardStart===x.cardStart&&y.clock===x.clock&&
    BoutTiming.fresh(y.asof,Date.parse(second.checked))&&
    String(x.fighters)===String(y.fighters)&&Date.parse(x.asof)>Date.parse(y.asof)))
  return {...second,opportunities:results,rechecked:true,discarded:first.opportunities.length-results.length}
 }
 return {scan,confirm}
})()
