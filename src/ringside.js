// A separate read-only experience. No live inference or personal scorecard
// is used to price markets, settle tickets, or grade the pre-fight model.
const Ringside=(()=>{
 const M=OctagonMath,O=Octagon
 const choices=[0,30,60,90,120,180,300],streams=new Map()
 const num=x=>Number.isFinite(x),show=x=>num(x)?String(x):'—'
 const at=x=>Date.parse(x),sum=a=>a.reduce((x,y)=>x+y,0)
 const label=(f,j)=>esc(nameParts(f.names[j])[1])
 const gap=(s,k)=>s?.length===2&&s.every(a=>num(a[k]))?s[0][k]-s[1][k]:null
 const signed=x=>num(x)?(x>0?'+':'')+x:'—'
 const stamp=t=>when(t,'time')+' ET'
 const shell=(title,body,extra='')=>'<section class="rs-panel"><div class="rs-row"><h3>'+title+'</h3>'+extra+'</div>'+body+'</section>'
 const badge=t=>'<span class="rs-badge">'+esc(t)+'</span>'
 const action=(t,js,cls='subtle')=>btn(t,'Ringside.'+js,cls)
 let offset=0,event='',bout='',zone='head',point=-1,metric='sig',clock=null,archiveDB,archive=[],byFight,signature='',lastFocus=''
 try{const s=+accountStorage.getItem('rs-delay');if(choices.includes(s))offset=s}catch{}
 let hideScores=false,revealed=''
 try{hideScores=accountStorage.getItem('rs-hide')==='1'}catch{}
 const delay=()=>offset,masked=()=>offset!==0||hideScores,concealed=()=>hideScores
 function protect(v){
  hideScores=!!v;revealed=''
  try{accountStorage.setItem('rs-hide',v?'1':'0')}catch{}
  setDelay(offset)
 }
 function reveal(){revealed=lastFocus;draw(true)}
 function setDelay(v){
  if(!choices.includes(+v))return
  offset=+v;point=-1;revealed=''
  if(typeof Viewing!=='undefined')Viewing.sync()
  else if(typeof Arena!=='undefined')Arena.unfloat()
  try{accountStorage.setItem('rs-delay',String(offset))}catch{}
  if(typeof document!=='undefined'){
   const chip=el('px-pin')
   if(masked()&&chip){chip.hidden=true;chip.innerHTML=''}
   const notice=el('notice')
   if(masked()&&notice)notice.textContent=''
   if(el('rs-center')){draw(true);if(typeof Viewing!=='undefined'&&typeof Arena!=='undefined'&&active==='arena')Arena.render()}
   else if(typeof render==='function'&&typeof active!=='undefined'&&active==='arena')render()
  }
 }
 function controls(){
  return '<label class="rs-delay">Watch delay<select aria-label="Watch delay" onchange="Ringside.setDelay(this.value)">'+opts(choices.map(s=>[s,!s?'Off':s%60?s+' sec':s/60+' min']),offset)+'</select></label><label class="rs-delay"><input type="checkbox" onchange="Ringside.protect(this.checked)" '+(hideScores?'checked':'')+'>Hide results</label>'
 }
 // Only release observations after the selected device delay, independent
 // of publisher clock, corrections, pauses, dropped snapshots or failed reads.
 function buffer(key,data){
  const now=Date.now(),cut=now-offset*1000
  let rows=streams.get(key)||[]
  if(data!==undefined){
   rows=rows.filter(r=>r.t<=now&&now-r.t<=420000)
   if(!rows.length||rows.at(-1).data!==data)rows.push({t:now,data})
   if(rows.length>96)rows.splice(0,rows.length-96)
   streams.set(key,rows)
   if(streams.size>100)streams.delete(streams.keys().next().value)
  }
  for(let i=rows.length-1;i>=0;i--)if(rows[i].t<=cut)return rows[i].data
  return null
 }
 function observe(raw){
  buffer('ufc-ringside',raw)
  if(typeof document!=='undefined'&&el('rs-center'))draw()
 }
 function open(e='',f=''){
  event=String(e);bout=String(f);point=-1
  Arena.open('ringside')
 }
 function select(k,v){
  if(k==='event'){event=v;bout='';point=-1}
  if(k==='fight'){bout=v;point=-1}
  if(k==='point')point=Number(v)
  if(k==='metric')metric=v
  if(k==='zone')zone=v
  draw(true)
 }
 function replay(id){
  const c=archive.find(c=>c.fights.some(f=>f.id===id))
  if(!c)return
  event=c.id;bout=id;point=-1;draw(true)
  el('rs-center')?.scrollIntoView?.({block:'start'})
 }
 // The historical replay table was assembled chronologically. Only archived
 // pre-fight forecasts can populate a retrospective, never today's ratings.
 function buildArchive(){
  if(archiveDB===historyDB||!historyDB?.fights||!roundDB||typeof replayData==='undefined')return
  const forecasts=new Map(replayData.rows.map(x=>[x.id,x])),groups=new Map()
  byFight=new Map()
  for(let i=historyDB.fights.length-1;i>=0;i--){
   const b=historyDB.fights[i],r=forecasts.get(b.id),ev=historyDB.events[b.e]
   if(!r||![3,5].includes(b.n)||![1,-1].includes(b.w)||!ev||at(ev.date+'T00:00Z')>Date.now()-2*86400000)continue
   const rows=roundDB[b.id]
   if(rows?.length!==b.r||!rows.every(pair=>pair?.length===2))continue
   const c=groups.get(ev.id)||{id:'h'+ev.id,date:ev.date+'T12:00:00Z',name:ev.name,state:'post',archive:true,fights:[]}
   const f={id:b.id,ids:[b.a,b.b].map(j=>historyDB.fighters[j].id),names:[b.a,b.b].map(j=>historyDB.fighters[j].name),
    division:b.div,n:b.n,state:'post',r:b.r,clock:dur(b.t),winner:b.w===1?0:1,method:b.method,
    past:{b,replay:r,rows,side:0}}
   c.fights.push(f);groups.set(ev.id,c);byFight.set(b.id,f)
  }
  archiveDB=historyDB;archive=[...groups.values()]
 }
 function book(){
  return (board?.cards||[]).filter(c=>at(c.date)>Date.now()).map(c=>({...c,state:'pre',fights:c.fights.map(O.simple)}))
 }
 function options(){
  buildArchive()
  const raw=buffer('ufc-ringside'),current=raw?.cards?.filter(c=>c.fights?.length)||[]
  const items=[...current,...book().filter(c=>!current.some(v=>v.id===c.id)),...archive]
  const newest=current.find(c=>c.state==='in'||c.state==='awaiting')
  const c=items.find(c=>c.id===event)||items.find(c=>c.fights.some(x=>x.id===bout))||newest||current[0]||archive[0]||items[0]
  if(!c)return {items,raw}
  const candidates=c.fights
  const f=candidates.find(f=>f.id===bout)||candidates.find(f=>f.state==='in')||
    (c.state==='post'?candidates.find(f=>f.r>1&&(f.recorded||f.past||roundDB&&O.previousFight(c,f)?.replay)):candidates.find(f=>f.state==='pre'))||candidates[0]
  if(f&&lastFocus!==c.id+'-'+f.id){revealed='';point=-1;lastFocus=c.id+'-'+f.id}
  return {items,raw,c,f}
 }
 const normalize=rows=>rows?.length===2?rows.map(s=>({...s,sec:num(s.sec)?s.sec:/^\d+:[0-5]\d$/.test(s.ctrl)?60*+s.ctrl.split(':')[0]+Number(s.ctrl.slice(-2)):null})):null
 function series(f,m,past,stale){
  const list=[]
  if(!m)return list
  const push=(round,stats,name,live=false,time=null)=>{
   const q=(live?M.liveUpdate:M.update)(m,round,stats)
   if(num(q.p)&&num(q.finish))list.push({...q,done:round,stats,name,live,time})
  }
  push(0,null,'Bell')
  if(f.state==='post'&&past?.rows){
   for(let i=1;i<past.rows.length;i++)push(i,M.fromRows(past.rows.slice(0,i),past.side),'R'+(i+1)+' start')
  }else if(['in','post'].includes(f.state)&&!stale){
   const trace=[...f.trace||[]]
   if(f.state==='in'&&f.r&&f.r<=f.n){
    const fresh=f.stats&&valid(f.statsAt)
    const latest=trace.at(-1)
    if(!latest||latest.r!==f.r||fresh&&JSON.stringify(f.stats)!==JSON.stringify(latest.stats)){
     trace.push({r:f.r,stats:fresh?f.stats:null,clock:f.clock,at:f.statsAt})
    }
   }
   for(const row of trace){
    if(!Number.isInteger(row.r)||row.r<1||row.r>m.hazards.length||row.r<list.at(-1).done+1)continue
    if(!row.stats&&list.at(-1).done===row.r-1)continue
    push(row.r-1,normalize(row.stats),'R'+row.r+(row.clock?' · '+row.clock:''),true,at(row.at))
   }
  }
  return list
 }
 function valid(t){
  const age=Date.now()-offset*1000-at(t)
  return age>=-5000&&age<90000
 }
 // Preserve the fitted remaining-round timing mix while allocating the
 // conditional probability of any finish. Include the decision in the total.
 function timing(m,q){
  if(!q||!m)return []
  let life=1
  const mass=m.hazards.slice(q.done).map(h=>{const v=life*(1-h[4]);life*=h[4];return v})
  const total=sum(mass)
  if(!(total>0)&&q.finish>1e-7)return []
  return [...mass.map((v,i)=>['R'+(q.done+i+1),total?v*q.finish/total:0]),['Decision',1-q.finish]]
 }
 function movement(f,m,prev,now){
  if(!prev||!now||!m)return ''
  const change=now.p-prev.p
  const list=[]
  if(now.done!==prev.done){
   const update=now.live?M.liveUpdate:M.update
   const moved=update(m,now.done,prev.stats).p
   list.push({delta:moved-prev.p,text:'Reaching round '+(now.done+1)})
  }
  if(now.stats){
   for(const [keys,title] of [[['sig','head','attempts'],'striking'],[['td','sec'],'wrestling'],[['kd'],'knockdowns'],[['subs'],'submission attempts']]){
    const swap=now.stats.map((s,j)=>({...s,...Object.fromEntries(keys.map(k=>[k,prev.stats?.[j]?.[k]??0]))}))
    const alternate=(now.live?M.liveUpdate:M.update)(m,now.done,swap)
    const measure=keys.find(k=>num(gap(now.stats,k))&&gap(now.stats,k)!==(gap(prev.stats,k)??0))
    const unit={sig:'sig. strikes',kd:'knockdowns',head:'head strikes',attempts:'attempts',td:'takedowns',sec:'seconds of control',subs:'submission attempts'}[measure]
    const margin=measure?gap(now.stats,measure):null
    const observed=margin?' '+label(f,+(margin<0))+' led by '+Math.abs(margin)+' '+unit+'.':''
    list.push({delta:now.p-alternate.p,text:'The change in '+title,observed})
   }
  }
  const driver=list.filter(x=>x.delta*change>0).sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta))[0]
  const to=change>0?0:1
  if(Math.abs(change)<.001)return 'The estimate held steady.'
  const text=label(f,to)+' gained '+N(Math.abs(change)*100,1)+' points.'
  return text+(driver&&Math.abs(driver.delta)>.0005?' '+driver.text+' accounts for about '+N(Math.abs(driver.delta)*100,1)+' points when isolated.'+(driver.observed||''):' No single factor explains the move.')
 }
 function track(f,m,series,idx){
  if(!series.length)return shell('Win probability',sub('No independently verified pre-fight forecast is available for this matchup.'))
  const q=series[idx],base=series[0],prev=series[idx-1]
  const width=560,height=164,left=38,right=544,top=14,bottom=146
  const x=i=>left+(right-left)*i/Math.max(1,series.length-1),y=p=>top+(1-p)*(bottom-top)
  const levels=[1,.75,.5,.25,0].map(p=>'<path d="M'+left+' '+y(p)+'H'+right+'" stroke="var(--line)" stroke-dasharray="'+(p===.5?'0':'4 5')+'"/><text x="0" y="'+(y(p)+5)+'" font-size="15" fill="var(--soft)">'+Math.round(p*100)+'</text>').join('')
  const lines=[0,1].map(j=>'<polyline points="'+series.map((a,i)=>x(i)+','+y(j?1-a.p:a.p)).join(' ')+'" stroke="'+(j?'var(--sky)':'var(--p)')+'" stroke-width="3" fill="none" stroke-linejoin="round"/><circle cx="'+x(idx)+'" cy="'+y(j?1-q.p:q.p)+'" r="5" fill="'+(j?'var(--sky)':'var(--p)')+'" stroke="var(--panel)" stroke-width="1.5"/>').join('')
  const ticks=series.map((a,i)=>i&&a.done!==series[i-1]?.done?'<path d="M'+x(i)+' '+top+'V'+bottom+'" stroke="var(--line)" />':'').join('')
  const title=series.map(a=>a.name+' '+pct(a.p)).join(', ')
  const chart='<svg role="img" aria-label="'+esc('Win probabilities for '+f.names[0]+' by observation. '+title)+'" viewBox="0 0 '+width+' '+height+'" class="rs-chart">'+levels+ticks+'<path d="M'+x(idx)+' '+top+'V'+bottom+'" stroke="var(--m)" stroke-dasharray="3 4"/>'+lines+'</svg>'
  const nav=series.length>1?'<label class="rs-slider"><span>Bell</span><input type="range" aria-label="Explore forecast history" min="0" max="'+(series.length-1)+'" value="'+idx+'" aria-valuetext="'+esc(q.name)+'" step="1" onchange="Ringside.select(\'point\',this.value)"><span>'+esc(series.at(-1).name)+'</span></label>':''
  const controls=series.length>1?'<div class="rs-controls">'+action('Earlier',"select('point',"+Math.max(0,idx-1)+')')+badge(q.name)+action(idx===series.length-1?'Latest':'Next',"select('point',"+(idx===series.length-1?-1:idx+1)+')')+'</div>':''
  const events=series.slice(1).map((p,i)=>({d:p.p-series[i].p,i:i+1})).filter(e=>Math.abs(e.d)>=.05).sort((a,b)=>Math.abs(b.d)-Math.abs(a.d))
  const jumps=events.length?'<details><summary>'+events.length+' swing'+(events.length===1?'':'s')+' of at least 5 points</summary>'+events.map(e=>'<p>'+action(series[e.i].name,"select('point',"+e.i+')','text')+' · '+movement(f,m,series[e.i-1],series[e.i])+'</p>').join('')+'<small>Each factor is reset separately to the prior observation. Effects can overlap.</small></details>':''
  const scores='<div class="rs-pair">'+[0,1].map(j=>'<div><small>'+esc(f.names[j])+'</small><b>'+pct(j?1-q.p:q.p)+'</b><small>Bell '+pct(j?1-base.p:base.p)+' · '+pp((j?-1:1)*(q.p-base.p))+'</small></div>').join('')+'</div>'
  return shell('Win probability',scores+chart+nav+controls+(prev?'<p>'+movement(f,m,prev,q)+'</p>':'')+jumps+
   '<small>'+esc(m.source||'Pre-fight model')+'. '+(series.length===1?'Additional estimates appear as totals arrive.':'Points mark observations in order. The result is excluded.')+'</small>',idx===series.length-1&&point<0?badge(q.name):action('Follow latest',"select('point',-1)",'text'))
 }
 function finishPanel(m,q){
  const bars=timing(m,q)
  if(!bars.length)return ''
  return shell('Finish by round','<div class="rs-big">'+pct(q.finish)+'<small>Any finish from '+esc(q.name)+'</small></div>'+bars.map(([k,v])=>'<div class="rs-bar"><span>'+k+'</span><i><b style="width:'+100*v+'%"></b></i><strong>'+pct(v)+'</strong></div>').join('')+
   '<small>Each round’s share follows the pre-fight timing model, adjusted to the remaining chance of a finish. Partial rounds use their full timing weight.</small>')
 }
 const pick=(k,choices,v)=>'<div class="rs-choose">'+choices.map(([id,title])=>'<button type="button" aria-pressed="'+(v===id)+'" onclick="Ringside.select(\''+k+'\',\''+id+'\')">'+title+'</button>').join('')+'</div>'
 function periods(f,past){
  if(past?.rows)return past.rows.map((r,i)=>({title:'R'+(i+1),stats:M.fromRows([r],past.side),sec:i===past.rows.length-1?past.b.t:300}))
  // Live cumulative reports do not identify exact round boundaries. Compute
  // only observed intervals, never attribute late reports to an earlier round.
  const points=(f.trace||[]).filter(r=>r.stats&&num(at(r.at)))
  const spans=[]
  for(let r=1;r<=5;r++){
   const inside=points.filter(v=>v.r===r)
   if(inside.length<2)continue
   const a=inside[0],b=inside.at(-1),sec=(at(b.at)-at(a.at))/1000
   if(sec<15||sec>320)continue
   const prior=normalize(a.stats),last=normalize(b.stats)
   const stats=last.map((s,j)=>Object.fromEntries(Object.keys(s).map(k=>{
    const p=prior[j][k]
    return [k,num(s[k])&&num(p)&&s[k]>=p?s[k]-p:null]
   })))
   spans.push({title:'R'+r,stats,sec})
  }
  return spans
 }
 function pace(rows,j){
  const valid=rows.filter(r=>r.sec>=60&&r.sec<=320&&num(r.stats[j].attempts))
  if(valid.length<2)return null
  const rate=r=>r.stats[j].attempts*60/r.sec
  const first=valid[0],last=valid.at(-1),base=rate(first),end=rate(last)
  if(!(base>0))return null
  return {base,end,delta:end/base-1,from:first.title,to:last.title}
 }
 function momentum(f,past,stats){
  const rows=periods(f,past)
  const list=[['sig','Sig. strikes'],['td','Takedowns'],['sec','Control (s)'],['kd','Knockdowns']]
  const table=stats?'<div class="rs-diff">'+list.map(([k,title])=>'<div><small>'+title+'</small><b>'+signed(gap(stats,k))+'</b></div>').join('')+'</div>':''
  const max=Math.max(1,...rows.map(r=>Math.abs(gap(r.stats,metric)||0)))
  const graph=rows.map(r=>{
   const d=gap(r.stats,metric),size=Math.abs(d||0)*50/max
   return '<div class="rs-bar rs-diverge"><span>'+r.title+'</span><i><b class="'+(d<0?'negative':'')+'" style="left:'+(d<0?50-size:50)+'%;width:'+size+'%"></b></i><strong>'+signed(d)+'</strong></div>'
  }).join('')
  const ratio=rows.length>=2?'<h4>Fatigue estimate</h4><div class="rs-pair">'+[0,1].map(j=>{
   const r=pace(rows,j)
   return '<div><small>'+label(f,j)+'</small><b>'+(r?signed(Math.round(r.delta*100))+'%':'—')+'</b><small>'+(r?r.from+' '+N(r.base,1)+' → '+r.to+' '+N(r.end,1)+'/min':'Need two measured rounds')+'</small></div>'
  }).join('')+'</div><small>Change in significant strike attempts per minute across windows of at least a minute. Grappling and tactics can also slow output.</small>':'<small>Fatigue estimates require comparable output from two rounds.</small>'
  return shell('Momentum',sub('Positive margins favor '+label(f,0)+'. Negative margins favor '+label(f,1)+'.')+table+
    (graph?pick('metric',list,metric)+graph+(past?.rows?'':'<small>Changes between the first and last reports within each round. Coverage spans '+rows.map(x=>x.title+' '+dur(x.sec)).join(' · ')+'.</small>'):sub('Waiting for multiple reports within a round.'))+ratio,stats?badge('Cumulative margin'):'')
 }
 function strikePanel(f,s){
  const zones=[['head','Head'],['body','Body'],['leg','Legs']]
  if(!s||!s.some(t=>zones.some(([k])=>num(t[k]))))return shell('Strike map',sub('Target counts are unavailable. The feed has no verified cage coordinates.'))
  const symbol=(x,j)=>{
   const color=j?'var(--sky)':'var(--p)'
   const parts=['M-11 -45Q-11 -57 0 -57Q11 -57 11 -45L9 -36L4 -31H-4L-9 -36Z','M-7 -28L-21 -23L-27 2L-21 7L-15 -8L-12 16H12L15 -8L21 7L27 2L21 -23L7 -28L0 -24Z','M-12 19L-16 53L-8 56L0 29L8 56L16 53L12 19Z']
   return '<g transform="translate('+x+' 83)">'+parts.map((path,i)=>{
    const z=zones[i][0],v=s[j][z],part=s[j].sig>0&&num(v)?Math.min(1,v/s[j].sig):0
    return '<path d="'+path+'" stroke="'+(zone===z?color:'var(--m)')+'" stroke-width="'+(zone===z?2.4:1)+'" fill="'+color+'" fill-opacity="'+(.06+.84*part)+'" style="cursor:pointer" onclick="Ringside.select(\'zone\',\''+z+'\')"><title>'+esc(f.names[j])+' · '+zones[i][1]+' '+show(v)+'</title></path>'
   }).join('')+'</g>'
  }
  const svg='<svg viewBox="0 0 314 166" class="rs-map" role="img" aria-label="Strike targets by attacker"><path d="M80 4H234L307 50V116L234 162H80L7 116V50Z" fill="var(--card)" stroke="var(--line)" stroke-width="4"/><path d="M157 10V156" stroke="var(--line)" stroke-dasharray="4 5"/>'+symbol(90,0)+symbol(224,1)+'</svg>'
  const cards='<div class="rs-pair">'+s.map((x,j)=>'<div><small>'+label(f,j)+' landed</small><b>'+show(x[zone])+'</b><small>'+(num(x[zone])&&x.sig>0&&x[zone]<=x.sig?pct(x[zone]/x.sig)+' of sig. strikes':'Share unavailable')+'</small></div>').join('')+'</div>'
  return shell('Strike map',pick('zone',zones,zone)+svg+cards+'<small>Each silhouette shows where that fighter landed significant strikes. Darker areas indicate a lower share. The feed does not report positions inside the cage.</small>',badge('By target'))
 }
 function matchTickets(c,f,rows){
  if(c.archive)return []
  return rows.filter(t=>t.status==='Open'&&num(t.stake)&&t.stake>0).flatMap(t=>{
   const links=t.legs.filter(l=>!l.manual&&!l.league&&String(l.event)===String(c.id)&&String(l.id)===String(f.id)&&
    Math.abs(at(l.date)-at(c.date))<=3600000&&(!l.rounds||l.rounds===f.n)&&String(l.aid)!==String(l.bid)&&
    [l.aid,l.bid].every(id=>f.ids.map(String).includes(String(id))))
   return links.length?[{t,links}]:[]
  })
 }
 function ticketPanel(c,f,q){
  if(c.archive)return ''
  if(masked())return shell('Ticket impact',sub('Your journal is hidden during the watch delay so updated grades cannot reveal results.'))
  if(typeof AccountJournal==='undefined'||!AccountJournal.ready(0))return shell('Ticket impact',sub('Connect your UFC journal to see linked tickets.'))
  const linked=matchTickets(c,f,journal.tickets)
  if(!linked.length)return shell('Ticket impact',sub('No open tickets match this bout and both fighter IDs. Manual entries are excluded.'))
  const lines=linked.map(({t,links})=>{
   const list=links.map(l=>{
    const j=f.ids.map(String).indexOf(String([l.aid,l.bid][l.j]))
    let info=''
    if(f.state==='post')info='Check the final against your ticket.'
    else if(q&&l.method===-1&&j>=0)info='Win estimate '+pct(j?1-q.p:q.p)
    else if(q&&[4,5].includes(l.method))info='Estimate '+pct(l.method===4?1-q.finish:q.finish)
    else if(l.method>=10&&l.method<=14&&f.r>l.method-9)info='Selected finish round has passed.'
    else info='Check method and round conditions.'
    return '<b>'+esc(l.name||l.label||'Selection')+'</b> · '+info
   }).join('<br>')
   return '<div class="rs-ticket">'+list+'<small>'+dollars(t.stake)+' linked · '+(t.legs.length===1?'Single':t.legs.length+' legs, all must clear')+(num(t.d)?' · '+dollars(t.stake*t.d)+' full return':'')+'</small></div>'
  }).join('')
  return shell('Ticket impact',lines+sub('Each stake counts once. Estimates refer only to this fight. Confirm results and payouts with DraftKings.')+btn('Review journal','BankDesk.goJournal(0,false)','text'),badge(dollars(sum(linked.map(x=>x.t.stake)))+' linked'))
 }
 function methodOf(v){
  return /^(U|S|M)D$/i.test(v)?2:Model.classify(v||'')
 }
 function missed(f,m,past){
  const k=methodOf(f.method||past?.b?.method),fav=Math.max(m.p,1-m.p)
  return [...(byFight?.values()||[])].filter(g=>{
   const p=g.past.replay.p
   return g.id!==past?.b?.id&&g.id!==f.id&&(+(p<.5)!==g.winner)&&p!==.5
  }).map(g=>{
   const p=g.past.replay.p,conf=Math.max(p,1-p)
   const distance=Math.abs(fav-conf)+.18*(g.division!==f.division)+.12*(methodOf(g.method)!==k)+.06*(g.n!==f.n)+.02*Math.abs(g.r-(f.r||1))
   return {g,conf,distance}
  }).sort((a,b)=>a.distance-b.distance).slice(0,3)
 }
 // A transparent check of pre-fight tendencies. An athlete's subsequent
 // bouts or same-day result must never enter the comparison.
 function tendencies(f,past){
  if(!past?.rows||!past.b)return ''
  const b=past.b,day=historyDB.events[b.e]?.date
  const stats=[b.a,b.b].map(i=>roster?.[i]).map(z=>z?Model.stats(z.bouts.filter(r=>r.date<day)):null)
  if(past.side)stats.reverse()
  if(stats.some(s=>!s||s.n<3||!s.min))return ''
  const result=M.fromRows(past.rows,past.side),rows=[]
  const checks=[
   ['Sig. strike margin / min','sig',s=>s.sl-s.sa],
   ['Takedown margin / 15 min','td',s=>15*(s.x[5]-s.y[5])/s.min],
   ['Control share margin','sec',s=>s.ct?(s.ctrl-s.oppctrl)*100:null]
  ]
  for(const [name,k,calc] of checks){
   const [a,b]=stats.map(calc),actual=gap(result,k)
   if(![a,b,actual].every(num)||Math.abs(a-b)<.01)continue
   const fmt=x=>N(x,2)+(k==='sec'?' pp':'')
   rows.push([name,label(f,+(a<b))+' · '+fmt(Math.abs(a-b)),
    !actual?'Even':label(f,+(actual<0))+' · '+(k==='sec'?dur(Math.abs(actual)):Math.abs(actual)),
    !actual?'Even':(a-b)*actual>0?'Held':'Reversed'])
  }
  if(!rows.length)return ''
  return '<h4>Which advantages held up?</h4><small>Prior UFC averages through the day before this fight, compared with the actual lead in the fight. These tendencies are separate from the model forecast.</small>'+
   grid(['Measure','Prior lead','Fight lead','Result'],rows)
 }
 function recap(f,m,past,series){
  if(f.state!=='post')return ''
  const result=[f.names[f.winner],f.method||past?.b?.method,f.r?'R'+f.r:'',f.clock].filter(Boolean).join(' · ')
  const actual=esc(result||'Result pending')
  if(!m||![0,1].includes(f.winner))return shell('Post-fight autopsy','<h4>'+actual+'</h4>'+sub('A matched pre-fight forecast and confirmed winner are needed to assess the call.'))
  const k=methodOf(f.method||past?.b?.method),guess=m.methods.indexOf(Math.max(...m.methods)),fav=+(m.p<.5)
  const winner=f.names[f.winner],forecast=f.names[fav],prob=f.winner?1-m.p:m.p
  const yes=(x)=>x==null?'Unrated':x?'Matched':'Missed'
  const methods=['KO/TKO','Submission','Decision']
  const checks=[['Winner',m.p===.5?'Even':esc(forecast)+' · '+pct(Math.max(m.p,1-m.p)),esc(winner),yes(m.p===.5?null:fav===f.winner)],
    ['Method',methods[guess]+' · '+pct(m.methods[guess]),methods[k]||'Other',yes(k<0?null:guess===k)],
    ['Distance',m.methods[2]>.5?'Decision':'Finish',k<0?'Other':k===2?'Decision':'Finish',yes(k<0?null:(m.methods[2]>.5)===(k===2))]]
  const bars=timing(m,series[0]).slice(0,-1).sort((a,b)=>b[1]-a[1])
  if(k>=0&&k<2&&f.r&&bars.length)checks.push(['Likeliest finish round',bars[0][0],'R'+f.r,yes(bars[0][0]==='R'+f.r)])
  const swing=series.map((x,i)=>i?{d:Math.abs(x.p-series[i-1].p),i}:null).filter(Boolean).sort((a,b)=>b.d-a.d)[0]
  const pivot=swing&&swing.d>.001?action(series[swing.i].name,"select('point',"+swing.i+')','text')+' · '+movement(f,m,series[swing.i-1],series[swing.i]):
   'No measurable swing before the result. '+(past?.b.detail?esc(past.b.detail)+'.':'')
  const examples=missed(f,m,past)
  const related=examples.length?'<h4>Similar model misses</h4><small>Closest archived misses by division, method, scheduled length, finish round and favorite probability.</small>'+examples.map(({g,conf})=>'<div class="rs-ticket">'+action(g.names.join(' vs '),"replay('"+g.id+"')",'text')+'<small>'+esc(g.division)+' · '+pct(conf)+' favorite lost · '+esc(g.method)+' R'+g.r+'</small></div>').join(''):''
  return shell('Post-fight autopsy','<h4>'+actual+'</h4>'+grid(['Check','Forecast','Result','Call'],checks)+
   sub('Winner Brier score '+N((1-prob)**2,3)+'. The method estimate covers both fighters.')+
   '<h4>Biggest observed turn</h4><p>'+pivot+'</p>'+tendencies(f,past)+related,badge(m.p===.5?'Even':fav===f.winner?'Matched':'Upset'))
 }
 const stageName=c=>c.archive?'Replay':c.state==='post'?'Results':c.state==='pre'?'Upcoming':c.state==='awaiting'?'Awaiting':offset?'Delayed':'In progress'
 function page(){
  const {raw,c,f,items}=options()
  const danger=!!raw?.stale||!valid(raw?.asof)
  const waiting=offset>0&&!raw
  const feedStatus=waiting?'Buffering scores for '+offset+' seconds':raw?.failed?'Last check failed. Live estimates paused.':raw?.asof?
   (danger?'Last report':offset?'Delayed report':'Scoreboard')+' · '+stamp(raw.asof):'Checking UFC scores…'
  const bar='<div class="rs-row rs-header"><div><div class="eyebrow">UFC · '+(offset?offset+'s delay':'Fight center')+'</div><div class="rs-status">'+esc(feedStatus)+' · Checks every 30 seconds during a card</div></div><div class="rs-row">'+controls()+btn('Check scores','Octagon.poll(true)','subtle','sync')+'</div></div>'
  const privacy=(hideScores?'<p class="rs-info">Results stay hidden until you reveal a fight. Other pages with results require leaving protected viewing.</p>':'')+(offset?'<p class="rs-info">Delayed scores, stats and results appear after '+offset+' seconds on this screen. Stay here to avoid spoilers in news, journals or other live views. The delay starts again on reload.</p>':'')
  if(!c||!f)return bar+privacy+shell('UFC coverage',sub('There is no verified fight to display yet. Check scores again or return when a card is available.'))
  const selectors='<div class="oc-picks"><label>Choose card<select onchange="Ringside.select(\'event\',this.value)">'+opts(items.map(v=>[v.id,stageName(v)+' · '+when(v.date)+' · '+v.name]),c.id)+'</select></label><label>Choose bout<select onchange="Ringside.select(\'fight\',this.value)">'+opts(c.fights.map(v=>[v.id,v.names.join(' vs ')+(v.state==='off'?' · Cancelled':v.state==='in'?' · In progress':'')]),f.id)+'</select></label></div>'
  if(hideScores&&revealed!==lastFocus&&['post','in','awaiting'].includes(f.state)){
   return bar+privacy+selectors+shell(f.names.map(esc).join(' vs '),sub('Fight details and the result are hidden for this matchup.')+action('Reveal this fight','reveal()','primary'))
  }
  const past=f.past||(f.state==='post'?O.previousFight(c,f):null)
  const live=f.state==='in',cold=danger&&live,late=live&&f.stats&&!valid(f.statsAt)
  const model=['off','unknown'].includes(f.state)?null:O.before(c,f,past)
  const seq=series(f,model,past,cold||late)
  const idx=point<0?seq.length-1:Math.min(point,seq.length-1)
  const final=f.state==='post',status=final?'Final':live?cold?'Last report':offset?'On delay':'Live':f.state==='off'?'Cancelled':f.state==='pre'?'Scheduled':'Awaiting'
  const descriptor=[status,f.r?'R'+f.r:'',f.clock,f.division,f.n?f.n+' rounds':'',c.archive?'UFCStats archive':'ESPN'].filter(Boolean).join(' · ')
  const face=j=>{
   const z=resolve(f.names[j])
   return '<div>'+(z&&f.ids[j]&&String(z.espn||extras.archivePhotos?.[z.id]?.[0])===String(f.ids[j])?photo(z):'')+'<strong>'+esc(f.names[j])+'</strong></div>'
  }
  const title='<section class="rs-stage"><div class="rs-bout">'+face(0)+'<span>VS</span>'+face(1)+'</div><small>'+esc(descriptor)+'</small></section>'
  const state=live&&f.r?'Current R'+f.r:'Final'
  const stats=past?.rows?M.fromRows(past.rows,past.side):normalize(f.stats)
  const totals=stats?shell('Fight totals',O.statsTable(f,stats),badge((final?'Final':state)+(f.statsAt&&!past?.rows?' · '+stamp(f.statsAt):''))):''
  const disclaimer=live?'<p class="rs-info">'+(cold||late?'The scoreboard or totals are delayed. In-fight estimates are paused. Only the pre-fight forecast is shown.':
    'Partial-round estimates are exploratory. First-round changes start small and increase with reported volume. Later estimates use cumulative totals and the number of completed rounds.')+'</p>':''
  const editor=([3,5].includes(f.n)&&['pre','post','in'].includes(f.state)&&!cold&&!late&&(!live||f.r&&f.r<=f.n))?
   shell('Personal scorecards',O.editor(O.pairKey(c,f),f,model,past,live,false,offset)):''
  const extra=final&&past?.rows?'<details><summary>How to replay this fight</summary><p>Move the slider to see pre-round forecasts using only earlier rounds. The strike map and totals cover the entire fight. Change the review round under Personal scorecards to compare two sets of scores.</p></details>':''
  return bar+privacy+selectors+title+disclaimer+extra+
   '<div class="rs-grid"><div>'+track(f,model,seq,idx)+finishPanel(model,seq[idx])+ticketPanel(c,f,cold||late?null:seq.at(-1))+'</div><div>'+
   (stats?momentum(f,past,stats)+strikePanel(f,stats):shell('Fight data',sub(f.state==='pre'?'Momentum, strike targets and fatigue estimates appear as the fight progresses.':'Confirmed strike and grappling totals have not arrived.')))+
   '</div></div>'+recap(f,model,past,seq)+editor+totals
 }
 function updateToken(){
  const x=buffer('ufc-ringside')
  return [x?.asof,x?.failed,x?.stale,valid(x?.asof),x?.cards?.length,x?.cards?.flatMap(c=>c.fights.filter(f=>f.state==='in').map(f=>valid(f.statsAt))).join('-'),board?.updated,historyDB?.fights?.length,journal?.version].join('/')
 }
 function draw(force=false){
  const n=el('rs-center')
  if(!n||!force&&(document.hidden||document.body?.hidden||modal?.open||n.contains?.(document.activeElement)&&document.activeElement?.matches?.('input,select,textarea')))return
  const token=updateToken()
  if(!force&&signature===token)return
  const restore=typeof ViewPosition!=='undefined'?ViewPosition.capture(n):null
  const html=page()
  if(typeof ViewPosition!=='undefined')ViewPosition.paint(n,html)
  else n.innerHTML=html
  signature=token;restore?.()
 }
 function view(){
  if(!streams.has('ufc-ringside'))buffer('ufc-ringside',O.snapshot())
  if(typeof window!=='undefined'&&window.addEventListener){
   if(!clock)clock=setInterval(()=>{
    if(!el('rs-center')){clearInterval(clock);clock=null;return}
    if(document.hidden||document.body?.hidden)return
    O.poll();draw()
   },5000)
   queueMicrotask(()=>O.poll())
  }
  signature=updateToken()
  return '<div class="rs-center" id="rs-center">'+page()+'</div>'
 }
 return {view,open,observe,select,replay,delay,setDelay,controls,masked,concealed,protect,reveal,buffer,series,timing,pace,periods,matchTickets}
})()
