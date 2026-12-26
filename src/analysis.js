
function overview(f){
 const [a,b]=sides(f),m=forecast(f)
 return `${typeof Octagon!=='undefined'?Octagon.movement(f):''}<div class="ds-topline">${panel('Paths to victory',typeof Studio!=='undefined'?Studio.methodsDisplay(f,m):methods(f,m),icon('oct',19),'ds-method') }${marketCard(f)}</div>${typeof Octagon!=='undefined'?Octagon.prices(f,m)+Octagon.humanCard(f,m):''}<div class="ds-basics">${panel('Tale of the tape',tape(a,b,f)+statsCompare(a.s,b.s,0,5),btn('All stats',"switchView('Fight stats')",'text'))}${StyleMap.view(f)}</div>${typeof Intelligence!=='undefined'?Intelligence.card(f):''}${m?weightPanel(f,[{m}]):''}${extraContext(f)}${interpret(f)}${propTable(f)}`
}
function tape(a,b,f){
 const val=z=>[rankName(z,f.division),z.s.n?rec(z.s):'—',N(Math.floor(Model.age(z,f.date)??z.stats?.age??NaN),0),z.ht?Math.floor(z.ht/12)+'′ '+z.ht%12+'″':esc(z.stats?.ht||'—'),z.reach?z.reach+'″':esc(z.stats?.rch||'—'),esc(z.stance||z.stats?.stnce||'—'),z.fm?.rank?'#'+z.fm.rank:'—']
 const x=val(a),y=val(b)
 return compareHead(a,b)+['UFC rank','UFC record','Age on fight day','Height','Reach','Stance','FightMatrix rank'].map((l,i)=>`<div class="tape"><b>${x[i]}</b><span>${l}</span><b>${y[i]}</b></div>`).join('')
}
function compareHead(a,b){return `<div class="legend"><button onclick="profile(${a.i})">${esc(last(a))}</button><button onclick="profile(${b.i})">${esc(last(b))}</button></div>`}
function duel(x,y,l,fmt=N){
 const X=Number(x)||0,Y=Number(y)||0,m=Math.max(X,Y)||1
 return `<div class="duel"><div><b>${fmt(x)}</b><span>${l}</span><b>${fmt(y)}</b></div><div class="bars"><i><em style="width:${X/m*100}%"></em></i><i><em style="width:${Y/m*100}%"></em></i></div></div>`
}
const metricDefs=[['sl','Sig. landed / min'],['sa','Sig. absorbed / min'],['acc','Striking accuracy',pct],['def','Striking defense',pct],['kd','Knockdowns / 15 min'],['td','Takedowns / 15 min'],['ta','TD attempts / 15 min'],['tda','Takedown accuracy',pct],['tdd','Takedown defense',pct],['ctrl','Control share',pct],['oppctrl','Time controlled',pct],['sub','Sub attempts / 15 min']]
function statsCompare(s,t,start=0,end=12){return metricDefs.slice(start,end).map(([k,l,fmt])=>duel(s[k],t[k],l,fmt)).join('')}
function sampleWarning(a,b){return Math.min(a.s.n,b.s.n)<3?note('Limited evidence. At least one fighter has fewer than three UFC bouts with tracked stats. Small samples can exaggerate an advantage.') :''}
function marketCard(f){
 const m=priceForecast(f),o=f.odds,z=sides(f)
 return panel(`<span class="row">${icon('crown',20)} DraftKings</span>`,o?
 `<div class="mlgrid">${z.map((t,j)=>{
  const p=m?j?1-m.p:m.p:null,edge=p==null?null:p-1/dec(o[j])
  return `<button class="pick" onclick="addLeg('${f.id}',${j})"><span>${esc(last(t))}</span><strong>${am(o[j])}</strong>${icon('plus',17)}</button>`
 }).join('')}</div>`+
 [['Break-even',j=>pct(1/dec(o[j]))],['Market, no vig',j=>pct(noVig(o,j))],['Baseline edge',j=>{const e=m?(j?1-m.p:m.p)-1/dec(o[j]):null;return `<span class="${color(e)}">${pp(e)}</span>`}]].map(([l,fn])=>`<div class="tape"><b>${fn(0)}</b><span>${l}</span><b>${fn(1)}</b></div>`).join('')+
 `<div class="footrow"><span>${when(f.asof,'stamp')} ET</span>${btn('Line history',`lineInfo('${f.id}')`,'text')}</div>`:
 sub('No verified two-sided DraftKings price for this matchup.')+btn('Enter your own line',`addLeg('${f.id}',0)`,'subtle','plus'),'<span class="mini">Moneyline</span>')
}
function propTable(f){
 const m=priceForecast(f)
 return panel('Method markets',grid(['Selection','DraftKings','Baseline','Fair line','Edge','Slip'],sides(f).flatMap((z,j)=>propNames.map((label,i)=>{
  const p=m?m.m[j][i]*(j?1-m.p:m.p):null,price=f.props?.[i]?.[j],e=p!=null&&price?p-1/dec(price):null
  return [esc(last(z))+' · '+label,am(price),pct(p),p?am(american(1/p)):'—',pp(e),btn(price?'Add':'Enter',`addLeg('${f.id}',${j},${i})`,'tiny','plus')]
 })))+note('Market comparisons retain the UFC-only baseline used in the historical price test. Fight predictions above use the round model. DQ is not modeled, so the KO/TKO probability only approximates that market. Fair lines assume zero book margin. Enter a missing price to test it privately.'))
}
function methods(f,m){
 if(!m)return sub('Round data unavailable.')
 return compareHead(...sides(f))+['KO / TKO','Submission','Decision'].map((l,i)=>duel(m.m[0][i]*m.p,m.m[1][i]*(1-m.p),l,pct)).join('')+note('Each cell shows the chance of that fighter winning by that method. The six outcomes sum to 100% before rounding.')
}
function comparisons(f){
 let [a,b]=sides(f),s=period?a.recent:a.s,t=period?b.recent:b.s
 const winType=(v,i)=>v.w?v.win[i]/v.w:null
 return `<div class="row btw filterrow"><div>${s.n} vs ${t.n} measured bouts</div><select aria-label="Stat window" onchange="period=+this.value;switchView(view)">${opts([[0,'UFC career'],[5,'Last 5 UFC fights']],period)}</select></div>`+sampleWarning(a,b)+
 `<div class="cols">${panel('Striking',compareHead(a,b)+statsCompare(s,t,0,5)+duel(s.min?s.x[2]/s.min:null,t.min?t.x[2]/t.min:null,'Attempts / min'))}
 ${panel('Grappling',compareHead(a,b)+statsCompare(s,t,5))}
 ${panel('Significant strikes',compareHead(a,b)+['Head','Body','Leg','Distance','Clinch','Ground'].map((l,i)=>duel(s.x[1]?s.x[10+2*i]/s.x[1]:null,t.x[1]?t.x[10+2*i]/t.x[1]:null,l,pct)).join('')+note('Shares of significant strikes landed. Targets and positions each sum to 100%.'))}
 ${panel('Win methods',compareHead(a,b)+['KO / TKO','Submission','Decision'].map((l,i)=>duel(winType(s,i),winType(t,i),l,pct)).join('')+kv('Significant strikes landed',s.x[1]+' / '+t.x[1])+kv('Takedowns landed',s.x[5]+' / '+t.x[5])+kv('Minutes measured',N(s.min,1)+' / '+N(t.min,1)))}</div>`
}
const styles=['Striker','Grappler','Balanced','Unclassified']
function styleTable(z,q){
 let vs=z.bouts.filter(r=>r.style===q?.style)
 return panel(esc(z.name),`<div class="row btw"><span>Observed style</span><span class="tag">${z.style}</span></div>`+
 grid(['Against','W–L–D','Strike ±/m','TD def.'],styles.map(label=>{const set=z.bouts.filter(r=>r.style===label),s=Model.stats(set);return [`<span class="${q?.style===label?'green':''}">${label}</span>`,set.length?rec(s):'—',s.n?N(s.sl-s.sa):'—',pct(s.tdd,0)]}))+
 (q?note(q.style==='Unclassified'?'No stable style label for this opponent.':`${vs.length} prior bouts against ${q.style.toLowerCase()} opponents. ${vs.length<5?'Treat this split cautiously.':''}`):''))
}
function styleMatch(f){
 let [a,b]=sides(f),aOpp=new Map(a.bouts.map(t=>[t.opp,t])),common=b.bouts.filter(t=>aOpp.has(t.opp))
 return StyleMap.view(f)+`<div class="cols">${styleTable(a,b)}${styleTable(b,a)}</div>`+panel('Common opponents',common.length?grid(['Opponent',esc(last(a)),esc(last(b))],common.map(t=>[person(roster[t.opp]),...[aOpp.get(t.opp),t].map(r=>result(r.res)+' · '+esc(r.f.method)+' · '+r.date.slice(0,4))])):sub('No shared UFC opponents found.'))+styleKey()
}
function styleKey(){return note('Style is classified from UFC data available before each bout. At least two measured bouts and five minutes are required. Grapplers attempt ≥5 takedowns per 15 minutes, attempt ≥2 submissions per 15, or hold ≥32% control with ≥2 takedown attempts per 15. Strikers attempt ≤2 takedowns and <1.2 submissions per 15 with <20% control. Other measured fighters are balanced. Missing control counts as zero for this label only. Styles are estimates.')}
function interpret(f){
 let [a,b]=sides(f),m=forecast(f)
 if(!m)return note('Round data unavailable.')
 if(Math.min(a.s.n,b.s.n)<3)return panel('Limited UFC history',sampleWarning(a,b)+sub('This scenario includes professional results and is outside the backtest. Use the simulator to inspect the evidence.'))
 const [x,y]=m.p>=.5?[a,b]:[b,a],p=Math.max(m.p,1-m.p),j=m.p>=.5?0:1,vals=m.m[j],k=vals.indexOf(Math.max(...vals))
 const better=(fn)=>fn(a)>=fn(b)?[a,b]:[b,a],diff=z=>z.s.sl-z.s.sa,[u,v]=better(diff),[g,h]=better(z=>z.s.ta)
 const ktext=['a knockout or TKO','a submission','a decision'][k]

 const alt=m.m[1-j],altK=alt.indexOf(Math.max(...alt))
 let lines=[['Most likely winner',`${esc(x.name)} has an estimated ${pct(p)} chance to win. The most likely route for ${esc(last(x))} is ${ktext} (${pct(p*vals[k])} overall). ${esc(last(y))}’s clearest route is ${['a KO/TKO','a submission','a decision'][altK]} (${pct((1-p)*alt[altK])}).`],
 ['Striking exchanges',`${esc(last(u))} has the better significant strike margin (${pos(diff(u))}${N(diff(u))} vs ${pos(diff(v))}${N(diff(v))} per minute). ${esc(last(v))} absorbs ${N(v.s.sa)} per minute across ${v.s.n} measured bouts.`],
 ['Grappling pressure',`${esc(last(g))} attempts ${N(g.s.ta)} takedowns per 15 minutes against ${N(h.s.ta)} for ${esc(last(h))}. ${esc(last(h))} ${h.s.y[6]?'has defended '+pct(h.s.tdd)+' of '+h.s.y[6]+' attempts faced.':'has faced no recorded attempts.'} Active attempts do not guarantee top control.`]]
 return panel(active==='sim'?'Baseline matchup analysis':'How this fight could play out',sampleWarning(a,b)+`<div class="readgrid">${lines.map(([k,t])=>`<div><h4>${k}</h4><p>${t}</p></div>`).join('')}</div>`)
}
function baselineGroups(parts){
 const groups=[[0,1,2,3,18],[4,5,6,7,19,21],[8,9,10,11,23],[12,22],[13,14],[15,16,17],[20]]
 const names=['Record & opposition','Striking','Grappling','Finishing & durability','Size & reach','Age & inactivity','Style experience']
 return groups.map((ids,i)=>({name:names[i],score:Model.sum(ids.map(k=>parts[k]))}))
}
function factors(f){
 const [a,b]=sides(f),m=priceForecast(f)
 if(!m)return sampleWarning(a,b)+sub('No forecast. View the available records under History.')
 let base=Model.sum(m.parts),effects=baselineGroups(m.parts).map(z=>({name:z.name,q:m.p-Model.sig(base-z.score)})).sort((x,y)=>Math.abs(y.q)-Math.abs(x.q))
 return (roundDB?effectPanel(f,[{len:rounds(f),m:theoretical(f,rounds(f),{effects:true})}]):'')+panel('Underlying UFC baseline',sub('Each row sets one group of model inputs to neutral and measures how much the original prediction favored that fighter. Effects overlap and do not add up.')+grid(['Factor','Favors','Change'],effects.map(z=>[z.name,`<span class="${z.q>=0?'green':'purple'}">${Math.abs(z.q)<.0005?'Even':esc(last(z.q>=0?a:b))}</span>`,N(Math.abs(z.q)*100,1)+' pp']))+kv('Elo entering the matchup',Math.round(a.elo)+' vs '+Math.round(b.elo))+kv('Days since last UFC fight',[a,b].map(z=>Math.round((new Date(f.date)-new Date(z.last))/864e5)).join(' vs '))+note('Historical UFC performance is measured before the prediction date. Injuries, camp changes, short notice, weight cuts and future judging are outside the model.'),btn('Model report',"go('audit')",'text'))+interpret(f)
}
function openSim(f){simPair=sides(f).map(z=>z.i);simRounds=rounds(f);simF=f;go('sim')}
function simulated(){
 // A roster pair, a pinned pair and the card button all honor the same booking.
 const match=all().find(f=>sides(f).every(z=>z&&simPair.includes(z.i)))
 const booking=match||simF
 return {...(booking||{}),pair:simPair,division:booking?.division||null,rounds:booking?rounds(booking):simRounds,date:booking?.date||new Date().toISOString()}
}
