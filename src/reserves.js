// Measured rounds and exact model estimates use separate denominators.
function reservesPanel(f,outcomes){
 const profiles=outcomes[0]?.m?.profiles
 if(!profiles?.[0]||!profiles[1])return ''
 const fighters=sides(f),colors=['green','purple'],names=fighters.map(z=>esc(last(z)))
 if(names[0]===names[1])fighters.forEach((z,i)=>names[i]=esc(z.name))
 const finite=Number.isFinite,rate=(v,n=2)=>finite(v)?N(v,n):'—'
 const signed=v=>finite(v)?pos(v)+N(v):'—'
 const five=outcomes.some(r=>r.len===5)
 const evidence=(p,deep=false)=>deep?p.deepFights>=3&&p.deepMinutes>=5:p.lateFights>=3&&p.lateMinutes>=5
 const plural=n=>n===1?'fight':'fights'
 const scale=Math.max(1.15,...profiles.map(p=>finite(p.retention)?p.retention*1.05:0))
 const pace=profiles.map((p,i)=>{
  const ok=finite(p.retention)
  return `<div class="rsFighter ${colors[i]}">
   <button onclick="profile(${fighters[i].i})">${names[i]}</button>
   <div><strong>${ok?pct(p.retention):'—'}</strong><span>of R1 pace</span></div>
   <div class="rsMeter" aria-hidden="true"><i style="width:${ok?100*p.retention/scale:0}%"></i><em style="left:${100/scale}%"></em></div>
   <small>${p.n} measured ${plural(p.n)} · ${rate(p.minutes,1)} min</small>
  </div>`
 }).join('')
 const row=(label,fn)=>`<div class="rsRow"><b class="green">${fn(profiles[0])}</b><span>${label}</span><b class="purple">${fn(profiles[1])}</b></div>`
 const sample=(p,deep)=>{
  const [n,t]=deep?[p.deepFights,p.deepMinutes]:[p.lateFights,p.lateMinutes]
  return `<span class="${evidence(p,deep)?'':'rsThin'}">${n} <small>${rate(t,1)} min</small></span>`
 }
 const measured=row('R1 attempts / min',p=>rate(p.pace))+
  row('Change in strike margin / min',p=>signed(p.lateNet))+
  row('Change in control margin',p=>finite(p.ctrlChange)?pp(p.ctrlChange):'—')+
  row('Knockdowns taken / 15 min',p=>p.n?rate(p.kdRate):'—')+
  row('KO / TKO losses',p=>p.n?p.koLoss:'—')+
  row('Fights reaching R2',p=>sample(p,false))+
  (five?row('Fights reaching R4',p=>sample(p,true)):'')
 const insight=()=>{
  const [a,b]=profiles
  if(!a.n||!b.n)return (!a.n&&!b.n?'Neither fighter has':names[a.n?1:0]+' has')+' a measured UFC record here. Cardio and durability remain uncertain.'
  if(!evidence(a)||!evidence(b)||!finite(a.retention)||!finite(b.retention))return 'There is too little paired evidence to compare how well both fighters sustain their pace.'
  const delta=a.retention-b.retention,volume=a.pace-b.pace
  const paceLeader=delta>0?0:1,starter=volume>0?0:1
  if(Math.abs(delta)<.01)return 'Both fighters held a similar share of their opening pace in the fights that went past R1.'
  const line=finite(a.pace)&&finite(b.pace)&&Math.abs(volume)>=.1?names[starter]+' attempted more significant strikes per minute in R1. ':''
  return line+names[paceLeader]+' sustained '+N(100*Math.abs(delta),1)+' percentage points more of their opening pace in longer fights.'
 }
 const limited=profiles.some(p=>!evidence(p)||five&&!evidence(p,true))
 const thin=limited?'<small class="rsHint"><i></i> Limited evidence in amber. Fewer than three fights or five minutes in these rounds.</small>':''
 const model=outcomes.filter(r=>r.m.hazards?.length===r.len).map(r=>{
  const lines=r.m.hazards.map(([ak,as,bk,bs,s],i)=>{
   const left=ak+as,right=bk+bs
   return `<div class="rsOdds"><b>R${i+1}</b><b class="green">${pct(left)}</b><span>${pct(s)}</span><b class="purple">${pct(right)}</b>
     <div class="rsThreat" aria-hidden="true"><i style="width:${100*left}%"></i><i style="width:${100*right}%"></i></div></div>`
  }).join('')
  const d=r.m.decision
  const cards=finite(d)?`<div class="rsCards"><b class="green">${pct(d)}</b><span>Win if scored</span><b class="purple">${pct(1-d)}</b></div>`:''
  return `<div class="rsFormat"><h4>${r.len} rounds</h4>
   <div class="rsOdds rsLabels"><span></span><b class="green">${names[0]}</b><span>No finish</span><b class="purple">${names[1]}</b></div>
   ${lines}${cards}</div>`
 }).join('')
 const forecast=model?`<div class="rsForecast"><h3>Who can finish the fight this round?</h3>
   <p>Each row starts with fights that reach that bell. The model gives each fighter’s chance of a KO or submission in that round. Gray means the round ends without a finish.</p>
   <div class="rsFormats">${model}</div></div>`:''
 return panel('Pace, cardio and durability',`<div class="rsPair">${pace}</div>
  <small>White ticks mark 100% of opening pace. Values above 100% mean higher output after R1.</small>
  <p>${insight()}</p>${measured}${thin}
  <details><summary>How to read the evidence</summary>
  <p>Opening pace counts significant strike attempts per minute in all measured first rounds. For pace retention, we compare rounds two and later with the first round of those same fights, weighted by later minutes.</p>
  <p>Strike margin means significant strikes landed minus absorbed per minute. Control margin compares each fighter’s share of control time with the opponent’s. Changes show how those margins moved from R1 to later rounds. A positive change favors the fighter. The R2 total includes all time from R2 onward. R4 counts only R4 and R5.</p>
  <p>Output offers clues about conditioning. Knockdowns taken and KO losses offer clues about durability. Matchups, tactics and damage also affect these numbers. Only fights that last long enough can tell us about later rounds.</p></details>
  ${forecast}`,'<span class="mini">UFC history</span>','rsPanel')
}
