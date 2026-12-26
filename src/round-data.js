// Per-fight statistics from UFCStats. Only compare rounds from the same bouts.
// A short stoppage is included in pace via pooled elapsed minutes, never as a full round.
const RoundEvidence=(()=>{
 function segment(z,from,to,rounds,fromBout=null){
  let x=0,y=0,time=0,td=0,against=0,ct=0,opp=0,known=0,cases=[],n=0
  for(const b of z.bouts){
   const f=b.f, rows=rounds[f.id]
   if(!rows||rows.length!==f.r||f.r<from||![3,5].includes(f.n)||f.sec!==300*(f.r-1)+f.t||fromBout&&!fromBout.has(f.id))continue
   const side=+(z.i!==f.a)
   let included=false
   for(let r=from;r<=Math.min(to,f.r);r++){
    const [u,v]=[rows[r-1][side],rows[r-1][1-side]]
    const t=r===f.r?f.t:300
    if(!u||!v||!t)continue
    x+=u[1];y+=v[1];td+=u[5];against+=v[5];time+=t;n++
    if(u[9]!=null&&v[9]!=null){known+=t;ct+=u[9];opp+=v[9]}
    included=true
   }
   if(included)cases.push(f.id)
  }
  return {time,n,cases,sl:time?x*60/time:null,sa:time?y*60/time:null,net:time?(x-y)*60/time:null,td:time?(td-against)*900/time:null,ctrl:known?(ct-opp)/known:null}
 }
 function summary(z,r,rounds){
  const late=segment(z,r,r,rounds),early=segment(z,1,1,rounds,new Set(late.cases))
  return {late,early,delta:late.net!=null&&early.net!=null?late.net-early.net:null}
 }
 function shared(a,b){
  let common=new Set(a.bouts.map(v=>v.opp))
  return Array.from(new Set(b.bouts.map(v=>v.opp).filter(i=>common.has(i)))).map(i=>({i,corners:[a,b].map(z=>z.bouts.filter(v=>v.opp===i).reverse())})).sort((a,b)=>b.corners.flat().map(x=>x.date).sort().at(-1).localeCompare(a.corners.flat().map(x=>x.date).sort().at(-1)))
 }
 return {segment,summary,shared}
})()
function deepMatchups(a,b){
 const vs=a.bouts.filter(bout=>bout.opp===b.i).reverse(),common=RoundEvidence.shared(a,b)
 const stamp=(z,r)=>'<button class="text" onclick="boutDetail(\''+r.f.id+'\','+z.i+')"><i class="mark '+result(r.res)+'">'+result(r.res)+'</i> '+esc(r.f.method)+' · R'+r.f.r+' · '+r.date.slice(0,4)+'</button>'
 const prior=vs.length?'<h4>Previous meetings</h4>'+grid(['Date','Result','Method','Time','Significant strikes','Takedowns'],vs.map(r=>[btn(when(r.date),"boutDetail('"+r.f.id+"',"+a.i+")",'text'),r.res?esc(last(r.res===1?a:b)):result(r.res),esc(r.f.method),'R'+r.f.r+' · '+dur(r.f.t),r.x?r.x[1]+' – '+r.y[1]:'—',r.x?r.x[5]+' – '+r.y[5]:'—'])):''
 const table=common.length?grid(['Shared UFC opponent',esc(a.name),esc(b.name)],common.map(({i,corners})=>[person(roster[i]),...corners.map((rows,j)=>rows.map(r=>stamp([a,b][j],r)).join('<br>'))]))+sub('Select a result to review round totals. Styles, dates and circumstances differ even against the same opponent.'):''
 return !prior&&!table?'':panel('Opponent history',prior+table)
}
let paceMetric='net',paceRequest=0
const paceMetrics={net:'Strike differential / min',sl:'Strikes landed / min',sa:'Strikes absorbed / min',td:'Takedown differential / 15 min',ctrl:'Control differential'}
function paceChart(a,b,rounds){
 const data=[a,b].map(z=>Array.from({length:5},(_,i)=>RoundEvidence.summary(z,i+1,rounds)))
 const series=data.map(side=>side.map(x=>x.late[paceMetric]))
 const values=series.flat().filter(Number.isFinite)
 if(!values.length)return note('No measured UFC rounds for this metric. Try another measure or review professional records.')
 const lo=Math.min(0,...values),hi=Math.max(0,...values),span=hi-lo||1
 const top=v=>16+(hi-v)*132/span,frac=paceMetric==='ctrl',fmt=x=>x==null?'—':frac?pct(x,0):N(x,2),width=9
 const plot='<svg viewBox="0 0 530 182" role="img" aria-label="Round comparison for '+esc(paceMetrics[paceMetric])+'">'+[hi,(hi+lo)/2,lo].filter((v,i,r)=>r.indexOf(v)===i).map(v=>'<path stroke="#353842" stroke-dasharray="3 3" d="M55 '+top(v)+' H524"/><text x="48" y="'+(top(v)+4)+'" text-anchor="end">'+fmt(v)+'</text>').join('')+'<path stroke="#8c919b" d="M55 '+top(0)+' H524"/>'+[0,1,2,3,4].map(i=>{
  const x=100+94*i
  return '<text x="'+x+'" y="173" text-anchor="middle">R'+(i+1)+'</text>'+series.map((row,j)=>{
   const v=row[i],k=x+(j?1:-1)*(width+3),count=data[j][i].late.n
   if(v==null)return '<text x="'+k+'" y="93" text-anchor="middle">–</text>'
   return '<rect x="'+(k-width)+'" y="'+Math.min(top(v),top(0))+'" width="'+(2*width)+'" height="'+Math.max(1,Math.abs(top(v)-top(0)))+'" rx="2" opacity="'+(count>=3?1:.45)+'" fill="var(--'+(j?'p':'g')+')"><title>'+esc([a,b][j].name)+' · R'+(i+1)+' · '+fmt(v)+' in '+count+' bouts</title></rect>'
  }).join('')
 }).join('')+'</svg>'
 const detail=grid(['Round',esc(last(a)),esc(last(b)),'Bouts A / B','Minutes A / B'],series[0].map((x,i)=>['R'+(i+1),'<span class="green">'+fmt(x)+'</span>','<span class="purple">'+fmt(series[1][i])+'</span>',data.map(t=>t[i].late.n).join(' / '),data.map(t=>N(t[i].late.time/60,1)).join(' / ')]))
 const desc=data.map((side,j)=>{
   const z=[a,b][j],r=clocks.some(t=>t.len===5)&&side[4].late.n>=3?5:3,t=side[r-1],n=t.late.n
   if(n<3||t.late.time<300)return '<div><h4>'+esc(last(z))+'</h4>'+sub(n+' measured '+(n===1?'bout':'bouts')+' in round '+r+'. Too little evidence to judge how the striking margin changes.')+'</div>'
   return '<div><h4>'+esc(last(z))+'</h4>'+sub('In the same '+n+' fights that reached round '+r+', the significant strike margin went from '+pos(t.early.net)+N(t.early.net)+' per minute in R1 to '+pos(t.late.net)+N(t.late.net)+' in R'+r+' ('+pos(t.delta)+N(t.delta)+').')+'</div>'
 }).join('')
 return compareHead(a,b)+'<div class="chart paceplot">'+plot+'</div>'+detail+'<div class="cols">'+desc+'</div>'+note('Only UFC rounds actually reached are shown. Faded bars mean fewer than three bouts. Values use total observed time, including partial rounds. Differentials subtract the opponent’s output. All strikes here are significant strikes. These comparisons describe past performance and cannot isolate conditioning.')
}
async function loadPace(){
 const tgt=el('pacepanel');if(!tgt)return
 const req=++paceRequest,[a,b]=typeof Intelligence!=='undefined'?sides(Intelligence.scenario(simulated())):simPair.map(i=>roster[i])
 try{const missing=!roundDB;roundDB??=await api('rounds');if(missing&&active==='sim'&&tgt===el('pacepanel'))simulate(true); if(tgt===el('pacepanel')&&paceRequest===req)tgt.innerHTML=paceChart(a,b,roundDB)}
 catch{if(tgt===el('pacepanel'))tgt.innerHTML=note('Round data unavailable.')+btn('Retry','loadPace()','subtle')}
}
function roundContext(a,b){
 return '<div class="pacewrap">'+panel('How output changes by round','<div id="pacepanel">Loading measured UFC rounds…</div>','<select aria-label="Compare round performance" onchange="paceMetric=this.value;loadPace()">'+opts(Object.entries(paceMetrics),paceMetric)+'</select>')+deepMatchups(a,b)+'</div>'
}
