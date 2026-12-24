
let slip=[],stake=0,quoted='',budgetDraft=null

// Keep earlier journal entries exactly as recorded. An unlabelled legacy entry
// needs a session confirmation before its odds can enter a new projection.
const DKProjection=(()=>{
 const confirmed=new Set()
 const blank=v=>[null,undefined,'','No quote','Book not recorded','Entered here','Manual'].includes(v)
 const isDK=v=>v==='DraftKings'
 const fields=l=>[l.book,l.src,l.quote?.book]
 const foreign=l=>fields(l).some(v=>!blank(v)&&!isDK(v))
 const compatible=legs=>Array.isArray(legs)&&legs.length>0&&legs.every(l=>!foreign(l))
 const eligible=t=>!!t&&compatible(t.legs)&&!foreign(t)
 const allowed=t=>eligible(t)&&(fields(t).some(isDK)||t.legs.every(l=>fields(l).some(isDK))||confirmed.has(t.id))
 function confirm(id){
  const t=journal.tickets.find(t=>t.id===id)
  if(!eligible(t))return
  confirmed.add(id)
  render()
 }
 function actions(t){
  if(!['Open','Draft'].includes(t.status))return '—'
  if(!eligible(t))return '<small>Journal only</small>'
  if(!allowed(t))return btn('Confirm DraftKings','DKProjection.confirm('+t.id+')','text')
  return btn('Outcomes','ProfitDesk.openTicket('+t.id+')','text')+' '+btn('Test','testHedge('+t.id+')','text')
 }
 return {allowed,compatible,actions,confirm}
})()

