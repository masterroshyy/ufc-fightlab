// Keep UFCStats separate from one dated professional log. Never combine records
// from two providers or interpret an undated career breakdown as a recent run.
function recentProRows(z){
 const key=z.id||z.fm?.url,logCache=typeof recapLog==='function'?recapLog(z):null
 const logs=[['Personal pro import',importedRows[z.id]],[logCache?.source,logCache?.rows],['FightMatrix',externalLogs[key]],['Sherdog',sdIndex[z.id]?.history]]
 const utc=d=>Date.parse(d+'T00:00:00Z')
 const close=(a,b)=>Math.abs(utc(a)-utc(b))<=86400000
 for(const [source,log] of logs){
  if(!source||!Array.isArray(log))continue
  const rows=[]
  for(const r of log){
   if(!r||r.amateur||r.exhibition||!/^\d{4}-\d\d-\d\d$/.test(r.date)||!['W','L','D','NC'].includes(r.result)||!norm(r.opp))continue
   const t=utc(r.date)
   if(!Number.isFinite(t)||t>Date.now()||new Date(t).toISOString().slice(0,10)!==r.date)continue
   if(/\b(?:amateur|exhibition|kickboxing|muay thai|boxing|grappling|cancel[le]+d|scheduled|upcoming)\b/i.test(r.event||''))continue
   if(/^(?:UFC\b|Ultimate Fighting Championship\b|Road to UFC\b)/i.test(r.event||''))continue
   if(z.bouts.some(b=>close(b.date,r.date))||rows.some(x=>norm(x.opp)===norm(r.opp)&&close(x.date,r.date)))continue
   rows.push(r)
  }
  if(rows.length)return {source,rows:rows.sort((a,b)=>b.date.localeCompare(a.date))}
 }
 return {source:'',rows:[]}
}

