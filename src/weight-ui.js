// Round model weight inputs for a booked fight or a user-defined pairing.
function weightSetup(f,scenario={}){
 const {limit,names,caps,history,context,female}=FightWeight,z=sides(f)
 const past=z.map(x=>history(x,divname(x),scaleLedger))
 const usual=past.map(x=>x.usual)
 const diff=usual.every(Boolean)?Math.abs(FightWeight.step(usual[0])-FightWeight.step(usual[1])):0
 const booked=!!f.id, official=booked?limit(f.division):null, mixed=female(divname(z[0]))!==female(divname(z[1]))
 const defaultOpen=!booked&&diff>1
 const how=scenario.kind||'auto',open=how==='open'||how==='auto'&&defaultOpen
 const defaultCap=booked?official:Math.max(...usual.map(x=>x||0))||null
 const cap=open?null:how==='custom'?scenario.cap:how==='auto'?defaultCap:Number(how)
 const ctx=context(past,cap)
 const mass=past.map((h,i)=>h.median|| (h.usual===265?(z[i].wt>205&&z[i].wt<=266?z[i].wt:235):h.usual||null))
 const inputs=open&&scenario.mass?scenario.mass:mass
 const k=Number.isFinite(scenario.elasticity)?scenario.elasticity:'road'
 const road=open&&k==='road'?FightWeight.openEstimate(inputs):null
 const massEffect=open&&k!=='road'&&inputs.every(v=>v>0)?Math.min(2.5,Math.max(-2.5,k*Math.log(inputs[0]/inputs[1]))):0
 const name=open?'Open weight':names[caps.indexOf(cap)]||(!cap&&booked?f.division||'Unknown division':'Catchweight')
 const div=open?'Open Weight':(z.every(x=>female(divname(x)))&&!female(name)?"Women's ":'')+name
 const description=open?'Open weight · '+inputs.map(x=>x?+x.toFixed(2):'—').join(' / ')+' lb':cap?name+' · '+cap+' lb':name+' · limit unknown'
 return {...ctx,booked,official,description,inputs,mass,massEffect,k,road,open,div,how,mixed,defaultOpen,
   wide:diff>1||ctx.change.some(x=>Math.abs(x)>1),manual:how!=='auto'}
}
function weightControls(f){
 const w=weightSetup(f),[a,b]=sides(f)
 const options=[['auto',w.booked?'Booked · '+(w.official?w.official+' lb':f.division||'TBA'):w.defaultOpen?'Auto · Open weight':'Auto · '+(w.limit?w.limit+' lb':'Unknown')],
 ...FightWeight.caps.map((c,j)=>[c,c+' lb · '+FightWeight.names[j]]),['custom','Custom catchweight'],['open','Open weight · separate weights']]
 const lb=n=>n?n+' lb':'—'
 return '<div class="weightInputs"><label>Fight weight<select id="weightMode" onchange="setWeightMode()">'+opts(options,'auto')+'</select></label>'+
 '<div class="weightHint">'+[a,b].map((z,j)=>'<span>'+esc(last(z))+' · '+lb(w.usual[j])+'</span>').join('')+'</div>'+
 '<div class="weightCaption">Usual division limits</div>'+
 '<label hidden id="catchEntry">Agreed limit in lb<input id="catchLimit" type="number" min="105" max="266" step="0.25" value="'+(w.limit||Math.max(...w.usual)||155)+'" oninput="outdated()" onchange="simulate(true)"></label>'+
 '<div id="massEntry" '+(w.defaultOpen?'':'hidden')+'><div class="cols">'+[a,b].map((z,j)=>'<label>'+esc(last(z))+' · lb<input id="mass'+j+'" type="number" min="90" max="350" step="0.25" value="'+(w.mass[j]||'')+'" oninput="outdated()" onchange="simulate(true)"></label>').join('')+'</div>'+
 '<label>Assumed size effect<select id="elasticity" onchange="simulate(true)">'+opts([['road','ROAD FC · 1.06× per kg'],[0,'Prior model · no mass term'],[1,'Prior model · low'],[2,'Prior model · moderate'],[4,'Prior model · high']],'road')+'</select></label>'+
 '<small>Edit the assumed weights. The default borrows an estimate from 44 open-weight bouts.</small></div></div>'
}
function setWeightMode(){
 const how=el('weightMode').value
 el('massEntry').hidden=!(how==='open'||how==='auto'&&weightSetup(typeof Intelligence!=='undefined'?Intelligence.scenario(simulated()):simulated()).defaultOpen)
 el('catchEntry').hidden=how!=='custom'
 simulate(true)
}
function weightSettings(f){
 const raw=el('weightMode')?.value,kind=raw||'auto'
 const cfg={kind}
 if(kind==='custom'){
  cfg.cap=+el('catchLimit').value
  if(!(cfg.cap>=105&&cfg.cap<=266))return {error:'Choose a catchweight from 105 to 266 lb.'}
 }
 if(raw&&(kind==='open'||kind==='auto'&&weightSetup(f).defaultOpen)){
  cfg.mass=[+el('mass0').value,+el('mass1').value]
  if(!cfg.mass.every(x=>x>=90&&x<=350))return {error:'Enter a weight from 90 to 350 lb for each fighter.'}
  const mode=el('elasticity')?.value
  if(mode&&mode!=='road')cfg.elasticity=+mode
 }
 return cfg
}
function weightWarnings(w){
 return [w.mixed?'The fighters come from different men’s and women’s divisions. This pairing falls outside the model’s evidence.':'',
 w.wide&&!w.open?'Multi-division jumps lack comparable UFC tests. The model limits the class-step term to one division.':'',
 w.road?.clamped?'Extreme gap. The mass adjustment stops at 43.05 kg, about 95 lb.':'',
 w.road?'The size estimate comes from 44 ROAD FC bouts and has no UFC open-weight validation.':'',
 w.open&&!w.road?'Open weight uses assumed masses. UFC backtest accuracy applies only to scheduled fights.':'',
 !w.open&&!w.limit?'The scheduled limit is unavailable. Only prior size information can contribute.':'',
 w.manual&&w.booked?'You are overriding the booked weight for this simulation.':''].filter(Boolean)
}
function weightPanel(f,results,cfg={}){
 const w=results[0].m.weight
 const pair=sides(f),wt=x=>x?+x.toFixed(2)+' lb':'—'
 const parts=w.history.map((h,i)=>{
  const direction=!w.limit||!h.usual?'':w.change[i]>0?'Moving up':w.change[i]<0?'Moving down':'Usual division'
  const move=h.usual&&w.limit&&w.change[i]?' · '+pos(w.limit-h.usual)+(w.limit-h.usual)+' lb in class limits':''
  return '<div class="weightCol"><div class="eyebrow '+(i?'purple':'green')+'">'+esc(pair[i].name)+'</div><strong>'+wt(h.usual)+'</strong><small>'+(h.prior.length?' Usual limit':' Listed division')+'</small><p>'+esc(direction+move)+'</p>'+
   kv('Prior median',wt(h.median))+(w.open?kv('Assumed weight',wt(w.inputs[i])):'')+
   '<div class="weightLinks">'+(h.readings.map(x=>link(x.url,x.date+' · '+wt(x.value))).join(' ')||'No matching official weigh-in in the sample.')+'</div></div>'
 }).join('')
 const gap=w.medians.every(Boolean)?Math.abs(w.medians[0]-w.medians[1]):null
 const intro=(w.booked&&w.manual?'Override':w.booked?'Booked fight':w.open?'Hypothetical':'Assumed meeting weight')+' · '+esc(w.description)
 const explain=w.road?'Open weight first removes common-limit movement features. The selected mass difference shifts win log odds once using the reported ROAD FC association. The conditional mix of methods and rounds given each winner stays fixed. The trial engine adjusts every round and the decision consistently.':w.open?'Open weight starts from earlier median scale readings, then class limits. Heavyweight falls back to a listed profile weight above 205 lb or a 235 lb assumption. The chosen size setting multiplies the log weight ratio by 0, 1, 2 or 4, capped at ±2.5. This shifts decision log odds, with 55% and 38% of that shift applied to each side’s KO and submission log weights in opposite directions. This is a sensitivity test. No open-weight bouts were used to validate it.':
 'For an unbooked pairing one division apart, the default is the higher limit. Larger differences default to open weight. The model uses the direction and relative size of each move, recent experience at the target and how movement interacts with later rounds. A heavyweight is never assumed to gain 60 lb when moving up from light heavyweight.'
 return panel('Size and division changes','<p class="weightIntro">'+intro+'</p><div class="cols">'+parts+'</div>'+
 (gap!=null?kv('Difference between prior medians',gap?wt(gap):'0 lb'):'')+sizeEvidence(w)+
 '<details><summary>How weight enters the forecast</summary><p>The usual division is the most frequent of the last three standard UFC classes, breaking ties with the latest. A listed division fills in for newcomers. The model compares medians when both have official UFC weigh-ins from those bouts in their usual class. No current weigh-in is assumed. Division limits, weigh-in readings and actual cage weights can differ.</p><p>'+explain+'</p><p>Estimates cannot establish hydration, body composition or the safety of a change in weight. '+link('https://www.ufc.com/news/understanding-ufc-weight-classes-and-weigh-ins','UFC weight classes')+'</p></details>','','weightPanel')
}
function effectPanel(f,results){
 const [a,b]=sides(f)
 const label=[['pace','Opening pace and retention'],['late','Later rounds and control'],['durability','Durability'],['weight','Division movement and size']]
 return panel('What changed the matchup?',sub('The change in '+esc(last(a))+'’s win chance when each group of round-model inputs is included. Positive values favor '+esc(last(a))+'. Negative values favor '+esc(last(b))+'.')+
 grid(['Evidence',...results.map(r=>r.len+' rounds')],label.map(([key,title])=>[title,...results.map(r=>{const d=r.m.effects[key];return '<span class="'+(d>=0?'green':'purple')+'">'+(Math.abs(d)<.00005?'Even':pos(d)+N(d*100,2)+' pp')+'</span>'})]))+
 note('Each comparison holds the underlying UFC skill estimate and other inputs fixed. Effects overlap. These changes measure model sensitivity and cannot isolate cause.'))
}