function marketsView(){
 const top='<div class="trade-head">'+pageTitle('Odds tracker',`DraftKings · ESPN <span class="trade-date">· ${Date.now()-Date.parse(board.updated)>6*36e5?'Saved ':''}${when(board.updated,'stamp')} ET</span>`,syncBox())+
  '<div class="tabs betNav">'+['Prices','Line movement'].map(k=>`<button class="${marketPage===k?'active':''}" onclick="marketPage='${k}';subLocation(marketPage==='Prices'?'markets':'movement');render()">${k}</button>`).join('')+'<button onclick="ProfitDesk.watch()">All books</button></div></div>'
 if(marketPage==='Line movement')return top+movementView()
 const rows=[]
 for(const c of board.cards)for(const f of c.fights){
  if(marketFilter==='priced'&&(!f.odds||f.book!=='DraftKings')||!['priced','all'].includes(marketFilter)&&marketFilter!==c.id)continue
  const m=priceForecast(f),o=f.book==='DraftKings'?f.odds:null,faces=sides(f),key=f.id+'-'+f.aid+'-'+f.bid
  const {days}=DailyLine.load(f,key)
  const cols=[0,1].map(j=>{
   const p=m?(j?1-m.p:m.p):null,price=o?1/dec(o[j]):null,edge=price&&m?p-price:null
   const name=esc(j?f.b:f.a),spark=days.length>1?DailyLine.spark({days,upcoming:true},j):''
   const opacity=edge==null?0:Math.min(.21,Math.abs(edge)*1.8)
   const edgeLabel=`<b class="${color(edge)}" style="--wash:rgba(${edge>0?'186,249,81':'250,133,137'},${opacity})">${pp(edge)}</b>`
   const stat=(label,value,cl='')=>`<td class="${cl}"><small>${label}</small>${value}</td>`
   return `<tr><td class="om-date">${!j?when(c.date)+'<small>'+esc(f.division||'UFC')+' · '+rounds(f)+' RD</small>':''}</td>
    <td class="om-name"><button class="person" onclick="pickCard('${c.id}','${f.id}')">${photo(faces[j])}<span>${name} ${rankChip(faces[j],f.division)}</span></button></td>
    ${stat('Open',am(f.book==='DraftKings'?f.open?.[j]:null),'om-open')}
    <td class="om-latest"><button onclick="lineInfo('${f.id}')" aria-label="${name} price history ${am(o?.[j])}">${spark||icon('odds',16)}<strong>${am(o?.[j])}</strong></button></td>
    ${stat('Break-even',pct(price))}${stat('No vig',pct(noVig(o,j)))}${stat('Baseline',pct(p))}
    ${stat('Edge',edgeLabel,'om-edge')}${stat('Est. ROI',edge==null?'—':pct(p*dec(o[j])-1))}
    <td class="om-add"><button class="btn tiny" aria-label="Add ${name} to slip" onclick="addLeg('${f.id}',${j})">${icon('plus',16)}<span>Add</span></button></td></tr>`
  }).join('')
  rows.push('<tbody>'+cols+'</tbody>')
 }
 const table=rows.length?`<table class="om-money"><thead><tr>${['Event','Fighter','Open','Latest','Break-even','No vig','Baseline','Edge','Est. ROI','Slip'].map(name=>'<th>'+name+'</th>').join('')}</tr></thead>${rows.join('')}</table>`:note('No moneylines match this filter. Select All fights to see the schedule.')
 const controls=`<select aria-label="Event filter" onchange="marketFilter=this.value;render()">${opts([['priced','With prices'],['all','All fights'],...board.cards.map(c=>[c.id,c.name])],marketFilter)}</select>`
 const help=`<p class="om-guide">Select a price for its history. Edge compares the baseline win chance with the break-even point. A positive estimate can still lose.</p>`
 return top+panel('Moneylines',help+table+
  '<details class="om-info"><summary>Reading prices and trends</summary>'+note('B/E means break-even. Sparklines show no-vig probabilities by day. Dashes bridge missing snapshots. The historical price test uses the original UFC-only baseline, separate from the round simulations and personal adjustments. Edge = baseline probability minus raw break-even probability. No vig normalizes both sides to a total of 100%. Estimated ROI = model probability × decimal price − 1. Missing pairs stay blank. Confirm prices with DraftKings.')+'</details>',controls,'om-board')+
 (slip.length?btn('View slip ('+slip.length+')',"go('journal')",'primary','bets'):'')
}
function lineInfo(id){
 const f=all().find(x=>x.id===id)
 if(!f||f.book&&f.book!=='DraftKings')return notify('Only DraftKings prices are supported.')
 const h=board.history[id+'-'+f.aid+'-'+f.bid]||[],o=f.book==='DraftKings'?f.odds:null,op=f.book==='DraftKings'?f.open:null
 const rows=[...(op?[['Opening',...op]]:[]),...h.map(([t,...prices])=>[when(t,'stamp')+' ET',...prices])]
 const m=priceForecast(f)
 const title=sides(f).map((z,j)=>esc(j?f.b:f.a)+' '+rankChip(z,f.division)).join(' vs ')
 popup('Line history',`<h3>${title}</h3>${sub('DraftKings via ESPN · '+(f.asof?when(f.asof,'stamp')+' ET':'No current quote'))}
 ${FightLines.forPrice(f)}
 ${rows.length?grid(['Observed',esc(last(sides(f)[0])),esc(last(sides(f)[1])),'Hold'],rows.map(([d,x,y])=>[d,am(x),am(y),pct(1/dec(x)+1/dec(y)-1)])):note('No prices recorded yet.')}
 ${op&&o?kv(esc(last(sides(f)[0]))+' no-vig change',pp(noVig(o,0)-noVig(op,0))):''}
 ${note('The table shows up to 300 price changes recorded by FightLab. The chart also includes days when prices held steady. Opening prices come from ESPN. Retrieval times are not quote times. Gaps between snapshots are unknown.')}
 ${m&&o?grid(['Net per $100','Model −5 pp','Baseline','Model +5 pp'],sides(f).map((z,j)=>[esc(z.name),...[-.05,0,.05].map(d=>dollars(100*(Math.max(0,Math.min(1,(j?1-m.p:m.p)+d))*dec(o[j])-1)))])):''}
 <div class="actions">${sides(f).map((z,j)=>btn('Add '+last(z),`addLeg('${f.id}',${j})`,'subtle','plus')).join('')}</div>${link(f.source,'ESPN line record')}`,true)
}
function addLeg(id,j,method=-1){
 const f=all().find(z=>z.id===id)
 if(!f||f.book&&f.book!=='DraftKings')return notify('Only DraftKings prices are supported.')
 const m=priceForecast(f)
 const index=slip.findIndex(x=>x.id===id)
 const leg={id,j,method,book:'DraftKings',src:'DraftKings',name:(j?f.b:f.a)+(method<0?'':' · '+propNames[method]),other:j?f.a:f.b,odds:f.book==='DraftKings'?(method<0?f.odds?.[j]:f.props?.[method]?.[j])??'':'',p:m?(j?1-m.p:m.p)*(method<0?1:m.m[j][method]):null,at:f.asof}
 if(index>=0)slip[index]=leg;else slip.push(leg)
 quoted='';modal.close()
 betPage='Slip';if(active==='journal')render()
 else showSlip()
}
function showSlip(){popup('DraftKings slip · '+slip.length,editor()+btn('Continue browsing','modal.close()','text full'));reprice()}
function removeLeg(i){slip.splice(i,1);quoted='';if(active==='journal'){betPage='Slip';render()}else if(slip.length)showSlip();else modal.close()}
// A scheduled opponent can change while a slip is still open.
function legTitle(l,f=all().find(x=>x.id===l.id)){
 if(!f||(l.j!==0&&l.j!==1))return esc(l.name)
 const name=l.j?f.b:f.a
 if(l.name!==name&&!l.name?.startsWith(name+' · '))return esc(l.name)
 const chip=rankChip(sides(f)[l.j],f.division)
 return esc(name)+(chip?' '+chip:'')+esc(l.name.slice(name.length))
}
function editor(){
 return `<div class="leglist">${slip.map((l,i)=>`<div class="leg"><div><b>${legTitle(l)}</b><small>${l.j===2?'':'vs '}${esc(l.other)}${l.method>=0?'':' · ML'} · ${esc(l.model||'UFC baseline')}</small></div><input type="text" inputmode="text" aria-label="DraftKings American odds ${esc(l.name)}" placeholder="+100" value="${esc(l.odds)}" oninput="slip[${i}].odds=this.value.replace(/−/g,'-').trim();reprice()"><button aria-label="Remove selection" class="sbtn" onclick="removeLeg(${i})">${icon('x',17)}</button></div>`).join('')||note('Choose a fighter below or select a price on any fight card. Add selections from different fights to build a parlay.')}</div>
 <select class="full" aria-label="Add a selection" onchange="if(this.value){let [id,j]=this.value.split('-');addLeg(id,+j)}">${opts([['','Add a DraftKings selection…'],...all().flatMap(f=>[0,1].map(j=>[f.id+'-'+j,(j?f.b:f.a)+'  '+am(f.book==='DraftKings'?f.odds?.[j]:null)+' vs '+(j?f.a:f.b)]))],'')}</select>
 <div class="cols"><label>Stake ($)<input type="number" value="${stake||''}" placeholder="0.00" step="0.01" min="0" oninput="stake=+this.value;reprice()"></label>
 <label>DraftKings ticket odds override<input type="text" placeholder="Optional" value="${esc(quoted)}" oninput="quoted=this.value.replace(/−/g,'-').trim();reprice()"></label></div>
 <div id="pricing" aria-live="polite"></div><div class="actions">${btn('Save draft',"saveTicket('Draft')",'subtle')+btn('Log open bet',"saveTicket('Open')",'primary')}</div>
 ${note('Use only DraftKings cash prices, including edits. Confirm the final ticket odds at DraftKings. One selection per fight. Adding its opponent replaces the existing leg. No bets are submitted.')}`
}
function calc(){
 if(!DKProjection.compatible(slip))return {d:null,p:null}
 const valid=slip.length&&slip.every(l=>Math.abs(+l.odds)>=100&&Number.isInteger(+l.odds))
 let d=quoted?dec(+quoted):valid?slip.reduce((x,l)=>x*dec(+l.odds),1):null
 if(!slip.length||(quoted&&!Number.isInteger(+quoted))||!Number.isFinite(d)||d>1e9)d=null
 let p=slip.length&&slip.every(l=>l.p!=null)?slip.reduce((x,l)=>x*l.p,1):null
 return {d,p}
}
function reprice(){
 if(!el('pricing'))return
 let {d,p}=calc()
 const compare=el('returnScale')
 if(compare)compare.innerHTML=d?grid(['Stake','Gross payout','Net on win','Loss'],[...new Set([5,10,25,50,100,stake].filter(x=>x>0))].sort((a,b)=>a-b).map(x=>[dollars(x),dollars(x*d),dollars(x*(d-1)),dollars(-x)])):note('Choose a priced selection or enter a price to calculate payouts.')
 el('pricing').innerHTML=kv(slip.length>1?slip.length+'-leg parlay':'Single',d?am(american(d))+' · '+N(d,3)+'×':'—')+kv('Break-even',d?pct(1/d):'—')+kv('Model chance',pct(p))+kv('Return incl. stake',d&&stake>0?dollars(stake*d):'—')+(d&&stake>0?tradeOutcomes('Net by outcome','Profit if won','Loss on miss',stake*(d-1),-stake):kv('Profit if won','—')+kv('Loss on miss',stake>0?dollars(-stake):'—'))+kv('Expected net',d&&stake>0&&p!=null?dollars(stake*(p*d-1)):'—')+(slip.length>1?note('Parlay prices and model chances assume independent legs. Override the odds if your ticket differs.'):'')
}
const net=t=>t.status==='Won'?Math.round(t.stake*t.d*100)/100-t.stake:t.status==='Lost'?-t.stake:0

