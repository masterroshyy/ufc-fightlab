
const $=sel=>document.querySelector(sel), el=id=>document.getElementById(id), main=el('main'),modal=el('modal')
const icons={
 copy:'M9 9h11v12H9zM5 15H3V3h12v2',
 lock:'M6 10h12a2 2 0 012 2v8a2 2 0 01-2 2H6a2 2 0 01-2-2v-8a2 2 0 012-2zM7 10V7a5 5 0 0110 0v3M12 15v2',
 dots:'M3 6h6v5H3zM15 6h6v5h-6zM3 15h6v5H3zM15 15h6v5h-6z',news:'M5 4h16v16H5a2 2 0 0 1-2-2V8h2m0-4v13M9 8h8M9 12h8M9 16h4',
 tune:'M3 6h4m4 0h10M3 18h9m4 0h5M7 4h4v4H7zm5 12h4v4h-4zM3 12h18',
 card:'M3 4h18v17H3z M7 2v5m10-5v5M3 10h18M7 14h3m4 0h3M7 17h3',
 sim:'M6 3v18l15-9z',
 users:'M15 21v-2a5 5 0 00-5-5H7a5 5 0 00-5 5v2M12.5 7a4 4 0 11-8 0 4 4 0 118 0M16 4a4 4 0 010 7.6m2 3a5 5 0 014 5v1',
 odds:'M2 18l7-8 5 4 8-10m-6 0h6v6',
 bets:'M5 3h14v19l-3.5-2.5L12 22l-3.5-2.5L5 22zM9 8h6M9 12h6M9 16h3',
 audit:'M4 19v-5m6 5V9m6 10V4m5 16H2',
 pin:'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1116 0ZM15 10a3 3 0 11-6 0 3 3 0 016 0',
 clock:'M22 12a10 10 0 11-20 0 10 10 0 0120 0M12 6v6l4 2',
 sync:'M20 5v6h-6M4 19v-6h6m10-2A8 8 0 005 7m-1 6a8 8 0 0015 4',
 down:'M5 9l7 7 7-7',x:'M5 5l14 14M19 5L5 19',plus:'M5 12h14M12 5v14',
 data:'M4 5c0-4 16-4 16 0s-16 4-16 0v14c0 4 16 4 16 0V5M4 12c0 4 16 4 16 0',
 info:'M22 12a10 10 0 11-20 0 10 10 0 0120 0M12 11v6m0-10v.25',
 crown:'M2 5l4 12h12l4-12-6 5-4-7-4 7zM7 21h10',search:'M17 10a7 7 0 11-14 0 7 7 0 0114 0M15 15l6 6',
 oct:'M8 2h8l6 6v8l-6 6H8l-6-6V8zM8 12h8m-4-4v8',bolt:'M13 2L4 14h7l-1 8 10-13h-7Z',
 stats:'M3 6h18M3 12h12M3 18h8',save:'M5 3h14v18l-7-5-7 5z',filter:'M3 5h18M6 12h12m-9 7h6'
}
function icon(k,n=18){return `<svg width="${n}" height="${n}" viewBox="0 0 24 24" aria-hidden="true" fill="${k==='sim'?'currentColor':'none'}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[k]}"/></svg>`}
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const link=(url,t)=>/^https?:\/\//.test(url)?`<a href="${esc(url)}" target="_blank" rel="noopener">${esc(t)}</a>`:esc(t)
const norm=v=>String(v||'').replace(/[łŁ]/g,'l').replace(/[đĐ]/g,'d').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'')
const N=(x,n=2)=>x==null||!Number.isFinite(+x)?'—':(+x).toFixed(n),pct=(x,n=1)=>x==null||!isFinite(x)?'—':N(x*100,n)+'%',pos=x=>x>0?'+':'', pp=x=>x==null?'—':pos(x)+N(x*100,1)+' pp',dollars=x=>x==null?'—':(x<0?'−':'')+'$'+Math.abs(x).toFixed(2)
const am=x=>Number.isFinite(+x)&&Math.abs(x)>=100?pos(x)+Math.round(x):'—',dec=o=>Math.abs(o)>=100?(o>0?1+o/100:1-100/o):null,american=d=>!d||d<=1?null:Math.round(d>=2?(d-1)*100:-100/(d-1))
const noVig=(o,j)=>o&&dec(o[0])&&dec(o[1])?(1/dec(o[j]))/(1/dec(o[0])+1/dec(o[1])):null
const when=(x,style='date')=>x?new Date(x.length===10?x+'T12:00:00Z':x).toLocaleString('en-US',{timeZone:'America/New_York',...({date:{month:'short',day:'numeric',year:'numeric'},stamp:{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'},full:{weekday:'short',month:'short',day:'numeric',year:'numeric'},time:{hour:'numeric',minute:'2-digit'}}[style])}):'—'
const dur=x=>x==null?'—':Math.floor(x/60)+':'+String(Math.floor(x%60)).padStart(2,'0'), rec=s=>s.w+'–'+s.l+'–'+s.d+(s.nc?' ('+s.nc+' NC)':''), shortRec=s=>s.w+'–'+s.l+(s.d?'–'+s.d:'')
const result=r=>r===1?'W':r===-1?'L':r===0?'D':'NC',color=n=>n==null||n===0?'':n>0?'green':'red',rounds=f=>f.rounds===5?5:3
const nameParts=s=>{let [g,...last]=s.split(' ');return [last.length?g:'',last.join(' ')||g]},last=z=>nameParts(z.name)[1],divname=z=>z.current?.div||z.fm?.div||z.div||z.updiv||'Unlisted'
const num=x=>x.toLocaleString('en-US')
const titles={card:['card','Fight card'],sim:['sim','Theoretical fights'],roster:['users','Roster'],markets:['odds','Odds tracker'],journal:['bets','My bets'],news:['news','News'],audit:['audit','Model report']}
function opts(data,val){return data.map(x=>{let [v,t]=Array.isArray(x)?x:[x,x];return `<option value="${esc(v)}" ${String(v)===String(val)?'selected':''}>${esc(t)}</option>`}).join('')}
const btn=(title,js,cls='',ic='')=>`<button class="btn ${cls}" onclick="${esc(js)}">${ic?icon(ic):''}${esc(title)}</button>`
const panel=(title,body,aux='',cls='')=>`<section class="panel ${cls}"><div class="sectiontitle"><h3>${title}</h3>${aux}</div>${body}</section>`
const sub=t=>`<p class="muted">${t}</p>`
const note=t=>`<div class="note">${t}</div>`
const gridRows=rows=>rows.map(r=>`<tr>${r.map(y=>`<td>${y??'—'}</td>`).join('')}</tr>`).join('')
const grid=(h,rows,cl='')=>`<div class="tablewrap"><table class="${cl}"><thead><tr>${h.map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${gridRows(rows)}</tbody></table></div>`
const kv=(label,value)=>`<div class="kv"><span>${label}</span><b>${value}</b></div>`
const tile=(l,v,c='')=>`<div class="tile"><div class="eyebrow">${l}</div><strong class="${c}">${v}</strong></div>`
let newsDB=null,board,historyDB,roster,matrix,dist,roundDB,byName,active='card',eventId,fightId,view='Overview',period=0,busy=false,clockId,simPair=[],simRounds=3,simF=null,marketFilter='priced',journal={version:0,budget:250,tickets:[]},cloud=false
const all=()=>board.cards.flatMap(c=>c.fights),eventNow=()=>board.cards.find(c=>c.id===eventId)||board.cards[0],current=()=>eventNow().fights.find(f=>f.id===fightId)||eventNow().fights[0],resolve=name=>byName.get(norm(name))
const notify=t=>{let x=el('notice');x.textContent=t;x.classList.add('show');clearTimeout(clockId);clockId=setTimeout(()=>x.classList.remove('show'),4300)}
function popup(title,body,wide=false){
 modal.className=wide?'wide':'';modal.innerHTML=`<div class="sectiontitle sticky"><h3>${title}</h3><button class="sbtn" aria-label="Close" onclick="modal.close()">${icon('x',21)}</button></div><div class="dialogbody">${body}</div>`
 if(!modal.open)modal.showModal();modal.scrollTop=0
}
async function api(path,body){
 let res=await fetch('/api/'+path,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
 if(res.status===401&&typeof location!=='undefined'){document.body.hidden=true;location.reload();throw Error('Session expired')}
 let value=await res.json();if(!res.ok)throw Error(value.error||'Source unavailable');return value
}
function mapData(){
 const m=Model.build(historyDB);roster=m.list;dist=m.dist;byName=new Map()
 const byId=new Map(roster.map(z=>[z.id,z]))
 function index(z){for(let k of [z.name,z.alias].filter(Boolean)){let old=resolve(k);if(!old||old.bouts.length<z.bouts.length)byName.set(norm(k),z)}}
 function extra(name){const z=Model.profile(Model.empty({name,i:roster.length}));roster.push(z);index(z);return z}
 roster.forEach(index)
 for(let row of matrix){
  const z=byId.get(row.uid)||resolve(row.name)||extra(row.name)
  z.fm=row;byName.set(norm(row.name),z)
 }
 directoryLink(index,extra,byId)
 for(let c of board.cards)for(let f of c.fights){
  f.event=c.id;f.date=c.date
  for(let k of ['a','b']){
   const z=resolve(f[k])||extra(f[k]);z.espn=f[k+'id'];z.country=f[k+'c'];z.record=f[k+'r'];z.espnRecord=f[k+'r'];z.updiv=f.division;z.stats=f[k+'stats'];z.upcoming=f.id
  }
 }
}
const propNames=['KO/TKO/DQ','Submission','Decision']
const sides=f=>f.pair?f.pair.map(i=>roster[i]):[resolve(f.a),resolve(f.b)]
function forecast(f){
 if(!roundDB)return null
 return theoretical(f,rounds(f))
}
function priceForecast(f){return Model.forecast(...sides(f),rounds(f),f.division,f.date,weights)}
function photo(z,c='avatar'){
 const initials=(z.name.split(' ').map(x=>x[0]).slice(0,2).join(''))
 return `<span class="${c}"><span>${esc(initials)}</span>${z.espn?`<img loading="${c==='avatar'?'lazy':'eager'}" src="/portraits/${+z.espn}.webp" alt="" onload="this.classList.add('ds-ready');this.previousElementSibling.style.visibility='hidden'" onerror="this.remove()">`:''}</span>`
}
function person(z,division=null){return `<button class="person" onclick="profile(${z.i})">${photo(z)}${esc(z.name)}${division===null?'':rankChip(z,division)}</button>`}
const pickCard=(id,bId)=>{eventId=id;fightId=bId;view='Overview';period=0;go('card')}
function subLocation(key){if(typeof window!=='undefined'&&window.history)window.history.replaceState(null,'','#'+key)}
function go(name,nav=false){modal.close();if(nav&&name==='journal'){betPage='Card picks';if(active==='card')DKCards.route(eventNow()?.id)}active=name;if(typeof window!=='undefined'&&window.location&&window.history)window.history.replaceState(null,'',name==='card'?window.location.pathname:name==='journal'&&betPage==='Card picks'?'#picks':'#'+name);render();window.scrollTo({top:0,behavior:'instant'})}
const shortTitles={card:'Fights',sim:'Simulator',roster:'Roster',markets:'Odds',journal:'My bets',news:'News',audit:'Report'}
function moreSections(){
 popup('More sections','<div class="extraNav">'+['roster','news','audit'].map(k=>`<button onclick="go('${k}',true)">${icon(titles[k][0],24)}<span>${titles[k][1]}</span>${icon('down')}</button>`).join('')+'</div>')
}
function setNav(){
 el('nav').innerHTML=Object.entries(titles).map(([k,[i,t]])=>`<button class="nav-${k} ${active===k?'active':''}" aria-label="${t}" ${active===k?'aria-current="page"':''} onclick="go('${k}',true)">${icon(i,20)}<span>${t}</span><span class="abbrev">${shortTitles[k]}</span></button>`).join('')+`<button class="nav-more ${['roster','news','audit'].includes(active)?'active':''}" onclick="moreSections()">${icon('dots',20)}More</button>`
 el('tools').innerHTML=`<button class="mobileRoster" onclick="go('roster')">${icon('users',17)} Roster</button><button class="sbtn" title="Search fighters" aria-label="Search fighters" onclick="choose('profile')">${icon('search',21)}</button><button class="sbtn" title="Sources and updates" aria-label="Data settings" onclick="sources()">${icon('data',20)}</button><button class="sbtn" title="Lock dashboard" aria-label="Lock dashboard" onclick="lockDashboard()">${icon('lock',19)}</button>`
}
const pageTitle=(t,p,act='')=>`<div class="pageTitle"><div><h1>${esc(t)}</h1><p>${p}</p></div>${act}</div>`
function render(){
 if(active==='sport')return Sports.renderPage()
 if(typeof window!=='undefined'&&window.location)Sports.leagueBar()
 setNav();main.setAttribute?.('data-page',active);main.innerHTML=({card:cardView,sim:simView,roster:rosterView,markets:marketsView,journal:journalView,news:newsView,audit:auditView}[active])()
 if(typeof Studio!=='undefined')Studio.restore(main,active==='card'&&board.cards.length?'ufc:'+current().id:'')
 if(active==='roster')drawRoster()
 if(active==='sim'){
  const ids=simPair.map(i=>roster[i]?.id)
  if(ids.length===2&&ids.every(x=>/^[a-z0-9]{16}$/i.test(x)))subLocation('sim/'+ids.join('/'))
  simulate();loadPace()
 }
 if(active==='journal')reprice()
 if(typeof window!=='undefined'&&typeof ProfitDesk!=='undefined')ProfitDesk.mount(active==='journal'&&betPage==='Profit Optimizer')
 if(typeof window!=='undefined'&&typeof DKCards!=='undefined')DKCards.mount(active==='journal'&&betPage==='Card picks')
 syncClock()
 keepTabsVisible()
}
function eventSelect(){
 return `<div class="eventSel"><div class="event-top">${icon("clock",15)} <span data-event-clock="${esc(eventNow().date)}">${timeToEvent(eventNow().date)}</span></div><button class="eventname" onclick="eventsPop()">${esc(eventNow().name.replace(' vs. ',' vs '))} ${icon('down',23)}</button>
 <div class="details"><span>${icon('card',16)}${when(eventNow().date,'full')}</span><span title="Start of event, including prelims">${icon('clock',16)}${when(eventNow().date,'time')} ET</span><span>${icon('pin',16)}${esc([eventNow().venue,eventNow().location].filter(Boolean).join(' · '))}</span></div></div>`
}
function eventsPop(){
 popup('Upcoming events',board.cards.map(c=>`<button class="eventrow ${c.id===eventNow().id?'sel':''}" onclick="pickCard('${c.id}')"><div><b>${esc(c.name)}</b><small>${when(c.date,'full')} · ${esc(c.location)}</small></div><span>${c.fights.length} fights</span></button>`).join('')+note('Named bouts on ESPN over the next 105 days. Times show the event start in Eastern time. Fight order can change.'))
}
function syncBox(){return `<div class="sync"><span>${Date.now()-Date.parse(board.updated)>6*36e5?'Saved prices':'Odds checked'}<b>${when(board.updated,'stamp')} ET</b></span>${btn(busy?'Checking…':'Refresh','refresh(true)','subtle','sync')}</div>`}
function chooseFight(id){
 fightId=id;view='Overview';period=0
 if(modal.open)modal.close()
 const scroll=$('.boutlist')?.scrollTop||0;render();$('.boutlist').scrollTop=scroll
 if(window.innerWidth<901)window.scrollTo(0,0)
}
function fightList(c,f){
 let seg=''
 return `<div class="listtop"><h3>Fight card <span class="counter">${c.fights.length}</span></h3><span class="mini" title="DraftKings moneylines. A dash means no verified pair.">${icon('crown',16)} DK odds</span></div><div class="boutlist">${c.fights.map((b,i)=>{
 const title=b.seg||'Announced',label=seg!==title?`<div class="band">${esc(title)}</div>`:'';seg=title
 return label+`<div class="fh-fight"><button onclick="chooseFight('${b.id}')" class="bout ${b.id===f.id?'picked':''}"><div class="classrow">${i===0?'Main event &nbsp;·&nbsp; ':''}${esc(b.division||'Division TBA')}</div>${sides(b).map((z,j)=>`<div class="fighterline">${photo(z)}<span class="boutName">${esc(j?b.b:b.a)} ${rankChip(z,b.division)}</span><b class="price">${am(b.odds?.[j])}</b></div>`).join('')}</button></div>`
 }).join('')}</div>`
}
function cardView(){
 if(!board.cards.length)return pageTitle('No confirmed matchups','The calendar will refresh automatically.',syncBox())+note('Check the Fighters or Simulator tabs to explore historical data.')
 let c=eventNow(), f=current()
 return `<div class="pageTitle event-title">${eventSelect()}${syncBox()}</div><div class="layout"><aside class="panel">${fightList(c,f)}</aside><div class="workspace">
 <button class="mobilelist" onclick="popup('Select a fight',fightList(eventNow(),current()))">${icon('filter')}${esc(last(sides(f)[0]))} vs ${esc(last(sides(f)[1]))}<span>All ${c.fights.length} fights</span>${icon('down')}</button>
 ${hero(f)}<div class="tabs cardTabs">${['Overview','Fight stats','Style matchups','History','Model factors'].map(x=>`<button class="${x===view?'active':''}" onclick="switchView('${x}')">${x}</button>`).join('')}</div><div id="pane">${pane(f)}</div>
 </div></div>`
}
function switchView(v){view=v;$('.tabs').querySelectorAll('button').forEach(b=>b.classList.toggle('active',b.textContent===v));el('pane').innerHTML=pane(current());if(typeof Studio!=='undefined')Studio.restore(main,'ufc:'+current().id);keepTabsVisible()}
function pane(f){
 return {'Overview':overview,'Fight stats':comparisons,'Style matchups':styleMatch,'History':historyView,'Model factors':factors}[view](f)
}
function hero(f,sim=false){
 let [a,b]=sides(f),m=forecast(f),p=m?.p, sample=Math.min(a.s.n,b.s.n)
 const card=board.cards.find(c=>c.id===f.event),idx=card?.fights.findIndex(q=>q.id===f.id)
 const toggle=!sim&&m&&f.book==='DraftKings'&&typeof Studio!=='undefined'&&Studio.moneyline(p,f.odds,f.asof)
 return `<section class="panel hero"><div class="arena">
 <div class="wire"></div><span class="ringlights"></span><i class="cageGlow"></i>
 ${[a,b].map((z,j)=>`<button class="heroPerson ${j?'right':'left'}" onclick="profile(${z.i})" aria-label="${esc(z.name)} profile${rankAria(z,f.division)}">${photo(z,'portrait')}<div class="name"><div class="heroRank">${rankStrip(z,f.division)}</div><span>${esc(nameParts(z.name)[0])}</span><strong style="--len:${Math.max(9,last(z).length)}">${esc(last(z))}</strong><small>${esc(recordOf(z))}</small><div class="form">${form(z.bouts)}</div></div></button>`).join('')}
 <div class="fightlabel">${sim?'':idx===0?'Main event &nbsp; • &nbsp; ':''}${esc(f.division||'Division TBA')} &nbsp; • &nbsp; ${sim?'Matchup':rounds(f)+' rounds'}</div>
 <div class="vs"><svg viewBox="0 0 96 96" fill="none" stroke-width="1.3" aria-hidden="true"><path stroke="currentColor" opacity=".25" d="M30 4H66L92 30V66L66 92H30L4 66V30Z"/><path stroke="var(--g)" d="M43 9H32L9 32V48"/><path stroke="var(--p)" d="M53 87H64L87 64V48"/><path stroke="currentColor" stroke-dasharray="1 5" opacity=".5" d="M32 9H64L87 32V64L64 87H32L9 64V32Z"/></svg><span>VS</span></div></div>
 <div class="probs">${toggle||`<div class="row btw"><div class="chance green">${pct(p)}</div><div class="probLabel">${sim?"UFC baseline":"Round model"}</div><div class="chance purple">${pct(m?1-p:null)}</div></div>
 <div class="splitbar ${m?'':'empty'}"><i style="width:${m?p*100:0}%"></i></div>`}
 <div class="row btw under"><span>${icon('data',16)} ${m?`${a.s.n} vs ${b.s.n} tracked bouts ${sample<3?'· Thin sample':''}`:'Round data unavailable'}</span>
 ${sim?'':btn('Run simulation','openSim(current())','primary','sim')}</div></div></section>`
}
function form(bs){return bs.slice(-5).map(b=>`<i class="mark ${result(b.res)}" title="${esc(result(b.res)+' vs '+roster[b.opp].name+' · '+b.date)}">${result(b.res)}</i>`).join('')}
