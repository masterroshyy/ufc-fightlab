const Club=(()=>{
 const names={triage:'SysAdmin',chris:'Chris',zach:'Zach'}
 const d=86400000, et=t=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York'}).format(t)
 const today=t=>Date.parse(et(t)+'T00:00Z')
 const monday=t=>today(t)-(new Date(today(t)).getUTCDay()+6)%7*d
 const gameKey=r=>[r.league,r.id,r.start,r.home,r.away].join('/')
 let pool=[],rows=[],pairs=[],scope='week',league='ufc',rival='',pick=0,seq=0,filter='all'
 const button=(s,js,c='subtle')=>btn(s,'Club.'+js,c)
 const title=r=>esc(r.home+' vs '+r.away)
 function scores(data){
  const scores=new Map()
  for(const r of data.filter(r=>r.grade==='a'||r.grade==='b')){
   if(r.duel&&r.count!==2)continue
   for(const [id,v] of Object.entries(r.votes)){
    const x=scores.get(id)||{id,n:0,w:0,loss:0,days:new Set(),last:[]},p=v.percent/100,y=+(r.grade==='a')
    x.n++;x.w+=+(p!==.5&&+(p>.5)===y);x.loss+=(p-y)**2;x.days.add(et(Date.parse(r.start)));x.last.push({p,y,r})
    scores.set(id,x)
   }
  }
  return [...scores.values()].map(x=>({...x,error:x.loss/x.n,rating:Math.round(1000*(1-x.loss/x.n))})).sort((a,b)=>b.rating-a.rating||b.n-a.n)
 }
 function view(){
  const job=++seq
  queueMicrotask(()=>load(job))
  return '<div id="ar-club" class="ar-space" aria-live="polite">'+sub('Loading your league…')+'</div>'
 }
 async function load(job=++seq){
  const box=el('ar-club')
  if(!box)return
  try{
   const [data,options]=await Promise.all([api('arena/club'),api('arena/slate?league='+league)])
   if(job!==seq||box!==el('ar-club'))return
   rows=data.rows;pairs=data.pairs;pool=options.rows
   if(pick>=pool.length)pick=0
   draw()
  }catch{if(job===seq)box.innerHTML=note('The league could not be loaded.')+button('Retry','load()')}
 }
 const badge=(name,ok)=>'<span class="ar-label '+(ok?'ar-earned':'')+'">'+name+'</span>'
 function board(){
  const t=Date.now(),start=monday(t),until=start+7*d
  const inScope=r=>{
   const val=today(Date.parse(r.start))
   if(filter!=='all'&&r.league!==filter)return false
   return scope==='week'?val>=start&&val<until:scope==='season'?et(Date.parse(r.start)).slice(0,4)===et(t).slice(0,4):true
  }
  const group=rows.filter(r=>!r.duel),rank=scores(group.filter(inScope)),me=scores(group).find(r=>r.id===accountId)
  const last=scores(group.filter(r=>{if(filter!=='all'&&r.league!==filter)return false;const n=today(Date.parse(r.start));return n>=start-7*d&&n<start}))
  const latest=last[0],you=last.find(z=>z.id===accountId)
  const pending=group.filter(r=>inScope(r)&&!r.grade).length
  const perf=rank.length?grid(['Profile','Correct','Brier','Rating'],rank.map(z=>[esc(names[z.id]),z.w+' / '+z.n,N(z.error,3),z.rating])):sub('The first completed matchup will start the standings.')
  const duel=scores(rows.filter(r=>r.duel&&inScope(r)))
  const duelTable=duel.length?'<h4>Private duels</h4>'+grid(['Profile','Correct','Rating'],duel.map(z=>[esc(names[z.id]),z.w+' / '+z.n,z.rating])):''
  const badges=badge('First call',me?.n>0)+badge('Ten correct',me?.w>=10)+badge('Five event days',me?.days.size>=5)+badge('Brier under .20 · 20+',me?.n>=20&&me.error<.2)
  return panel('Standings',`<div class="ar-controls"><select aria-label="Leaderboard period" onchange="Club.set('scope',this.value)">${opts([['week','This week'],['season','Season · '+et(t).slice(0,4)],['all','All time']],scope)}</select><select aria-label="Standings sport" onchange="Club.set('filter',this.value)">${opts([['all','All sports'],...Arena.leagues()],filter)}</select></div>${perf}${sub('Rating = 1,000 × (1 − mean squared probability error). Higher is better. Ties and voids are excluded. '+pending+' ungraded.')}${duelTable}<h4>Last week</h4>${sub(latest?names[latest.id]+' led with '+latest.rating+' points across '+latest.n+' results. '+(you?'You called '+you.w+' of '+you.n+' correctly.':'You had no graded picks.'):'No graded league forecasts in the prior Monday–Sunday window.')}<h4>Career badges</h4><div class="ar-controls">${badges}</div>`)
 }
 function form(){
  const r=pool[pick],old=r&&rows.find(v=>gameKey(v)===gameKey(r)&&v.votes[accountId]),n=old?.votes[accountId].percent||55
  const locked=r&&rows.some(v=>gameKey(v)===gameKey(r)&&v.votes[accountId]&&(rival?v.duel?.includes(rival):!v.duel))
  const inbox=rows.filter(r=>r.duel&&!r.votes[accountId]&&Date.parse(r.start)>Date.now())
  const blind=typeof Viewing!=='undefined'&&Viewing.blind()
  return panel('Blind predictions',`<p>Lock in your read before seeing the model or anyone else’s call. The league reveals picks when all three profiles submit or the event begins.</p>
   ${blind?'':btn('Enter blind mode','Viewing.protect(true)','primary','lock')+sub('Keep odds and forecasts hidden across this dashboard while you vote. Stays on for this profile in this browser until you leave.')}
   ${inbox.map(r=>button('Challenge from '+names[r.duel.find(a=>a!==accountId)]+' · '+r.home+' vs '+r.away,'accept('+rows.indexOf(r)+')')).join('')}
   <div class="ar-controls"><select aria-label="Prediction sport" onchange="Club.set('league',this.value)">${opts(Arena.leagues(),league)}</select>
   <select aria-label="Challenge opponent" onchange="Club.set('rival',this.value)">${opts([['','All profiles'],...Object.entries(names).filter(([id])=>id!==accountId).map(([id,n])=>[id,'Duel with '+n])],rival)}</select></div>
   ${r?`<select class="ar-full" aria-label="Blind matchup" onchange="Club.set('pick',this.value)">${opts(pool.map((x,i)=>[i,x.home+' vs '+x.away]),pick)}</select>
   <div class="ar-duel"><strong>${esc(r.home)}</strong><strong>${esc(r.away)}</strong><b id="ar-left">${n}%</b><b id="ar-right">${100-n}%</b></div>
   <input id="ar-confidence" type="range" aria-label="First side win probability" min="1" max="99" value="${n}" ${old?'disabled':''} oninput="Club.slide(this.value)">
   ${sub(when(r.start,'stamp')+' ET · Chance among decisive outcomes. The same probability applies across your challenges for this event.')}
   ${locked?badge('Locked',true):button(rival?'Share private challenge':'Share & lock forecast','vote()','primary')}${sub(rival?'Only the two profiles see this challenge. Both must enter to score.':'Only the selected matchup, your profile and percentage will be shared.')}`:sub('No confirmed upcoming two-sided events here. Field sports use the original Pick league.')}
   <div class="ar-controls">${button('Refresh league','load()')}${blind?'':btn('Classic picks',"Pulse.show('league')",'text')}</div>`)
 }
 function history(){
  return panel('Forecast history',rows.length?rows.map((r,i)=>{
   const label=r.duel?'Duel · '+r.duel.map(a=>names[a]).join(' & '):'League'
   const reveal=r.unlocked?[...Object.entries(r.votes).map(([id,v])=>[names[id],v.percent/100]),['FightLab',r.benchmark?.model],['DraftKings, no vig',r.benchmark?.market]]:[[names[accountId],r.votes[accountId]?.percent/100]]
   return `<details class="ar-fold"><summary>${title(r)} <small>${label} · ${r.unlocked?(r.grade?esc(r.grade==='a'?r.home:r.grade==='b'?r.away:'Draw'):'Revealed'):r.count+' locked'}</small></summary>${sub(when(r.start,'stamp')+' ET · '+r.league.toUpperCase())}${grid(['Forecast',esc(r.home),esc(r.away)],reveal.filter(([,p])=>Number.isFinite(p)).map(([s,p])=>[s,pct(p),pct(1-p)]))}${sub(r.unlocked?'Benchmarks use the first entry’s archived model and fresh paired price when available.':'Other forecasts remain hidden until reveal.')}</details>`
  }).join(''):sub('Locked forecasts will appear here.'))+
  panel('Shared simulations',button('Choose a matchup',"sim()")+(pairs.length?pairs.map((x,i)=>kv(esc(names[x.account])+' · '+x.n+' rounds',button(x.names.join(' vs '),'replay('+i+')','text'))).join(''):sub('Share a fighter pair from Theoretical fights. Everyone can rerun it and change the assumptions.')))
 }
 function draw(){const e=el('ar-club');if(e)e.innerHTML=typeof Viewing!=='undefined'&&Viewing.blind()?'<div class="ar-blind-room">'+form()+'</div>':'<div class="cols">'+form()+board()+'</div>'+history()}
 function slide(v){el('ar-left').textContent=v+'%';el('ar-right').textContent=100-v+'%'}
 function set(k,v){if(k==='league'){league=v;pick=0;load();return}if(k==='scope')scope=v;if(k==='pick')pick=+v;if(k==='filter')filter=v;if(k==='rival')rival=v;draw()}
 async function accept(i){const r=rows[i];league=r.league;rival=r.duel.find(a=>a!==accountId);await load();const n=pool.findIndex(x=>gameKey(x)===gameKey(r));if(n<0)return notify('Matchup no longer available.');pick=n;draw()}
 async function vote(){
  const g=pool[pick],percent=Number(el('ar-confidence')?.value)
  if(!g||!Number.isInteger(percent)||percent===50)return notify('Choose a side by moving the slider off 50%.')
  try{await api('arena/vote',{...g,percent,rival});notify('Prediction locked.');await load()}catch(e){notify(e.message)}
 }
 function replay(i){
  const p=pairs[i],indexes=p.ids.map(id=>roster.findIndex(z=>z.id===id))
  if(indexes.some(i=>i<0))return notify('Fighter history unavailable.')
  simPair=indexes;simF=null;simRounds=p.n;go('sim')
  if(el('nrounds')){el('nrounds').value=String(p.n);simulate(true)}
 }
 function share(){
  popup('Share matchup',sub('Share '+simPair.map(i=>esc(roster[i].name)).join(' vs ')+' with all profiles. Each profile can run its own version. No personal tickets or custom assumptions are shared.')+button('Share 3 rounds','publish(3)')+button('Share 5 rounds','publish(5)','primary'))
 }
 async function publish(n){
  try{await api('arena/pair',{ids:simPair.map(i=>roster[i].id),n});modal.close();Arena.open('club')}catch(e){notify(e.message)}
 }
 return {view,load,set,slide,scores,accept,vote,share,replay,publish,sim:()=>go('sim')}
})()
