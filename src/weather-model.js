// Scenario assumptions. Do not fit these with today's forecast and replay them on prior games.
const WeatherModel=(()=>{
 const timed=new Set(['football','baseball','soccer','rugby','lacrosse','cricket','tennis','racing','golf'])
 const scored=new Set(['football','baseball','soccer','rugby','lacrosse'])
 const cap=(n,min,max)=>Math.min(max,Math.max(min,n))
 const aggregate=(rows,key,fn)=>{
  const vs=rows.map(r=>r[key])
  return vs.length&&vs.every(Number.isFinite)?fn(vs):null
 }
 function summary(rows=[]){
  const avg=vs=>vs.reduce((a,b)=>a+b,0)/vs.length,max=vs=>Math.max(...vs)
  return {wind:aggregate(rows,'wind',avg),temp:aggregate(rows,'temp',avg),mm:aggregate(rows,'mm',avg),chance:aggregate(rows,'chance',max),snow:aggregate(rows,'snow',max),gust:aggregate(rows,'gust',max)}
 }
 function roofFor(c,g){
  if(!timed.has(c.kind)&&!(c.kind==='hockey'&&g.indoor===false))return 'fixed'
  const match=WeatherVenues.find(g.venue||'',c.id)
  if(match)return match.roof
  if(g.indoor===true)return 'fixed'
  if(g.indoor===false||['golf','racing','rugby','lacrosse','cricket'].includes(c.kind))return 'open'
  return 'unknown'
 }
 function effect(kind,roof,reading,settings={}){
  const {wind,temp,mm}=reading,changes=[]
  const exposed=roof!=='fixed'&&(settings.roof||roof)==='open'
  const push=(label,value)=>{if(value)changes.push({label,value})}
  // Percent of both scoring means. No directional wind assumption for a baseball park.
  if(exposed){
   const breeze=cap((wind??0)-10,0,15),wet=cap((mm??0)/2,0,1)
   if(kind==='football'){
    push('Sustained wind',-.004*breeze)
    push('Precipitation',-.024*wet)
   }else if(kind==='baseball'){
    push('Air temperature',cap(((temp??70)-70)*.002,-.04,.04))
    if(['in','out'].includes(settings.direction))push('Field wind',cap(((wind??0)-5)*.002,0,.035)*(settings.direction==='in'?-1:1))
   }else if(['rugby','soccer','lacrosse'].includes(kind)){
    push('Strong wind',-.002*cap(breeze-5,0,10))
    push('Heavy precipitation',-.02*cap(((mm??0)-1)/3,0,1))
   }
  }
  const scale=1+changes.reduce((n,v)=>n+v.value,0)
  return {exposed,scale,changes,shift:Number.isFinite(settings.shift)?settings.shift:0}
 }
 function gaps(g,history,upcoming){
  return [g.a,g.b].map(side=>{
   const prior=x=>x.id!==g.id&&Date.parse(x.start)<Date.parse(g.start)&&[x.a,x.b].some(t=>String(t?.id)===String(side.id))
   const last=history.findLast(x=>prior(x)&&!x.dateOnly)
   if(!last||g.dateOnly)return null
   if(upcoming.some(x=>prior(x)&&x.state!=='post'&&Date.parse(x.start)>Date.parse(last.start)))return null
   const days=(Date.parse(g.start)-Date.parse(last.start))/86400000
   return days<=30?days:null
  })
 }
 return {timed,scored,summary,roofFor,effect,gaps}
})()
