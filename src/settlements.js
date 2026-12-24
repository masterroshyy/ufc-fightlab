// Hypothetical cash markets only. The exhaustive cases are settlement classes,
// not equiprobable simulations, and all books are assumed to grade identically.
const Settlement=(()=>{
 const fail=msg=>{throw new Error(msg)}
 const integer=value=>typeof value==='number'?value:typeof value==='string'&&/^[+-]?\d+$/.test(value.trim().replace('−','-'))?Number(value.trim().replace('−','-')):NaN
 const cents=n=>{
  const x=Number(n)*100,k=Math.round(x)
  if(!Number.isSafeInteger(k)||k<1||Math.abs(k-x)>1e-6)fail('Each ticket needs a positive cash stake in whole cents.')
  return k
 }
 const money=k=>k/100
 // Carry American odds as exact fractions until gross returns are rounded down.
 const one=[1n,1n],mul=([a,b],[c,d])=>[a*c,b*d]
 function price(v){
  const n=integer(v)
  if(!Number.isSafeInteger(n)||Math.abs(n)<100)return null
  const x=BigInt(Math.abs(n))
  return n>0?[x+100n,100n]:[x+100n,x]
 }
 function decimal(v){
  const d=Number(v)
  if(!(d>1&&d<Number.MAX_SAFE_INTEGER))fail('The combined decimal price must be greater than 1.')
  const [a,f='']=String(d).split('.')
  return [BigInt(a+f),10n**BigInt(f.length)]
 }
 function cash(stake,[a,b]){
  const gross=Number(BigInt(stake)*a/b)
  if(!Number.isSafeInteger(gross))fail('Return exceeds the calculator’s exact cent range.')
  return gross
 }
 function normalize(leg){
  const id=leg?.id
  if(!['string','number'].includes(typeof id)||!String(id).trim()||(typeof id==='number'&&!Number.isSafeInteger(id)))fail('Each leg needs a fight identifier.')
  const method=integer(leg.method??-1),j=integer(leg.j)
  if(![-1,0,1,2,3,4,5,10,11,12,13,14].includes(method))fail('Only two-way moneylines, winning methods, finish rounds and distance props are supported.')
  if(method===4||method===5?j!==2:j!==0&&j!==1)fail('A leg is missing its fighter or distance selection.')
  const status=String(leg.status??'pending').toLowerCase()
  if(!['pending','won','lost','void'].includes(status))fail('Select pending, won, lost or void for each leg.')
  const rounds=leg.rounds==null?null:integer(leg.rounds)
  if(method>=10&&(![3,5].includes(rounds)||method-9>rounds))fail('A finish-round bet needs a valid scheduled fight length and round.')
  return {id:String(id).trim(),method,j,status,rounds,rate:price(leg.odds)}
 }
 // Each distinct pending fight has a single shared result across all tickets.
 function possibilities(id,legs){
  const opts=[],props=legs.some(l=>l.method>=0)
  const distance=legs.some(l=>[4,5].includes(l.method))
  const roundLines=legs.filter(l=>l.method>=10)
  const rounds=roundLines[0]?.rounds||null
  if(rounds&&legs.some(l=>l.rounds!=null&&l.rounds!==rounds))fail('Round counts disagree for the same fight.')
  function add(code,label,j=null,method=-1,round=null,full=false){
   opts.push({id,code,label,j,method,round,full,decisive:j!==null})
  }
  for(const [j,side] of ['A','B'].entries()){
   if(!props){add(side,side+' wins',j);continue}
   for(const [method,tag,label] of [[0,'KO','KO/TKO'],[1,'SUB','submission'],[2,'DEC','decision'],[3,'DQ','DQ']]){
    if(rounds&&method!==2){
     for(let r=1;r<=rounds;r++)add(side+'_'+tag+'_R'+r,side+' by '+label+' · R'+r,j,method,r)
    }else add(side+'_'+tag,side+' by '+label,j,method,null,method===2)
   }
   if(distance)add(side+'_TECH',side+' by early technical decision',j,2)
  }
  add('draw','Draw',null,-1,null,true)
  if(distance)add('draw_early','Early technical draw')
  add('nc','No contest')
  add('void','Void / cancellation')
  return opts
 }
 // +1 win, 0 void/push, -1 loss. Named methods lose on a draw. A DQ
 // counts in KO/TKO/DQ. Technical decisions are separate for distance bets.
 function grade(l,o){
  if(o.code==='void'||o.code==='nc')return 0
  if(l.method===4||l.method===5)return o.full===(l.method===4)?1:-1
  if(o.j==null)return l.method===-1?0:-1
  if(l.j!==o.j)return -1
  if(l.method===-1)return 1
  if(l.method>=10)return o.round===l.method-9?1:-1
  if(l.method===3)return [0,1,3].includes(o.method)?1:-1
  return l.method===o.method||l.method===0&&o.method===3?1:-1
 }
 function evaluate(tickets){
  if(!Array.isArray(tickets))fail('Select tickets to evaluate.')
  const byFight=new Map(),pending=new Set(),warnings=[]
  let outlay=0
  const specs=tickets.map(t=>{
   if(!Array.isArray(t?.legs)||!t.legs.length)fail('Each ticket needs at least one leg.')
   const stake=cents(t.stake),legs=t.legs.map(normalize)
   if(new Set(legs.map(l=>l.id)).size!==legs.length)fail('Same-fight parlays require book-specific grading. Use one selection per fight on each ticket.')
   outlay+=stake
   for(const l of legs){
    if(l.status==='pending')pending.add(l.id)
    if(!byFight.has(l.id))byFight.set(l.id,[])
    byFight.get(l.id).push(l)
   }
   return {stake,legs,rate:t.d!=null&&t.d!==''?decimal(t.d):null}
  })
  if(pending.size>6)fail('Choose at most six unresolved fights per scenario comparison.')
  const states=[]
  for(const [id,legs] of byFight){
   const settled=legs.filter(l=>l.status==='won'||l.status==='lost')
   const options=possibilities(id,legs).filter(o=>settled.every(l=>grade(l,o)===(l.status==='won'?1:-1)))
   if(!options.length)fail('Leg results contradict each other for the same fight. Check the recorded winners.')
   if(pending.has(id))states.push({id,options})
  }
  let total=1
  const stride=[]
  for(let i=states.length-1;i>=0;i--){
   stride[i]=total
   total*=states[i].options.length
  }
  const positions=new Map(states.map((s,i)=>[s.id,i]))
  const transitions=states.map(()=>[])
  let worstGross=0,override=false
  for(const [index,t] of specs.entries()){
   const live=t.legs.filter(l=>l.status==='pending'),lost=t.legs.some(l=>l.status==='lost')
   const knownVoid=t.legs.some(l=>l.status==='void')
   const allPriced=t.legs.every(l=>l.rate)
   if(!lost&&t.legs.some(l=>l.status!=='void'&&!l.rate)&&!(t.rate&&t.legs.length===1))
    fail('Enter valid American odds on each parlay leg so partial refunds can be priced.')
   const ordinary=allPriced?t.legs.reduce((r,l)=>mul(r,l.rate),one):null
   if(t.rate&&ordinary){
    const [a,b]=ordinary,[p,q]=t.rate
    const diff=a*q-b*p
    // Ignore binary representation error in a quoted product of leg prices.
    if((diff<0n?-diff:diff)*100000000000000n<=a*q)t.rate=ordinary
   }
   const special=t.rate&&t.rate!==ordinary
   if(special&&t.legs.length>1&&!lost&&(knownVoid||live.length))override=true
   t.last=-1
   if(!lost)for(const l of live){
    const i=positions.get(l.id)
    t.last=Math.max(t.last,i)
    transitions[i].push({index,grades:states[i].options.map(o=>grade(l,o))})
   }
   // A mask lists voided pending fights. -1 is an already lost ticket.
   const cache=new Map()
   t.payout=mask=>{
    if(lost||mask<0)return {gross:0,estimated:false}
    if(cache.has(mask))return cache.get(mask)
    const active=t.legs.filter(l=>l.status==='won'||l.status==='pending'&&!(mask&(1<<positions.get(l.id))))
    const full=active.length===t.legs.length
    const r=full&&t.rate?t.rate:active.reduce((rate,l)=>mul(rate,l.rate),one)
    const val={gross:cash(t.stake,r),estimated:!!(special&&!full&&active.length)}
    cache.set(mask,val)
    return val
   }
   worstGross+=Math.max(t.stake,t.payout(0).gross,ordinary&&!lost?cash(t.stake,ordinary):0)
  }
  if(!Number.isSafeInteger(worstGross))fail('Combined returns exceed the calculator’s exact cent range.')
  if(override)warnings.push('The quoted ticket price differs from the leg product. Partial refunds estimate the remaining payout without the override.')
  const next=(mask,grade,i)=>mask<0||grade<0?-1:grade===0?mask|(1<<i):mask
  function at(index){
   if(!Number.isInteger(index)||index<0||index>=total)throw new RangeError('Scenario index is outside this comparison.')
   const masks=specs.map(()=>0)
   const outcomes=states.map(({options},i)=>{
    const k=Math.floor(index/stride[i])%options.length
    for(const x of transitions[i])masks[x.index]=next(masks[x.index],x.grades[k],i)
    return options[k]
   })
   const results=specs.map((t,k)=>t.payout(masks[k]))
   const gross=results.reduce((p,v)=>p+v.gross,0)
   return {index,outcomes,returns:results.map(r=>money(r.gross)),gross:money(gross),net:money(gross-outlay),estimated:results.some(r=>r.estimated)}
  }
  function rows(start=0,limit=25){
   if(!Number.isInteger(start)||start<0||!Number.isInteger(limit)||limit<0||limit>1000)throw new RangeError('Use a nonnegative start and a page size up to 1,000.')
   return Array.from({length:Math.max(0,Math.min(limit,total-start))},(_,n)=>at(start+n))
  }
  // The table keeps all outcomes, but extremum searches need only distinct leg
  // grades. Process a ticket once at its last unresolved fight. Identical open
  // ticket masks share a subproblem, so independent fights do not multiply work.
  let payoffs=1
  const compact=states.map(({options},i)=>{
   const signatures=new Map()
   options.forEach((o,k)=>{
    const key=transitions[i].map(x=>x.grades[k]).join('/')
    if(!signatures.has(key))signatures.set(key,k)
   })
   payoffs*=signatures.size
   return Array.from(signatures.values())
  })
  const close=Array.from({length:states.length+1},()=>[])
  specs.forEach((t,k)=>close[t.last+1].push(k))
  const empty={gross:0,index:0}
  const less=(a,b)=>!b?a:!a||b.gross<a.gross?b:a
  const more=(a,b)=>!b?a:!a||b.gross>a.gross?b:a
  const join=(r,g,index,ticket=r?.ticket)=>r?{gross:r.gross+g,index:r.index+index,ticket}:null
  function closeTickets(i,masks){
   let gross=0,missing=null
   for(const k of close[i+1]){
    const paid=specs[k].payout(masks[k]).gross
    gross+=paid
    const diff=specs[k].stake-paid
    if(!missing||diff<missing.diff)missing={diff,ticket:k}
    masks[k]=0
   }
   return {gross,missing}
  }
  const memo=states.map(()=>new Map())
  function solve(i,masks){
   if(i===states.length)return {min:empty,max:empty,dm:empty,dx:empty,stress:null}
   const key=masks.join()
   if(memo[i].has(key))return memo[i].get(key)
   let min=null,max=null,dm=null,dx=null,stress=null
   for(const k of compact[i]){
    const m=masks.slice()
    for(const x of transitions[i])m[x.index]=next(m[x.index],x.grades[k],i)
    const idx=k*stride[i],{gross,missing}=closeTickets(i,m)
    const after=solve(i+1,m)
    min=less(min,join(after.min,gross,idx))
    max=more(max,join(after.max,gross,idx))
    if(states[i].options[k].decisive){
     dm=less(dm,join(after.dm,gross,idx))
     dx=more(dx,join(after.dx,gross,idx))
    }
    stress=less(stress,join(after.stress,gross,idx))
    if(missing)stress=less(stress,join(after.min,gross+missing.diff,idx,missing.ticket))
   }
   const ans={min,max,dm,dx,stress}
   memo[i].set(key,ans)
   return ans
  }
  const masks=specs.map(()=>0),fixed=closeTickets(-1,masks),res=solve(0,masks)
  const worst=at(res.min.index),best=at(res.max.index)
  const decisiveWorst=res.dm?at(res.dm.index):null,decisiveBest=res.dx?at(res.dx.index):null
  // Separate execution risk: refund one ticket while all others grade normally.
  const replacement=less(join(res.stress,fixed.gross,0),fixed.missing?join(res.min,fixed.gross+fixed.missing.diff,0,fixed.missing.ticket):null)
  const stress=replacement?at(replacement.index):null
  if(stress){
   stress.ticket=replacement.ticket
   stress.returns[stress.ticket]=money(specs[stress.ticket].stake)
   stress.gross=money(replacement.gross)
   stress.net=money(replacement.gross-outlay)
  }
  return {states,total,payoffs,stake:money(outlay),min:worst.net,max:best.net,worst,best,decisiveWorst,decisiveBest,stress,rows,at,warnings}
 }
 return {evaluate}
})()
