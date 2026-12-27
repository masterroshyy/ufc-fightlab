// Full-screen companion. Selection drives the portraits, result strip and
// comparison bars together. Only the source view polls or writes forecasts.
const MatchFocus=(()=>{
 let shell=null,session=null,frame=null,selected=0,format=0,follow=true,corner=0
 const num=Number.isFinite
 const masked=()=>typeof Viewing!=='undefined'&&Viewing.safe()||typeof Ringside!=='undefined'&&Ringside.masked()
 const blind=()=>typeof Viewing!=='undefined'&&Viewing.blind()
 const code=g=>String(g?.id??'')
 const league=id=>sportLeagues.find(x=>x.id===id)
 const name=(v,i)=>v?.name||('Side '+(i+1))
 const cold=g=>g.stale||!num(Date.parse(g.stamp))||Date.now()-Date.parse(g.stamp)>=180000||Date.parse(g.stamp)>Date.now()
 const timed=g=>g.start?Arena.timeLabel(g):'Time pending'
 const prob=(label,q,caption)=>({label,values:[q.p,1-q.p],caption,finish:q.finish})
 const hidden=()=>({title:'Protected viewing',description:'Scores and comparisons stay hidden while viewing protection is on.',points:[],sides:[],protected:true})
 function fighter(x,id){
  const z=typeof x==='string'?resolve(x):x
  return {name:typeof x==='string'?x:x.name,person:z&&(!id||String(z.espn||extras.archivePhotos?.[z.id]?.[0])===String(id))?z:null}
 }
 function roundsView(m){
  return m.hazards.map((row,j)=>prob(j?'R'+(j+1):'Start',OctagonMath.conditional(m,j),
   j?'Conditional on reaching round '+(j+1)+' without assuming a score or damage.':'Pre-fight estimate across all possible paths.'))
 }
 function simulation({f,outcomes,mix},index){
  const o=outcomes[index]||outcomes[0],z=sides(f),player=z.map(x=>fighter(x)),points=roundsView(o.m)
  const title='Hypothetical · '+o.len+' rounds'
  if(mix){
   const q=Intelligence.combine(o.m,mix),bell='R'+(q.done+1)
   points.splice(1,points.length-1,prob(bell+' baseline',OctagonMath.conditional(o.m,q.done),'Both fighters reach '+bell+' with no new information.'),
    prob(bell+' edited',q,'Change for '+last(z[0])+' at the same bell · '+pp(q.p-q.prior)+'. Settings from the round simulator.'))
  }
  return {title,description:'Exploratory simulation · '+player.map(x=>x.person.asOf||'Current').join(' / '),metric:'Win chance',sides:player,points,preferred:mix?2:0}
 }
 function mma(g,raw){
  const id=String(g.event),match=f=>code(f)===id&&f.names?.[0]===g.a&&f.names[1]===g.b
  const c=raw?.cards?.find(c=>c.fights?.some(match)),event=c?.fights.find(match)
  const scheduled=[...board?.cards||[],...board?.remaining||[]].flatMap(x=>x.fights).find(x=>code(x)===id&&x.a===g.a&&x.b===g.b)
  const players=[g.a,g.b].map((x,i)=>fighter(x,event?.ids?.[i]||scheduled?.[i?'bid':'aid']))
  const out={sides:players,points:[],metric:'Win chance'}
  if(g.state==='pre'&&scheduled&&roundDB&&sides(scheduled).every(Boolean)&&Date.parse(g.start)>Date.now()){
   const m=forecast(scheduled)
   if(m?.hazards){
    out.points=roundsView(m)
    out.preferred=0
    out.description=m.mode+' · '+m.hazards.length+' rounds · '+(scheduled.division||'Division unconfirmed')
   }
  }else if(event&&['in','post'].includes(g.state)){
   const past=event.state==='post'?Octagon.previousFight(c,event):null
   const m=Octagon.before(c,event,past)
   if(m){
    const paused=cold(g)||event.state==='in'&&event.stats&&cold({stamp:event.statsAt})
    const rows=Ringside.series(event,m,past,paused)
    out.points=rows.filter((r,i)=>i===0||i===rows.length-1||rows[i+1]?.done!==r.done).map(r=>prob(r.name,r,
     !r.live?'Model estimate at the bell.':'Exploratory estimate from the available in-fight report.'))
    out.description=paused&&event.state==='in'?'Stale report · in-fight updates paused':m.source||'Ringside estimates'
   }
  }
  return out
 }
 // Use only results available before this event. The chart is descriptive
 // and explicitly separate from the sport-specific win model.
 function form(c,g,r,data){
  const st=LeagueModel.build(c,[...(data?.history||[]),...(data?.games||[]).filter(x=>x.state==='post')],Math.min(Date.parse(g.start),Date.now()))
  const players=[r.a,r.b],history=players.map(t=>LeagueModel.stat(st,t).form),points=[]
  const enough=Math.min(...history.map(x=>x.length))
  for(const n of [...new Set([3,5,10,20,enough].filter(x=>x>0&&x<=enough))].sort((x,y)=>x-y)){
   const stats=history.map(rows=>{
    const sample=rows.slice(0,n),w=sample.filter(x=>x.win===1).length,d=sample.filter(x=>x.win===.5).length
    return {w,d,l:n-w-d}
   })
   points.push({label:'Last '+n,values:stats.map(x=>x.w/n),caption:stats.map((x,j)=>players[j].name+' · '+x.w+'W '+x.l+'L'+(x.d?' '+x.d+'D':'')).join('   /   ')})
  }
  return {sides:players,points,preferred:0,metric:'Prior win rate',description:'Matched sample sizes before the event. Draws are separate from wins.'}
 }
 function field(g,r){
  const entries=(r?.field||[]).filter(x=>x?.name)
  const pre=g.state==='pre',ranked=pre?[]:entries.filter(x=>Number(x.rank)>0).sort((a,b)=>Number(a.rank)-Number(b.rank))
  const options=(ranked.length?ranked:entries).slice(0,12)
  return {sides:[],points:[],title:g.a,field:true,entries:options,metric:ranked.length?'Reported standings':'Entry list',
   description:options.length?'Showing '+options.length+' of '+entries.length+' entrants. '+(ranked.length?'Positions are from the reported leaderboard.':'Listed order is independent of projected performance.'):'Awaiting an entry list or leaderboard.',ranked:!!ranked.length}
 }
 function describe(g,data,raw){
  if(blind()||masked())return hidden()
  const c=league(g.league)
  const title=g.state==='pre'?timed(g):[g.score,g.status].filter(Boolean).join(' · ')||'Awaiting a report'
  const meta={title,kind:c?.kind,description:'Waiting for a matched comparison sample.',metric:'Matchup',points:[],sides:[{name:g.a},{name:g.b}]}
  if(g.league==='ufc')return {...meta,...mma(g,data)}
  const r=raw||[...(data?.games||[]),...(data?.events||[])].find(x=>code(x)===String(g.event)&&(x.a?.name||x.name)===g.a&&(x.b?.name||'')===(g.b||''))
  const withPhoto=x=>{
   if(x.photo||x.logo||!x.id)return x
   const p=data?.players?.find(p=>code(p)===code(x)&&norm(p.name)===norm(x.name))
   return p?.photo?{...x,photo:p.photo}:x
  }
  if(!g.b){
   const event=field(g,r)
   return {...meta,...event,entries:event.entries.map(withPhoto)}
  }
  if(!c||!r?.a?.id||!r.b?.id)return meta
  const comparison=form(c,g,r,data)
  if(LeagueModel.individual(c.kind))comparison.sides=comparison.sides.map(withPhoto)
  return {...meta,...comparison}
 }
 function descriptor(g){
  if(g.state==='pre')return 'Upcoming'
  if(g.state==='post')return 'Final'
  if(g.state==='in')return cold(g)?'Last report':'Live'
  return 'Pending'
 }
 function identity(x,i,g,entry=false){
  if(x.person)return photo(x.person,'mf-photo')
  const athlete=g&&LeagueModel.individual(league(g.league)?.kind)
  // Fork (BetLab): share team and player artwork with the match card.
  if(g&&g.league!=='ufc'&&typeof Sports!=='undefined'&&Sports.badge)
   return Sports.badge(g.league,x,athlete,'',entry,entry?'':athlete?'mf-photo mf-athlete':'mf-photo mf-logo')
  let img=''
  if(athlete&&x.id)img=Headshots.tag(g.league,x,{src:x.logo,alt:'',lazy:entry})
  if(g&&!athlete){
   const logo=/^https:\/\/[a-z0-9.-]+\.espncdn\.com\//i.test(x.logo)?x.logo:Sports.teamMark(g.league,x)?.logo
   img=Sports.logoTag(logo,false)
  }
  const cls=entry?'sp-avatar sp-face':athlete?'mf-photo mf-athlete':'mf-photo mf-logo'
  return '<span aria-hidden="true" class="'+cls+'"><span>'+esc(x.abbr||name(x,i).split(' ').map(s=>s[0]).slice(0,2).join(''))+'</span>'+img+'</span>'
 }
 function chart(v,idx){
  if(!v.points.length)return '<div class="mf-empty">'+esc(v.description)+'</div>'
  return '<div class="mf-board"><div class="mf-caption"><b>'+esc(v.metric)+'</b><span>Choose a column to compare</span></div><div class="mf-chart" role="group" aria-label="Comparison checkpoints">'+v.points.map((r,i)=>
   '<button data-point="'+i+'" aria-pressed="'+(i===idx)+'" aria-label="'+esc(r.label+' · '+r.values.map((x,k)=>name(v.sides[k],k)+' '+pct(x)).join(' / '))+'" onclick="MatchFocus.choose('+i+')"><div>'+r.values.map((x,k)=>
    '<i data-side="'+k+'" style="height:'+Math.max(1,x*100)+'%"></i>').join('')+'</div><span>'+esc(r.label)+'</span></button>').join('')+'</div>'+
   '<div class="mf-reading" id="mf-reading" aria-live="polite">'+reading(v.points[idx])+'</div></div>'
 }
 function reading(r){
  return '<strong>'+esc(r.label)+'</strong> '+esc(r.caption)+(num(r.finish)?'<span>Finish '+pct(r.finish)+' · Decision '+pct(1-r.finish)+'</span>':'')
 }
 function badge(v,g){
  if(v.protected)return 'Privacy'
  if(!g)return 'Simulator'
  const age=cold(g)?' · saved':''
  return descriptor(g)+age+(g.stamp?' · '+when(g.stamp,'time')+' ET':'')
 }
 function content(v,g,idx,active=0){
  if(v.protected)return '<div class="mf-empty">'+esc(v.description)+'</div>'
  const arena=v.kind?venueArt(v.kind):'<div class="mf-cage"></div>'
  if(v.field)return '<div class="mf-field"><div class="mf-stage">'+arena+'<div><h2>'+esc(v.title)+'</h2><p>'+esc([timed(g),g.status].filter(Boolean).join(' · '))+'</p></div></div>'+
   '<div class="mf-board"><div class="mf-caption"><b>'+esc(v.metric)+'</b></div>'+v.entries.map((x,i)=>'<div class="mf-entrant"><b>'+esc(v.ranked?x.rank:'–')+'</b>'+identity(x,i,g,true)+'<span>'+esc(x.name)+'</span><strong>'+esc(v.ranked?x.score??'':'')+'</strong></div>').join('')+'<p>'+esc(v.description)+'</p></div></div>'
  const tabs=session?.sim?.outcomes||[]
  return '<div class="mf-stage">'+arena+'<div class="mf-stagehead">'+esc(v.title)+'</div>'+
   v.sides.map((x,i)=>'<button class="mf-corner" data-side="'+i+'" aria-pressed="'+(active===i)+'" title="Highlight this side" onclick="MatchFocus.highlight('+i+')">'+identity(x,i,g)+'<div><span>'+esc(name(x,i))+'</span><strong id="mf-p'+i+'">'+(v.points.length?pct(v.points[idx].values[i]):'')+'</strong></div></button>').join('')+
   '<i class="mf-vs">VS</i></div>'+
   (tabs.length>1?'<div class="mf-formats">'+tabs.map((o,j)=>'<button aria-pressed="'+(format===j)+'" onclick="MatchFocus.switchFormat('+j+')">'+o.len+' rounds</button>').join('')+'</div>':'')+chart(v,idx)+
   (v.points.length?'<p>'+esc(v.description)+'</p>':'')
 }
 function choose(i){
  if(!frame||!shell||!frame.points[i])return
  if(masked()||blind())return clear()
  selected=i;follow=i===frame.points.length-1
  for(const n of shell.querySelectorAll('[data-point]'))n.setAttribute('aria-pressed',String(+n.dataset.point===i))
  frame.points[i].values.forEach((x,j)=>{el('mf-p'+j).textContent=pct(x)})
  el('mf-reading').innerHTML=reading(frame.points[i])
 }
 function highlight(j){
  if(!shell||![0,1].includes(j))return
  corner=j;shell.dataset.highlight=String(j)
  for(const n of shell.querySelectorAll('.mf-corner'))n.setAttribute('aria-pressed',String(+n.dataset.side===j))
 }
 function switchFormat(i){
  if(!session?.sim?.outcomes[i])return
  format=i;refresh(true)
  shell?.querySelector('.mf-formats [aria-pressed=true]')?.focus({preventScroll:true})
 }
 function refresh(initial=false){
  if(!shell||!session)return
  if(masked()||blind())return clear()
  let g=session.g,raw=session.raw,data=session.data
  if(session.arena){
   const current=Arena.items().find(x=>x.id===g.id)
   if(current)g=session.g=current
   else g={...g,stale:true}
   data=Ringside.buffer('multi-'+g.league)
  }
  if(session.source){
   const updated=session.source()
   if(!updated)return clear()
   ;({g,raw,data}=updated)
  }
  const stamp=g?[g.a,g.b,g.start,g.status,g.score,g.state,g.stamp,g.stale,cold(g)].join('/'):null
  if(initial!==true&&frame&&session.stamp===stamp&&session.lastData===data)return
  session.stamp=stamp;session.lastData=data
  const focusKey=shell.querySelector('[data-point]:focus')?.dataset?.point
  frame=session.sim?simulation(session.sim,format):describe(g,data,raw)
  if(initial===true){selected=frame.preferred??Math.max(0,frame.points.length-1);follow=frame.preferred==null}
  else selected=follow?Math.max(0,frame.points.length-1):Math.max(0,Math.min(selected,frame.points.length-1))
  el('mf-name').textContent=g?.league==='ufc'||!g?'UFC':league(g.league)?.label||g.league
  el('mf-updated').textContent=badge(frame,g)
  el('mf-content').innerHTML=content(frame,g,selected,corner)
  if(focusKey!=null)shell.querySelector('[data-point="'+focusKey+'"]')?.focus({preventScroll:true})
 }
 async function expand(){
  const target=el('mf-screen')
  if(!shell||!target)return
  try{
   if(document.fullscreenElement===target)await document.exitFullscreen()
   else await target.requestFullscreen()
  }catch{
   const trigger=el('mf-expand')
   if(trigger)trigger.textContent='Full window'
  }
 }
 function fullChanged(){
  const button=el('mf-expand')
  if(button)button.textContent=document.fullscreenElement===el('mf-screen')?'Window':'Fullscreen'
 }
 function clear(){
  if(!shell)return
  const node=shell,opener=session?.opener
  shell=session=frame=null
  if(document.fullscreenElement&&node.contains(document.fullscreenElement))document.exitFullscreen?.().catch(()=>{})
  document.removeEventListener('fullscreenchange',fullChanged)
  window.removeEventListener('popstate',clear)
  window.removeEventListener('hashchange',clear)
  if(node.open)node.close()
  node.remove()
  document.documentElement.classList.remove('mf-open')
  if(opener?.isConnected)opener.focus({preventScroll:true})
 }
 function mount(next){
  clear()
  if(blind()||masked())return false
  session={...next,opener:document.activeElement};format=0;corner=0
  shell=document.createElement('dialog')
  shell.id='mf-dialog';shell.dataset.highlight='0'
  shell.setAttribute('aria-label','Matchup focus')
  shell.innerHTML='<section id="mf-screen"><div class="mf-shell"><div class="mf-nav"><div><strong>FIGHTLAB</strong><b id="mf-name"></b><span id="mf-updated"></span></div><div><button id="mf-expand" onclick="MatchFocus.expand()">Fullscreen</button><button aria-label="Close focus" onclick="MatchFocus.clear()" autofocus>Close ×</button></div></div><div id="mf-content"></div></div></section>'
  document.body.appendChild(shell)
  if(!el('mf-screen').requestFullscreen||document.fullscreenEnabled===false)el('mf-expand').hidden=true
  document.documentElement.classList.add('mf-open')
  shell.addEventListener('cancel',e=>{e.preventDefault();clear()})
  shell.addEventListener('close',e=>{if(e.target===shell)clear()})
  shell.addEventListener('keydown',e=>{
   e.stopPropagation()
   if(!frame?.points.length||!['ArrowLeft','ArrowRight'].includes(e.key))return
   e.preventDefault()
   const index=Math.max(0,Math.min(frame.points.length-1,selected+(e.key==='ArrowLeft'?-1:1)))
   choose(index);shell?.querySelector('[data-point="'+index+'"]')?.focus({preventScroll:true})
  })
  window.addEventListener('popstate',clear)
  window.addEventListener('hashchange',clear)
  document.addEventListener('fullscreenchange',fullChanged)
  if(shell.showModal)shell.showModal()
  else shell.setAttribute('open','')
  try{refresh(true)}catch(error){clear();throw error}
  return true
 }
 function open(g){
  if(!g?.a||!g.league)return false
  return mount({g,arena:true})
 }
 function sport(source){
  if(typeof source==='function')return mount({source})
 }
 function sim(f,outcomes,mix=null){
  if(!f||!outcomes?.length)return false
  return mount({sim:{f,outcomes,mix}})
 }
 function card(){
  const f=current()
  if(!f)return
  const timing=BoutTiming.inspect(board,eventNow(),f,Date.now())
  return mount({g:{id:'ufc:'+f.id,event:code(f),league:'ufc',a:f.a,b:f.b,start:timing.cutoff,boutStart:timing.boutStart,state:'pre',stamp:board.updated,stale:board.stale||board.origin==='saved'}})
 }
 return {open,sim,sport,card,choose,highlight,refresh,switchFormat,clear,expand,describe,simulation,content}
})()
