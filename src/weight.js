// The UFC standard class cap is a label. It is never used as a recorded scale reading.
// https://www.ufc.com/news/understanding-ufc-weight-classes-and-weigh-ins
const FightWeight=(()=>{
 const caps=[115,125,135,145,155,170,185,205,265]
 const names=['Strawweight','Flyweight','Bantamweight','Featherweight','Lightweight','Welterweight','Middleweight','Light Heavyweight','Heavyweight']
 const limit=d=>caps[names.findIndex(n=>String(d||'').replace(/^(women.?s|w)\s+/i,'').trim().toLowerCase()===n.toLowerCase())]??null
 const female=d=>/^(women.?s|w)\s+/i.test(d||'')
 function step(p){
  if(!p)return null
  if(p<=115)return 0
  const i=caps.findIndex(v=>v>=p)
  return i<0?8:i-1+(p-caps[i-1])/(caps[i]-caps[i-1])
 }
 function history(z,fallback=null,scales={}){
  const prior=z.bouts.map(b=>limit(b.f.div)).filter(Boolean).reverse()
  const usual=prior[1]&&prior[1]===prior[2]?prior[1]:prior[0]||limit(fallback)
  const recent=z.bouts.filter(b=>limit(b.f.div)).reverse().slice(0,3)
  const readings=[]
  for(const b of recent){
   const data=scales[b.f.id]
   if(data&&limit(b.f.div)===usual&&data[+(b.f.a!==z.i)]>0)
    readings.push({date:b.date,value:data[+(b.f.a!==z.i)],url:data[2]})
  }
  const w=readings.map(x=>x.value).sort((a,b)=>a-b)
  return {prior,usual,readings,median:w.length===3?w[1]:w.length?(w[0]+w.at(-1))/2:null}
 }
 function context(history,cap){
  const usual=history.map(x=>x.usual)
  const change=usual.map(u=>u&&cap?step(cap)-step(u):0)
  // Estimate class transitions and relative changes separately. A move to
  // heavyweight counts as one class, never as a mandatory 60 lb gain.
  const vectors=history.map(({prior,usual:u},j)=>{
   const v=Math.max(-1,Math.min(1,change[j]))
   const exp=prior.slice(0,8).filter(k=>k===cap).length
   const fresh=cap&&prior[0]?(prior[0]===cap?0:Math.sign(step(cap)-step(prior[0]))):0
   const relative=cap&&u?Math.max(-1.25,Math.min(1.25,Math.log(cap/u)*10)):0
   return [Math.max(0,v),Math.max(0,-v),relative,fresh,Math.abs(v)/(1+exp),Math.abs(v)*+(cap===265||u===265)]
  })
  const gap=usual[0]&&usual[1]?step(usual[0])-step(usual[1]):0
  const medians=history.map(x=>x.median)
  const d=medians.every(Boolean)?Math.max(-1.25,Math.min(1.25,10*Math.log(medians[0]/medians[1]))):0
  vectors.forEach((x,j)=>x.push((j?-1:1)*Math.sign(gap),(j?-1:1)*d))
  return {limit:cap,usual,change,vectors,gap,medians,history}
 }
 // Caton et al., Human Nature, doi:10.1007/s12110-024-09473-7,
 // Study 2. This is an exploratory transport from 44 ROAD FC fights,
 // not a fitted coefficient for UFC bookings at the same limit.
 function openEstimate(inputs){
  if(!Array.isArray(inputs)||inputs.length!==2||!inputs.every(x=>Number.isFinite(x)&&x>0))return null
  const raw=(inputs[0]-inputs[1])*.45359237
  const guard=16.85+2*13.10 // guard extreme extrapolation at study mean gap + 2 SD
  const kg=Math.min(guard,Math.max(-guard,raw))
  const beta=Math.log(1.06)
  const se=beta/2.52 // Wald approximation from rounded study statistics
  const shift=kg*beta
  const radius=Math.abs(kg)*1.96*se
  return {raw,kg,guard,clamped:raw!==kg,beta,shift,lo:shift-radius,hi:shift+radius}
 }
 return {caps,names,limit,female,step,history,context,openEstimate}
})()
