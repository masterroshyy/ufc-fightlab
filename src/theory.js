
let preferSherdog=false
function preData(z){
 if(z.asOf)return {record:shortRec(z.s),w:z.s.w,l:z.s.l,win:z.s.win.slice(),loss:z.s.loss.slice(),source:'UFC through '+z.asOf,n:z.bouts.length}
 let meta=extras.priors[z.id],manual=importedRows[z.id],xx=manual?.length?manual:externalLogs[z.id||z.fm?.url]
 let sd=sdIndex[z.id]
 const useSD=(preferSherdog||!z.fm&&!meta)&&sd?.record&&(sd?.n||sd?.history?.length)
 if(useSD){meta=sd;xx=manual?.length?manual:sd.history}
 const record=useSD?sd.record:recordOf(z)
 let [w,l]=String(record).match(/^(\d+)[–-](\d+)/)?.slice(1).map(Number)||[]
 const known=Number.isFinite(w+l),win=[0,0,0],loss=[0,0,0]
 let source=meta?.source||'Listed record',n=meta?.n||0
 if(xx?.length){
  for(let b of xx){let k=Model.classify(b.method);if(k<0)continue;if(b.result==='W')win[k]++;if(b.result==='L')loss[k]++}
  n=xx.length;source=manual?.length?'Your imported methods':useSD||sdIndex[z.id]&&!z.fm?'Sherdog':'FightMatrix'
 }else if(meta){Object.assign(win,meta.win);Object.assign(loss,meta.loss)}
 return {record,w:known?w:null,l:known?l:null,win,loss,source,n}
}
function theoretical(f,len,options={}){
 const cfg=typeof options==='object'?{...options}:{}
 const [a,b]=sides(f),min=Math.min(a.s.n,b.s.n)
 const weight=weightSetup(f,cfg.weight),origModel=Model.forecast(a,b,len,weight.div,f.date,weights)
 const mode=min===0?'Record-only scenario':min<3?'Small-sample scenario':'UFC model'
 let m=origModel
 if(!m||min<3){
  const rows=[a,b].map(preData)
  const strength=r=>(r.w==null?0:Math.log((r.w+5)/(r.l+5))*.42)
  const provisional=Model.sig(.002*(a.elo-b.elo)+strength(rows[0])-strength(rows[1]))
  const mix=min/3,p=mix*(m?.p??.5)+(1-mix)*provisional
  const shares=rows.map((r,j)=>{
   const o=rows[1-j],prior=len===3?[.33,.19,.48]:[.40,.20,.40]
   const counts=prior.map((v,k)=>10*v+r.win[k]+o.loss[k])
   return counts.map((x,k)=>mix*(m?.m[j][k]??0)+(1-mix)*x/Model.sum(counts))
  })
  m={p,m:shares}
 }
 const base={...m,weight},pair=[a,b].map(z=>Endurance.profile(z,roundDB))
 if(cfg.scenario&&typeof Octagon!=='undefined')cfg.conditions=Octagon.conditions(f,weight.limit,cfg.scenario)
 const out=Endurance.predict(pair,base,len,roundFit,cfg)
 const effects={}
 if(cfg.effects)for(const k of ['pace','late','durability','weight'])effects[k]=out.p-Endurance.predict(pair,base,len,roundFit,cfg,k).p
 return {...out,effects,weight,mode,orig:m.p,parts:origModel?.parts,
    m:out.wins.map(row=>row.map(x=>x/Model.sum(row)))}
}
function experiment(f,len,cfg,seed){
 const m=theoretical(f,len,{...cfg,effects:true}),{count}=cfg
 let state=seed
 function rng(){state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296}
 const joint=[0,1].map(()=>Array.from({length:len},()=>[0,0,0])),hits=[[0,0,0],[0,0,0]],ends=Array(len).fill(0)
 const cut=m.hazards.map(([a,b,c,d])=>[a,a+b,a+b+c,a+b+c+d])
 // Fixed six draws per trial pair the two formats without predetermining the winner.
 const draws=new Float64Array(6)
 for(let i=0;i<count;i++){
  for(let k=0;k<6;k++)draws[k]=rng()
  let side=-1,method=2,r=0
  for(;r<len;r++){
   const u=draws[r],c=cut[r]
   if(u>=c[3])continue
   const h=u<c[0]?0:u<c[1]?1:u<c[2]?2:3
   side=h>>1;method=h%2;ends[r]++;break
  }
  if(side<0){side=+(draws[5]>=m.decision);r=len-1}
  joint[side][r][method]++;hits[side][method]++
 }
 const wins=hits.map(Model.sum),decisions=hits[0][2]+hits[1][2]
 return {count,len,m,p:m.p,wins,hits,ends,joint,decisions,methods:m.m}
}
const methodLabels=['KO / TKO','Submission','Decision']
function formatSummary(f,r){
 const z=sides(f),{count,len,wins,hits,decisions,ends,joint,p}=r
 let best=hits.flat().indexOf(Math.max(...hits.flat())),leader=best>=3?1:0,k=best%3
 let topRound=ends.indexOf(Math.max(...ends)),topWinner=wins[0]>=wins[1]?0:1
 return `<div class="resultBox"><div class="row btw"><h3>${len} rounds</h3><span class="mini">${num(count)} trials</span></div>
 ${compareHead(...z)}<div class="row btw">${wins.map((numwin,j)=>`<div class="${j?'purple':'green'}"><strong class="chance">${num(numwin)}</strong><small>${pct(numwin/count)} wins</small></div>`).join('')}</div>
 <div class="splitbar"><i style="width:${100*wins[0]/count}%"></i></div>
 <div class="route"><small>Most frequent result</small><b>${esc(last(z[leader]))} by ${methodLabels[k]}</b><small>${num(hits[leader][k])} of ${num(count)} · ${pct(hits[leader][k]/count)}</small></div>
 ${methodLabels.map((l,i)=>duel(hits[0][i],hits[1][i],l,num)).join('')}
 ${kv('Goes to decision',pct(decisions/count))}${kv('Most finishes','R'+(topRound+1)+' · '+num(ends[topRound]))}
 <div class="roundbars">${ends.map((v,i)=>`<div><b>${pct(v/count)}</b><div class="stacked"><i style="height:${100*(joint[0][i][0]+joint[0][i][1])/Math.max(...ends,1)}%;background:var(--g)"></i><i style="height:${100*(joint[1][i][0]+joint[1][i][1])/Math.max(...ends,1)}%;background:var(--p)"></i></div><small>R${i+1}</small></div>`).join('')}</div>
 ${note('Finish rate by round, excluding decisions. Green is '+esc(last(z[0]))+' and purple is '+esc(last(z[1]))+'.')}</div>`
}
function perRound(f,r){
 let names=sides(f).map(z=>esc(last(z)))
 const rows=r.ends.map((v,k)=>['R'+(k+1),...r.joint.flatMap(entry=>entry[k].slice(0,2).map(num)),num(v),pct(v/r.count)])
 let decs=r.hits.map(h=>num(h[2]))
 return `<h4>${r.len} rounds · ${num(r.count)} trials</h4>`+grid(['Round',names[0]+' KO',names[0]+' sub',names[1]+' KO',names[1]+' sub','Finishes','All trials'],rows)+note('Decisions after R'+r.len+' · '+names[0]+' '+decs[0]+' · '+names[1]+' '+decs[1])
}
function simView(){
 if(simPair.length!==2||!simPair.every(i=>roster[i])){simPair=board.cards.length?sides(current()).map(z=>z.i):roster.filter(z=>z.s.n>10).slice(0,2).map(z=>z.i);simF=board.cards.length?current():null;simRounds=simF?rounds(simF):3}
 const f=simulated(),[a,b]=sides(f),thin=Math.min(a.s.n,b.s.n)<3
 return pageTitle('Theoretical fights','Compare three and five rounds at a chosen fight weight.',btn('Pin this matchup','pinMatch()','subtle','save'))+
 `<div class="simlayout theories"><section class="panel controls"><h3>Matchup</h3><div class="selectPair">${[a,b].map((z,j)=>`<button aria-label="Select fighter ${j?'B':'A'} · ${esc(z.name)}" class="choose" onclick="choose('${j}')">${photo(z)}<span><small>Fighter ${j?'B':'A'} ${rankChip(z,f.division)}</small>${esc(z.name)}</span>${icon('search',16)}</button>`).join('')}
 </div><details class="simSettings" ${typeof window==='undefined'||window.innerWidth>900?'open':''}><summary>${icon('tune',18)} Eras &amp; settings</summary>
 <div class="cols"><label>Show<select id="nrounds" onchange="simulate(true)">${opts([[0,'Both'],[3,'3 rounds'],[5,'5 rounds']],0)}</select></label><label>Trials per format<select id="trials" onchange="outdated()">${opts([[1000,'1,000'],[10000,'10,000'],[100000,'100,000'],[1000000,'1,000,000']],10000)}</select></label></div>
 ${typeof Intelligence!=='undefined'?Intelligence.sim(f):''}<div id="mi-weight">${weightControls(f)}</div>${typeof Octagon!=='undefined'?Octagon.controls(f):''}
 <h4>Scenario adjustments</h4>
 ${[['stand','Striking advantage'],['grap','Grappling advantage'],['pace','Finish likelihood']].map(([id,t])=>`<label>${t}<output id="${id}v">Neutral</output><input type="range" min="-10" max="10" value="0" id="${id}" oninput="adjust(this)"><span class="ends">${id==='pace'?'<span>Decision</span><span>Finish</span>':`<span>${esc(last(a))}</span><span>${esc(last(b))}</span>`}</span></label>`).join('')}
 ${thin&&[a,b].some(z=>sdIndex[z.id]?.record)?`<label class="row experiment"><input type="checkbox" onchange="preferSherdog=this.checked;simulate(true)" ${preferSherdog?'checked':''}> Prefer Sherdog where available</label>`:''}
 ${btn('Reset assumptions','resetSimulation()','text full')}</details>
 ${btn('Run simulation','runNow()','primary full','sim')}
 <div class="pins" id="pins">${pinsView()}</div>
 </section><div>${hero(f,true)}<div id="runs"></div></div></div>
 ${thin?panel('Evidence for a limited sample','<div id="priorInputs">'+priorInfo(f)+'</div>'):''}
 ${panel('How the simulation works',`<p>At each bell the model estimates five outcomes. Either fighter can win by KO/TKO or submission, or the bout continues. If the last round ends without a stoppage, a separate model estimates who gets the decision. Both formats share random draws for a cleaner comparison. Headline probabilities come from the exact calculation. Trial counts vary around them.</p>
 <p>The starting estimate uses UFC matchup statistics and method tendencies. The model updates stoppage risks by scheduled length, round, opening pace, maintenance of output, late striking and grappling margins, damage absorbed, knockdowns, KO losses and movement between weight classes. Short histories shrink toward neutral. Pace is a proxy for conditioning. Two decimal places help compare formats, though real uncertainty is much larger. Tactics, injuries, opposition and early finishes complicate that estimate.</p>
 <details><summary>Training and accuracy</summary><p>We fitted the round model on ${num(replayData.atRisk)} observed rounds in ${num(replayData.trained)} UFC bouts before 2024, with ${num(replayData.decisions)} decisions. A shared competing-risks regression predicts stoppages. A second regression predicts the decision winner. Both use regularization and earlier UFC information. See the ${btn('backtest',"go('audit')",'text')} for the 2024–26 replay. The model excludes draws, DQs and no contests. It does not simulate individual judges or know who leads on points mid-fight.</p></details>
 <details><summary>What the sliders change</summary><p>Each full advantage shifts the matching KO or submission log weight by 0.45 for each fighter in opposite directions, and the decision log odds by 0.4. Finish likelihood shifts all stoppage log weights by up to 0.65 relative to survival. Extra trials reduce random variation. The underlying estimates retain their uncertainty.</p></details>`)}
 <div id="mi-context">${simulationContext(a,b)}</div>`
}
function resetSimulation(){preferSherdog=false;if(typeof Intelligence!=='undefined')Intelligence.reset();render()}
function simulationContext(a,b){
 return roundContext(a,b)+'<div class="cols">'+styleTable(a,b)+styleTable(b,a)+'</div>'+styleKey()
}
function priorInfo(f){
 return `<div class="cols">${sides(f).map(z=>{const v=preData(z);return `<div><h4>${esc(z.name)}</h4>${kv('Measured UFC fights',z.s.n)+kv('Pro record',esc(v.record))+kv('Method source',esc(v.source))+kv('Pro timeline entries',v.n)+kv('KO / Sub / Dec wins',v.win.join(' / '))+kv('KO / Sub / Dec losses',v.loss.join(' / '))+btn('Inspect pro history',"profile("+z.i+",'Pro history')",'text')}</div>`}).join('')}</div>`+note('This is an exploratory scenario outside the validated forecast. The smaller measured sample sets the starting UFC model weight to 0, ⅓ or ⅔ for zero, one or two appearances. The balance uses shrunk pro win/loss ratios and UFC Elo. Method estimates mix recorded wins and opponent losses with ten prior outcomes. Prior KO/submission/decision shares are 33/19/48% over three rounds and 40/20/40% over five. Missing records contribute neutral strength. Regional competition quality varies widely. The round model then updates the risks using the available UFC evidence. The odds tracker keeps the original UFC-only estimate.')
}
function pinsView(){return lineups.length?`<h4>Pinned matchups</h4>${lineups.map((pair,i)=>`<div class="row btw"><button class="text" onclick="restoreMatch(${i})">${esc(pair.map(z=>z.name).join(' vs '))}</button><button class="sbtn" aria-label="Remove pin" onclick="lineups.splice(${i},1);savePins()">${icon('x')}</button></div>`).join('')}`:''}
function savePins(){try{accountStorage.setItem('fight-pairs',JSON.stringify(lineups))}catch{}el('pins').innerHTML=pinsView()}
function pinMatch(){
 let pair=simPair.map(i=>({name:roster[i].name,id:roster[i].id}))
 lineups=[pair,...lineups.filter(q=>q.map(z=>z.name).join('|')!==pair.map(z=>z.name).join('|'))].slice(0,24);savePins();notify('Pair pinned on this browser')
}
function restoreMatch(i){const p=lineups[i].map(x=>roster.find(z=>x.id&&z.id===x.id)||resolve(x.name));if(p.some(z=>!z))return notify('One profile is unavailable.');simPair=p.map(z=>z.i);simF=null;render()}
function runNow(){
 if(simulate()&&window.innerWidth<=900)ViewPosition.reveal(main.querySelector('.hero'))
}
function outdated(){BellChart.halt();const tag=el('main')?.querySelector?.('.hero .probLabel');if(tag){tag.textContent='Last run';tag.title='Settings changed'};el('runs').innerHTML=note('Settings changed. Run the simulation for new results.')}
function adjust(e){let n=+e.value;el(e.id+'v').textContent=n?pos(n)+n:'Neutral';outdated()}
function showFormat(i){
 const out=clocks[i],box=el('main')?.querySelector?.('.hero .probs')
 if(!box||!out)return
 const [a,b]=clockSides
 const chances=box.querySelectorAll('.chance')
 chances[0].textContent=pct(out.p,2);chances[1].textContent=pct(1-out.p,2)
 const label=box.querySelector('.probLabel')
 label.innerHTML=clocks.length===1?out.len+' rounds':'<div class="formatSwitch">'+clocks.map((r,j)=>'<button aria-pressed="'+(i===j)+'" onclick="showFormat('+j+');clockPick('+j+',0)">'+r.len+' RD</button>').join('')+'</div>'
 const bar=box.querySelector('.splitbar')
 bar.classList.remove('empty');bar.querySelector('i').style.width=out.p*100+'%'
 box.querySelector('.under span').textContent=a.s.n+' vs '+b.s.n+' measured UFC bouts · '+(out.m.weight.open?'Open weight · exploratory':out.m.mode)
 const fight=el('main').querySelector('.hero .fightlabel')
 if(fight)fight.textContent=out.m.weight.description+' · '+out.len+' rounds'
 // Retain each fighter’s actual ranking division, even at catchweight or open weight.
 el('main').querySelectorAll?.('.hero .heroPerson').forEach((node,j)=>{
  const z=clockSides[j],division=out.m.weight.div
  node.querySelector('.heroRank').innerHTML=z.asOf?esc(z.asOf):rankStrip(z,division)
  const currentRecord=node.querySelector('.name small'),markers=node.querySelector('.name .form')
  if(currentRecord)currentRecord.textContent=z.asOf?shortRec(z.s)+' UFC':recordOf(z)
  if(markers)markers.innerHTML=form(z.bouts)
  node.setAttribute('aria-label',z.name+' profile'+(z.asOf?' · '+z.asOf:rankAria(z,division)))
  const picker=el('main').querySelectorAll('.selectPair .choose small')[j]
  if(picker)picker.innerHTML='Fighter '+(j?'B':'A')+' '+(z.asOf?esc(z.asOf):rankChip(z,division))
 })
}
function simReport(results){
 const data=FightReplay.rows(),formats=results.map(r=>r.len)
 const badges=formats.map(n=>{
  const s=FightReplay.score(data.filter(t=>t.f.n===n))
  return s?'<span>'+n+' rounds · <b>'+pct(s.acc)+'</b> ('+s.correct+'/'+s.n+')</span>':''
 })
 return '<div class="modelStamp">'+badges.join('')+btn('See full backtest',"go('audit')",'text','audit')+'</div>'+sub('Winner accuracy on historical UFC bookings with at least three prior measured bouts per fighter. Default settings only.')
}
function simulate(keepSeed=false){
 BellChart.halt()
 const f=typeof Intelligence!=='undefined'?Intelligence.scenario(simulated()):simulated(),[a,b]=sides(f)
 if(a===b){el('runs').innerHTML=note('Choose two different fighters.');return}
 if(!roundDB){el('runs').innerHTML=note('Round history unavailable. Retry to run the model with complete inputs.')+btn('Retry','retryRounds()','subtle','sync');return}
 const weight=weightSettings(f)
 if(weight.error){outdated();el('runs').innerHTML=note(weight.error);return}
 const cfg={scenario:typeof Octagon!=='undefined'?Octagon.settings(f):null,count:+el('trials').value,u:+el('stand').value/10,v:+el('grap').value/10,t:+el('pace').value/10,weight}
 if(el('priorInputs')){
  el('priorInputs').innerHTML=f.eraPair?note('Historical scenarios use the UFC record through each selected date. Current professional records are excluded.'):priorInfo(f)
  if(!f.eraPair)prepareProspects([a,b])
 }
 const context=el('mi-context'),eraKey=f.eraPair?.map(z=>z.asOf||'current').join('/')||''
 if(context?.dataset&&(context.dataset.era||'')!==eraKey){
  context.dataset.era=eraKey
  context.innerHTML=simulationContext(a,b)
  loadPace()
 }
 const len=+el('nrounds').value,seed=keepSeed&&clockSettings?clockSettings.seed:(Math.random()*4294967296)>>>0
 const outcomes=(len?[len]:[3,5]).map(n=>experiment(f,n,cfg,seed)),q=outcomes[0],p=outcomes[1]
 const leaders=outcomes.map(r=>r.p>=.5?a:b)
 const weightInfo=q.m.weight,warnings=weightWarnings(weightInfo)
 if(q.m.mode!=='UFC model')warnings.push(f.eraPair?'Limited UFC evidence. Historical fighters use only the UFC record at the chosen date.':'Limited UFC evidence. This scenario blends in professional records and falls outside the backtest.')
 if(!f.eraPair&&[a,b].some(z=>!isListed(z)))warnings.push('Includes an unconfirmed or historical fighter. Hypothetical matchups use age today.')
 if(cfg.u||cfg.v||cfg.t||cfg.scenario)warnings.push('Manual adjustments are outside the backtest.')
 let desc=outcomes.map((r,j)=>'<b>'+r.len+' rounds</b> · '+esc(last(leaders[j]))+' '+pct(Math.max(r.p,1-r.p),2)).join(' &nbsp; / &nbsp; ')
 if(p){
  const d=p.p-q.p
  desc+='<p>'+esc(last(a))+'’s win chance '+(Math.abs(d)<.00005?'changes by less than 0.01 percentage points':(d>0?'rises':'falls')+' by '+N(100*Math.abs(d),2)+' percentage points')+' over five rounds. '+(leaders[1]!==leaders[0]?'The favorite changes. ':'')+
  'The chance of a finish goes from '+pct(1-q.m.methods[2])+' to '+pct(1-p.m.methods[2])+'. '+num(p.ends[3]+p.ends[4])+' of '+num(cfg.count)+' five-round trials end by stoppage in R4 or R5.</p>'
 }
 const long=outcomes.at(-1)
 if(long.len===5){
  const open=long.p,late=long.m.remaining[3],j=late>=open?0:1
  const diff=Math.abs(late-open)
  const chance=long.m.hazards.slice(0,3).reduce((s,h)=>s*h[4],1)
  desc+='<div class="lateCall"><b>What if they reach round four?</b><p>'+pct(chance)+' of five-round fights get there. '+esc(last(j?b:a))+'’s win chance '+(diff<.0005?'stays close to '+pct(j?1-open:open):'rises from '+pct(j?1-open:open)+' at the start to '+pct(j?1-late:late)+' among fights still going')+'.</p><small>Surviving three rounds is different from booking five. No score or damage is assumed.</small></div>'
 }
 const clock=clockView(f,outcomes,cfg,seed)
 el('runs').innerHTML=(warnings.length?'<div class="caution topWarn">'+warnings.join(' ')+'</div>':'')+
 (typeof Intelligence!=='undefined'?Intelligence.snapshotNotes(f):'')+(typeof MatchFocus!=='undefined'?btn('Full-screen simulation','Intelligence.focus()','subtle mf-launch'):'')+weightHeadline(f,outcomes,cfg)+BellChart.view()+
 (typeof Intelligence!=='undefined'?Intelligence.branches(f,outcomes):'')+panel((weightInfo.open?'Open weight · exploratory':q.m.mode)+' · '+num(cfg.count)+' per format',
 '<div>'+desc+'</div>'+simReport(outcomes)+'<div class="'+(p?'outcomes':'')+'">'+outcomes.map(o=>formatSummary(f,o)).join('')+'</div><details><summary>Every finish by winner, round and method</summary>'+outcomes.map(o=>perRound(f,o)).join('')+'</details>')+
 (typeof Octagon!=='undefined'?Octagon.contextPanel(f,q,cfg):'')+effectPanel(f,outcomes)+weightPanel(f,outcomes,cfg)+reservesPanel(f,outcomes)+clock+(f.eraPair?'':StyleMap.view(f))
 const initial=f.id&&p&&rounds(f)===5?1:0
 if(initial&&el('simclock'))clockPick(initial,0)
 else showFormat(0)
 return true
}
async function retryRounds(){
 try{roundDB=await api('rounds');render()}catch{notify('Round data is still unavailable.')}
}
const requestedProspects=new Set()
function prepareProspects(pair){
 for(const z of pair){
  if(!z.fm?.url||z.s.n>=3||importedRows[z.id]?.length)continue
  const key=z.fm.url.split('/').at(-2),now=z.fm.last||'unknown',cache=z.id||z.fm.url
  if(externalLogs[cache]?.length||requestedProspects.has(key+now)||extras.priors[cache]&&(!z.fm.last||z.fm.last<='2026-12-23'))continue
  requestedProspects.add(key+now)
  api('pro/'+key).then(({rows})=>{
    if(!rows?.length)return
    externalLogs[cache]=rows
    if(active==='sim'&&simPair.includes(z.i)&&el('priorInputs'))simulate(true)
  }).catch(()=>requestedProspects.delete(key+now))
 }
}