function recentRecap(z){
 const latest=z.bouts.slice(-5).reverse()
 const n=latest.length,who=esc(last(z))
 const compact=m=>String(m||'').replace(/^Decision - (Unanimous|Majority|Split)$/,'$1 decision')
 const round=r=>Number.isInteger(r)&&r>0?'R'+r:''
 const article=(code,opp,details,body)=>'<article><strong><i class="mark '+code+'">'+code+'</i> '+esc(opp)+'</strong><small>'+details.filter(Boolean).map(esc).join(' · ')+'</small>'+(body?'<p>'+body+'</p>':'')+'</article>'
 const paired=(b,i)=>Number.isFinite(b.x?.[i])&&Number.isFinite(b.y?.[i])
 function finishDetail(f){
  const text=String(f.detail||'').trim()
  if(!text||text.length>180)return ''
  if(/Decision/.test(f.method)){
   const cards=Array.from(text.matchAll(/\b(\d{2})\s*-\s*(\d{2})\b/g),m=>Math.abs(Number(m[1])-Number(m[2])))
   if(cards.length!==3)return ''
   const close=cards.filter(m=>m===1).length
   if(close)return ['','A one-point margin on one card','One-point margins on two cards','All three cards separated by one point'][close]
   return ''
  }
  return text.length<=55&&!/^[a-z]|[a-z][A-Z]/.test(text)?text:''
 }
 function takeaway(b){
  const {x,y}=b
  const details=[]
  if(paired(b,1))details.push('Significant strikes <strong>'+x[1]+'–'+y[1]+'</strong>')
  if(paired(b,0)&&x[0]+y[0])details.push('Knockdowns '+x[0]+'–'+y[0])
  if(paired(b,5)&&x[5]+y[5])details.push('Takedowns '+x[5]+'–'+y[5])
  if(paired(b,9)&&Math.max(x[9],y[9])>=60)details.push('Control '+dur(x[9])+'–'+dur(y[9]))
  if(paired(b,7)&&x[7]+y[7])details.push('Submission attempts '+x[7]+'–'+y[7])
  return details.slice(0,3).map(d=>'<span class="recapStat">'+d+'</span>').join(' ')
 }
 function margin(bs){
  const rows=bs.filter(b=>paired(b,1)&&b.f.sec>0)
  const minutes=Model.sum(rows.map(b=>b.f.sec))/60
  return rows.length===bs.length&&rows.length>=3&&minutes>=10?Model.sum(rows.map(b=>b.x[1]-b.y[1]))/minutes:null
 }
 let out=''
 if(n){
  const s=Model.stats(latest),stops=s.win[0]+s.win[1]
  const heading=n===1?'Latest UFC fight':'Last '+n+' UFC fights'
  out='<h4>'+heading+' · '+esc(rec(s))+'</h4>'
  const trend=[]
  if(stops)trend.push(who+' won '+[s.win[0]?s.win[0]+' by KO or TKO':'',s.win[1]?s.win[1]+' by submission':''].filter(Boolean).join(' and ')+'.')
  else if(n>=3&&s.win[2]===n)trend.push(who+' won all '+n+' by decision.')
  else if(n>=3&&s.loss[0]+s.loss[1]>=2)trend.push(who+' was stopped in '+(s.loss[0]+s.loss[1])+' of these '+n+' fights.')
  const now=margin(latest),before=z.bouts.slice(-10,-5),prior=margin(before)
  const signed=v=>pos(+N(v))+N(v)
  if(now!=null)trend.push('The significant strike margin was <strong>'+signed(now)+'</strong> per minute'+(prior!=null?', compared with '+signed(prior)+' in the previous '+before.length+' fights':'')+'.')
  if(n>=3&&latest.every(b=>Number.isFinite(b.elo))){
   const avg=Math.round(Model.sum(latest.map(b=>b.elo))/n)
   trend.push('Opponents averaged '+num(avg)+' in FightLab Elo before facing '+who+' (starting rating 1,500).')
  }
  if(trend.length)out+='<p>'+trend.join(' ')+'</p>'
  const shown=latest.slice(0,3)
  out+='<small>UFCStats · Newest first'+(shown.some(takeaway)?' · '+who+'’s numbers first':'')+'</small>'
  const fightRow=b=>{
   const f=b.f,clock=f.r>0&&Number.isFinite(f.t)?dur(f.t):''
   return article(result(b.res),roster[b.opp]?.name||'Opponent unavailable',[when(b.date),compact(f.method),[round(f.r),clock].filter(Boolean).join(' '),finishDetail(f)],takeaway(b))
  }
  out+=shown.map(fightRow).join('')
  if(n>3)out+='<details><summary>Show '+(n-3)+' earlier '+(n===4?'fight':'fights')+'</summary>'+latest.slice(3).map(fightRow).join('')+'</details>'
 }
 if(n>=3)return out
 const {source,rows}=recentProRows(z)
 if(rows.length){
  const recent=rows.slice(0,5)
  const tally=['W','L','D','NC'].map(k=>[recent.filter(r=>r.result===k).length,k]).filter(([c])=>c).map(([c,k])=>c+' '+k).join(' · ')
  out+='<h4>'+(n?'Other professional results':'Professional results')+'</h4><p>'+esc(source)+' · '+tally+'</p>'
  out+='<small>Latest '+recent.length+' dated pro '+(recent.length===1?'result':'results')+(n?' outside the UFC sample':'')+' · Newest first</small>'
  for(const r of recent.slice(0,3-n))out+=article(r.result,r.opp,[when(r.date),compact(r.method),round(r.round),r.time],esc(r.event))
 }else{
  const d=preData(z)
  const src=z.fm?.record?'FightMatrix':sdIndex[z.id]?.record?'Sherdog':z.current?.record?'UFC roster':z.espnRecord?'ESPN':''
  if(src&&d.w!=null&&d.l!=null)out+='<p>'+src+' lists a professional record of <strong>'+esc(recordOf(z))+'</strong>.</p>'
  out+='<p>'+(n?'No additional dated pro results are available here.':'No dated results are available here.')+'</p>'
 }
 return out
}
