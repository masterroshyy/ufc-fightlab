
 const propSports=['nba','nfl','mlb','nhl','wnba','cfb','cbb']
 const gameKey=g=>c.id+'/'+g.id
 const threeWay=(g,k)=>['a','b','draw'].includes(k)&&(!!g.odds?.draw||['soccer','rugby'].includes(c.kind))
 const fmtLine=x=>Number.isFinite(x)?pos(x)+x:'—'
 const ownOdds=x=>Number.isInteger(x)&&Math.abs(x)>=100&&Math.abs(x)<=100000
 const describe=x=>e(x.g.name)+' · '+e(marketLabel(x.g,x.key))+wxRank(x.g)
 const marketTitle=key=>({a:'Moneyline',b:'Moneyline',draw:'Draw',spreadA:'Spread',spreadB:'Spread',over:'Over',under:'Under'})[key]
 const marketLabel=(g,k)=>{
  const q=g.odds
  switch(k){
   case 'a':case 'b':return g[k].name
   case 'draw':return 'Draw'
   case 'over':case 'under':return marketTitle(k)+' '+q.total
   case 'spreadA':return g.a.name+' '+fmtLine(q.spread)
   case 'spreadB':return g.b.name+' '+fmtLine(-q.spread)
  }
 }
 function quote(g,key,compact=false){
  const q=g.odds
  if(!q||!ownOdds(q[key])||key.startsWith('spread')&&!Number.isFinite(q.spread)||['over','under'].includes(key)&&!Number.isFinite(q.total))return '<span class="sp-dash">—</span>'
  const selected=slip.some(x=>!x.prop&&x.event===gameKey(g)&&x.key===key&&x.label===marketLabel(g,key)&&x.odds===q[key])
  const l=key==='spreadA'?fmtLine(q.spread):key==='spreadB'?fmtLine(-q.spread):key==='over'?'O '+q.total:key==='under'?'U '+q.total:''
  return `<button class="sp-q ${selected?'on':''}" title="${e(marketLabel(g,key)+' · '+am(q[key]))}" onclick="Sports.addLine('${sid(g.id)}','${key}')">${l?`<small>${l}</small>`:''}${am(q[key])}</button>`
 }
 function quickMarkets(g){
  const q=g.odds
  if(!priced(g)||!future(g))return ''
  const showExtra=Number.isFinite(q.spread)||Number.isFinite(q.total)
  const rows=sides(g).map((x,i)=>[`<div class="sp-mini-title">${portrait(x)}${e(x.name)}</div>`,quote(g,i?'b':'a'),...(showExtra?[quote(g,i?'spreadB':'spreadA'),quote(g,i?'under':'over')]:[])])
  if(q.draw)rows.push(['Draw',quote(g,'draw'),...(showExtra?['','']:[])])
  return `<section class="sp-box sp-markets"><div class="sp-info"><h3>DraftKings</h3>${badge(currentQuote(g)?'Checked · '+when(q.asof,'time')+' ET':'Saved · '+textDate(q.asof),currentQuote(g)?'sp-lime':'')}</div>${table(['Selection','Moneyline',...showExtra?['Spread','Total']:[]],rows)}<div class="sp-info"><small>Tap a price to build a slip.</small>${action('View slip · '+slip.length,`open('${c.id}','bets')`,'text','bets')}</div></section>`
 }
 function linePanel(g){
  const q=g.odds
  const records=g.lines||[]
  const points=records.map(x=>({date:textDate(x[0]),a:x[1],b:x[2],draw:x[3],spread:x[4],total:x[5]}))
  if(q?.book==='DraftKings'){
   if(q.openA||q.openB)points.unshift({date:'Opener',a:q.openA,b:q.openB,draw:q.openDraw,spread:q.openSpread,total:q.openTotal})
   if(!records.length||q.asof!==records.at(-1)[0])points.push({...q,date:textDate(q.asof)})
  }
  if(!points.length)return empty('No DraftKings lines','There are no verified observations for this matchup.',action('Enter manual odds','manual()'))
  const rows=['a','b','draw'].filter(k=>points.some(x=>ownOdds(x[k]))).map(k=>({label:k==='draw'?'Draw':g[k].abbr||g[k].name,values:points.map(x=>ownOdds(x[k])?100/dec(x[k]):null)}))
  const plot=lineGraph(rows,points.map(p=>p.date),x=>N(x,1)+'%','Implied probability before removing the sportsbook margin. Select a point for details.')
  const all=[q?.a,q?.b,...q?.draw?[q.draw]:[]]
  const over=all.every(ownOdds)&&(!threeWay(g,'a')||q.draw)?all.reduce((s,v)=>s+1/dec(v),0):null
  return quickMarkets(g)+panel('Price movement',plot+table(['Observation',g.a.abbr||g.a.name,g.b.abbr||g.b.name,'Draw','Spread · '+(g.a.abbr||g.a.name),'Total'],[...points].reverse().map(x=>[e(x.date),am(x.a),am(x.b),am(x.draw),fmtLine(x.spread),x.total??'—']))+
   (over?kv('Book margin',pct(over-1,2))+sides(g).map((t,i)=>kv(e(t.name)+' · no-vig',pct(1/dec(all[i])/over))).join('')+(q.draw?kv('Draw · no-vig',pct(1/dec(q.draw)/over)):''):'')+
   note('The opener is the published opening line. Other observations are saved while this board is checked. Missing intervals are left unfilled.'))
 }
 let oddsQuery='',betsMode='slip',slip=get('legs',[]),journalRows=get('history',[]),budget=get('bank',100),cash=10,altPrice=0,feeRate=0
 function oddsPage(){
  return `<div class="sp-toolbar">${switcher([['lines','Game lines'],['edge','Value screen'],...(propSports.includes(c.id)?[['props','Player props']]:[]),['watch','Following']],marketMode,'setMarket')}${action('Slip · '+slip.length,`open('${c.id}','bets')`,'primary','bets')}</div>`+
   (marketMode==='props'?propPage():marketMode==='edge'?valueScreen():`<div class="sp-toolbar">${home()?datePick():''}<div class="sp-input">${icon('search')}<input type="search" placeholder="Filter lines" value="${e(oddsQuery)}" oninput="Sports.filterOdds(this.value)"></div></div><div id="sp-lines">${marketRows()}</div>`)
 }
 function filterOdds(q){oddsQuery=q;el('sp-lines').innerHTML=marketRows()}
 function setMarket(t){marketMode=t;oddsQuery='';ensureTab();renderPage()}
 function marketRows(){
  const games=state.games.filter(g=>future(g)&&(marketMode==='watch'?favoriteGame(g):true)&&norm(g.a.name+g.b.name).includes(norm(oddsQuery)))
  const offered=games.filter(priced)
  if(!offered.length)return empty('No matching DraftKings prices',marketMode==='watch'?'Follow a team on its profile to track upcoming prices.':'Available lines appear when the provider lists DraftKings for this competition. You can enter an observed price in My bets.',action('Enter a price','manual()'))
  const latest=offered.filter(currentQuote)
  const biggest=offered.filter(g=>ownOdds(g.odds.openA)&&ownOdds(g.odds.a)).map(g=>({g,change:1/dec(g.odds.a)-1/dec(g.odds.openA)})).sort((x,y)=>Math.abs(y.change)-Math.abs(x.change))[0]
  return kpi([bar('Priced matchups',offered.length+' / '+games.length),bar('Under 3 min',latest.length),bar('Largest move',biggest?pp(biggest.change):'—'),bar('First side',biggest?label(biggest.g.a):'—')])+
   offered.map(g=>`<div class="sp-line-group"><div class="sp-info"><small>${e(smalldate(g))}</small><span class="wx-links">${action(weatherSport()?'Weather':'Factors',`wxShow('${sid(g.id)}')`,'text')}${action('Movement · '+((g.lines||[]).length),`movement('${sid(g.id)}')`,'text','odds')}</span></div>${quickMarkets(g)}</div>`).join('')
 }
 function movement(id){pick(id);detail='prices';renderPage()}
 function estimate(g,key,m){
  if(!m||!ownOdds(g.odds?.[key]))return null
  const q=g.odds
  const ml=['a','b','draw'].indexOf(key)
  if(ml>=0){
   if((m.draws&&!ownOdds(q.draw))||(!m.draws&&q.draw)||!ownOdds(q.a)||!ownOdds(q.b))return null
   return {p:m.probs[ml],push:0}
  }
  if(m.single)return null
  const spread=key.startsWith('spread')
  const line=spread?q.spread:q.total
  if(!Number.isFinite(line)||!Number.isInteger(line*2))return null
  const scores=spread?m.margins:m.totals
  let wins=0,refunds=0
  for(const value of scores){
   const margin=(spread?value+line:value-line)*(['spreadB','under'].includes(key)?-1:1)
   if(margin>0)wins++;else if(margin===0)refunds++
  }
  return {p:wins/scores.length,push:refunds/scores.length}
 }
 function edges(){
  const out=[]
  for(const g of state.games.filter(currentQuote)){
   const context=WX.scored.has(c.kind)?wxContext(g,true):null
   if(context?.forecast.reason==='loading')continue
   const m=M.forecast(state.model,g,{runs:3000,factors:context?.effect})
   if(!m||Math.min(m.a.n,m.b.n)<5)continue
   const list=[]
   for(const key of ['a','b','draw','spreadA','spreadB','over','under']){
    const q=estimate(g,key,m)
    if(!q)continue
    list.push({g,key,price:g.odds[key],...q,ev:q.p*dec(g.odds[key])+q.push-1})
   }
   if(list.length)out.push(list.sort((a,b)=>b.ev-a.ev)[0])
  }
  return out.sort((a,b)=>b.ev-a.ev)
 }
 function edgeTable(rows){
  return table(['Matchup','Best estimate','DK','Win','Push','Model EV'],rows.map(x=>[action(x.g.name,`wxShow('${sid(x.g.id)}')`,'text')+wxRank(x.g),e(marketLabel(x.g,x.key)),quote(x.g,x.key),pct(x.p),pct(x.push),`<b class="${color(x.ev)}">${pct(x.ev)}</b>`]))
 }
 function valueScreen(){
  const list=edges()
  if(wxPending())return loading('game-time forecasts for current lines')
  return panel('DraftKings · ranked by estimated return',sub('Top selection per event across available markets. Only pregame observations under three minutes old with at least five results per side enter this screen. Each estimate uses 3,000 model trials and accounts for whole-line pushes. Available outdoor forecasts are included. Missing weather leaves the base estimate unchanged. Manual what-ifs are excluded. Model errors can overwhelm apparent edges.')+
   (list.length?edgeTable(list):empty('No qualifying markets','Refresh prices or check another league.',action('Refresh','refreshAll()','primary','sync'))))
 }
 async function loadProps(force=false){
  if(loadingProps||props&&!force)return
  loadingProps=true;const job=uid
  try{props=await apiGet(path('props')+(force?'?sync=1':''),job)}catch{if(job===uid)props={rows:[]}}
  if(job===uid){loadingProps=false;if(tab==='odds')renderPage()}
 }
 let propType='',propNeedle=''
 function propRows(){
  const rows=(props?.rows||[]).filter(r=>Date.parse(r.start)>Date.now()&&(!propType||r.label===propType)&&(!propNeedle||norm([r.name,r.match,r.team].join(' ')).includes(norm(propNeedle))))
  return rows.length?badge(rows.length+' player markets')+propsTable(rows):sub('No matching players or markets.')
 }
 function filterProps(q,t){
  if(q!==null)propNeedle=q
  if(t!==null)propType=t
  el('sp-props').innerHTML=propRows()
 }
 function propPage(){
  if(!props)return loading('player markets')
  const available=props.rows.filter(r=>Date.parse(r.start)>Date.now())
  return panel('DraftKings · player props',sub('Selected two-sided over/unders reported by BettingPros. The time shown is the older side’s last quoted update. Confirm the current line in DraftKings.')+
   (available.length?`<div class="sp-toolbar"><div class="sp-input">${icon('search',16)}<input type="search" id="sp-prop-find" placeholder="Search players or teams" value="${e(propNeedle)}" oninput="Sports.filterProps(this.value,null)"></div>
    <select aria-label="Prop type" onchange="Sports.filterProps(null,this.value)">${opts([['','All markets'],...new Set(available.map(x=>x.label))],propType)}</select></div>
    <div id="sp-props">${propRows()}</div>`:empty('No current player lines','Compare an athlete’s logs with a line you enter.',action('Enter prop','manual()'))))
 }
 function propsTable(rows){
  const byName=new Map(),indices=new Map(props.rows.map((x,i)=>[x,i]))
  for(const player of athletes()){
   const key=norm(player.name)
   byName.set(key,byName.has(key)?null:player)
  }
  return table(['Player','Game','Market','Line','Over','Under','Last update'],rows.filter(x=>Date.parse(x.start)>Date.now()).map(row=>{
   const who=byName.get(norm(row.name)),idx=indices.get(row)
   const q=role=>row.entries.find(x=>x.side===role)
   return [who?face(who):action(row.name,`findAthlete(${idx})`,'text'),e(row.match),link(row.source,row.label),q('over').line,...['over','under'].map(role=>action(am(q(role).price),`addProp(${idx},'${role}')`,'sp-price')),(props.origin==='saved'||row.entries.some(x=>!(priceAge(x)>=0&&priceAge(x)<3))?'Recheck · ':'')+textDate(row.entries.map(q=>q.asof).sort()[0])]
  }))
 }
 function findAthlete(i){const name=props.rows[i].name;focusTeam='';open(c.id,'players');el('sp-query').value=name;filterPlayers(name)}
 function addProp(i,k){
  const row=props?.rows[i],q=row?.entries.find(x=>x.side===k)
  if(!row||row.book!=='DraftKings'||!ownOdds(q?.price)||!Date.parse(row.start))return notify('Recheck this prop first.')
  if(Date.parse(row.start)<=Date.now())return notify('That game has started.')
  // BettingPros event IDs and ESPN game IDs are different namespaces.
  const [away,home]=row.match.split(' @ ').map(norm)
  const same=(side,key)=>key&&[side.abbr,side.name].some(name=>norm(name)===key)
  const games=(state?.games||[]).filter(g=>Math.abs(Date.parse(g.start)-Date.parse(row.start))<=60*60000&&same(g.a,home)&&same(g.b,away))
  if(games.length===1&&!future(games[0]))return notify('That game has started.')
  const event=games.length===1?gameKey(games[0]):c.id+'/prop/'+row.event
  add({league:c.id,event,propId:String(row.event),key:k,label:row.name+' · '+row.label+' '+k+' '+q.line,match:row.match,odds:q.price,asof:q.asof,start:row.start,prop:true,saved:props.origin==='saved',other:row.entries.find(x=>x.side!==k)?.price})
 }
 function addLine(id,k){
  const g=state?.games.find(g=>getId(g)===id)
  if(!g||!future(g)||!priced(g)||!ownOdds(g.odds[k]))return notify('Recheck this line first.')
  if((tab==='bets'&&betsMode==='optimizer'||tab==='odds'&&marketMode==='edge')&&!currentQuote(g))return notify('Price expired. Refresh the board first.')
  const other={a:'b',b:'a',spreadA:'spreadB',spreadB:'spreadA',over:'under',under:'over'}[k]
  add({league:c.id,event:gameKey(g),label:marketLabel(g,k),match:g.name,key:k,odds:g.odds[k],asof:g.odds.asof,start:g.start,threeWay:threeWay(g,k),saved:!currentQuote(g),other:g.odds[other]??null})
 }
 function add(x){
  const i=slip.findIndex(y=>y.event===x.event||x.propId&&x.league===y.league&&x.propId===y.propId)
  // If a prop cannot be matched across feeds, do not multiply its price with a possible same-game leg.
  if(slip.some((y,j)=>j!==i&&x.league===y.league&&!x.manual&&!y.manual&&!!x.prop!==!!y.prop&&
   (x.event.includes('/prop/')||y.event.includes('/prop/'))&&Math.abs(Date.parse(x.start)-Date.parse(y.start))<=6*3600000))
   return notify('Cannot verify these markets belong to separate games. Use separate slips.')
  if(i>=0&&(x.manual||slip[i].asof===x.asof&&!!slip[i].saved===!!x.saved)&&slip[i].key===x.key&&slip[i].label===x.label&&slip[i].odds===x.odds){slip.splice(i,1);notify('Removed from slip')}
  else{
   if(i>=0)slip[i]=x
   else if(slip.length<12)slip.push(x)
   else return notify('Slip limit reached')
   notify((i>=0?'Replaced same event · ':'Added · ')+x.label+' '+am(x.odds))
  }
  save('legs',slip);betsMode='slip';altPrice=0;renderPage()
 }
 function manual(){
  popup('Manual DraftKings price',`<form class="sp sp-controls" onsubmit="Sports.addManual(event)"><label>Match or tournament<input required name="match" maxlength="110" placeholder="Event"></label><label>Selection and market<input required name="selection" maxlength="110" placeholder="Athlete, prop, total or outright"></label><label>American odds<input type="text" inputmode="text" name="odds" placeholder="+125 or -120" required></label><button class="btn primary">Add to slip</button></form>`)
 }
 function addManual(event){
  event.preventDefault()
  const f=new FormData(event.target),match=f.get('match').trim(),odds=Number(f.get('odds')),label=f.get('selection').trim()
  if(!ownOdds(odds)||!match||!label)return notify('Use a selection and American odds of +100 or higher, or −100 or lower.')
  modal.close()
  add({league:c.id,event:c.id+'/manual/'+norm(match),key:'manual',match,label,odds,manual:true,asof:new Date().toISOString()})
  open(c.id,'bets')
 }
 function dropLine(i){slip.splice(i,1);save('legs',slip);altPrice=0;renderPage()}
 function setBets(v){betsMode=v;renderPage()}
 function betsPage(){
  const head=`<div class="sp-toolbar">${switcher([['slip','Slip · '+slip.length],['optimizer','Optimizer'],['hedge','Hedge'],['log','Journal']],betsMode,'setBets')}${action('Add price','manual()','subtle','plus')}</div>`
  if(betsMode==='log')return head+ledger()
  if(betsMode==='optimizer')return head+optimizer()
  const rows=slip.map((x,i)=>`<div class="sp-leg"><div>${badge(leagues.get(x.league)?.label||x.league)} <small>${e(x.match)}</small><h3>${e(x.label)}</h3><small>${x.manual?'Manual':(Date.parse(x.start)<=Date.now()?'Start passed · ':x.saved||!(priceAge(x)>=0&&priceAge(x)<3)?'Recheck price · ':'')+textDate(x.asof)}</small></div><strong>${am(x.odds)}</strong><button class="sbtn" aria-label="Remove selection" onclick="Sports.dropLine(${i})">${icon('x')}</button></div>`).join('')
  const hedge=betsMode==='hedge'
  const inputs=`<div class="sp-controls"><label>${hedge?'First ticket stake':'Cash stake'} ($)<input aria-label="Cash stake" type="number" min=".01" step=".01" value="${cash}" oninput="Sports.inputCash(this.value)"></label>
   ${hedge?`<label>Other side · American odds<input id="sp-other" type="text" value="${altPrice||slip[0]?.other||''}" oninput="Sports.otherPrice(this.value)"></label>`:''}<div id="sp-payout">${payoff()}</div></div>`
  return head+`<div class="sp-two">${panel(hedge?'Original ticket':'DraftKings · sports slip',rows||empty('Build your slip','Select a line or add your own price.',action('Browse lines',`open('${c.id}','odds')`,'primary')))}
  ${panel(hedge?'Two-outcome hedge':'Payout calculator',inputs)}</div>`+
   note(hedge?'Use only for mutually exclusive outcomes under identical rules. A void, rejection or price change alters the result.':'One selection per event. Verify each manual entry is for a different event. The parlay price assumes independent legs at multiplied decimal odds. Check acceptance and the actual combined quote. The journal is saved on this device.')
 }
 function inputCash(value){cash=Number(value);el('sp-payout').innerHTML=payoff()}
 function otherPrice(v){altPrice=v?Number(v):NaN;el('sp-payout').innerHTML=payoff()}
 const stakeCents=v=>Number.isFinite(+v)&&+v>0&&+v<=1e6?Math.round(+v*100):0
 function returnCents(stake,odds){
  let a=BigInt(stake),b=1n
  for(const o of odds){
   if(!ownOdds(o))return null
   a*=BigInt(100+Math.abs(o));b*=BigInt(o>0?100:-o)
  }
  return a/b>BigInt(Number.MAX_SAFE_INTEGER)?null:Number(a/b)
 }
 function payoff(){
  if(!slip.length)return sub('Add a selection to calculate the return.')
  const stake=stakeCents(cash)
  if(!stake)return sub('Enter a positive stake.')
  const gross=returnCents(stake,slip.map(x=>x.odds))
  if(gross===null)return sub('Reduce the number of selections or the stake.')
  if(betsMode==='hedge'){
   if(slip.length!==1||slip[0].threeWay)return sub('Use a single two-outcome selection. Three-way markets need separate draw coverage.')
   const opposite=altPrice===0?slip[0].other:altPrice
   if(!ownOdds(opposite))return sub('Enter valid odds for the opposite outcome.')
   const hedge=Math.floor(gross/dec(opposite))
   const rows=[hedge,hedge+1].filter(h=>h>0).map(h=>({h,a:gross-stake-h,b:returnCents(h,[opposite])-stake-h})).sort((x,y)=>Math.min(y.a,y.b)-Math.min(x.a,x.b))
   const r=rows[0]
   return kv('Other-side stake',dollars(r.h/100))+kv('Combined risk',dollars((stake+r.h)/100))+kv('First side wins',dollars(r.a/100))+kv('Other side wins',dollars(r.b/100))+kv('Both refunded','$0.00')+kv('Worst single rejection',dollars(-Math.max(r.h,stake)/100))
  }
  const product=slip.reduce((v,x)=>v*dec(x.odds),1)
  return kv('Combined decimal',N(product,3))+kv('Break-even probability',pct(1/product))+kv('Total return',dollars(gross/100))+kv('Net if won',dollars((gross-stake)/100))+kv('Net if lost',dollars(-stake/100))+action('Save to journal','saveSlip()','primary','save')
 }
 function saveSlip(){
  const stake=stakeCents(cash),gross=returnCents(stake,slip.map(x=>x.odds))
  if(!stake||gross===null||!slip.length)return
  const t={date:new Date().toISOString(),legs:[...slip],stake,gross,status:'Open'}
  if(!save('history',[t,...journalRows]))return notify('Device storage unavailable')
  journalRows.unshift(t);slip=[];save('legs',[]);setBets('log')
 }
 function settle(i,status){journalRows[i].status=status;save('history',journalRows);renderPage()}
 function ledger(){
  const net=x=>x.status==='Won'?x.gross-x.stake:x.status==='Lost'?-x.stake:0
  const settled=journalRows.filter(x=>['Won','Lost'].includes(x.status))
  const risk=settled.reduce((v,x)=>v+x.stake,0),profit=settled.reduce((v,x)=>v+net(x),0)
  return kpi([bar('Tickets',journalRows.length),bar('Open risk',dollars(journalRows.filter(x=>x.status==='Open').reduce((v,x)=>v+x.stake,0)/100)),bar('Realized net',dollars(profit/100)),bar('ROI',risk?pct(profit/risk):'—')])+
   panel('Sports journal · this device',journalRows.length?journalRows.map((t,i)=>`<div class="sp-leg"><div><small>${textDate(t.date)} · ${dollars(t.stake/100)} staked</small>${t.legs.map(l=>`<p>${e(l.match)} · ${e(l.label)} ${am(l.odds)}</p>`).join('')}</div><b>${dollars(net(t)/100)}</b><select aria-label="Settle ticket" onchange="Sports.settle(${i},this.value)">${opts(['Open','Won','Lost','Void'],t.status)}</select></div>`).join(''):sub('Your saved sports slips will appear here. Set each result after settlement.'))
 }
 function changeBank(v){if(stakeCents(v)){budget=+v;save('bank',budget);renderPage()}}
 function optimizer(){
  const cap=Math.floor(stakeCents(budget)/10)
  const list=state?edges().filter(x=>x.ev>0&&x.p>.12).slice(0,5):[]
  if(wxPending())return loading('game-time forecasts for current lines')
  let left=cap
  const plan=[]
  for(const x of list){
   const kelly=x.ev/((dec(x.price)-1)*(1-x.push))
   const n=Math.min(left,Math.floor(stakeCents(budget)*Math.min(.025,.25*kelly)))
   if(n<1)continue
   plan.push({...x,stake:n});left-=n
  }
  const pairs=[]
  for(const a of list)for(const b of list){
   if(a===b||a.g.id>=b.g.id||a.push||b.push)continue
   const gross=dec(a.price)*dec(b.price),prob=a.p*b.p
   pairs.push([a,b,gross,prob])
  }
  return panel('DraftKings · single bets',`<div class="sp-toolbar">${action('$100','changeBank(100)',budget===100?'primary':'')}${action('$250','changeBank(250)',budget===250?'primary':'')}<label>Bankroll $ <input type="number" step=".01" min="1" value="${budget}" onchange="Sports.changeBank(this.value)"></label></div>`+
   kpi([bar('Budget cap',dollars(cap/100)),bar('Proposed risk',dollars((cap-left)/100)),bar('Uncommitted',dollars(budget-(cap-left)/100))])+
   (plan.length?table(['Selection','Odds','Estimated EV','Stake','Net if won'],plan.map(x=>[describe(x),quote(x.g,x.key),pct(x.ev),dollars(x.stake/100),dollars((returnCents(x.stake,[x.price])-x.stake)/100)])):sub('No positive estimates with sufficient recent data and fresh lines.'))+
   note('Uses quarter Kelly from simulated outcomes, subject to a 2.5% limit per event and 10% combined. These model-based stakes can all lose. Refresh before use.'))+
   (pairs.length?panel('Two-leg alternatives',sub('Separate scenarios for different games. Assumes independence and unadjusted prices.')+table(['Pair','Win estimate','Decimal price','Break-even'],pairs.sort((x,y)=>y[3]-x[3]).slice(0,5).map(([a,b,d,p])=>[describe(a)+' + '+describe(b),pct(p),N(d),pct(1/d)]))):'')
 }
 const wagerActions={setMarket,filterProps,filterOdds,movement,addLine,addProp,manual,addManual,findAthlete,dropLine,setBets,inputCash,otherPrice,saveSlip,settle,changeBank}

