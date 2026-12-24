// Evaluate stored pre-fight probabilities directly, independent of simulation count or seed.
const FightReplay=(()=>{
 const methods=['KO/TKO','Submission','Decision']
 const top=arr=>arr.indexOf(Math.max(...arr))
 const mean=(rs,fn)=>rs.length?Model.sum(rs.map(fn))/rs.length:null
 const hit=(r,p=r.p)=>+(p>=.5)===r.y
 const confidence=p=>Math.max(p,1-p)
 const state={year:'all',length:'all',division:'all',search:'',calls:'all',limit:30}
 function rows(){
  const idx=new Map(historyDB.fights.map(f=>[f.id,f]))
  return replayData.rows.flatMap(r=>{
   const f=idx.get(r.id)
   if(!f)return []
   const ev=historyDB.events[f.e]
   return [{...r,f,date:ev.date,event:ev.name,a:historyDB.fighters[f.a].name,b:historyDB.fighters[f.b].name,y:+(f.w===1),method:Model.classify(f.method)}]
  }).sort((a,b)=>b.date.localeCompare(a.date))
 }
 function score(rs,forecast=r=>r.p){
  const n=rs.length
  if(!n)return null
  const correct=rs.filter(r=>hit(r,forecast(r))).length,acc=correct/n
  const z=1.95996398454,den=1+z*z/n,center=(acc+z*z/(2*n))/den
  const half=z*Math.sqrt((acc*(1-acc)+z*z/(4*n))/n)/den
  return {n,correct,acc,brier:mean(rs,r=>(r.y-forecast(r))**2),conf:mean(rs,r=>confidence(forecast(r))),lo:Math.max(0,center-half),hi:Math.min(1,center+half)}
 }
 function group(rs,label){
  const m=score(rs),old=score(rs,r=>r.base)
  if(!m)return ''
  const added=rs.filter(r=>hit(r)&&!hit(r,r.base)).length,lost=added+old.correct-m.correct
  return `<article class="rp-score">
   <div class="eyebrow">${label}</div>
   <div class="rp-number"><strong>${pct(m.acc)}</strong><span>${num(m.correct)} of ${num(m.n)} correct</span></div>
   <div class="rp-band" aria-hidden="true"><i style="left:${100*m.lo}%;width:${100*(m.hi-m.lo)}%"></i><b style="left:${100*m.acc}%"></b><em style="left:${100*old.acc}%"></em></div>
   <div class="rp-line">95% interval · ${pct(m.lo)} to ${pct(m.hi)}</div>
   ${kv('Previous model',pct(old.acc)+' · '+num(old.correct)+' correct')}
   ${kv('Change in accuracy',pp(m.acc-old.acc))}
   ${kv('Brier · new / previous',N(m.brier,4)+' / '+N(old.brier,4))}
   <div class="rp-line">${added+lost} changed picks · ${added} gained · ${lost} lost</div>
  </article>`
 }
 function accuracy(rs,fn){
  if(!rs.length)return '—'
  const n=rs.filter(fn).length
  return pct(n/rs.length)+' <small>('+num(n)+'/'+num(rs.length)+')</small>'
 }
 function outcomes(rs){
  const finishes=rs.filter(r=>r.method<2)
  return panel('Method and timing',
   kv('Finish or decision',accuracy(rs,r=>(r.methods[2]>=.5)===(r.method===2)))+
   kv('Win method',accuracy(rs,r=>top(r.methods)===r.method))+
   kv('Finish round',accuracy(finishes,r=>top(r.timing)+1===r.f.r))+
   note('Method predictions combine the chances for both fighters before the fight. Round accuracy counts only fights that actually ended by KO/TKO or submission.')+
   grid(['Outcome','Mean forecast','Actual'],methods.map((m,i)=>[m,pct(mean(rs,r=>r.methods[i])),pct(mean(rs,r=>+(r.method===i)))])))
 }
 function calibration(rs){
  const bins=[.5,.55,.6,.65,.7,.75]
  const spans=bins.map((lo,i)=>{
   const hi=bins[i+1],s=score(rs.filter(r=>confidence(r.p)>=lo&&(!hi||confidence(r.p)<hi)))
   if(!s)return ''
   return `<div class="rp-bin"><span>${N(lo*100,0)}${hi?'–'+N(hi*100,0)+'%':'%+'} <small>· ${s.n}</small></span><i aria-hidden="true"><b style="width:${s.acc*100}%"></b><em style="left:${s.conf*100}%"></em></i><strong>${pct(s.conf)} / ${pct(s.acc)}</strong></div>`
  }).join('')
  const summary=score(rs)
  return panel('Did the favorites win as often as expected?',
   sub('The average favorite had a '+pct(summary.conf)+' forecast and won '+pct(summary.acc)+' of the time.')+
   '<div class="rp-key"><span>Band · bouts</span><span>Forecast / actual</span></div>'+spans+
   note('The line marks the mean forecast. The bar shows how often the favorite won. Small groups can fluctuate sharply.'))
 }
 function conditional(rs){
  const lines=[]
  for(let i=0;i<5;i++){
   const eligible=rs.filter(r=>r.f.n>i)
   if(!eligible.length)continue
   const reached=eligible.filter(r=>r.f.r>i)
   const m=score(reached,r=>r.remaining[i]),opening=score(reached)
   const survival=mean(eligible,r=>1-Model.sum(r.timing.slice(0,i)))
   lines.push(['R'+(i+1),pct(survival),pct(reached.length/eligible.length)+' <small>('+reached.length+'/'+eligible.length+')</small>',m?num(m.correct)+' of '+num(m.n):'—',m?pct(m.acc):'—',opening?pct(opening.acc):'—',m?N(m.brier,4):'—'])
  }
  return panel('When the fight reached a later round',
   sub('Each forecast assumes only that both fighters made it to the bell. The model has no scorecard or damage information from that fight. Compare its revised pick with its opening pick on the same fights.')+
   grid(['Start','Predicted to reach','Actually reached','Winner picks','At bell','Opening pick','Brier'],lines)+note('Technical decisions count as decisions. Only rounds that actually started count toward winner accuracy. Only five-round bookings enter the R4 and R5 rows.'))
 }
 const different=r=>r.usual?.length===2&&r.usual.every(v=>Number.isFinite(v)&&v>0)&&r.usual[0]!==r.usual[1]
 const heavier=r=>r.usual[0]>r.usual[1]
 const pounds=v=>v>0?N(v,0)+' lb':'—'
 function divisions(rs){
  const cross=rs.filter(different)
  const title='When fighters usually competed in different divisions'
  if(!cross.length)return panel(title,note('No qualifying bouts with two known, different usual divisions for this selection.'))
  const s=score(cross),old=score(cross,r=>r.base)
  const wins=cross.filter(r=>heavier(r)===!!r.y).length
  const forecast=mean(cross,r=>heavier(r)?r.p:1-r.p)
  const line=(l,v,c='')=>'<div class="rp-weight"><div class="rp-key"><span>'+l+'</span><b>'+pct(v)+'</b></div><i><b class="'+c+'" style="width:'+100*v+'%"></b></i></div>'
  const stats=(l,m)=>[l,m.correct+' of '+m.n,pct(m.acc),N(m.brier,4)]
  return panel(title,
   '<div class="cols"><div>'+sub('The fighter from the higher usual division won <b>'+wins+' of '+s.n+'</b> fights.')+
   line('Expected win rate',forecast,'rp-expected')+line('Observed win rate',wins/s.n)+'</div>'+
   grid(['Model','Picks right','Accuracy','Brier'],[stats('New',s),stats('Previous',old)])+'</div>'+
   note('The usual division is the most common weight limit in each fighter’s last three standard UFC division bouts before the fight, or fewer if necessary. The latest bout breaks ties. These were real bookings at an agreed weight. Division limits cannot tell us actual fight-night weight or prove a size advantage. Large hypothetical gaps may have little comparable evidence.'))
 }
 function details(){
  const excluded=Object.entries(replayData.excluded).map(([k,v])=>kv(esc(k),num(v))).join('')
  return `<details><summary>How the backtest works and which bouts counted</summary>
   <div class="cols"><div>
   <p>We trained on ${num(replayData.trained)} fights before 2024, then kept the model fixed. We updated the fighter statistics after each fight date to keep same-day results out of the forecasts. These are exact probabilities at default settings, so the trial count cannot change the scores.</p>
   <p>We replayed UFC fights scheduled for three or five rounds from Jan 1, 2024 through ${when(replayData.through)}. Both fighters needed at least three prior measured UFC bouts. Both fighters in the training sample needed at least one prior measured UFC bout. The comparison uses the previous winner model on the same test fights. We use official scale records from earlier bouts only, leaving the median comparison neutral if either is missing. A pick counts as correct if the higher-probability fighter won.</p>
   </div><div>
   <h4>Excluded across the full test period</h4>${excluded}
   <p>Current bios may include later corrections. We left out present-day regional records. We inspected an earlier version before adding weigh-in history. The previous model has already been examined on this period, so this is a retrospective test. The true effect of changing a single fight from three to five rounds is unobservable. This test cannot prove how much cardio alone causes an outcome or guarantee future accuracy.</p>
   </div></div>
  </details>`
 }
 function select(rs){
  return rs.filter(r=>(state.year==='all'||r.date.startsWith(state.year))&&(state.length==='all'||r.f.n===+state.length)&&(state.division==='all'||different(r)))
 }
 function review(rs){
  const query=norm(state.search)
  return rs.filter(r=>(!query||norm(r.a+' '+r.b+' '+r.event).includes(query))&&
    (state.calls==='all'||(state.calls==='single'?Conformal.data().records.get(r.id)?.size===1:state.calls==='pass'?Conformal.data().records.get(r.id)?.size===2:state.calls==='changed'?hit(r)!==hit(r,r.base):hit(r)===(state.calls==='right'))))
 }
 function inspect(rs){
  const set=review(rs)
  if(!set.length)return note('No matches for these filters.')
  const lines=set.slice(0,state.limit).map(r=>{
   const pick=r.p>=.5?r.a:r.b,actual=r.y?r.a:r.b
   return [btn(r.a+' vs '+r.b,'boutDetail('+JSON.stringify(r.id)+')','text')+'<br><small>'+r.date+' · '+r.f.n+' rounds</small>',
    '<span class="'+(hit(r)?'green':'red')+'">'+(hit(r)?'Correct':'Missed')+'</span>',
    esc(pick)+' · '+pct(confidence(r.p)),esc(Conformal.label(r)),esc(actual)+' · '+methods[r.method]+(r.method===2?'':' R'+r.f.r),
    methods[top(r.methods)]+' · '+pct(Math.max(...r.methods)), 'R'+(top(r.timing)+1),(r.usual||[null,null]).map(pounds).join(' / '),pounds(r.limit),esc(r.base>=.5?r.a:r.b)+' · '+pct(confidence(r.base))]
  })
  return '<div class="rp-key"><span>'+lines.length+' of '+num(set.length)+' fights</span>'+btn('Download filtered CSV','FightReplay.download(true)','text','save')+'</div>'+
   grid(['Fight · review totals','Pick','Forecast','Conformal set','Actual','Top method','If finished','Usual limits A / B','Scheduled limit','Previous pick'],lines)+
   (lines.length<set.length?btn('Show more','FightReplay.more()','subtle'):'')
 }
 function download(filtered=false){
  const selected=select(rows()),set=filtered?review(selected):selected
  const header=['Fight ID','Date','Event','Scheduled rounds','A','B','Earlier median A (lb)','Earlier median B (lb)','Usual A (lb)','Usual B (lb)','Scheduled limit (lb)','P(A)','Baseline P(A)','Winner','Actual method','Last round','Pick','Correct','Most likely method','Likeliest round if finished','P(KO/TKO)','P(Submission)','P(Decision)',
   ...[1,2,3,4,5].map(i=>'P(finish in R'+i+')'),...[1,2,3,4,5].map(i=>'P(A wins given start R'+i+')'),'Target %','Conformal set','Calibration fights','Score cutoff','Set size','Covers winner','Opening source','Pick odds','Net per $1 (all picks)']
  const line=r=>[r.id,r.date,r.event,r.f.n,r.a,r.b,r.medians?.[0]??'',r.medians?.[1]??'',r.usual?.[0]??'',r.usual?.[1]??'',r.limit??'',r.p,r.base,r.y?r.a:r.b,methods[r.method],r.f.r,r.p>=.5?r.a:r.b,+hit(r),methods[top(r.methods)],top(r.timing)+1,...r.methods,
    ...Array.from({length:5},(_,i)=>r.timing[i]??''),...Array.from({length:5},(_,i)=>r.remaining[i]??''),...Conformal.csv(r)]
  const cell=v=>'"'+(typeof v==='string'&&/^[=+@\-\s]/.test(v)?"'":'')+String(v).replaceAll('"','""')+'"'
  const csv=[header,...set.map(line)].map(r=>r.map(cell).join(',')).join('\r\n')
  const a=document.createElement('a'),url=URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8;'}))
  a.href=url;a.download='FightLab-backtest-'+state.year+'-'+state.length+'-rounds.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)
 }
 function view(){
  const all=rows()
  const years=[...new Set(all.map(r=>r.date.slice(0,4)))].sort()
  const filter=(name,label,options)=>`<select aria-label="${label}" onchange="FightReplay.update('${name}',this.value)">${opts(options,state[name])}</select>`
  return `<div id="replay"><div class="rp-header"><h2>Theoretical fights · Backtest</h2>
  <div class="row">${filter('length','Scheduled length',[['all','Both formats'],[3,'3 rounds'],[5,'5 rounds']])}${filter('year','Backtest year',[['all','All years'],...years])}${filter('division','Usual divisions',[['all','All divisions'],['different','Different usual divisions']])}</div></div>
  <div id="rp-report">${report(select(all))}</div></div>`
 }
 function report(rs){
  if(!rs.length)return note('No eligible fights for these filters.')
  const groups=state.length==='all'?[group(rs,'All fights'),...[3,5].map(i=>group(rs.filter(r=>r.f.n===i),i+' rounds'))]:[group(rs,state.length+' rounds')]
  const headline=panel('Winner accuracy',
   '<div class="rp-groups">'+groups.join('')+'</div>'+
   note('Green shows winner accuracy and its 95% Wilson interval. Purple marks the previous model. Repeated fighters and shared events may widen the uncertainty. Lower Brier scores mean better probability estimates. A constant 50% forecast scores 0.2500.')+details(),
   btn('Download CSV','FightReplay.download()','subtle','save'))
  const table=`<details class="panel"><summary>Review individual predictions · ${num(rs.length)} fights</summary>
    <div class="filters"><input type="search" aria-label="Find a fight" placeholder="Search fighter or event" value="${esc(state.search)}" oninput="FightReplay.narrow('search',this.value)"><select aria-label="Prediction result" onchange="FightReplay.narrow('calls',this.value)">${opts([['all','All predictions'],['right','Correct picks'],['wrong','Missed picks'],['changed','Changed picks'],['single','Conformal · one fighter'],['pass','Conformal · both fighters']],state.calls)}</select></div>
    <div id="rp-list">${inspect(rs)}</div></details>`
  return Conformal.view(rs)+ResultsPlot.build(rs)+headline+'<div class="cols">'+outcomes(rs)+calibration(rs)+'</div>'+conditional(rs)+divisions(rs)+table
 }
 function update(k,v){
  state[k]=v;state.limit=30;state.search='';state.calls='all'
  el('rp-report').innerHTML=report(select(rows()))
 }
 function narrow(k,v){state[k]=v;state.limit=30;el('rp-list').innerHTML=inspect(select(rows()))}
 function more(){state.limit+=50;el('rp-list').innerHTML=inspect(select(rows()))}
 return {rows,score,view,download,update,narrow,more}
})()
function replayView(){return FightReplay.view()}