// Both outcomes share the same dollar scale, with a common zero line.
function tradeOutcomes(label,a,b,x,y){
 const max=Math.max(0,x,y),min=Math.min(0,x,y),span=max-min||1
 const zero=-min/span*100
 const line=(name,value)=>`<div class="tb-line"><span>${name}</span><b class="${color(value)}">${dollars(value)}</b>
  <div class="tb-track" aria-hidden="true"><i style="left:${zero}%"></i>
   <em class="${color(value)}" style="left:${Math.min(zero,(value-min)/span*100)}%;width:${Math.abs(value)/span*100}%"></em>
  </div></div>`
 return `<div class="tb-outcomes"><span class="eyebrow">${label}</span>${line(a,x)+line(b,y)}</div>`
}
// The journal records the time a ticket was logged. Settlement dates are unavailable.
const BankrollView=(()=>{
 let points=[]
 function build(settled,budget){
  const sorted=settled.slice().sort((a,b)=>a.id-b.id)
  let total=budget
  return [{value:total},...sorted.map(ticket=>({ticket,value:total+=net(ticket)}))]
 }
 function readout(point){
  const t=point.ticket
  return `<strong>${dollars(point.value)}</strong>
   ${t?`<span class="${color(net(t))}">${t.status} · ${dollars(net(t))}</span><small>${esc(t.legs.map(l=>l.name).join(' + '))} · Logged ${when(new Date(t.id).toISOString())}</small>`:'<small>Starting bankroll</small>'}`
 }
 function inspect(index){
  const pt=points[index]
  if(!pt)return
  const read=el('tb-read')
  read.innerHTML=readout(pt)
  el('tb-at').setAttribute('aria-valuetext',read.textContent)
  el('tb-line').style.left=pt.x+'%'
  el('tb-dot').style.top=pt.y+'%'
 }
 function curve(settled){
  points=build(settled,journal.budget)
  if(!settled.length)return '<div class="tb-no-data">'+icon('odds',30)+'<strong>No settled tickets yet</strong><small>Mark a logged ticket Won or Lost to see your balance over time.</small></div>'
  const amounts=points.map(p=>p.value)
  const low=Math.min(...amounts),high=Math.max(...amounts),flat=low===high
  for(const [i,p] of points.entries()){
   p.x=100*i/settled.length
   p.y=flat?50:8+84*(high-p.value)/(high-low)
  }
  const path=points.map((p,i)=>(i?'L':'M')+p.x.toFixed(3)+' '+p.y.toFixed(3)).join(' ')
  const last=points.at(-1)
  return `<div class="tb-curve" style="--tone:${last.value>=points[0].value?'var(--g)':'var(--red)'}">
   <div class="tb-plot"><svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">
    <defs><linearGradient id="tbFill" x1="0" y1="0" x2="0" y2="1"><stop stop-color="var(--tone)" stop-opacity=".21"/><stop offset="1" stop-color="var(--tone)" stop-opacity="0"/></linearGradient></defs>
    <path d="${path} V100 H0 Z" fill="url(#tbFill)"/>
    <path d="M0 ${points[0].y}H100" stroke="#89909c" stroke-dasharray="3 5" stroke-width="1" vector-effect="non-scaling-stroke"/>
    <path d="${path}" fill="none" stroke="var(--tone)" stroke-width="2.3" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>
    <span id="tb-line" style="left:100%"><i id="tb-dot" style="top:${last.y}%"></i></span>
    <input type="range" id="tb-at" aria-label="Inspect settled balance in ticket order" min="0" max="${settled.length}" value="${settled.length}" aria-valuetext="${dollars(last.value)}" oninput="BankrollView.inspect(+this.value)"></div>
   <div class="tb-ticks"><small>Start · ${dollars(journal.budget)}</small><small>${num(settled.length)} settled</small></div>
   <div id="tb-read" aria-live="polite">${readout(last)}</div>
   <small>Drag to inspect tickets in logged order. The dashed line is your current starting bankroll. Open stakes are excluded.</small>
  </div>`
 }
 function render(settled,risk,pl,outlay){
  const total=journal.budget+pl,available=total-risk,wins=settled.filter(t=>t.status==='Won').length
  const share=total>0?risk/total:null
  const text=available<0?'Open stakes or losses exceed the bankroll.':share==null?'No bankroll available.':pct(share)+' committed to open tickets.'
  return `<section class="tb-book">
   <div class="tb-account"><span class="eyebrow">Available balance</span>
    <strong class="${available<0?'red':''}">${dollars(available)}</strong>
    <div class="tb-share"><i style="width:${Math.min(100,(share??(risk?1:0))*100)}%"></i></div>
    <small class="${available<0?'red':''}">${text}</small>
    ${kv('Open stakes',dollars(risk))}${kv('Realized P/L','<span class="'+color(pl)+'">'+dollars(pl)+'</span>')}
    ${kv('Settled ROI',outlay?pct(pl/outlay):'—')}${kv('Won / lost',wins+' / '+(settled.length-wins))}
   </div>
   <div class="tb-history"><div class="row btw"><h3>Settled balance</h3><b>${dollars(total)}</b></div>${curve(settled)}</div></section>`
 }
 return {build,render,inspect}
})()
async function saveJournal(next){
 try{
  if(cloud)journal=await api('journal',next)
  else{localStorage.setItem('fl-journal',JSON.stringify(next));journal=next}
  return true
 }catch(e){if(modal.open)modal.close();notify(e.message||'Unable to save. Reload and try again.');return false}
}
async function saveTicket(status){
 let {d,p}=calc()
 if(slip.length&&!DKProjection.compatible(slip)){el('pricing').innerHTML=note('Remove selections from other sportsbooks before saving a DraftKings ticket.');return}
 if(!d||stake<=0||!Number.isFinite(stake)||Math.round(stake*100)<1){el('pricing').innerHTML=note('Enter a positive stake and valid American odds (−100 or lower, +100 or higher) for the ticket.');return}
 let ticket={id:Date.now(),book:'DraftKings',legs:slip.map(l=>ProfitDesk.snapshotLeg({...l,book:'DraftKings'})),stake:Math.round(stake*100)/100,d,p,status}
 if(await saveJournal({...journal,tickets:[ticket,...journal.tickets]})){slip=[];stake=0;quoted='';modal.close();betPage='Journal';go('journal');notify('Saved to your journal')}
}
async function settle(id,status){
 const x=journal.tickets.find(t=>t.id===id)
 if(!x)return
 if(status==='Delete'){popup('Delete entry?',`<p>${esc(x.legs.map(l=>l.name).join(' + '))} · ${dollars(x.stake)}</p>${btn('Confirm deletion',`settle(${id},'confirmed')`,'subtle')+btn('Cancel','modal.close()','text')}`);render();return}
 const tickets=status==='confirmed'?journal.tickets.filter(t=>t.id!==id):journal.tickets.map(t=>t.id===id?{...t,status}:t)
 await saveJournal({...journal,tickets});modal.close();render()
}
async function saveBudget(n){if(n!==''&&+n>=0&&Number.isFinite(+n))await saveJournal({...journal,budget:+n});render()}
function journalView(){
 const intro='<div class="trade-head">'+pageTitle('My bets','DraftKings · Analysis only · No wagers placed',btn('Export journal','downloadBets()','subtle','down'))+journalNav()+'</div>'
 if(betPage==='Card picks')return intro+DKCards.view()
 if(betPage==='Profit Optimizer')return intro+ProfitDesk.view()
 if(betPage==='Ideas')return intro+TicketLab.view()
 if(betPage==='Hedge saver')return intro+hedgeView()
 if(betPage==='Slip')return intro+'<div class="slipLayout">'+panel('DraftKings payout calculator',editor()+btn('Explore every outcome','ProfitDesk.openSlip()','subtle','audit')+btn('Model a hedge on this slip',`testHedge('slip')`,'text'))+panel('Compare stakes','<div id="returnScale"></div>'+note('Gross payout includes your stake. Net winnings subtract it. Expected net averages a large number of similar tickets at the estimated chance of success. An individual ticket can lose its full stake.')+btn('Find another selection',`switchBets('Ideas')`,'subtle'))+'</div>'
 let t=journal.tickets,settled=t.filter(x=>['Won','Lost'].includes(x.status)),risk=Model.sum(t.filter(x=>x.status==='Open').map(x=>x.stake)),pl=Model.sum(t.map(net)),outlay=Model.sum(settled.map(x=>x.stake))
 return intro+sub(cloud?'Private journal · Drafts stay outside your bankroll.':'Journal stored on this browser · Export to keep a copy.')+
 BankrollView.render(settled,risk,pl,outlay)+
 ` <div>${panel('Bet journal',`<div class="row btw"><label class="row">Starting bankroll ($)<input class="budget" aria-label="Bankroll" type="number" min="0" value="${journal.budget}" onchange="saveBudget(this.value)"></label><span class="muted">${settled.length} settled</span></div>`+(t.length?grid(['Ticket','Odds','Stake','Status','P/L','Hedge'],t.map(x=>[`<b>${x.legs.map(l=>esc(l.name)).join('<br>')}</b><small>${when(new Date(x.id).toISOString())}${x.book?' · '+esc(x.book):''}</small>`,am(american(x.d)),dollars(x.stake),`<select aria-label="Ticket status" onchange="settle(${x.id},this.value)">${opts(['Draft','Open','Won','Lost','Void','Delete'],x.status)}</select>`,dollars(net(x)),DKProjection.actions(x)]),'tb-journal'):sub('No tickets yet. Add a moneyline or parlay to start your log.')))}
 </div>`
}
function downloadBets(){
 const lines=[['Logged','Legs','American odds','Model chance','Stake','Status','Gross if won','Realized net','Sportsbook'],...journal.tickets.map(t=>[new Date(t.id).toISOString(),t.legs.map(l=>l.name+' ('+am(l.odds)+')').join(' + '),american(t.d),t.p??'',t.stake,t.status,N(t.stake*t.d),N(net(t)),t.book||''])]
 const csv=lines.map(row=>row.map(x=>'"'+(typeof x==='string'&&/^[=+@]/.test(x)?"'":'')+String(x).replaceAll('"','""')+'"').join(',')).join('\r\n')
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download='FightLab-journal.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
