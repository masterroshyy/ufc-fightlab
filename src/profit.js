// Evaluate the moneyline ranking rule independently from the winner hit rate.
// An event-clustered standard error treats outcomes on the same card as related.
function returnTest(share=1){
 const table=new Map(weights.cases.map(([id,p,x,y,dk])=>[id,[x,y,dk]]))
 const pairs=FightReplay.rows().filter(r=>table.has(r.id)).reverse(),bets=[]
 let right=0
 for(const r of pairs){
  const [x,y,dk]=table.get(r.id),a=dec(x),b=dec(y)
  const p=share*r.p+(1-share)*b/(a+b)
  right+=+((p>=.5)===!!r.y)
  const first=p*a>=(1-p)*b,prob=first?p:1-p,d=first?a:b
  if(prob*d<=1)continue
  bets.push({r,p:prob,dk,odds:first?x:y,side:first?r.a:r.b,net:(first===!!r.y?d:0)-1})
 }
 const summarize=rows=>{
  const net=Model.sum(rows.map(z=>z.net)),n=rows.length,roi=n?net/n:null
  const clusters=new Map()
  for(const b of rows)clusters.set(b.r.f.e,(clusters.get(b.r.f.e)||0)+b.net-roi)
  const m=clusters.size,error=m>1?1.96*Math.sqrt(m/(m-1)*Model.sum([...clusters.values()].map(x=>x*x)))/n:null
  return {net,n,roi,error,won:rows.filter(b=>b.net>0).length,m}
 }
 return {bets,summary:summarize(bets),n:pairs.length,right,summarize}
}
function profitReplay(){
 const result=returnTest(TicketLab.state.book==='50% market'?.5:1)
 const {bets,summary:s,n,summarize}=result
 if(!bets.length)return note('No matched test prices.')
 const cut=g=>[g.n,pct(g.won/g.n),dollars(g.net),pct(g.roi)]
 const b=s.error!=null?pct(s.roi-s.error)+' to '+pct(s.roi+s.error):'Limited sample'
 let total=0,series=[0]
 for(const item of bets)series.push(total+=item.net)
 return panel('Would the moneyline rule have made money?',
 sub('Historical research using DraftKings and BestFightOdds. One dollar on a side with positive expected value at recorded opening odds. Up to one bet per fight. This uses the '+esc(TicketLab.state.book.toLowerCase())+' setting across all '+n+' matched test fights, independent of other filters.')+
 '<div class="tiles">'+tile('Bets',s.n)+tile('Hit rate',pct(s.won/s.n))+tile('Historical net',dollars(s.net),color(s.net))+tile('Return on stakes',pct(s.roi),color(s.net))+'</div>'+
 chart([series],['Cumulative net · $1 per bet'],['Start',...bets.map(b=>b.r.date)],dollars)+
 kv('Approx. 95% ROI interval',b)+note('The interval groups bets by event. It does not fully account for repeated fighters, unavailable odds or selecting a strategy after seeing results. An interval spanning zero leaves profitability uncertain.')+
 '<details><summary>Year and price-source breakdown</summary>'+grid(['Period / source','Bets','Won','Net','ROI'],[...[2024,2025,2026].map(yr=>[yr,...cut(summarize(bets.filter(x=>x.r.date.startsWith(yr))))]),...['BestFightOdds','DraftKings'].map((k,j)=>[k,...cut(summarize(bets.filter(x=>!!x.dk===!!j)))])])+
 sub('This historical illustration uses matched moneyline openers through '+when(replayData.through)+'. It cannot verify actual execution or returns on props and parlays. The original model and source notes are in the model report.')+
 btn('View model report',"go('audit')",'text')+'</details>','<span class="mini">2024–26</span>')
}
function switchBets(k){betPage=k;subLocation(k==='Top plays'?'plays':k==='Card picks'?'picks':k==='Profit Optimizer'?'optimizer':k==='Ideas'?'ideas':k==='Hedge saver'?'hedge':k==='Slip'?'calculator':'journal');render()}
function journalNav(){
 return '<div class="tabs betNav">'+['Top plays','Slip','Journal','Card picks','Profit Optimizer','Ideas','Hedge saver'].map(k=>'<button class="'+(betPage===k?'active':'')+'" onclick="switchBets(\''+k+'\')">'+(k==='Profit Optimizer'?'<span class="trade-full">Profit Optimizer</span><span class="trade-short">Optimizer</span>':k==='Slip'?'<span class="trade-full">Payout calculator</span><span class="trade-short">Payout</span>'+(slip.length?' · '+slip.length:''):k==='Hedge saver'?'<span class="trade-full">Hedge saver</span><span class="trade-short">Hedge</span>':k)+'</button>').join('')+'</div>'
}
function hedgeMath(stake,gross,price,custom,target=0){
 // Cent arithmetic. Round payouts down to avoid promising the last fractional cent.
 if(!TicketLab.valid(price)||![stake,gross,target].every(Number.isFinite)||stake<=0||gross<=stake||target<0)return null
 const cent=x=>Math.round(100*x),s=cent(stake),g=cent(gross),t=cent(target)
 if(!s||g<=s||g>1e10)return null
 const top=price>0?price:100,bottom=price>0?100:-price
 const margin=h=>Math.floor(h*top/bottom)
 const floor=h=>Math.min(g-s-h,margin(h)-s)
 const point=g*bottom/(top+bottom),i=Math.floor(point),best=floor(i)>=floor(i+1)?i:i+1
 if(custom!=null&&(custom<0||!Number.isFinite(custom)||custom>1e8))return null
 const h=custom==null?best:cent(custom)
 const lo=Math.ceil((s+t)*bottom/top),hi=g-s-t
 const cover=g-s-t
 const threshold=cover>0?((s+t)>=cover?Math.ceil(100*(s+t)/cover):-Math.floor(100*cover/(s+t))):null
 return {stake:s/100,gross:g/100,best:best/100,h:h/100,left:(g-s-h)/100,right:(margin(h)-s)/100,
   minimum:floor(h)/100,possible:floor(best)/100,lo:lo/100,hi:hi/100,threshold,range:lo<=hi}
}
function hedgeView(){
 const options=journal.tickets.filter(t=>['Draft','Open'].includes(t.status)&&DKProjection.allowed(t))
 return panel('Hedge saver',
 sub('Use DraftKings prices for both tickets. Compare a single or the last live leg of a parlay with an exact opposite that wins whenever the original selection loses.')+
 `<div class="hedgeLayout"><div>
 <label>Start with<select id="hedgeSource" onchange="useHedgeSource(this.value)">${opts([['','Manual amounts'],...(DKProjection.compatible(slip)?[['slip','Current DraftKings slip']]:[]),...options.map(t=>[t.id,t.status+' · '+t.legs.map(l=>l.name).join(' + ')])],'')}</select></label>
 <div id="hedgeLeg"></div>
 <div class="cols"><label>Original stake ($)<input id="hs" min=".01" step=".01" type="number" oninput="hedge()"></label>
 <label>Gross payout ($)<input id="hg" min=".01" step=".01" type="number" oninput="hedge()"></label>
 <label>Opposite DraftKings odds<input id="ho" type="text" placeholder="+125 or −110" oninput="hedge()"></label>
 <label>Target minimum profit ($)<input id="ht" min="0" step=".01" type="number" value="0.01" oninput="hedge()"></label></div>
 <label>Custom hedge stake ($)<input id="hh" min="0" step=".01" placeholder="Auto · best lower outcome" type="number" oninput="hedge()"></label>
 <label class="row"><input type="checkbox" id="hc" onchange="hedge()"> Single or all earlier legs have won</label>
 <label class="row"><input type="checkbox" id="hc2" onchange="hedge()"> The two outcomes are exact opposites under both tickets’ rules</label></div>
 <div id="hx" aria-live="polite">Enter the stake, payout including stake and opposite price to test coverage.</div></div>`+
 note('Gross payout includes the original stake. Results assume both wagers are accepted at these prices, with no voids, pushes, draw, repricing, limits, deductions or other outcomes. A method prop and the other fighter’s moneyline can both lose.'))
}
let coverTicket=null
function useHedgeSource(key){
 coverTicket=key==='slip'?(DKProjection.compatible(slip)?{legs:slip,stake,d:calc().d}:null):journal.tickets.find(t=>String(t.id)===String(key)&&['Draft','Open'].includes(t.status)&&DKProjection.allowed(t))
 const t=coverTicket
 el('hs').value=t?.stake||'';el('hg').value=t?.d&&t.stake?(t.d*t.stake).toFixed(2):''
 el('hc').checked=t?.legs.length===1
 el('hedgeLeg').innerHTML=t?'<label>Leg to cover<select id="hleg" onchange="chooseHedgeLeg()">'+opts(t.legs.map((l,i)=>[i,l.name]),t.legs.length-1)+'</select></label><div id="hedgeHelp"></div>':''
 chooseHedgeLeg()
}
function chooseHedgeLeg(){
 const t=coverTicket,l=t?.legs[+el('hleg')?.value]
 el('hh').value='';el('ho').value='';el('hc2').checked=false
 if(l){
  const f=all().find(f=>f.id===l.id),j=f?[f.a,f.b].indexOf(l.name):-1
  const price=l.method===-1&&j>=0&&f.book==='DraftKings'&&[f.a,f.b][1-j]===l.other&&MoneyMath.fresh(f.asof)&&Date.parse(f.date)>Date.now()?f.odds?.[1-j]:null
  if(price)el('ho').value=price
  el('hedgeHelp').innerHTML=note(l.method!==-1?'Prop selected. Use the exact “No” market. An opposing fighter alone cannot cover this prop.':price?'Against '+esc(l.name)+' · '+esc(l.other)+' at '+am(price)+' · '+when(f.asof,'stamp')+' ET. Verify the current DraftKings price.':'Enter the latest DraftKings price for '+esc(l.other)+'.')
 }
 hedge()
}
function testHedge(id){
 if(id==='slip'?!DKProjection.compatible(slip):!journal.tickets.some(t=>String(t.id)===String(id)&&DKProjection.allowed(t)&&['Draft','Open'].includes(t.status)))return notify('Select a DraftKings ticket in your journal first.')
 betPage='Hedge saver';modal.close();render()
 const select=el('hedgeSource');select.value=String(id);useHedgeSource(id)
 el('ho').focus()
}
function hedge(){
 const x=hedgeMath(+el('hs').value,+el('hg').value,Number(el('ho').value.replace(/−/g,'-')),el('hh').value===''?null:+el('hh').value,+el('ht').value)
 if(!x){el('hx').innerHTML=note('Enter a valid gross payout above the stake, American odds and nonnegative amounts.');return}
 const ok=el('hc').checked&&el('hc2').checked
 const label=!ok?'Conditional example':x.minimum>0?'Both outcomes positive':x.minimum===0?'Break-even floor':'A loss is still possible'
 const msg=x.possible<0?'No stake covers both outcomes at this price.':x.possible===0?'At best, one outcome breaks even.':x.minimum<=0?'Your custom hedge gives up the positive floor.':'The balanced hedge maximizes the lower of the two net outcomes.'
 el('hx').innerHTML='<div class="eyebrow">'+label+'</div><strong class="hedgeTotal '+(ok?color(x.minimum):'')+'">'+dollars(x.minimum)+'</strong><small> Lower of two net outcomes</small>'+
 kv('Hedge stake',dollars(x.h))+kv('Total at risk',dollars(x.stake+x.h))+tradeOutcomes('Conditional net','Original wins','Opposite wins',x.left,x.right)+
 kv('Balanced stake',dollars(x.best))+kv('Best possible floor',dollars(x.possible))+
 kv('Stake range for target',x.range?dollars(x.lo)+' – '+dollars(x.hi):'None')+kv('Minimum opposite price for target',x.threshold?am(x.threshold):'No feasible price')+
 note((ok?'':'Confirm both conditions first. Other outcomes could cost the full combined stake. ')+msg)+btn('Use balanced amount',"el('hh').value='';hedge()",'subtle')
}
