
function choose(k){
 popup(k==='profile'?'Find a fighter':'Select fighter '+(k==='0'?'A':'B'),`<input type="search" autocomplete="off" aria-label="Fighter search" autofocus id="find" class="full" placeholder="Search name or nickname" oninput="searchPool('${k}')"><div id="pool"></div>`)
 searchPool(k);el('find').focus()
}
function searchPool(k){
 let list=filterRoster(el('find').value).filter(z=>k==='profile'||(simPair[1-Number(k)]!==z.i&&(z.s.n||z.current||z.fm||z.upcoming||z.bouts.length))).sort((a,b)=>Number(!!isListed(b))-Number(!!isListed(a))||(b.current?.rank===0)-(a.current?.rank===0)||b.elo-a.elo)
 el('pool').innerHTML=list.slice(0,40).map(z=>`<button class="eventrow" onclick="${k==='profile'?'profile('+z.i+')':'simPair['+k+']='+z.i+';simF=null;modal.close();render()'}"><span class="row">${photo(z)}<span>${esc(z.name)} ${rankChip(z)}</span></span><small>${esc(divname(z))} · ${z.bouts.length} UFC · ${isListed(z)?'Current':esc(z.current?.status||'Archive')}</small></button>`).join('')||note('No matches. Try a different name or nickname.')
}
function fightLog(z,max=Infinity,filter=''){
 let set=z.bouts.filter(b=>!filter||b.style===filter).slice(-max).reverse()
 return set.length?grid(['Date','Opponent','Result','Method','Round','Strikes','TD','Control'],set.map(b=>[`<button class="text" onclick="boutDetail('${b.f.id}',${z.i})">${when(b.date)}</button>`,person(roster[b.opp]),`<i class="mark ${result(b.res)}">${result(b.res)}</i>`,esc(b.f.method),b.f.r+' · '+dur(b.f.t),b.x?b.x[1]+'–'+b.y[1]:'—',b.x?b.x[5]+' / '+b.x[6]:'—',dur(b.x?.[9])])):sub('No recorded bouts in this sample.')
}
function historyView(f){
 return sides(f).map(z=>panel(esc(z.name),fightLog(z),btn('Open profile','profile('+z.i+')','text'))).join('')+note('Select a date for round totals. Strikes show significant strikes landed by each fighter. TD shows takedowns landed / attempted.')
}
function summaryStats(z){
 const s=z.s
 return `<div class="cols"><div>${metricDefs.slice(0,6).map(([k,l,fmt])=>kv(l,(fmt||N)(s[k]))).join('')}</div><div>${metricDefs.slice(6).map(([k,l,fmt])=>kv(l,(fmt||N)(s[k]))).join('')}</div></div>`+
 grid(['Metric','Landed','Attempts','Accuracy','Absorbed','Faced'],[['Significant',1],['Head',10],['Body',12],['Leg',14],['At distance',16],['Clinch',18],['Ground',20],['Total strikes',3],['Takedowns',5]].map(([k,i])=>[k,s.x[i],s.x[i+1],pct(s.x[i]/s.x[i+1]),s.y[i],s.y[i+1]]))+
 grid(['Outcome','KO / TKO','Submissions','Decisions'],[['Wins',...s.win],['Losses',...s.loss]])+kv('Measured minutes',N(s.min,1))+kv('Control stats available',s.known+' of '+z.bouts.length+' fights')+kv('Reversals',s.x[8])+kv('Knockdowns scored / suffered',s.x[0]+' / '+s.y[0])
}
function profileIntro(z,tab){
 const {i,s,fm:m}=z
 return `<div class="bio">${photo(z,'avatar large')}<div><strong>${esc(z.name)}</strong>${rankStrip(z,'','bio')}<p>${esc([z.nick?'“'+z.nick+'”':'',divname(z),z.country||m?.country,z.style].filter(Boolean).join(' · '))}</p><div class="form">${form(z.bouts)}</div></div>${(z.s.n||z.fm||z.current||z.upcoming)?btn('Simulate',`setOpponent(${i})`,'primary','sim'):''}</div>
 ${recapActions(z)}<div class="tiles">${tile('Pro record',esc(recordOf(z)))+tile('UFC W–L–D',z.bouts.length?shortRec(s):'—')+tile('FM world',m?.rank?'#'+m.rank:'—')+tile('UFC Elo',z.bouts.length?Math.round(z.elo):'—')}</div>
 <div id="fighterTabs" class="tabs" role="group" aria-label="Fighter profile sections">${['Summary',...(typeof Intelligence!=='undefined'?['Fighter DNA']:[]),'UFC stats','Trends','UFC history','Pro history','Style splits'].map(t=>`<button type="button" class="${tab===t?'active':''}" aria-pressed="${tab===t}" aria-controls="fighterPanel" data-profile-tab="${t}" onclick="profile(${i},'${t}')">${t}</button>`).join('')}</div>`
}
function profile(i,tab='Summary'){
 const z=roster[i],s=z.s,m=z.fm,mediaId=z.espn||extras.archivePhotos?.[z.id]?.[0],panel=modal.open&&el('fighterPanel')
 const same=panel&&panel.dataset.fighter===String(i)
 if(same&&panel.dataset.tab===tab)return el('fighterTabs').querySelector('.active').focus({preventScroll:true})
 let body=''
 if(tab==='Summary'){
 const age=Model.age(z,new Date().toISOString())
 body=`${membership(z)}<div class="cols"><div>${typeof Arena!=='undefined'?Arena.followControl(z):''}<h4>Fighter details</h4>${[['Age',age?Math.floor(age):m?.age||z.current?.age||z.stats?.age||sdIndex[z.id]?.age],['Height',z.ht?Math.floor(z.ht/12)+'′ '+z.ht%12+'″':z.current?.ht?z.current.ht+'″':z.stats?.ht||(sdIndex[z.id]?.height?sdIndex[z.id].height+'″':null)],['Reach',z.reach?z.reach+'″':z.stats?.rch],['Stance',z.stance||z.stats?.stnce],['Listed weight',z.wt?z.wt+' lb':z.stats?.wt||(sdIndex[z.id]?.wt?sdIndex[z.id].wt+' lb':null)],['Team',m?.team||sdIndex[z.id]?.team],['Pro debut',m?.debut],['Last UFC fight',z.last]].map(([k,v])=>kv(k,esc(v||'—'))).join('')}</div>
 <div><h4>FightMatrix</h4>${m?[['Ranking date',m.date],['Points',m.points],['Last 3 years',m.last3],['Major league record',m.big],['Finish rate',m.finish],['Quality performance',m.quality],['Opponent strength (540)',m.sos],['Combat age',m.combatAge]].map(([k,v])=>kv(k,esc(v??'—'))).join(''):sub('No linked FightMatrix record in the current snapshot.')}</div></div>
 ${note(`Pro record from ${m?'FightMatrix':sdIndex[z.id]?'Sherdog':'roster or ESPN where available'}. Sources can count exhibitions and overturned results differently. UFC form runs oldest to newest. FightMatrix records inform thin-sample scenarios. They are excluded from the UFC backtest.`)}
 <div class="row">${z.id?link('https://ufcstats.com/fighter-details/'+z.id,'UFCStats'):''}${m?link(m.url,'FightMatrix'):''}${mediaId?link('https://www.espn.com/mma/fighter/_/id/'+mediaId,'ESPN'):''}</div>
 <h4>Recent UFC results</h4>${fightLog(z,5)}`
 }else if(tab==='Fighter DNA'&&typeof Intelligence!=='undefined')body=Intelligence.fighter(z)
 else if(tab==='UFC stats')body=s.n?summaryStats(z):sub('No measured rounds available.')
 else if(tab==='Trends')body=s.n?career(z):sub('No measured UFC fights yet.')
 else if(tab==='UFC history')body=`<label>Opponent type<select onchange="el('historyrows').innerHTML=fightLog(roster[${i}],Infinity,this.value)">${opts([['','All opponents'],...styles])}</select></label><div id="historyrows">${fightLog(z)}</div>`+note('Select a date for round detail.')+(typeof Octagon!=='undefined'?Octagon.history(z):'')
 else if(tab==='Style splits')body=styleTable(z)+styleKey()
 else body=proMain(z)
 if(same){
  // Preserve the header, recap, tab strip and its scroll position on mobile.
  const tabs=el('fighterTabs'),bounds=tabs.getBoundingClientRect()
  // The separate Fight history shortcut can also be used below the tab strip.
  const covered=Math.max(0,modal.querySelector('.sticky').getBoundingClientRect().bottom-bounds.top)
  const top=modal.scrollTop-covered
  const room=modal.getBoundingClientRect().bottom-panel.getBoundingClientRect().top-covered
  panel.style.minHeight=Math.max(0,room)+'px'
  panel.dataset.tab=tab
  panel.innerHTML=body
  modal.scrollTop=top
  for(const button of tabs.querySelectorAll('[data-profile-tab]')){
   const selected=button.dataset.profileTab===tab
   button.classList.toggle('active',selected)
   button.setAttribute('aria-pressed',String(selected))
   if(selected){
    button.focus({preventScroll:true})
    const target=button.getBoundingClientRect()
    if(target.left<bounds.left)tabs.scrollLeft+=target.left-bounds.left
    else if(target.right>bounds.right)tabs.scrollLeft+=target.right-bounds.right
   }
  }
 }else popup('Fighter profile',profileIntro(z,tab)+`<div id="fighterPanel" data-fighter="${i}" data-tab="${esc(tab)}">${body}</div>`,true)
 if(tab==='Pro history')loadLog(z.i,z.fm?'fm':extras.sdLinks[z.id]?'sd':'manual')
}
function setOpponent(i){let other=simPair.find(n=>n!==i&&roster[n]?.s.n)??roster.find(z=>z.i!==i&&z.s.n>=10).i;simPair=[i,other];simF=null;simRounds=3;go('sim');choose('1')}
async function boutDetail(id,back){
 let f=historyDB.fights.find(x=>x.id===id),e=historyDB.events[f.e],a=roster[f.a],b=roster[f.b]
 function breakdown(x,y){
  if(!x||!y)return note('No detailed round data.')
  return grid(['Measure',esc(a.name),esc(b.name)],[['Knockdowns',x[0],y[0]],...[['Significant',1],['Total',3],['Head',10],['Body',12],['Leg',14],['At distance',16],['Clinch',18],['Ground',20],['Takedowns',5]].map(([k,i])=>[k,...[x,y].map(q=>q[i]+' / '+q[i+1])]),['Control',dur(x[9]),dur(y[9])],['Sub attempts',x[7],y[7]],['Reversals',x[8],y[8]]])
 }
 popup(esc(e.name),`<div class="row btw">${person(a)} vs ${person(b)}</div><p>${when(e.date)} · ${esc(e.location)} · ${esc(f.div)}</p><h4>${esc(f.w?(f.w===1?a:b).name+' won':f.w===0?'Draw':'No contest')} · ${esc(f.method)} · R${f.r} ${dur(f.t)}</h4>
 ${note(esc([f.detail,f.ref&&'Referee '+f.ref].filter(Boolean).join(' · ')))}${breakdown(f.x,f.y)}<div id="rd${id}">Loading rounds…</div>
 <div class="row btw">${back!=null?btn('Back to fighter','profile('+back+', "UFC history")','subtle'):''}${link('https://ufcstats.com/fight-details/'+id,'UFCStats bout')}</div>`,true)
 try{roundDB??=await api('rounds')}catch{}
 if(el('rd'+id))el('rd'+id).innerHTML=(roundDB?.[id]||[]).map(([x,y],i)=>`<details><summary>Round ${i+1}</summary>${breakdown(x,y)}</details>`).join('')||note('Round breakdown unavailable.')
}
