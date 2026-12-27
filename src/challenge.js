// Fork (BetLab): only the private challenge endpoint can lock and reveal a call.
const Challenge=(()=>{
 let league='ufc',slate=[],rows=[],idx=0,side='',confidence=60,shown=6,seq=0,busy=false,reveal=null
 const guarded=()=>typeof Viewing!=='undefined'&&Viewing.on()
 const root=()=>el('ar-challenge')
 const leagues=()=>[['ufc','UFC'],...sportLeagues.filter(l=>!['soccer','golf','racing','rugby'].includes(l.kind)).map(l=>[l.id,l.label])]
 const mark=(id,name)=>typeof Sports!=='undefined'&&Sports.competitor?Sports.competitor(id,name):''
 const label=r=>leagues().find(([id])=>id===r.league)?.[1]||r.league
 const time=t=>esc(when(t,'stamp'))+' ET'
 const title=r=>esc(r.home)+' vs '+esc(r.away)
 const action=(name,js,style='subtle')=>btn(name,'Challenge.'+js,style)
 const empty=()=>sub('No open matchups here with a recorded two-way forecast. Check another sport or refresh the schedule.')
 function view(){
  if(guarded())return ''
  const job=++seq
  queueMicrotask(()=>load(job))
  return '<div id="ar-challenge" class="ar-space" aria-live="polite">'+sub('Checking the schedule…')+'</div>'
 }
 function reset(){
  side='';confidence=60;reveal=null
 }
 async function load(job=++seq){
  const host=root()
  if(!host||guarded()||job!==seq)return
  busy=true
  host.innerHTML=sub('Checking the schedule…')
  try{
   const data=await api('arena/challenge?league='+league)
   if(job!==seq||host!==root()||guarded())return
   rows=data.rows;slate=data.slate;idx=0;reset()
   render()
  }catch{
   if(job===seq&&host===root()&&!guarded())host.innerHTML=note('Could not load your private forecasts.')+action('Retry','load()')
  }finally{if(job===seq)busy=false}
 }
 function summary(data){
  const {scored,pending}=ReportCard.compare(data)
  return {n:scored.length,you:ReportCard.stats(scored,'user').wins,model:ReportCard.stats(scored,'model').wins,pending}
 }
 function scoreboard(){
  const {n,you,model,pending}=summary(rows)
  const stat=(name,count)=>'<div><small>'+name+'</small><strong>'+(n?count+' / '+n:'—')+'</strong></div>'
  return panel('Your score vs BetLab','<div class="bm-score">'+stat('You',you)+stat('BetLab',model)+'</div>'+
   sub((n?'Correct picks across the same '+n+' decided '+(n===1?'matchup':'matchups')+' in all sports. ':'Your score appears after the first confirmed winner. ')+
    (pending?pending+' pending. ':'')+'Draws and voids are excluded.')+
   btn('View report card',"Arena.open('report')",'subtle'))
 }
 function verdict(r){
  return r.grade==='a'||r.grade==='b'?'Winner · '+esc(r.grade==='a'?r.home:r.away):
   r.grade==='draw'?'Draw · unscored':r.grade==='void'?'Void · unscored':Date.parse(r.start)<=Date.now()?'Awaiting result':'Locked'
 }
 function compare(r){
  const same=(r.percent>50)===(r.model>.5)
  const bar=(name,p)=>'<div class="bm-comparison"><span>'+name+'</span><b>'+pct(p)+'</b><i><u style="width:'+p*100+'%"></u></i><b>'+pct(1-p)+'</b></div>'
  return '<div class="bm-pair"><strong>'+mark(r.league,r.home)+esc(r.home)+'</strong><strong>'+mark(r.league,r.away)+esc(r.away)+'</strong></div>'+
   bar('You',r.percent/100)+bar('BetLab',r.model)+
   sub((same?'You both picked ':'You picked different sides. BetLab picked ')+esc(r.model>.5?r.home:r.away)+'.')+
   '<small>Model recorded '+time(r.capturedAt)+'<br>Your call locked '+time(r.lockedAt)+'</small>'
 }
 function history(){
  if(!rows.length)return ''
  return panel('Private history',rows.slice(0,shown).map(r=>
   '<details class="ar-fold"><summary>'+title(r)+'<small>'+esc(label(r))+' · '+time(r.start)+' · '+verdict(r)+'</small></summary>'+compare(r)+'</details>'
  ).join('')+(shown<rows.length?action('Show more','more()'):''))
 }
 function game(){
  if(reveal)return '<div id="bm-reveal" tabindex="-1"><div class="eyebrow">Call locked · '+esc(label(reveal))+'</div>'+
   '<small>'+time(reveal.start)+'</small>'+compare(reveal)+'<div class="ar-controls">'+action(slate.length?'Next matchup':'Choose another sport','next()','primary')+'</div></div>'
  const g=slate[idx]
  const menu='<div class="bm-league"><select aria-label="Challenge sport" onchange="Challenge.sport(this.value)">'+opts(leagues(),league)+'</select>'+
   action('Refresh','load()','text')+'</div>'
  if(!g)return menu+empty()
  const pick=k=>'<button id="bm-'+k+'" aria-pressed="'+(k===side)+'" onclick="Challenge.choose(\''+k+'\')">'+mark(league,g[k])+esc(g[k])+'</button>'
  return menu+'<select aria-label="Challenge matchup" onchange="Challenge.change(this.value)">'+
   opts(slate.map((r,i)=>[i,r.home+' vs '+r.away+' · '+when(r.start,'stamp')+' ET']),idx)+'</select>'+
   '<small>'+time(g.start)+(league==='ufc'?' · Card start':'')+'</small>'+
   '<div class="bm-sides" role="group" aria-label="Choose a winner">'+pick('home')+pick('away')+'</div>'+
   '<div id="bm-controls">'+controls(g)+'</div>'
 }
 function controls(g){
  if(!side)return sub('Pick a winner to set your confidence. BetLab’s forecast stays hidden until you lock your call.')
  return '<label class="bm-row" for="bm-confidence"><span>Chance '+esc(g[side])+' wins</span><b id="bm-value">'+confidence+'%</b></label>'+
   '<input type="range" min="51" max="99" step="1" id="bm-confidence" value="'+confidence+'" oninput="Challenge.slide(this.value)">'+
   '<small>Private to you. Your call cannot be changed once locked.</small>'+
   '<button type="button" id="bm-lock" class="btn primary" onclick="Challenge.lock()">Lock &amp; reveal model</button>'
 }
 function render(){
  const host=root()
  if(!host||guarded())return
  host.innerHTML='<div class="bm-grid">'+panel('Your prediction','<fieldset id="bm-game">'+game()+'</fieldset><div id="bm-error" role="alert"></div>')+scoreboard()+'</div>'+history()
 }
 function next(){
  if(busy||guarded()||!root())return
  reset()
  idx=0
  render()
  el('bm-game').querySelector('select')?.focus()
 }
 function sport(value){
  if(busy||!leagues().some(([id])=>id===value))return
  league=value
  load()
 }
 function change(value){
  if(busy||guarded()||!slate[+value])return
  idx=+value;reset()
  render()
  el('bm-home')?.focus()
 }
 function choose(k){
  if(busy||guarded()||!slate[idx]||reveal||!['home','away'].includes(k))return
  side=k
  for(const s of ['home','away'])el('bm-'+s).setAttribute('aria-pressed',String(side===s))
  el('bm-controls').innerHTML=controls(slate[idx])
 }
 function slide(value){
  if(busy||!Number.isInteger(+value)||+value<51||+value>99)return
  confidence=+value
  el('bm-value').textContent=confidence+'%'
 }
 async function lock(){
  const g=slate[idx],host=root(),job=seq
  if(!g||!side||busy||!host||guarded()||reveal)return
  const error=el('bm-error'),field=el('bm-game')
  const fail=message=>{error.innerHTML=note(esc(message))+action('Reload calls','load()','text')}
  if(!(Date.parse(g.start)>Date.now()))return fail('This matchup has closed.')
  field.disabled=busy=true
  error.textContent='Locking your call…'
  try{
   const {row}=await api('arena/challenge',{...g,percent:side==='home'?confidence:100-confidence})
   if(job!==seq||host!==root()||guarded())return
   rows.unshift(row)
   reveal=row
   slate.splice(idx,1)
   render()
   el('bm-reveal').focus()
  }catch(e){
   if(job===seq&&host===root()&&!guarded()){
    field.disabled=false
    fail(e.status===409?e.message:'Could not confirm the lock. Reload your calls before retrying.')
   }
  }finally{if(job===seq)busy=false}
 }
 return {view,load,next,sport,change,choose,slide,lock,summary,more(){shown+=10;render()}}
})()
