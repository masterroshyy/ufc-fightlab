// A single lens on the optimizer's already-priced tickets. Rendering never
// recomputes a forecast or treats a count of possible settlements as odds.
const OutcomeGrid=(()=>{
 let state
 const usd=v=>(v>0?'+':'')+dollars(v),tone=v=>v>0?'og-positive':v<0?'og-negative':'og-flat'
 const names=l=>l?.a&&l?.b?[l.a,l.b]:l&&l.j!==2?(l.j===0?[l.name,l.other]:[l.other,l.name]).map(x=>String(x||'').split(' · ')[0]):['A','B']
 function outcome(o,i,detail=false){
  const pair=state.pairs[i]
  if(o.j==null)return detail||state.pairs.length>1?pair.join(' vs ')+' · '+o.label:o.label
  return o.label.replace(/^(A|B)\b/,()=>pair[o.j]|| (o.j?'B':'A'))
 }
 function caption(t){
  return t.legs.map(l=>l.name||(l.j<2?names(l)[l.j]:'Distance prop')).join(' + ')
 }
 function payout(r,stress=false){
  const tickets=state.tickets.map((t,i)=>{
   const val=r.returns[i],net=(Math.round(val*100)-Math.round(t.stake*100))/100
   const returned=stress&&r.ticket===i
   return '<div class="og-ticket"><span><b>'+esc(t.book||'Ticket '+(i+1))+'</b> · '+esc(caption(t))+(returned?' · <em>Refunded</em>':'')+
    '<small>'+dollars(t.stake)+' staked · '+dollars(val)+' returned</small></span><b class="'+tone(net)+'">'+usd(net)+'</b></div>'
  }).join('')
  const partial=stress||state.tickets.length<2?'':'<details class="og-exec"><summary>Test which tickets stand</summary><small>Uncheck rejected or fully refunded tickets. This test only changes the figures inside this box.</small>'+
    state.tickets.map((t,i)=>'<label><input type="checkbox" checked onchange="OutcomeGrid.test(this,'+r.index+')"><span>'+esc((t.book||'Ticket '+(i+1))+' · '+caption(t))+'</span></label>').join('')+
    '<div role="status">Accepted '+dollars(state.plan.stake)+' · Net '+usd(r.net)+'</div></details>'
  return '<div class="og-breakdown">'+tickets+'<small>Gross return '+dollars(r.gross)+' less '+dollars(state.plan.stake)+' staked'+(r.estimated?' · Partial refund estimated at the remaining leg prices':'')+'</small>'+partial+'</div>'
 }
 function test(input,index){
  const box=input.closest('.og-exec'),r=state.plan.at(index)
  let cost=0,gross=0
  Array.from(box.querySelectorAll('input')).forEach((v,i)=>{
   if(v.checked){cost+=Math.round(state.tickets[i].stake*100);gross+=Math.round(r.returns[i]*100)}
  })
  box.querySelector('[role=status]').textContent='Accepted '+dollars(cost/100)+' · Net '+usd((gross-cost)/100)
 }
 function scenario(r){
  const {scale,selected}=state
  const pct=Math.min(50,50*Math.abs(r.net)/scale)
  const labels=r.outcomes.length?r.outcomes.map((o,i)=>'<span>'+esc(outcome(o,i))+'</span>').join(''):'<span>Recorded results</span>'
  return '<details class="og-case '+tone(r.net)+'" id="og-case-'+r.index+'"'+(selected===r.index?' open':'')+'><summary>'+
   '<span class="og-outcomes">'+labels+'</span><span class="og-bar" aria-hidden="true"><i style="left:'+(r.net<0?50-pct:50)+'%;width:'+pct+'%"></i></span>'+
   '<b class="og-net">'+(r.estimated?'≈ ':'')+usd(r.net)+'</b>'+icon('down',16)+'</summary>'+payout(r)+'</details>'
 }
 function page(){
  const {start,plan,size}=state
  const end=Math.min(start+size,plan.total)
  const nav=plan.total<=size?'':'<div class="og-pager"><button onclick="OutcomeGrid.page(-1)"'+(start===0?' disabled':'')+'>Back</button>'+
   '<span aria-live="polite">'+num(start+1)+'–'+num(end)+' of '+num(plan.total)+'</span><button onclick="OutcomeGrid.page(1)"'+(end===plan.total?' disabled':'')+'>Next</button></div>'
  return '<div class="og-head"><span>Outcome</span><span>Net after stakes</span></div>'+plan.rows(start,size).map(scenario).join('')+nav
 }
 function picker(){
  const {plan,pairs}=state
  if(plan.total<=5)return ''
  const controls=plan.states.map((s,i)=>'<label>'+esc(pairs[i].join(' vs '))+'<select id="og-choose-'+i+'">'+
   opts(s.options.map((o,k)=>[k,o.j===null?o.label:outcome(o,i)]),0)+'</select></label>').join('')
  return '<details class="og-pick" id="og-pick"><summary>Choose specific results</summary><div>'+controls+'<button onclick="OutcomeGrid.match()">Show this case</button></div></details>'
 }
 function view(tickets,plan){
  const byId=new Map()
  for(const t of tickets)for(const l of t.legs){
   const key=String(l.id).trim()
   if(!byId.has(key)||l.a&&l.b)byId.set(key,names(l))
  }
  const pairs=plan.states.map(s=>byId.get(s.id)||['A','B'])
  const size=plan.states.length===1?11:plan.states.length<=3?8:5
  const whole=plan.total<=5000&&plan.total*(tickets.length+plan.states.length+2)<=60000
  state={plan,tickets,pairs,size,whole,start:0,selected:null,scale:Math.max(.01,Math.abs(plan.min),Math.abs(plan.max))}
  const actions=(plan.total>1?'<button onclick="OutcomeGrid.jump(false)">Worst</button><button onclick="OutcomeGrid.jump(true)">Best</button>':'')+
   '<button onclick="OutcomeGrid.csv()" aria-label="'+(whole?'Export all cases':'Export this page')+' as CSV">'+(whole?'CSV':'Page CSV')+'</button>'
  const risk=plan.stress
  const stress=risk&&tickets.length>1?'<details class="og-stress"><summary>What if one ticket fails to go through?</summary>'+
   '<p>In the worst single-ticket refund, ticket '+(risk.ticket+1)+' at '+esc(tickets[risk.ticket].book||'the book')+' is returned. Other bets stand. Net <b class="'+tone(risk.net)+'">'+usd(risk.net)+'</b>.</p>'+
   '<small>'+esc(risk.outcomes.map((o,i)=>outcome(o,i)).join(' · '))+'</small>'+payout(risk,true)+'</details>':''
  const props=tickets.some(t=>t.legs.some(l=>l.method>=0))
  const rules='<div class="og-note">'+(plan.total>1?'These are payout scenarios. The outcomes have different likelihoods. ':'')+
   'A draw refunds two-way moneylines. A no contest or cancellation voids the affected legs. Remaining parlay legs are repriced.'+
   (props?' Named methods lose on draws. DQ counts with KO/TKO. A technical decision before the final bell counts as a decision inside the distance.':'')+
   ' Rules can differ by book. Amounts round down to cents before tax or fees.</div>'
  return '<section class="panel og-matrix" aria-label="Outcome matrix"><div class="og-title"><h3>Outcome matrix</h3><div>'+actions+'</div></div>'+
   '<p class="og-tip">'+num(plan.total)+(plan.total===1?' case':' cases')+' · Expand a row for ticket returns.</p>'+
   picker()+'<div id="og-page">'+page()+'</div>'+stress+rules+'</section>'
 }
 function reveal(index,select=true){
  if(!state||!el('og-page')||index<0||index>=state.plan.total)return
  state.start=Math.floor(index/state.size)*state.size
  state.selected=select?index:null
  el('og-page').innerHTML=page()
  const target=document.querySelector('#og-case-'+index+' > summary')
  if(target){
   target.focus({preventScroll:true})
   target.scrollIntoView({block:'nearest'})
  }
 }
 function jump(best){reveal((best?state.plan.best:state.plan.worst).index)}
 function match(){
  const n=state.plan.states.reduce((idx,s,i)=>idx*s.options.length+Number(el('og-choose-'+i).value),0)
  el('og-pick').open=false
  reveal(n)
 }
 function csv(){
  const {plan,tickets,whole,start,size,pairs}=state
  const cell=x=>{
   if(typeof x==='number')return x.toFixed(2)
   let s=String(x).replace(/[\r\n\t]+/g,' ')
   if(/^\s*[=+\-@]/.test(s))s="'"+s
   return '"'+s.replace(/"/g,'""')+'"'
  }
  const line=a=>a.map(cell).join(',')
  const headings=pairs.map(p=>p.join(' vs ')).concat(tickets.map((t,i)=>'Return '+(i+1)+' · '+(t.book||'')+' · '+caption(t)+' · Stake '+dollars(t.stake)))
  const data=[line([...headings,'Total stake USD','Gross return USD','Net USD','Partial refund estimated'])]
  const end=whole?plan.total:Math.min(plan.total,start+size)
  for(let i=whole?0:start;i<end;i++){
   const r=plan.at(i)
   data.push(line([...r.outcomes.map((o,i)=>o.j===null?o.label:outcome(o,i)),...r.returns,plan.stake,r.gross,r.net,r.estimated?'Yes':'No']))
  }
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob(['\ufeff'+data.join('\r\n')],{type:'text/csv;charset=utf-8'}))
  a.download=whole?'FightLab-outcomes.csv':'FightLab-outcomes-'+(start+1)+'-'+end+'.csv'
  document.body.appendChild(a);a.click();a.remove()
  setTimeout(()=>URL.revokeObjectURL(a.href),2000)
 }
 return {view,jump,match,csv,test,page:step=>reveal(state.start+state.size*step,false)}
})()
