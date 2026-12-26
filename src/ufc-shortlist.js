// The shortlist reads the scheduled ESPN pair directly. Neither the card editor
// nor the optimizer's manual prices are evidence of a current DraftKings line.
const UFCShortlist=(()=>{
 const recent=(stamp,now)=>Date.parse(stamp)<=now&&now-Date.parse(stamp)<180000
 const booking=f=>JSON.stringify([f.event,f.id,f.date,f.aid,f.bid,f.a,f.b,f.division,f.rounds])
 const scheduled=(x,now)=>Date.parse(x.date)>now&&(!x.state||x.state==='pre')&&!x.cancelled&&!x.suspended
 const source=f=>f.source==='https://www.espn.com/mma/fightcenter/_/id/'+f.event+'/league/ufc'||
  f.source==='https://sports.core.api.espn.com/v2/sports/mma/leagues/ufc/events/'+f.event+'/competitions/'+f.id+'/odds'
 const priced=f=>f.book==='DraftKings'&&!f.manual&&source(f)&&Array.isArray(f.odds)&&f.odds.length===2&&f.odds.every(MoneyMath.valid)
 const same=(l,f)=>String(l.id)===String(f.id)||[l.aid,l.bid].some(id=>id!=null&&[String(f.aid),String(f.bid)].includes(String(id)))
 const inSlip=f=>slip.some(l=>same(l,f))
 const logged=f=>journal.tickets.some(t=>t.status==='Open'&&t.legs.some(l=>same(l,f)))

 function slate(now){
  const fights=new Map()
  for(const c of board.cards){
   if(!scheduled(c,now))continue
   for(const f of c.fights){
    if(!f.id||!scheduled(f,now)||f.event!==c.id||f.date!==c.date)continue
    // A second listing for a bout makes the fighter/quote pairing ambiguous.
    const id=String(f.id)
    fights.set(id,fights.has(id)?null:f)
   }
  }
  return fights
 }

 // Use the same historical blend and stress test as the card moneylines. No
 // props, parlay pricing, or bankroll sizing is required to compare singles.
 function assess(f){
  if(!roundDB||![3,5].includes(f.rounds)||!f.aid||!f.bid||String(f.aid)===String(f.bid)||!f.a||!f.b||f.pair)return
  const pair=sides(f)
  if(pair[0]===pair[1]||pair.some((z,j)=>!(z?.s?.n>=3)||String(z.espn)!==String(j?f.bid:f.aid)))return
  const [a,b]=f.odds.map(dec)
  if(1/a+1/b<1-1e-10)return // The coverage scanner handles underrounds.
  const evidence=ValueScreen.evidence()
  if(!evidence.n||!evidence.fit)return
  const raw=forecast(f)?.p,market=b/(a+b)
  if(!(raw>0&&raw<1))return
  const {p,margin}=ValueScreen.estimate({raw,market},evidence.fit)
  if(!(p>0&&p<1&&Number.isFinite(margin)))return
  return {p,raw,market,margin:Math.max(.05,margin),counts:pair.map(z=>z.s.n)}
 }
 function candidate(f,j,m){
  const event=String(f.id),key=booking(f),odds=f.odds.slice(),stamp=f.asof
  const side=x=>j?1-x:x
  const p=side(m.p),low=Math.max(0,p-m.margin)
  const counts=m.counts,match=f.a+' vs '+f.b
  function details(){
   const live=slate(Date.now()).get(event)
   if(!live||booking(live)!==key)return notify('This matchup changed. Refresh the fight card.')
   pickCard(live.event,live.id)
  }
  function add(){
   const now=Date.now(),live=slate(now).get(event)
   if(!live||booking(live)!==key||!priced(live)||!recent(stamp,now)||!recent(live.asof,now)||
    live.odds.some((o,i)=>o!==odds[i])||board.origin==='saved'||live.saved){
    return notify('The fight or price changed or expired. Refresh and review the new line.')
   }
   const check=assess(live)
   if(!check||side(check.p)!==p||check.margin!==m.margin)return notify('The estimate changed. Review the updated pick.')
   if(logged(live))return notify('An open ticket already covers this matchup.')
   if(inSlip(live))return notify('This fight is already on your slip. Remove that selection before adding another.')
   const quote={book:'DraftKings',odds:odds[j],asof:live.asof}
   const leg=ProfitDesk.single(live,j,quote,0,p).legs[0]
   slip.push({...leg,book:quote.book,manual:false})
   quoted=''
   switchBets('Slip')
  }
  return {event,key:j===0?'a':'b',home:f.a,away:f.b,label:j?f.b:f.a,market:'Moneyline',match,start:f.date,asof:stamp,price:odds[j],p,low,push:0,
   n:Math.min(...counts),reason:'Round model '+pct(side(m.raw))+' vs. '+pct(side(m.market))+' from odds with the margin removed. '+counts[j]+' vs. '+counts[1-j]+' measured UFC fights.',
   add,details,inSlip:inSlip(f),logged:logged(f)}
 }
 function view(){
  const now=Date.now(),rows=[]
  let upcoming=0,quotes=0,fresh=0
  for(const f of slate(now).values()){
   if(!f)continue
   upcoming++
   if(!priced(f))continue
   quotes++
   if(!recent(f.asof,now)||board.origin==='saved'||f.saved)continue
   fresh++
   const m=assess(f)
   if(m)rows.push(candidate(f,0,m),candidate(f,1,m))
  }
  const emptyReason=fresh&&!rows.length?'A pick needs a supported two-sided line, a three- or five-round matchup and at least three measured UFC fights per fighter.':''
  return TopPlays.view({league:'UFC',leagueId:'ufc',rows,checked:board.updated,upcoming,priced:quotes,fresh,emptyReason,
   refresh:()=>refresh(true),browse:()=>go('markets')})
 }
 return {view,assess}
})()