// Weight comparisons use the same slider settings and date, without rerunning
// Monte Carlo trials. A user can load each scenario into the full simulation.
function switchSize(limit,mode,a,b){
 const field=el('weightMode')
 if(!field)return
 if(limit){
  const cap=Number(limit)
  field.value=FightWeight.caps.includes(cap)?String(cap):'custom'
  if(field.value==='custom')el('catchLimit').value=String(cap)
 }else{
  field.value='open'
  el('mass0').value=a;el('mass1').value=b
  el('elasticity').value=mode
 }
 setWeightMode()
}
function sizeCases(f,results,cfg={}){
 const w=results[0].m.weight,open=FightWeight.openEstimate(w.inputs)
 if(!open||!(w.open||w.gap||w.change.some(Boolean)))return null
 const cap=w.limit||w.official||Math.max(...w.usual.filter(Boolean),0)
 const index=+(w.open?w.inputs[0]>w.inputs[1]:w.usual[0]>w.usual[1])
 const prob=x=>index?1-x:x
 const series=results.map(r=>{
  const go=weight=>theoretical(f,r.len,{...cfg,effects:false,weight}).p
  const masses={kind:'open',mass:w.inputs}
  const matched=cap?(!w.open?r.p:go({kind:'custom',cap})):null
  const transfer=w.road?r.p:go(masses),old=go({...masses,elasticity:2})
  // Bound only the *slope* via the published Wald z. This is not an interval
  // for the actual fighter's chance, which has other uncertainties.
  const low=Math.log(transfer/(1-transfer))-open.shift
  const band=[open.lo,open.hi].map(x=>prob(Model.sig(low+x))).sort((a,b)=>a-b)
  const effect=(index?-1:1)*(r.m.effects?.weight||0)
  return {len:r.len,matched:matched==null?null:prob(matched),old:prob(old),transfer:prob(transfer),band,selected:prob(r.p),effect,neutral:prob(r.p)-effect}
 })
 return {series,w,index,cap,open}
}
function weightHeadline(f,results,cfg={}){
 const data=sizeCases(f,results,cfg)
 if(!data)return ''
 const {series,w,index,cap,open}=data
 const z=sides(f)[index],name=esc(last(z)),colors=index?'var(--p)':'var(--g)'
 const gap=Math.abs(w.inputs[0]-w.inputs[1]),small=+w.inputs[index].toFixed(2),other=+w.inputs[1-index].toFixed(2)
 const row=(title,fn,js='',active=false)=>{
  const action=js?'<button type="button" onclick="'+esc(js)+'" '+(active?'aria-pressed="true"':'aria-pressed="false"')+'>'+title+'</button>':'<span>'+title+'</span>'
  return '<div class="wc-line'+(active?' wc-picked':'')+'">'+action+series.map(r=>'<b>'+fn(r)+'</b>').join('')+'</div>'
 }
 const choose=mode=>"switchSize(0,'"+mode+"',"+w.inputs[0]+","+w.inputs[1]+")"
 const limits=cap?row('Shared limit · '+cap+' lb',r=>pct(r.matched,2),'switchSize('+cap+')',!w.open):''
 const openLine=row('Open · '+small+' vs '+other+' lb',r=>pct(r.transfer,2),choose('road'),!!w.road)
 const previous=row('Open · previous model',r=>pct(r.old,2),choose('2'),w.open&&w.k===2)
 const parts=results[0].m.mode==='UFC model'&&results[0].m.parts
 const factors=parts?baselineGroups(parts):[]
 const drivers=sides(f).map((z,i)=>{
  const top=factors.filter(x=>(i?-1:1)*x.score>.015).sort((a,b)=>Math.abs(b.score)-Math.abs(a.score)).slice(0,2)
  return top.length?'<div><strong>'+esc(last(z))+'</strong> · '+top.map(x=>esc(x.name)).join(' · ')+'</div>':''
 }).filter(Boolean)
 const why=drivers.length?'<p>What favors each fighter in the UFC baseline?</p>'+drivers.join('')+'<small>Each group combines several inputs from prior bouts. The round and weight adjustments come afterward.</small>':''
 const comparison=series.map(r=>`<div class="wc-number"><div><span>${r.len} rounds</span><b>${N(r.effect*100,2)==='0.00'?'Even':pos(r.effect)+N(r.effect*100,2)+' pp'}</b></div>
  <div class="wc-meter" aria-hidden="true"><i style="width:${100*r.selected}%"></i><em style="left:${100*r.neutral}%"></em></div>
  <div><span>Before ${pct(r.neutral,2)}</span><strong>${pct(r.selected,2)}</strong></div></div>`).join('')
 const expl=w.open?'Open weight uses a '+(+gap.toFixed(2))+' lb assumed difference.':'A shared '+(cap?cap+' lb ':'')+'limit allows a change in division. It does not imply a '+(+gap.toFixed(2))+' lb fight-night gap.'
 const header=series.map(r=>'<span>'+r.len+' RD</span>').join('')
 const atten=series.map(r=>'<span>'+r.len+' RD <b>'+r.band.map(n=>pct(n)).join('–')+'</b></span>').join('')
 const weightHelp='The white mark shows '+name+'’s win chance with the round model’s size inputs removed. Reach, height, scheduled division and performance history remain.'
 return `<section class="wc" style="--corner:${colors};--wc-n:${series.length}">
 <div class="wc-inner"><div class="eyebrow">Size effect · ${name}</div><p>${expl}</p>
 <div class="wc-pairs">${comparison}</div><small>${weightHelp}</small>
 <div class="wc-grid"><div class="wc-line wc-label"><span>${name} to win</span>${header}</div>${limits}${openLine}${previous}</div>
 <small>Tap a scenario to run it. Open weights are assumptions, even when based on prior weigh-ins.</small>
 <div class="wc-bands"><span>Open-weight sensitivity</span>${atten}</div>
 <small>Only the estimated size effect varies here. Actual matchup uncertainty can be much wider.${open.clamped?' The adjustment stops at 43.05 kg.':''}</small>
 ${why}</div></section>`
}
// All tests below use frozen pre-fight estimates, not today's fighter record.
function sizeReplay(rs){
 const all=rs.filter(r=>r.limit&&r.usual?.length===2&&r.usual.every(Boolean)&&r.usual[0]!==r.usual[1])
 const paired=all.filter(r=>r.medians?.length===2&&r.medians.every(Boolean))
 const lighter=r=>+(r.usual[0]<r.usual[1])===r.y
 const extra=r=>Model.sig(Math.log(r.p/(1-r.p))+FightWeight.openEstimate(r.medians).shift)
 const evaluate=sample=>({original:FightReplay.score(sample),penalty:FightReplay.score(sample,extra)})
 const wins=all.filter(lighter).length
 const interval=all.length?FightReplay.score(all, r=>+(r.usual[0]<r.usual[1])):null
 return {all,wins,interval,paired,full:evaluate(paired),below:evaluate(paired.filter(r=>![r.limit,...r.usual].includes(265)))}
}
function sizeEvidence(w){
 if(!(w.gap||w.open||w.change.some(Boolean)))return ''
 const {all,wins,interval,full,below}=sizeReplay(FightReplay.rows())
 if(!interval)return ''
 const cap=w.limit||w.official||Math.max(...w.usual.filter(Boolean),0)
 const exact=all.filter(r=>r.limit===cap&&Math.min(...r.usual)===Math.min(...w.usual)&&Math.max(...r.usual)===Math.max(...w.usual)&&FightWeight.female(r.f.div)===FightWeight.female(w.div))
 const wide=all.filter(r=>Math.abs(FightWeight.step(r.usual[0])-FightWeight.step(r.usual[1]))>=2)
 const exactCopy=w.gap&&cap?'<p>For the same usual classes at '+cap+' lb, '+(exact.length?'the lower-division fighter won <strong>'+exact.filter(r=>+(r.usual[0]<r.usual[1])===r.y).length+' of '+exact.length+'</strong> qualifying bouts.':'there were no qualifying bouts.')+'</p>':''
 const pair=(title,r)=>r.original?'<div class="wc-audit"><b>'+title+'</b>'+[r.original,r.penalty].map(s=>'<span>'+s.correct+'/'+s.n+' <small>'+N(s.brier,4)+'</small></span>').join('')+'</div>':''
 const proof=`<div class="wc-evidence"><h4>How often did the lighter division win?</h4>
 <div class="wc-history"><strong>${wins} / ${all.length}</strong><span>${pct(interval.acc)} · 95% interval ${pct(interval.lo)}–${pct(interval.hi)}</span></div>
 <p>Real UFC bookings from 2024 through ${when(replayData.through)} at a known standard limit, with different usual divisions and at least three earlier measured fights each. ${wide.length} pairs started two or more classes apart. The interval describes the group. Fighters can appear more than once.</p>
 ${exactCopy}
 <details><summary>Test a blanket size penalty</summary>
 <p>What if the previous weigh-in gap still applied at a shared limit? This adds the open-weight odds multiplier to the current UFC forecast wherever both earlier medians were known.</p>
 <div class="wc-audit wc-label"><b>Correct · Brier</b><span>Current</span><span>Penalty</span></div>
 ${pair('All classes',full)}${pair('Excluding HW',below)}
 <p>Lower Brier scores mean more accurate probabilities. Results depend on the sample, especially heavyweight. UFC matchmakers select these pairings. This retrospective comparison cannot establish a causal size effect or validate open weight.</p>
 </details>
 <details><summary>Open-weight evidence and uncertainty</summary>
 <p>In ${link('https://doi.org/10.1007/s12110-024-09473-7','Caton et al. (2024), Study 2')}, heavier fighters won 33 of 44 ROAD FC open-weight contests. The reported odds ratio was 1.06 per kg. The study did not control for skill differences, so transfer to elite UFC athletes is uncertain.</p>
 <p>Open mode multiplies win odds by 1.06 per extra kilogram after removing the shared-limit features. For extreme gaps the adjustment stops at the sample mean plus two standard deviations (43.05 kg). The displayed range uses an approximate 95% Wald interval on the log odds ratio, estimated from the published Z of 2.52. It excludes model and weight uncertainty.</p>
 <p>Inputs start from prior scale medians, then class limits. Heavyweights use a listed weight above 205 and up to 266 lb when available, else 235 lb. The previous open model uses a log weight ratio and class terms. Its moderate setting is still available.</p>
 </details></div>`
 return proof
}
