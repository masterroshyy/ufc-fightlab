// Single pre-fight interface for both training, historical replay and live scenarios.
// Every historical measurement is reached by traversing the fighter's prior bouts.
// The dictionary of round rows can contain future fights but is never iterated.
const Endurance=(()=>{
 const {sum,dot,sig}=Model
 const clip=(x,h=2.5)=>Math.min(h,Math.max(-h,x)),ratio=(x,y)=>y?x/y:null
 const log=x=>Math.log(Math.max(x,1e-10))
 const bucket=()=>({min:0,attempts:0,ref:0,net:0,ctrl:0,known:0,td:0,head:0,won:0,lost:0,fights:0})
 function profile(z,rounds){
  const s=z.s,early=bucket(),late=bucket(),deep=bucket(),each=Array.from({length:5},bucket)
  let count=0
  for(const b of z.bouts){
   const f=b.f,rs=rounds?.[f.id]
   if(!rs||rs.length!==f.r||![3,5].includes(f.n)||f.r>f.n||f.sec!==300*(f.r-1)+f.t)continue
   const side=+(z.i!==f.a),[x,y]=[rs[0]?.[side],rs[0]?.[1-side]]
   if(!x||!y)continue
   let hasLate=false,hasDeep=false
   for(let i=0;i<f.r;i++){
    const [u,v]=[rs[i]?.[side],rs[i]?.[1-side]],min=i+1===f.r?f.t/60:5
    if(!u||!v||!min)continue
    count++
    if(i===0){early.min+=min;early.attempts+=u[2];continue}
    hasLate=true;if(i>=3)hasDeep=true
    for(const h of [late,each[i],...(i>=3?[deep]:[])]){
     // Compare R1 of the very same fight, weighted by actual late exposure.
     h.min+=min;h.attempts+=u[2];h.ref+=x[2]*min/5
     h.net+=u[1]-v[1]-(x[1]-y[1])*min/5
     h.td+=u[5]-v[5]-(x[5]-y[5])*min/5
     h.head+=v[10]-y[10]*min/5
     if([u[9],v[9],x[9],y[9]].every(Number.isFinite)){
      h.ctrl+=u[9]-v[9]-(x[9]-y[9])*min/5;h.known+=60*min
     }
    }
   }
   for(const h of [...(hasLate?[late]:[]),...(hasDeep?[deep]:[])]){
    h.fights++;h.won+=+(b.res===1);h.lost+=+(b.res===-1)
   }
  }
  const observed={pace:ratio(early.attempts,early.min),retention:ratio(late.attempts,late.ref),
   lateNet:ratio(late.net,late.min),ctrlChange:ratio(late.ctrl,late.known),
   kdRate:ratio(s.y[0]*15,s.min),koLoss:s.loss[0],n:s.n,minutes:s.min,rounds:count,
   lateFights:late.fights,deepFights:deep.fights,lateMinutes:late.min,deepMinutes:deep.min}
  const adjusted=h=>[
   // Each delta shrinks to zero. Include relative and absolute pace retention.
   (h.attempts-h.ref)/(h.ref+220)*3,(h.attempts-h.ref)/(h.min+25)/3,
   h.net/(h.min+25)/1.6,h.ctrl/(h.known+1500)*3,h.td*5/(h.min+25),h.head/(h.min+25)/1.4
  ].map(v=>clip(v))
  const pace=clip((early.attempts-8*early.min)/(early.min+18)/3)
  const k=s.w+s.l
  const durability=[(s.y[0]-.022*s.min)*15/(s.min+40)*2,(s.loss[0]-.15*k)*4/(k+7),
    (s.y[10]-2.2*s.min)/(s.min+40)/1.5, (s.loss[1]-.08*k)*5/(k+7)].map(v=>clip(v))
  const distance=[clip(Math.log1p(deep.min/10)),(late.won-late.lost)/(late.fights+5),(deep.won-deep.lost)/(deep.fights+4)]
  return {observed,pace,durability,distance,late:adjusted(late),deep:adjusted(deep),each:each.map(adjusted)}
 }
 const subtract=(a,b)=>a.map((v,i)=>v-b[i])
 function stage(x,i){
  if(!i)return x.late.map(()=>0)
  return x.late.map((v,k)=>clip((i>=3?.65:.8)*v+.2*x.each[i][k]+(i>=3?.35*x.deep[k]:0)))
 }
 // Same coefficients for either side. Four competing stoppages share one
 // softmax with survival. A fifth outcome (survival) has log weight zero.
 function design(pair,base,n,omit=''){
  const five=+(n===5),ps=[base.p,1-base.p],m=base.m
  const block=(name,arr)=>omit===name?arr.map(()=>0):arr
  const phys=pair.map(x=>{
   const group=v=>[...block('pace',v.slice(0,2)),...block('late',v.slice(2))]
   return {...x,pace:omit==='pace'?0:x.pace,durability:block('durability',x.durability),
    distance:block('late',x.distance),late:group(x.late),deep:group(x.deep),each:x.each.map(group)}
  })
  const moves=(base.weight?.vectors||[Array(8).fill(0),Array(8).fill(0)]).map(a=>block('weight',a))
  const dec=phys.map((x,j)=>[
   log(ps[j]),log(m[j][2]),five*log(ps[j]),
   x.pace,...x.late,...x.durability,...x.distance,
   ...x.late.map(v=>five*v),...x.deep.map(v=>five*v),...x.distance.map(v=>five*v),five*x.pace,...moves[j],five*moves[j][0],five*moves[j][1]
  ])
  const rows=Array.from({length:n},(_,i)=>{
   const depth=i/4,after=+(i>0),deep=+(i>=3)
   return phys.flatMap((x,j)=>{
    const y=phys[1-j],diff=subtract(stage(x,i),stage(y,i))
    return [0,1].map(k=>{
     const lp=log(ps[j]),lm=log(m[j][k])
     return {offset:lp+lm-log(n),x:[
      1,after,+(i===2),deep,+(i===4),five,five*after, // round-specific intercepts
      lp,lm,depth*lp,depth*lm,
      x.pace,y.pace,depth*x.pace,depth*y.pace,depth*(x.pace-y.pace)*(x.pace+y.pace),
      ...y.durability,...y.durability.map(v=>depth*v),...x.durability,
      ...diff,...diff.map(v=>depth*v),...subtract(x.distance,y.distance).map(v=>depth*v),
      depth*y.pace*(diff[0]+diff[1])/2,depth*x.pace*(y.durability[0]+y.durability[1])/2,
      ...moves[j],...moves[1-j],depth*(moves[j][0]-moves[1-j][0]),depth*(moves[j][1]-moves[1-j][1])
     ]}
    })
   })
  })
  const dx=subtract(...dec)
  return {rows,decision:{offset:dx[0]+dx[1],x:dx}}
 }
 function predict(pair,base,n,fit,cfg={},omit=''){
  // In the open-weight transfer use the mass gap instead of the learned
  // common-limit features. Otherwise the historical scale effect appears twice.
  const road=base.weight?.road
  const inputs=road?{...base,weight:null}:base
  const data=design(pair,inputs,n,omit),{u=0,v=0,t=0}=cfg
  // Mass sensitivity is reserved for explicit unequal-weight scenarios.
  // It is never part of the equal-limit historical replay.
  const mass=omit==='weight'||road?0:(base.weight?.massEffect||0)
  const {tilt:scenarioShift=0,rate=0,late=0}=cfg.conditions||{}
  const hazards=data.rows.map((row,i)=>{
   let w=row.map(({x,offset},j)=>Math.exp(clip(offset+dot(x,fit.stop[j%2])+(j<2?1:-1)*mass*(j%2?.38:.55)+.65*t+rate+(j<2?1:-1)*late*i/(n-1)+(j<2?-1:1)*.45*(j%2?v:u),14)))
   w.push(1)
   const total=sum(w);return w.map(v=>v/total)
  })
  let decision=sig(data.decision.offset+dot(data.decision.x,fit.decision)+mass-.4*(u+v)+late)
  // Reweight all paths finishing with fighter A by exp(shift), once.
  // The backward normalizer of a continuation is the expected terminal
  // weight of the next round. This keeps P(method,round | winner) fixed.
  // The external study gives no time-specific UFC hazards. Simulating
  // these transformed hazards reproduces the adjusted outcome exactly.
  if(road&&omit!=='weight'||scenarioShift){
   const tilt=Math.exp((road&&omit!=='weight'?road.shift:0)+scenarioShift)
   let z=tilt*decision+1-decision
   decision=decision*tilt/z
   for(let i=n-1;i>=0;i--){
    const h=hazards[i]
    const row=[h[0]*tilt,h[1]*tilt,h[2],h[3],h[4]*z]
    z=sum(row)
    hazards[i]=row.map(v=>v/z)
   }
  }
  const remaining=Array(n),methods=[0,0,0],timing=[],wins=[[0,0,0],[0,0,0]]
  let alive=1,p=decision
  for(let i=n-1;i>=0;i--){
   const h=hazards[i];p=remaining[i]=h[0]+h[1]+h[4]*p
  }
  for(const h of hazards){
   for(let j=0;j<4;j++)wins[j>>1][j%2]+=alive*h[j]
   timing.push(alive*(1-h[4]));alive*=h[4]
  }
  wins[0][2]=alive*decision;wins[1][2]=alive*(1-decision)
  for(let k=0;k<3;k++)methods[k]=wins[0][k]+wins[1][k]
  return {p,decision,hazards,remaining,methods,timing,wins,profiles:pair.map(x=>x.observed)}
 }
 return {profile,design,predict}
})()
