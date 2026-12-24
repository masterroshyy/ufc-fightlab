// All denominators refer to exactly the same trials as the summary and method charts.
let clocks=[],currentClock=0,selectedStage=0,clockSides=[],clockSettings=null
function roundPaths(run){
 const paths=[]
 for(let j=0;j<2;j++){
  for(let i=0;i<run.len;i++)for(let k=0;k<2;k++)paths.push({j,i,k,n:run.joint[j][i][k]})
  paths.push({j,i:run.len,k:2,n:run.hits[j][2]})
 }
 return paths.sort((a,b)=>b.n-a.n)
}
function clockNumbers(run,stage){
 let paths=roundPaths(run).filter(x=>x.i>=stage),total=0,wins=[0,0],now=0,dec=0
 for(let x of paths){
  wins[x.j]+=x.n;total+=x.n
  if(x.k===2)dec+=x.n
  else if(x.i===stage)now+=x.n
 }
 return {total,wins,now,dec,paths}
}
function clockResult(){
 const run=clocks[currentClock],z=clockSides
 if(!run)return ''
 const step=Math.min(selectedStage,run.len)
 const {total,wins,now,dec,paths}=clockNumbers(run,step)
 const at=step===run.len?'Goes to decision':step?'Start of round '+(step+1):'Opening bell'
 const tabs='<div class="cbuttons">'+clocks.map((r,j)=>'<button aria-pressed="'+(j===currentClock)+'" onclick="clockPick('+j+',0)">'+r.len+' rounds</button>').join('')+'</div>'
 const stages='<div class="pathsbar">'+Array.from({length:run.len+1},(_,i)=>{
  const t=clockNumbers(run,i)
  return '<button aria-pressed="'+(i===step)+'" onclick="clockPick('+currentClock+','+i+')"><span>'+(i===run.len?'Cards':'R'+(i+1))+'</span><strong>'+pct(t.total/run.count,1)+'</strong><i><em style="height:'+100*t.total/run.count+'%"></em></i></button>'
 }).join('')+'</div>'
 const route=x=>esc(last(z[x.j]))+' · '+(x.k===2?'Decision':methodLabels[x.k]+' in R'+(x.i+1))
 const desc=total?'<div class="clockBody"><div><div class="eyebrow">'+at+'</div><h3>'+num(total)+' of '+num(run.count)+' fights</h3>'+compareHead(...z)+'<div class="row btw">'+wins.map((n,j)=>'<div class="'+(j?'purple':'green')+'"><strong class="chance">'+pct(n/total)+'</strong><small>'+num(n)+' wins</small></div>').join('')+'</div><div class="splitbar"><i style="width:'+wins[0]/total*100+'%"></i></div>'+(step<run.len?kv('Finish in R'+(step+1),pct(now/total))+kv('Reach a decision',pct(dec/total)):'')+'</div><div><div class="eyebrow">Most likely outcomes from here</div>'+paths.filter(x=>x.n>0).slice(0,5).map(x=>'<div class="pathline"><div class="row btw"><b>'+route(x)+'</b><small>'+num(x.n)+' · '+pct(x.n/total)+'</small></div><i><em style="background:var(--'+(x.j?'p':'g')+');width:'+x.n/total*100+'%"></em></i></div>').join('')+'</div></div>':note('None of these trials reached this stage.')
 return '<div class="sectiontitle"><h3>What if the fight goes longer?</h3>'+tabs+'</div>'+sub('Select a round to see who wins among fights still going at the bell. The bars show the share of all trials that reach each stage.')+stages+desc+note('Conditional results use only trials that reached the selected stage. They assume the fight is still underway without knowing who was ahead, who was hurt or how individual rounds were scored.')+'<div class="footrow"><span>All rounds and methods</span>'+btn('Export results CSV','downloadPaths()','subtle','save')+'</div>'
}
function clockPick(j,stage,fromChart=false){currentClock=j;selectedStage=stage;showFormat(j);el('simclock').innerHTML=clockResult();if(!fromChart)BellChart.sync(j,stage)}
function clockView(f,outcomes,cfg,seed){
 clocks=outcomes;currentClock=0;clockSides=sides(f);selectedStage=0;clockSettings={...cfg,seed}
 return '<section id="simclock" class="panel">'+clockResult()+'</section>'
}
function downloadPaths(){
 const z=clockSides,c=clockSettings
 const header=['Fighter A','Fighter B','Scheduled rounds','Simulations','Winner','Method','Finish round','Count','Share of all trials','Seed','Striking slider','Grappling slider','Finish slider','Scenario','Usual limit A','Usual limit B','Median A','Median B','Open mass A','Open mass B','Open sensitivity','Basis','P(A)','P(B)','Method source A','Method source B']
 let rows=[header]
 for(const r of clocks)for(const x of roundPaths(r)){
  rows.push([z[0].name,z[1].name,r.len,r.count,z[x.j].name,methodLabels[x.k],x.k===2?'':x.i+1,x.n,x.n/r.count,c.seed,c.u*10,c.v*10,c.t*10,r.m.weight.description,...r.m.weight.usual,...r.m.weight.medians,...(r.m.weight.open?[...r.m.weight.inputs,r.m.weight.k]:['','','']),r.m.mode,r.p,1-r.p,...z.map(f=>r.m.mode==='UFC model'?'UFCStats':preData(f).source)])
 }
 const cell=x=>'"'+(typeof x==='string'&&/^[=+@\-\s]/.test(x)?"'":'')+String(x).replaceAll('"','""')+'"'
 const csv=rows.map(r=>r.map(cell).join(',')).join('\r\n'),u=URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8;'})),a=document.createElement('a')
 a.href=u;a.download='FightLab-'+z.map(t=>norm(t.name)).join('-vs-')+'.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),30000)
}
