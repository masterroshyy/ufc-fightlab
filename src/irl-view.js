// Display only the recorded probabilities. Learning is shown separately to avoid
// recalculating a past prediction from a model that has already seen the result.
const IRLView=(()=>{
 const verdicts={hit:'Hit',miss:'Miss',push:'Push',void:'Void',pending:'Pending',measured:'Measured'}
 const kinds={model:'Model picks',projection:'Projections',alternative:'Other outcomes',reference:'Market reference'}
 const kind=r=>r.benchmark?'reference':r.secondary?'alternative':Number.isFinite(r.estimate)||r.status==='measured'?'projection':'model'
 const status=r=>Object.hasOwn(verdicts,r.status)?r.status:'pending'
 const chance=v=>Number.isFinite(v)&&v>=0&&v<=1
 const decided=r=>['hit','miss'].includes(status(r))&&chance(r.p)
 const count=(n,label)=>num(n)+' '+label+(n===1?'':'s')
 const unique=values=>[...new Set(values.filter(Boolean))]
 const readable=x=>Number.isFinite(x)?Number(x.toFixed(2)).toLocaleString('en-US',{maximumFractionDigits:2}):'—'
 const diff=x=>Number.isFinite(x)?pos(+x.toFixed(2))+readable(x):'—'
 const date=(x,mode='stamp')=>Number.isFinite(Date.parse(x))?when(x,mode)+(mode==='stamp'?' ET':''):''
 const bucket=p=>Math.min(9,Math.floor(p*10))
 const mean=(a,fn)=>a.reduce((sum,r)=>sum+fn(r),0)/a.length
 const rate=a=>mean(a,r=>+(r.status==='hit'))
 const expected=a=>mean(a,r=>r.p)
 const brier=a=>mean(a,r=>(r.p-Number(r.status==='hit'))**2)
 const textValues=r=>[r.market,r.pick,r.actual,r.matchup,r.label].filter(Boolean).join(' ')
 const option=(value,label)=>`<option value="${esc(value)}">${esc(label)}</option>`
 const chartKey=`<span class="irl-key"><span>Forecast</span><span>Actual</span></span>`
 let current=null

 function head(event,back){
  const info=[event.label||event.league,date(event.start,'date')].filter(Boolean)
  const provenance=[date(event.capturedAt)&&'Forecast saved '+date(event.capturedAt),date(event.updatedAt||event.settledAt)&&'Result checked '+date(event.updatedAt||event.settledAt),event.source].filter(Boolean)
  return `<div class="irl-intro">
   <div class="irl-line"><div class="irl-kicker">${icon('audit',19)} Compare to IRL</div>
   ${typeof back==='string'&&back.startsWith('#')?`<a class="irl-archive" href="${esc(back)}">${icon('stats',17)} Results archive</a>`:''}</div>
   <div class="irl-line irl-title"><div><small>${esc(info.join(' · '))}</small><h1>${esc(event.title||'Event results')}</h1></div>
    ${event.summary?`<div class="irl-summary">${esc(event.summary)}</div>`:''}</div>
    ${provenance.length?`<small class="irl-provenance">${esc(provenance.join(' · '))}</small>`:''}
   </div>`
 }
 // Older UFCStats cards have real results but no time-stamped predictions.
 // Resolve only an exact event ID and keep these rows outside the graded table.
 function historicalCard(event){
  if(event.league!=='ufc'||!String(event.id).startsWith('stats-')||typeof historyDB==='undefined'||!historyDB?.events)return ''
  const id=historyDB.events.findIndex(e=>'stats-'+e.id===event.id)
  if(id<0)return ''
  const fights=historyDB.fights.filter(f=>f.e===id).reverse()
  if(!fights.length)return ''
  const method=f=>f.w===null?'No contest':f.w===0?'Draw':/KO/i.test(f.method)?'KO/TKO':
   /submission/i.test(f.method)?'Submission':/decision/i.test(f.method)?'Decision':'Other'
  const colors={'KO/TKO':'var(--g)',Submission:'var(--sky)',Decision:'var(--p)',Draw:'var(--soft)','No contest':'var(--m)',Other:'var(--red)'}
  const counts=Object.keys(colors).map(k=>[k,fights.filter(f=>method(f)===k).length]).filter(([,n])=>n)
  const breakdown=counts.map(([key,n])=>`<i style="width:${n/fights.length*100}%;background:${colors[key]}"></i>`).join('')
  const legend=counts.map(([key,n])=>`<span><i style="background:${colors[key]}"></i>${esc(key)} <b>${n}</b></span>`).join('')
  const bouts=fights.map(f=>{
   const a=historyDB.fighters[f.a].name,b=historyDB.fighters[f.b].name
   const winner=f.w===1?a:f.w===-1?b:f.w===0?'Draw':'No contest'
   const label=esc(a)+' vs '+esc(b)
   const matchup=/^[a-z0-9]{16}$/i.test(f.id)?`<button type="button" onclick="boutDetail('${f.id}')">${label}${icon('stats',17)}</button>`:label
   const hasTime=Number.isFinite(f.t)&&Number.isInteger(f.r)&&f.r>0
   const bars=hasTime&&[3,5].includes(f.n)?Array.from({length:f.n},(_,i)=>{
    const fill=f.r-1>i?100:f.r-1===i?Math.min(100,Math.max(0,f.t/3)):0
    return `<span><i style="width:${fill}%;background:${colors[method(f)]}"></i></span>`
   }).join(''):''
   return `<tr><th scope="row">${matchup}<small>${esc(f.div)}</small></th>
    <td data-label="Winner">${esc(winner)}</td><td data-label="Method">${esc(f.method||'—')}</td>
    <td data-label="Round and time">${hasTime?'R'+f.r+' · '+dur(f.t):'—'}<span class="irl-fight-clock" aria-hidden="true">${bars}</span></td></tr>`
  }).join('')
  return `<section class="irl-box irl-card-actual"><div class="irl-line"><h3>Fight results</h3><small>${count(fights.length,'bout')} · UFCStats</small></div>
   <div class="irl-outcomes" aria-hidden="true">${breakdown}</div><div class="irl-card-key">${legend}</div>
   <small>Select a matchup for fight statistics. Each block in the time chart represents one scheduled round.</small>
   <table aria-label="Recorded fight results" class="irl-bouts">
   <thead><tr><th scope="col">Matchup</th><th scope="col">Winner</th><th scope="col">Method</th><th scope="col">Round and time</th></tr></thead>
   <tbody>${bouts}</tbody></table></section>`
 }

 function overview(model,scored){
  const n=scored.length,hits=scored.filter(r=>r.status==='hit').length
  const extras=['push','void','pending'].map(k=>[verdicts[k],model.filter(r=>status(r)===k).length]).filter(([,v])=>v)
  const stats=[['Hits',hits],['Misses',n-hits],...extras]
  const fraction=n?hits/n:0
  return `<section class="irl-box irl-outcome">
   <div class="irl-line"><h3>Model picks</h3><small>${num(n)} graded</small></div>
   <div class="irl-record">
    <div class="irl-ring">
     <svg viewBox="0 0 120 120" aria-hidden="true" fill="none" stroke-width="10">
      <circle cx="60" cy="60" r="54" stroke="${n?'var(--red)':'var(--line)'}"/>
      ${hits?`<circle cx="60" cy="60" r="54" pathLength="100" stroke-dasharray="${fraction*100} 100" stroke="var(--g)"/>`:''}
     </svg>
     <div><b>${n?pct(fraction,1):'—'}</b><span>Hit rate</span></div>
    </div>
    <div class="irl-tally">${stats.map(([k,v])=>`<div class="irl-line"><span>${k}</span><b>${num(v)}</b></div>`).join('')}</div>
   </div>
   ${n?`<div class="irl-stats">
    <div><small>Avg. forecast</small><b>${pct(expected(scored))}</b></div>
    <div><small>Actual − forecast</small><b>${pp(rate(scored)-expected(scored))}</b></div>
    <div><small>Brier score</small><b>${N(brier(scored),3)}</b></div>
   </div>`:''}
   <small>Only the model’s top picks with a hit or miss count toward accuracy. A lower Brier score means smaller probability errors. Related picks can share the same result.</small>
   </section>`
 }
 function pairs(a,mode){
  const groups=new Map()
  for(const r of a){
   const key=mode==='market'?r.market:mode==='stat'?(r.stat||r.market):bucket(r.p)
   if(!groups.has(key))groups.set(key,[])
   groups.get(key).push(r)
  }
  const list=[...groups]
  if(mode==='band')list.sort(([a],[b])=>a-b)
  return list.map(([key,rows])=>{
   const label=mode==='band'?key*10+'–'+(key+1)*10+'%':key
   const hits=rows.filter(r=>r.status==='hit').length
   const forecast=expected(rows),observed=rate(rows)
   const action='Show '+label+' picks, '+hits+' hits out of '+rows.length+', average forecast '+pct(forecast)+', actual '+pct(observed)
   return `<button type="button" class="irl-pair" aria-label="${esc(action)}" data-irl-group="${mode}" data-irl-value="${esc(key)}">
    <span class="irl-market">${esc(label)} <small>${num(hits)} of ${num(rows.length)} hit</small></span>
    <span class="irl-tracks" aria-hidden="true"><i style="width:${forecast*100}%"></i><i style="width:${observed*100}%"></i></span>
    <span class="irl-pair-values"><b>${pct(forecast)}</b><b>${pct(observed)}</b></span></button>`
  }).join('')
 }
 function groups(scored){
  return `<section class="irl-box irl-groups">
    <div class="irl-line"><h3>Forecast vs. actual</h3>
    <div class="irl-tabs" role="group" aria-label="Group graded picks by">
     <button type="button" aria-pressed="true" data-irl-mode="market">Market</button>
     <button type="button" aria-pressed="false" data-irl-mode="band">Confidence</button>
    </div></div>
    <div class="irl-line irl-keyline"><small>Average forecast and hit rate</small>${chartKey}</div>
    <div data-irl-bars>${pairs(scored,'market')}</div>
    <small data-irl-caption>Select a market to see its graded picks.</small>
   </section>`
 }

 function references(rows){
  const refs=rows.filter(r=>r.benchmark&&!r.secondary&&decided(r))
  if(!refs.length)return ''
  return `<section class="irl-box irl-groups irl-reference">
   <div class="irl-line"><h3>DraftKings player props</h3>${chartKey}</div>
   <small class="irl-refnote">For each line, the chart compares the favored side’s average probability after removing the sportsbook margin with its hit rate. These prices stay outside the model’s track record.</small>
   <div class="irl-prop-bars">${pairs(refs,'stat')}</div>
   <small>Select a stat to inspect the favored sides. Both sides appear in prediction details.</small>
  </section>`
 }

 // Keep units separate. Each pair shares a zero and a scale with the other
 // projections in its unit, including negative margins.
 function projections(rows){
  const pairs=rows.filter(r=>kind(r)==='projection'&&status(r)==='measured'&&Number.isFinite(r.estimate)&&Number.isFinite(r.observed))
  if(!pairs.length)return ''
  const ranges=new Map()
  for(const r of pairs){
   const [low,high]=ranges.get(r.unit)||[0,0]
   ranges.set(r.unit,[Math.min(low,r.estimate,r.observed),Math.max(high,r.estimate,r.observed)])
  }
  return `<section class="irl-box irl-projections"><div class="irl-line"><h3>Score projections</h3>${chartKey}</div>
   <div class="irl-scorelist">${pairs.map(r=>{
    const [low,high]=ranges.get(r.unit)
    const at=x=>(x-low)/(high-low||1)*100
    const bar=x=>`<span class="irl-track" style="--zero:${at(0)}%"><i style="left:${Math.min(at(x),at(0))}%;width:${Math.abs(at(x)-at(0))}%"></i></span>`
    return `<div class="irl-score">
    <div class="irl-line"><b>${esc(r.label||r.market)}</b><small>${esc(r.unit||'')}</small></div>
    ${[r.estimate,r.observed].map((x,i)=>`<div class="irl-line"><span class="irl-sr">${i?'Actual':'Forecast'}</span>${bar(x)}<b>${readable(x)}</b></div>`).join('')}
    <small>Actual − forecast <b>${diff(r.observed-r.estimate)}</b></small></div>`
   }).join('')}</div></section>`
 }

 function learningNote(event,learning,model){
  if(!model.length)return ''
  const markets=unique(model.map(r=>r.market))
  const evidence=markets.map(market=>{
   const cell=learning?.markets?.[market]
   const n=cell?.n||0,events=cell?.events||0
   const ready=n>=10&&events>=3
   const sample=ready&&typeof IRLLearn!=='undefined'?IRLLearn.adjust(learning,market,.65):null
   return {market,n,events,ready,sample,avg:n?(cell.rawExpected??cell.expected)/n:null,observed:n?cell.hits/n:null}
  })
  const total=evidence.filter(m=>m.ready).length
  const sampleSize=learning?.totalEvents||0
  return `<details class="irl-box irl-learning">
   <summary><span class="irl-learning-title">${icon('tune',21)} How ${esc(event.label||event.league)} forecasts adapt</span>
    <span class="irl-learning-note">${total?total+' of '+markets.length+' markets ready':'Collecting results'} · ${count(sampleSize,'event')} ${icon('down',17)}</span></summary>
   <p>Each market needs at least 10 graded picks across 3 events in this league. The model reduces the effect of small samples and limits each adjustment to 5 percentage points. The original forecasts stay fixed.</p>
   <div class="irl-history">${evidence.map(m=>`<div><div class="irl-line"><b>${esc(m.market)}</b><small>${count(m.n,'pick')} · ${count(m.events,'event')}</small></div>
     ${m.n?`<span>Original average <b>${pct(m.avg)}</b> · Hit rate <b>${pct(m.observed)}</b></span>`:''}
     <span>${m.ready&&chance(m.sample)?`65% example adjusted to <b>${pct(m.sample)}</b>`:'Waiting for more results'}</span></div>`).join('')}
   </div>
   <small>These are league totals for the markets in this event. The 65% example illustrates the current adjustment. Alternate outcomes, market references, numerical errors, pushes, voids and pending results do not train it.</small>
  </details>`
 }

 function resultRow(r){
  const type=kind(r),state=status(r)
  const changed=chance(r.raw)&&chance(r.p)&&pct(r.raw)!==pct(r.p)
  const price=Number.isFinite(r.price)&&Math.abs(r.price)>=100?'DK '+am(r.price):''
  const probability=chance(r.p)?`<span class="irl-prob">${pct(r.p)}<span aria-hidden="true"><i style="width:${r.p*100}%"></i></span></span>${changed?`<small>Base ${pct(r.raw)}</small>`:''}`:'—'
  const refund=chance(r.push)&&r.push>0?`<small>Push ${pct(r.push)}</small>`:''
  const sign=state==='measured'&&Number.isFinite(r.error)?`<small>Δ ${diff(r.error)}</small>`:''
  const detail=[type!=='model'?kinds[type]:'',price,date(r.capturedAt)&&'Saved '+date(r.capturedAt)].filter(Boolean)
  return `<tr>
   <th scope="row">${esc(r.market)}${r.matchup?`<small>${esc(r.matchup)}</small>`:''}</th>
   <td data-label="Forecast">${esc(r.pick)}${detail.length?`<small>${esc(detail.join(' · '))}</small>`:''}</td>
   <td data-label="Chance">${probability}${refund}</td>
   <td data-label="Actual">${esc(r.actual|| (state==='pending'?'Awaiting result':'—'))}</td>
   <td><span class="irl-grade irl-${state}">${verdicts[state]}</span>${sign}</td>
  </tr>`
 }
 function results(rows){
  if(!rows.length)return '<div class="irl-empty">No forecasts match these filters.</div>'
  return `<table class="irl-table" aria-label="All recorded forecasts and actual results">
    <thead><tr><th scope="col">Market</th><th scope="col">Forecast</th><th scope="col">Chance</th><th scope="col">Actual</th><th scope="col">Grade</th></tr></thead>
    <tbody>${rows.map(resultRow).join('')}</tbody>
   </table>`
 }
 function table(rows){
  const types=unique(rows.map(kind)),markets=unique(rows.map(r=>r.market)),matches=unique(rows.map(r=>r.matchup))
  const filter=(k,all,list)=>`<select aria-label="${all}" data-irl-filter="${k}">${option('',all)}${list.join('')}</select>`
  const select=(key,label,list)=>filter(key,label,list.map(x=>option(x,x)))
  const grades=Object.entries(verdicts).filter(([k])=>rows.some(r=>status(r)===k))
  const hasMarket=types.includes('reference')
  return `<section class="irl-box irl-ledger" data-irl-ledger>
   <div class="irl-line"><h3 tabindex="-1" data-irl-heading>Prediction details</h3>
    <div class="irl-count"><small data-irl-count role="status">${count(rows.length,'row')}</small><button type="button" data-irl-reset hidden>Clear filters</button></div></div>
   <div class="irl-filters">
    <label>${icon('search',18)}<input type="search" placeholder="Search forecasts" aria-label="Search forecasts and results" data-irl-filter="q"></label>
    ${select('market','All markets',markets)}
    ${filter('type','All forecasts',types.map(k=>option(k,kinds[k])))}
    ${filter('status','All grades',grades.map(([k,title])=>option(k,title)))}
    ${matches.length>1?select('matchup','All matchups',matches):''}
   </div>
   <button type="button" class="irl-selection" hidden data-irl-chip aria-label="Clear chart filter"></button>
   <small class="irl-legend">${hasMarket?'Market references use sportsbook prices and are separate from model picks. ':''}${types.includes('projection')?'Δ is the actual value minus the projection. ':''}${rows.some(r=>r.push>0)?'Win chances exclude pushes. ':''}Grades reflect outcomes only.</small>
   <div data-irl-results>${results(rows)}</div>
   </section>`
 }
 function apply(panel){
  if(!current)return
  const f=Object.fromEntries([...panel.querySelectorAll('[data-irl-filter]')].map(el=>[el.dataset.irlFilter,el.value]))
  const q=norm(f.q)
  const subset=current.rows.filter(r=>
   (!f.market||f.market===r.market)&&(!f.type||f.type===kind(r))&&(!f.status||f.status===status(r))&&
   (!f.matchup||f.matchup===r.matchup)&&(!q||norm(textValues(r)).includes(q))&&
   (!current.chart||decided(r)&&!r.secondary&&(current.chart==='stat'?
    r.benchmark&&(r.stat||r.market)===current.stat:
    kind(r)==='model'&&(current.chart==='market'||bucket(r.p)===current.band))))
  const reset=panel.querySelector('[data-irl-reset]'),chip=panel.querySelector('[data-irl-chip]')
  reset.hidden=!current.chart&&!Object.values(f).some(Boolean)
  chip.hidden=!current.chart
  if(current.chart)chip.innerHTML=(current.chart==='stat'?'Favored sides · '+esc(current.stat):
   'Graded picks'+(current.chart==='band'?' · '+current.band*10+'–'+(current.band+1)*10+'% confidence':''))+' '+icon('x',16)
  panel.querySelector('[data-irl-count]').textContent=num(subset.length)+' of '+count(current.rows.length,'row')
  panel.querySelector('[data-irl-results]').innerHTML=results(subset)
 }
 function interaction(ev){
  const node=ev.target?.closest?.('[data-irl-mode],[data-irl-group],[data-irl-filter],[data-irl-reset],[data-irl-chip]')
  const panel=node?.closest('[data-irl-view]')
  if(!panel||!current)return
  const {irlMode:mode,irlGroup:group,irlValue:value,irlFilter:filter}=node.dataset
  if(filter){
   if(ev.type!==(filter==='q'?'input':'change'))return
   if(filter!=='q'&&filter!=='matchup')current.chart=''
   apply(panel)
   return
  }
  if(ev.type!=='click')return
  if(mode){
   panel.querySelectorAll('[data-irl-mode]').forEach(el=>el.setAttribute('aria-pressed',String(el===node)))
   panel.querySelector('[data-irl-bars]').innerHTML=pairs(current.scored,mode)
   panel.querySelector('[data-irl-caption]').textContent=mode==='market'?'Select a market to see its graded picks.':'Select a confidence range to see its graded picks. Ranges include their lower bound. The last includes 100%.'
   return
  }
  current.chart=group||''
  current.band=group==='band'?+value:null
  current.stat=group==='stat'?value:null
  panel.querySelectorAll('[data-irl-filter]').forEach(input=>{
   input.value=group==='market'&&input.dataset.irlFilter==='market'?value:group&&input.dataset.irlFilter==='type'?group==='stat'?'reference':'model':''
  })
  apply(panel)
  if(group){
   panel.querySelector('[data-irl-heading]').focus({preventScroll:true})
   panel.querySelector('[data-irl-ledger]').scrollIntoView({block:'start'})
  }else panel.querySelector('[data-irl-filter="q"]').focus({preventScroll:true})
 }
 if(typeof document!=='undefined')for(const ev of ['click','input','change'])document.addEventListener?.(ev,interaction)
 function render(event,learning,backHash){
  const order=Object.keys(kinds)
  const rows=(event.rows||[]).slice().sort((a,b)=>order.indexOf(kind(a))-order.indexOf(kind(b)))
  const model=rows.filter(r=>kind(r)==='model')
  const scored=model.filter(decided)
  current={rows,scored,chart:''}
  const top=head(event,backHash)
  const noData=!rows.length?'No pre-event forecast was saved for this event. Its result stays outside model accuracy and learning.':
   !model.length?'No model picks were saved for this event. The available comparisons are listed below.':
   !scored.length?'No picks have a hit or miss yet. Pending results, pushes and voids stay outside the hit rate.':''
  return `<div class="irl-view" data-irl-view>${top}
   ${noData?`<div class="irl-box irl-empty">${icon('info',21)}<span>${esc(noData)}</span></div>`:''}
   ${scored.length?`<div class="irl-charts">${overview(model,scored)}${groups(scored)}</div>`:''}
   ${typeof Validation!=='undefined'?Validation.history(event):''}
   ${projections(rows)}
   ${references(rows)}
   ${learningNote(event,learning,model)}
   ${rows.length?table(rows):historicalCard(event)}
  </div>`
 }
 return {render}
})()
