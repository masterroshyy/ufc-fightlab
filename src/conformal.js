// The closed sample used by FightReplay is scored out of training. The
// expanding calibration history advances by date, never during a card.
const Conformal=(()=>{
 const levels=[80,90,95],cut='2025-01-01'
 let level=90,source='DK',budget=250,cache,visible=[]
 function quantile(sorted,percent){
  const rank=Math.ceil((sorted.length+1)*percent/100)
  return sorted[rank-1]??Infinity
 }
 function predict(p,q){
  const a=1-p<=q,b=p<=q
  return {size:+a + +b,side:a===b?null:a?0:1}
 }
 function replay(rows,percent){
  const byDate=new Map(),prior=[],records=new Map(),seen=new Set()
  for(const r of rows){
   if(!r.id||seen.has(r.id)||![0,1].includes(r.y)||!Number.isFinite(r.p)||!(r.p>=0&&r.p<=1)||!r.date)continue
   seen.add(r.id)
   if(!byDate.has(r.date))byDate.set(r.date,[])
   byDate.get(r.date).push(r)
  }
  let warm=0
  for(const d of [...byDate.keys()].sort()){
   const batch=byDate.get(d)
   if(d>=cut&&prior.length){
    const q=quantile(prior,percent)
    for(const r of batch){
     const set=predict(r.p,q)
     const covered=(r.y?1-r.p:r.p)<=q
     records.set(r.id,{...set,covered,q,n:prior.length})
    }
   }else warm+=batch.length
   for(const r of batch)prior.push(r.y?1-r.p:r.p)
   prior.sort((a,b)=>a-b)
  }
  return {records,warm,q:quantile(prior,percent),n:prior.length,percent}
 }
 function data(percent=level){
  if(!cache||cache.db!==historyDB||cache.replay!==replayData.rows||cache.prices!==weights.cases){
   const rows=FightReplay.rows().filter(r=>r.f.w===1||r.f.w===-1)
   const odds=new Map(weights.cases.map(([id,,a,b,dk])=>[id,{pair:[a,b],dk:!!dk}]))
   cache={db:historyDB,replay:replayData.rows,prices:weights.cases,rows,odds,sets:new Map()}
  }
  if(!cache.sets.has(percent))cache.sets.set(percent,replay(cache.rows,percent))
  return cache.sets.get(percent)
 }
 const correct=r=>(r.p>=.5)===!!r.y
 const ratio=(x,n)=>n?x/n:null
 const tally=rs=>{
  const n=rs.length,wins=rs.filter(correct).length
  return {n,wins,acc:ratio(wins,n)}
 }
 function summarize(rs,percent=level){
  const {records,warm,q}=data(percent),sample=rs.filter(r=>records.has(r.id))
  const calls=sample.filter(r=>records.get(r.id).size===1)
  const covered=sample.filter(r=>records.get(r.id).covered).length
  const fixed=sample.filter(r=>Math.max(r.p,1-r.p)>=.65)
  return {warm,q,sample,calls,covered,fixed,base:tally(sample),kept:tally(calls),coverage:ratio(covered,sample.length)}
 }
 function money(sample,mode='DK',bank=250,percent=level){
  const {records}=data(percent)
  const rows=sample.filter(r=>{const line=cache.odds.get(r.id);return line&&(mode!=='DK'||line.dk)&&line.pair.every(MoneyMath.valid)})
  const choices=new Map(ValueScreen.evidence(bank).bets.map(b=>[b.f.id,b]))
  const done=list=>{
   const cents=Model.sum(list.map(b=>b.net)),cost=Model.sum(list.map(b=>b.risk))
   return {count:list.length,won:list.filter(b=>b.net>0).length,cost:cost/100,net:cents/100,roi:ratio(cents,cost)}
  }
  const flat=[],value=[]
  for(const r of rows){
   const j=r.p>=.5?0:1,side=records.get(r.id)?.side
   const gain=MoneyMath.gain(100,cache.odds.get(r.id).pair[j])
   flat.push({risk:100,net:correct(r)?gain:-100,keep:side===j})
   const b=choices.get(r.id)
   if(b)value.push({risk:Math.round(100*b.stake),net:Math.round(100*b.net),keep:side===b.j})
  }
  return [flat,value].flatMap(list=>[done(list),done(list.filter(b=>b.keep))])
 }
 function label(r){
  const rec=data().records.get(r.id)
  if(!rec)return 'Calibration'
  return rec.size===1?(rec.side?r.b:r.a):rec.size===2?'Both · pass':'Neither · pass'
 }
 function csv(r){
  const rec=data().records.get(r.id),line=cache.odds.get(r.id)
  const j=r.p>=.5?0:1,odds=line?.pair[j]
  return [level,label(r),rec?.n??'',rec?.q??'',rec?.size??'',rec?+rec.covered:'',line?(line.dk?'DraftKings':'BestFightOdds'):'',odds??'',rec&&odds?(correct(r)?MoneyMath.gain(100,odds)/100:-1):'']
 }
 function pricing(s){
  const ms=money(s.sample,source,budget)
  const labels=['All model picks','Single winner only','Value singles','Value + single winner']
  const lines=ms.map((m,i)=>[labels[i],m.won+' / '+m.count,pct(ratio(m.won,m.count)),dollars(m.cost),'<b class="'+color(m.net)+'">'+(m.net>0?'+':'')+dollars(m.net)+'</b>',pct(m.roi,2)])
  return '<div class="cf-line"><h4>Did it pay more?</h4><div class="row"><select aria-label="Opening price source" onchange="Conformal.change(\'source\',this.value)">'+opts([['DK','DraftKings only'],['all','All opening prices']],source)+'</select><select aria-label="Value test bankroll" onchange="Conformal.change(\'bank\',this.value)">'+opts([[100,'$100 bank'],[250,'$250 bank']],budget)+'</select></div></div>'+
    (ms[0].count?grid(['Moneyline rule','Won / bets','Hit rate','Risked','Net','ROI'],lines,'cf-prices'):note('No matching prices. DraftKings openings begin in October 2026.'))+
    '<p class="cf-fine">First two rows risk $1 per pick. Value singles use the card’s pricing and staking rules with a fresh '+dollars(budget)+' per date. The last row keeps only those bets where the conformal set names the same fighter. No replacements. '+(source==='DK'?'The DK sample begins in October 2026.':'BestFightOdds through Oct 10, 2026, then DraftKings via ESPN.')+' These opening prices are historical observations. Prop and parlay returns are untested.</p>'
 }
 function content(){
  const s=summarize(visible),{base:b,kept:k}=s
  if(!b.n)return note('2024 supplies the initial calibration fights. Select 2025, 2026 or All years to see later results.')
  const bar=(label,hit,of,cl)=>'<div class="cf-bar '+cl+'"><span>'+label+'</span><div><i style="width:'+(of?hit*100/of:0)+'%"></i></div><b>'+pct(ratio(hit,of))+'</b><small>'+num(hit)+' / '+num(of)+'</small></div>'
  const passes=b.n-k.n,missed=b.wins-k.wins
  return '<div class="cf-split"><div><div class="cf-title">'+(k.n?pp(k.acc-b.acc):'No picks')+'</div><b>Change in hit rate</b><p>'+num(passes)+' passes skipped '+num(missed)+' wins and '+num(passes-missed)+' losses. The model kept the same side on all '+num(k.n)+' picks.</p></div><div>'+
   bar('Every fight',b.wins,b.n,'')+bar('One winner',k.wins,k.n,'cf-call')+bar('Set coverage',s.covered,b.n,'cf-cover')+
   '<p>Coverage counts a set with both fighters as correct. The hit rate counts only sets with one fighter.</p></div></div>'+
   pricing(s)+
   '<details><summary>Compare targets and calibration</summary>'+
   grid(['Target','Coverage','Won / picks','Hit rate','Passes'],levels.map(v=>{
    const x=summarize(visible,v)
    return [v+'%',pct(x.coverage),x.kept.wins+' / '+x.kept.n,pct(x.kept.acc),x.base.n-x.kept.n]
   }).concat([['Fixed 65% cutoff','—',tally(s.fixed).wins+' / '+s.fixed.length,pct(tally(s.fixed).acc),s.base.n-s.fixed.length]]))+
   '<p>The round model was trained before 2024. We used '+s.warm+' eligible fights from 2024 for initial calibration. Each test date from 2025 onward uses only earlier dates. Filters narrow the results after scoring. The fixed rule picks the favorite whenever its raw probability reaches 65%.</p>'+
   '<p>The score is 1 minus the forecast for the actual winner. For n prior scores, take the value in position ⌈(n + 1) × '+level/100+'⌉, sorted low to high. Include each fighter whose score is at or below that cutoff. Zero or two names means pass. Odds never enter this test of the winner model.</p>'+
   '<p>The usual guarantee requires exchangeable outcomes and scores. Repeated fighters, evolving rosters and changes over time can break that assumption. This retrospective check cannot guarantee a specific winner, win probability, future coverage or profit. '+link('https://arxiv.org/abs/2107.07511','Conformal prediction')+' · '+link('https://arxiv.org/abs/2202.13415','Distribution shift')+'</p></details>'
 }
 function view(rs){
  visible=rs
  const choices='<div class="cf-level" role="group" aria-label="Target coverage">'+levels.map(v=>'<button aria-pressed="'+(v===level)+'" onclick="Conformal.change(\'level\','+v+')">'+v+'%</button>').join('')+'</div>'
  return '<section id="conformal" class="panel"><div class="cf-line"><div><div class="eyebrow">Winner model · 2025–26</div><h3>Conformal prediction</h3></div><div class="cf-line"><span>Target coverage</span>'+choices+'</div></div>'+content()+'</section>'
 }
 function change(k,v){
  if(k==='level'&&levels.includes(+v))level=+v
  if(k==='bank')budget=+v===100?100:250
  if(k==='source')source=v==='all'?'all':'DK'
  el('conformal').outerHTML=view(visible)
  if(k==='level')FightReplay.narrow('search',el('rp-list')?.parentNode?.querySelector?.('input')?.value||'')
 }
 return {quantile,predict,replay,data,summarize,money,view,label,csv,change}
})()
