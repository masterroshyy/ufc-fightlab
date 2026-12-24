// Profile recaps use the selected fighter's recorded results. They never update model priors.
const recapHistory=new WeakMap(),recapLoading=new WeakMap()
function recapLog(z){return recapHistory.get(z)||null}
function recapActions(z){
 return `<div class="recapActions" aria-label="Fighter recaps">
  <button aria-controls="recapBody" aria-expanded="false" data-mode="bio" onclick="openRecap(${z.i},this)">${icon('users',18)}Summarize fighter</button>
  <button aria-controls="recapBody" aria-expanded="false" data-mode="form" onclick="openRecap(${z.i},this)">${icon('stats',18)}Recent performances</button>
 </div><div class="recapBody" id="recapBody" aria-live="polite" hidden></div>`
}
function loadRecapHistory(z){
 if(recapLoading.has(z))return recapLoading.get(z)
 const task=(async()=>{
  const id=z.fm?.url?.split('/').at(-2),paths=[]
  if(id&&/^\d+$/.test(id))paths.push(['FightMatrix','pro/'+id,'rows'])
  if(z.id&&extras.sdLinks[z.id])paths.push(['Sherdog','sherdog/'+z.id,'history'])
  for(const [source,path,k] of paths){
   try{
    const data=await api(path)
    const rows=(data[k]||[]).filter(b=>/^\d{4}-\d\d-\d\d$/.test(b.date)&&Date.parse(b.date)<=Date.now()&&b.opp)
    if(rows.length){recapHistory.set(z,{source,rows,stale:!!data.stale});if(recentProRows(z).rows.length)break}
   }catch{}
  }
 })().finally(()=>recapLoading.delete(z))
 recapLoading.set(z,task)
 return task
}
async function openRecap(i,node){
 const z=roster[i],out=el('recapBody'),mode=node.dataset.mode,opening=node.getAttribute('aria-expanded')!=='true'
 node.parentNode.querySelectorAll('button').forEach(x=>x.setAttribute('aria-expanded',String(opening&&node===x)))
 out.hidden=!opening
 if(!opening){out.innerHTML='';return}
 const render=()=>{out.innerHTML=mode==='bio'?fighterRecap(z):recentRecap(z)}
 if(mode==='form'&&z.bouts.length<3&&!recentProRows(z)?.rows?.length&&(z.fm?.url||extras.sdLinks[z.id])){
  out.innerHTML='<small>Checking dated professional results…</small>'
  await loadRecapHistory(z)
  if(out!==el('recapBody')||node.getAttribute('aria-expanded')!=='true')return
  render()
  if(recapLog(z)?.stale)out.insertAdjacentHTML('beforeend','<small>Using the last saved professional results.</small>')
 }else render()
}
function fighterRecap(z){
 const s=z.s,who=esc(last(z)),rank=ufcRank(z),record=recordOf(z)
 const list=vals=>new Intl.ListFormat('en',{style:'long',type:'conjunction'}).format(vals)
 const plural=(n,w)=>n+' '+w+(n===1?'':'s')
 const methods=a=>list([a[0]?plural(a[0],'KO/TKO'):'',a[1]?plural(a[1],'submission'):'',a[2]?plural(a[2],'decision'):''].filter(Boolean))
 const summary=(title,copy)=>'<article><h4>'+title+'</h4><p>'+copy+'</p></article>'
 const descriptor=rank&&rank.rank!==null?rank.full:divname(z)
 const headline=[descriptor,record&&record!=='—'?record:'',z.stance].filter(v=>v&&v!=='Unlisted'&&v!=='--').map(esc).join(' · ')
 const intro='<div class="recapTitle">'+(headline||esc(z.name))+'</div>'
 const qs=[]
 if(s.n<3){
  const pro=preData(z),method=methods(pro.win),winCount=Model.sum(pro.win)
  const known=pro.n>0&&winCount>0
  const tally=known?'The '+esc(pro.source)+' results include '+plural(winCount,'win')+' with a known method ('+method+').':'The available record does not include a reliable breakdown of win methods.'
  const exposure=s.n?'Only '+plural(s.n,'UFC bout')+' with measured statistics.':'No measured UFC bouts in this snapshot.'
  qs.push(summary('Professional background',tally+(Model.sum(pro.loss)?' Losses by known method include '+methods(pro.loss)+'.':'')))
  if(s.n)qs.push(summary('Early UFC evidence',who+' landed '+s.x[1]+' significant strikes and absorbed '+s.y[1]+' across '+N(s.min,1)+' minutes, with '+s.x[5]+' takedowns in '+s.x[6]+' attempts.'))
  return intro+qs.join('')+'<small>'+exposure+' Style, durability and late-round pace remain uncertain.</small>'
 }
 const style=s.style==='Grappler'?'Grappling stands out':s.style==='Striker'?'Primarily a striker':s.style==='Balanced'?'Mixes striking and grappling':'Fighting style'
 const lead=who+' has landed '+N(s.sl,1)+' significant strikes per minute and absorbed '+N(s.sa,1)+'. '
 const td=s.x[6]?'Takedowns average '+N(s.td,1)+' per 15 minutes'+(s.known?', with '+pct(s.ctrl,0)+' of measured time in control':'')+'.':'No takedown attempts were recorded.'
 qs.push(summary(style,lead+td))
 const path=(res,stats)=>{
  const dq=z.bouts.filter(t=>t.res===res&&t.f.method==='DQ').length
  const total=res===1?s.w:s.l
  const other=total-Model.sum(stats)-dq
  const parts=[stats[0]?stats[0]+' by KO/TKO':'',stats[1]?stats[1]+' by submission':'',stats[2]?stats[2]+' by decision':'',dq?dq+' by disqualification':'',other?plural(other,'other result'):''].filter(Boolean)
  if(!total)return res===1?'No UFC wins recorded.':'No UFC losses recorded.'
  return who+(res===1?' won ':' lost ')+list(parts)+'.'
 }
 qs.push(summary('How fights end',path(1,s.win)+' '+path(-1,s.loss)))
 // Compare only sufficiently sampled fighters, within the active listed division.
 const group=roster.filter(t=>t!==z&&isListed(t)&&divname(t)===divname(z)&&t.s.n>=3&&t.s.min>=15)
 const metrics=[['net striking',v=>v.sl-v.sa,v=>pos(v)+N(v,1)+' per min'],['takedown defense',v=>v.y[6]>=10?v.tdd:null,v=>pct(v,0)],['control share',v=>v.known>=3?v.ctrl:null,v=>pct(v,0)],['strike defense',v=>v.y[2]>=100?v.def:null,v=>pct(v,0)],['knockdowns absorbed',v=>v.y[0]*15/v.min,v=>N(v,2)+' per 15 min',-1]]
 const compared=[]
 if(s.min>=15&&isListed(z))for(const [metric,fn,fmt,sign=1] of metrics){
  const value=fn(s),values=group.map(t=>fn(t.s)).filter(Number.isFinite)
  if(!Number.isFinite(value)||values.length<10)continue
  const score=values.filter(t=>sign*value>sign*t).length/values.length
  const behind=values.filter(t=>sign*value<sign*t).length/values.length
  compared.push({score,behind,metric,value:fmt(value),n:values.length})
 }
 compared.sort((a,b)=>b.score-a.score)
 const edge=compared[0],risk=compared.slice().sort((a,b)=>b.behind-a.behind)[0]
 if(edge||risk){
  const report=(t,good)=>who+'’s '+t.metric+' ('+t.value+') was '+(good?'better':'worse')+' than that of '+pct(good?t.score:t.behind,0)+' of '+t.n+' divisional peers.'
  const insights=[]
  if(edge.score>=.65)insights.push(report(edge,true))
  if(risk.behind>=.65)insights.push(report(risk,false))
  if(insights.length)qs.push(summary('Division comparison',insights.join(' ')))
 }
 const e=Endurance.profile(z,roundDB).observed
 if(e.lateFights>=3&&e.lateMinutes>=5&&Number.isFinite(e.retention)){
  const change=e.retention-1
  qs.push(summary('Later rounds','In '+e.lateFights+' fights that continued beyond the first round, '+who+' attempted '+(Math.abs(change)<.015?'roughly the same number of significant strikes per minute':pct(Math.abs(change),0)+(change<0?' fewer':' more')+' significant strikes per minute')+' in later rounds '+(Math.abs(change)<.015?'as':'than')+' in the opening round. '+(e.deepFights?plural(e.deepFights,'fight')+' reached round four.':'None reached round four.')))
 }else qs.push(summary('Later rounds','There is too little paired round data to judge how well '+who+' maintains the opening pace.'))
 return intro+qs.join('')+'<small>UFCStats · '+plural(s.n,'measured fight')+' · '+N(s.min,1)+' minutes. '+(qs.length>3?'Peers have at least three measured bouts and 15 minutes. ':'')+'Pace also reflects tactics and opposition.</small>'
}
