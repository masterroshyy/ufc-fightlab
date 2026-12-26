// One observation per top selection. Rebuild from the current grade per event,
// never from page visits. The raw probability prevents a feedback loop.
const IRLLearn=(()=>{
 const counted=r=>!r.benchmark&&!r.secondary&&Number.isFinite(r.p)&&r.p>=0&&r.p<=1&&['hit','miss'].includes(r.status)
 function train(events,prior){
  const report=prior?JSON.parse(JSON.stringify(prior)):{markets:{},n:0,totalEvents:0}
  for(const event of events){
   if(!event.settledAt||!(Date.parse(event.capturedAt)<Date.parse(event.start))||Date.parse(event.start)>Date.now())continue
   const seen=new Set()
   for(const r of event.rows||[]){
    if(!counted(r)||!r.market)continue
    if(!Object.hasOwn(report.markets,r.market))report.markets[r.market]={n:0,hits:0,expected:0,rawExpected:0,events:0}
    const x=report.markets[r.market]
    x.n++;x.expected+=r.p;x.rawExpected+=Number.isFinite(r.raw)?r.raw:r.p
    x.hits+=Number(r.status==='hit')
    if(!seen.has(r.market))x.events++
    seen.add(r.market);report.n++
   }
   if(seen.size)report.totalEvents++
  }
  return report
 }
 function change(report,market){
  const m=report?.markets?.[market]
  if(!(m?.n>=10&&m.events>=3))return 0
  // Regression to zero with prior weight of 60 observations and a hard cap.
  return Math.max(-.05,Math.min(.05,(m.hits-(m.rawExpected??m.expected))/(m.n+60)))
 }
 function adjust(report,market,p){
  const delta=change(report,market)
  if(!delta||!Number.isFinite(p)||p<=0||p>=1||p===.5)return p
  return p<.5?1-adjust(report,market,1-p):Math.min(.999,Math.max(.5,p+delta))
 }
 function vector(report,market,probs){
  const d=change(report,market)
  const top=Math.max(...probs),i=probs.indexOf(top),other=1-top
  if(!d||top>=1||top<=0||probs.lastIndexOf(top)!==i||Math.abs(1-probs.reduce((a,b)=>a+b,0))>.00001)return probs.slice()
  const runner=Math.max(...probs.filter((_,j)=>j!==i))
  const next=Math.min(.999,Math.max(runner/(runner+other)+1e-10,top+d))
  return probs.map((v,j)=>j===i?next:v*(1-next)/other)
 }
 return {counted,train,change,adjust,vector}
})()
