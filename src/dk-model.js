// Card-local DraftKings cash tickets. Only winner forecasts have a historical
// pricing blend. Props and parlay products are exploratory, not validated edges.
const DKModel=(()=>{
 const code=(id,j,method)=>[id,j,method].join(':')
 const product=(legs,key)=>legs.reduce((a,l)=>a*l[key],1)
 const cache=new WeakMap()
 function prediction(f){
  const key=[f.id,f.aid,f.bid,f.a,f.b,f.date,f.division,f.rounds].join('|'),old=cache.get(f)
  if(old&&old.key===key&&old.roster===roster&&old.rounds===roundDB)return old.m
  const m=forecast(f)
  cache.set(f,{key,roster,rounds:roundDB,m})
  return m
 }
 // Strictly exceed break-even at the lower stress probability. Display a
 // whole American price. Exact cents and minimum stakes are checked separately.
 function target(p){
  if(!(p>0&&p<1))return null
  const h=100*(1-p)/p
  let n=p<=.5?Math.floor(h)+1:-Math.max(100,Math.ceil(10000/h)-1)
  n=Math.max(-100000,n)
  if(n===-100)n=100
  while(n<=100000&&p*dec(n)<=1+1e-12)n=n===-101?100:n+1
  return n>100000?null:n
 }
 const unique=legs=>new Set(legs.flatMap(l=>[String(l.aid),String(l.bid)])).size===2*legs.length
 const order=(x,y)=>y.growth-x.growth||(y.stress??-2)-(x.stress??-2)||y.p-x.p
 function build(fights,bankroll,quotes,openIds=new Set(),overrides={},winnerCutoff=null){
  const candidates=[],singles=[],props=[],watch=[],doubles=[],trebles=[],picks=[]
  const now=Date.now(),available=Number.isFinite(bankroll)&&bankroll>0?Math.floor(bankroll*100+1e-7):0
  const seen=new Set(),conflicts=new Set(),prices=new Map(),eligibles=new Map()
  const evidence=ValueScreen.evidence()
  const fit=evidence?.n?evidence.fit:null
  const open=new Set([...openIds].map(String))
  const busy=new Set(fights.filter(f=>open.has(String(f.id))).flatMap(f=>[String(f.aid),String(f.bid)]))
  for(const f of fights){
   if(!f?.id||!f.aid||!f.bid||String(f.aid)===String(f.bid)||!roundDB||!(Date.parse(f.date)>now)||![3,5].includes(f.rounds))continue
   const id=String(f.id)
   if(seen.has(id)){eligibles.delete(id);continue}
   seen.add(id)
   if(open.has(id)||busy.has(String(f.aid))||busy.has(String(f.bid)))continue
   const z=sides(f)
   if(z[0]===z[1]||z.some(t=>!(t?.s?.n>=3)))continue
   eligibles.set(id,f)
  }
  for(const q of quotes||[]){
   if(!q||q.book!=='DraftKings'||!MoneyMath.valid(q.odds)||!MoneyMath.fresh(q.asof,now))continue
   const f=eligibles.get(String(q.id))
   if(!f||f.id!==q.id||q.aid!==f.aid||q.bid!==f.bid||!Number.isInteger(q.method)||!Number.isInteger(q.j))continue
   const k=code(f.id,q.j,q.method)
   if(prices.has(k))conflicts.add(k)
   prices.set(k,q)
  }
  for(const k of conflicts)prices.delete(k)
  function ticket(legs){
   const key=legs.map(l=>l.key).sort().join('|')
   const parlay=legs.length>1,prop=legs.some(l=>l.method!==-1)
   const manual=parlay&&overrides?.[key]
   const confirmed=!!(manual&&MoneyMath.valid(manual.odds)&&MoneyMath.fresh(manual.asof,now)&&(!manual.book||manual.book==='DraftKings'))
   const estimated=parlay&&!confirmed
   const p=product(legs,'p'),raw=product(legs,'raw'),low=product(legs,'stress')
   const d=confirmed?dec(manual.odds):legs.every(l=>l.odds!=null)?product(legs,'d'):null
   const odds=confirmed?manual.odds:parlay?american(d):legs[0].odds
   const roi=d==null?null:d*p-1,stress=d==null?null:d*low-1
   // A confirmed quote is not evidence of model accuracy. Winner calibration
   // cannot qualify conditional method estimates or a product of probabilities.
   const paperOnly=parlay||prop
   const calibrated=!paperOnly&&legs.every(l=>l.calibrated)
   const minOdds=target(low)
   const fraction=parlay?1/16:prop?1/8:1/4
   // For small banks a $1 minimum may fit a full risk-adjusted stake.
   // Lift only the cap, never round a lower Kelly stake up to $1.
   const base=parlay?.0025:prop?.005:.01
   const limit=available?Math.min(.01,Math.max(base,100/available)):0
   let reason=paperOnly?'Paper only · experimental':!d?'Watch for a price':!calibrated?'Needs both moneylines and calibration':estimated?'Check the combined DraftKings price':stress<=1e-12?'No edge after stress':!available?'Enter a bankroll':''
   const amount=reason?0:Math.floor(available*Math.min(limit,fraction*stress/(d-1))+1e-9)
   const win=amount>0?MoneyMath.gain(amount,odds):0
   if(!reason&&amount<100)reason='Below the $1 minimum'
   if(!reason&&low*win<=(1-low)*amount)reason='No edge after rounding'
   const standalone=reason?0:amount/100
   const growth=standalone?low*Math.log1p(win/available)+(1-low)*Math.log1p(-amount/available):0
   const asof=legs.map(l=>l.asof).concat(confirmed?[manual.asof]:[]).filter(Boolean).sort((x,y)=>Date.parse(x)-Date.parse(y))[0]||null
   return {key,legs,p,raw,low,d,odds,roi,stress,estimated,confirmed,paperOnly,calibrated,minOdds,reason,standalone,growth,win,stake:0,ev:0,asof,book:'DraftKings'}
  }
  const byKey=new Map(),pool=[]
  for(const f of eligibles.values()){
   const m=prediction(f)
   if(!(m?.p>0&&m.p<1))continue
   const get=(j,method)=>prices.get(code(f.id,j,method))
   const ml=[get(0,-1),get(1,-1)],a=ml[0]&&dec(ml[0].odds),b=ml[1]&&dec(ml[1].odds)
   const calibrated=!!(fit&&a&&b&&1/a+1/b>=1-1e-10)
   const {p,margin}=calibrated?ValueScreen.estimate({raw:m.p,market:b/(a+b)},fit):{p:m.p,margin:.05}
   const priced=[]
   function add(j,method,name,chance,raw){
    if(!(chance>0&&chance<1&&raw>0&&raw<1))return
    const q=get(j,method)

    const stress=Math.max(0,chance-Math.max(margin,method===-1?.05:.075))
    const leg={f,key:code(f.id,j,method),id:f.id,aid:f.aid,bid:f.bid,a:f.a,b:f.b,event:f.event,date:f.date,rounds:f.rounds,
     j,method,name,other:j===0?f.b:j===1?f.a:f.a+' vs '+f.b,odds:q?.odds??null,asof:q?.asof??null,source:q?.source??'',direct:method===-1&&q?.source&&q.source===f.source&&q.asof===f.asof&&q.odds===f.odds?.[j]?f.dkLinks?.[j]||'':'',book:'DraftKings',
     p:chance,raw,stress,calibrated,d:q?dec(q.odds):null}
    const t=ticket([leg])
    if(method>=-1&&method<=2&&t.minOdds)candidates.push(t)
    if(!q&&method===-1)return
    if(!q){if(t.minOdds!=null)watch.push(t);return}
    byKey.set(leg.key,leg)
    priced.push(t)
    ;(method===-1?singles:props).push(t)
   }
   for(const j of [0,1]){
    const w=j?1-p:p,raw=j?1-m.p:m.p,n=j?f.b:f.a
    add(j,-1,n,w,raw)
    for(const k of [0,1,2])add(j,k,n+' · '+propNames[k],w*m.m[j][k],raw*m.m[j][k])
    const stop=m.m[j][0]+m.m[j][1]
    add(j,3,n+' · Win by stoppage',w*stop,raw*stop)
    let live=1
    for(const [i,h] of m.hazards.entries()){
     const density=live*(h[j*2]+h[j*2+1])
     add(j,10+i,n+' · Finish in R'+(i+1),w*density/raw,density)
     live*=h[4]
    }
   }
   const goes=p*m.m[0][2]+(1-p)*m.m[1][2]
   const raw=m.p*m.m[0][2]+(1-m.p)*m.m[1][2]
   add(2,4,'Goes the distance',goes,raw)
   add(2,5,'Ends inside distance',1-goes,1-raw)
   // Compare a value and a higher-hit-rate leg from each bout. Avoid the
   // combinatorial explosion of multiplying every low-probability round prop.
   const lines=priced.filter(t=>t.calibrated&&t.p>=.2)
   if(lines.length){
    const value=lines.sort(order)[0],likely=lines.sort((a,b)=>b.p-a.p)[0]
    pool.push([...new Set([value,likely])].map(t=>t.legs[0]))
   }
  }
  const combinations=new Set()
  function combine(legs){
   if(!unique(legs)||!legs.every(l=>l.event===legs[0].event))return
   const key=legs.map(l=>l.key).sort().join('|')
   if(combinations.has(key))return
   combinations.add(key)
   ;(legs.length===2?doubles:trebles).push(ticket(legs))
  }
  for(let i=0;i<pool.length;i++)for(let j=i+1;j<pool.length;j++){
   for(const a of pool[i])for(const b of pool[j]){
    combine([a,b])
    for(let k=j+1;k<pool.length;k++)for(const c of pool[k])combine([a,b,c])
   }
  }
  for(const key of Object.keys(overrides||{})){
   const legs=key.split('|').map(k=>byKey.get(k))
   if([2,3].includes(legs.length)&&legs.every(Boolean))combine(legs)
  }
  const picked=new Set()
  const accepts=t=>winnerCutoff===null||t.legs.every(l=>l.method===-1&&l.raw>winnerCutoff)

  for(const t of [...singles,...props,...doubles,...trebles].filter(t=>t.standalone>0&&t.growth>0).sort(order)){
   const fighters=t.legs.flatMap(l=>[String(l.aid),String(l.bid)])
   if(!accepts(t)){t.reason='Outside winner filter';continue}
   if(fighters.some(id=>picked.has(id))||picks.length===3){t.reason='Alternative only';continue}
   fighters.forEach(id=>picked.add(id))
   t.stake=t.standalone
   t.ev=(t.p*t.win-(1-t.p)*Math.round(100*t.stake))/100
   picks.push(t)
  }
  const compact=rows=>rows.sort((a,b)=>+(b.stake>0)-+(a.stake>0)||+b.confirmed-+a.confirmed||order(a,b)).slice(0,12)
  return {candidates:candidates.filter(accepts),singles:compact(singles),props:compact(props),doubles:compact(doubles),trebles:compact(trebles),
   watch:watch.sort((a,b)=>b.p-a.p).slice(0,12),picks,eligible:eligibles.size,conflicts:conflicts.size}
 }
 return {build}
})()
