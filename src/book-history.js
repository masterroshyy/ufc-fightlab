// Public observations only. Prices do not enter the ticket or forecast model.
// One market key per exact fighter order. Each tick is [UTC ms, American A, B].
const BookHistory=(()=>{
 const fmt=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'})
 const date=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',month:'short',day:'numeric'})
 const stamp=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})
 const day=86400000,key=f=>[f.id,f.aid,f.bid].join('/')
 function epoch(ms){
  const parts=Object.fromEntries(fmt.formatToParts(ms).map(x=>[x.type,x.value]))
  return Date.UTC(parts.year,parts.month-1,parts.day)/day
 }
 const same=(a,b)=>!!(a&&b&&a[1]===b[1]&&a[2]===b[2])
 const valid=r=>Array.isArray(r)&&r.length===3&&Number.isSafeInteger(r[0])&&r[0]>0&&r[0]<8e15&&MoneyMath.valid(r[1])&&MoneyMath.valid(r[2])
 const clean=a=>Array.isArray(a)?a.filter(valid):[]
 function merge(old,board,feed,now=Date.now()){
  const fights=(board?.cards||[]).flatMap(c=>(c.fights||[]).filter(f=>f?.id&&f.aid&&f.bid&&f.aid!==f.bid).map(f=>({...f,date:c.date})))
  const quotes=(feed?.quotes||[]).filter(q=>q&&!q.manual)
  const result={}
  const safe=book=>typeof book==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9 .&'-]{0,49}$/.test(book)&&!(book in Object.prototype)
  for(const {f,quotes:fresh} of MoneyMath.gather(fights,{quotes},[],{},now).rows){
   const id=key(f),prior=old?.[id]||{},books={}
   const live=new Map(fresh.map(q=>[q.book,q]))
   for(const book of new Set([...Object.keys(prior),...live.keys()])){
    if(!safe(book))continue
    const keep=t=>t[0]>now-90*day&&t[0]<=now+5000
    const daily=clean(prior[book]?.daily).filter(keep).slice(-90)
    const changes=clean(prior[book]?.changes).filter(keep).slice(-160)
    const q=live.get(book)
    if(q){
     const tick=[Date.parse(q.asof),...q.odds],last=daily.at(-1)
     // Delayed or conflicting quotes must not revise a previously stored close.
     if(valid(tick)&&(!last||tick[0]>last[0])){
      if(last&&epoch(last[0])===epoch(tick[0]))daily.pop()
      daily.push(tick)
      if(!same(last,tick))changes.push(tick)
      if(!changes.length)changes.push(tick)
     }
    }
    if(daily.length)books[book]={daily:daily.slice(-90),changes:changes.slice(-160)}
   }
   if(Object.keys(books).length)result[id]=books
  }
  return result
 }
 function read(t){
  return '<span>'+stamp.format(t[0])+' ET</span><b class="green">'+am(t[1])+'</b><b class="purple">'+am(t[2])+'</b>'
 }
 function inspect(input){
  const chart=input.parentElement
  const ticks=JSON.parse(input.dataset.ticks),idx=Number(input.value)
  const t=ticks[idx]
  if(!t)return
  chart.querySelector('output').innerHTML=read(t)
  chart.querySelector('.bhCursor').style.left=chart.querySelectorAll('.bhSpot')[idx].style.left
  input.setAttribute('aria-valuetext',stamp.format(t[0])+' ET, '+am(t[1])+', '+am(t[2]))
 }
 function seek(node,event){
  const chart=node.parentElement,input=chart.querySelector('input'),box=node.getBoundingClientRect()
  if(!input||!box.width)return
  const x=(event.clientX-box.left)*100/box.width
  const spots=[...chart.querySelectorAll('.bhSpot')]
  const dist=i=>Math.abs(parseFloat(spots[i].style.left)-x)
  input.value=spots.reduce((best,_,i)=>dist(i)<dist(best)?i:best,0)
  inspect(input)
 }
 function plot(rows,intraday,book){
  const coords=rows.map(r=>intraday?r[0]:epoch(r[0]))
  const p=rows.map(r=>[1/MoneyMath.rate(r[1]),1/MoneyMath.rate(r[2])])
  const lo=Math.min(...p.flat()),hi=Math.max(...p.flat()),range=Math.max(.04,hi-lo)
  const X=i=>coords.length===1?50:100*(coords[i]-coords[0])/(coords.at(-1)-coords[0])
  const Y=v=>50-84*(v-(lo+hi)/2)/range
  const axes=[0,1].map(j=>{
   const stroke=j?'var(--p)':'var(--g)'
   const path=p.map((q,i)=>(!i||!intraday&&coords[i]-coords[i-1]>1?'M':'L')+X(i).toFixed(2)+' '+Y(q[j]).toFixed(2)).join(' ')
   return '<path d="'+path+'" fill="none" stroke="'+stroke+'" stroke-width="2.2" vector-effect="non-scaling-stroke"/>'
  }).join('')
  const dots=p.map((q,i)=>'<i class="bhSpot" style="position:absolute;left:'+X(i)+'%;inset-block:0">'+q.map((v,j)=>'<i style="position:absolute;top:'+Y(v)+'%;width:5px;height:5px;border-radius:50%;background:var(--'+(j?'p':'g')+');transform:translate(-50%,-50%)"></i>').join('')+'</i>').join('')
  const tag=i=>intraday?stamp.format(rows[i][0]):date.format(rows[i][0])
  return '<div style="padding:9px 4px"><div class="opMini">'+(intraday?'Intraday observations':'Daily last prices')+' · Implied win probability</div>'+
   '<div onclick="BookHistory.seek(this,event)" style="position:relative;height:78px;cursor:crosshair;background:linear-gradient(transparent 49%,#42526b 50%,transparent 51%)">'+
   '<svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">'+axes+'</svg>'+dots+'<i class="bhCursor" style="position:absolute;inset-block:0;left:100%;border-left:1px dashed #d8e3ef99"></i></div>'+
   '<div style="display:flex;justify-content:space-between;color:var(--soft);font-size:.77rem"><span>'+tag(0)+'</span><span>'+tag(rows.length-1)+'</span></div>'+
   '<input type="range" aria-label="Inspect '+esc(book)+' prices" style="width:100%;margin:0;min-height:34px;accent-color:var(--g)" min="0" max="'+(rows.length-1)+'" step="1" value="'+(rows.length-1)+'" data-ticks="'+esc(JSON.stringify(rows))+'" oninput="BookHistory.inspect(this)">'+
   '<output style="display:flex;gap:12px;align-items:center;justify-content:space-between;font-size:.84rem;flex-wrap:wrap">'+read(rows.at(-1))+'</output></div>'
 }
 function view(f,history){
  const items=Object.entries(history?.[key(f)]||{}).sort(([a],[b])=>a.localeCompare(b)).map(([book,s])=>{
   const daily=clean(s?.daily),changes=clean(s?.changes)
   if(!daily.length)return ''
   const latest=daily.at(-1),intraday=daily.length===1
   const ticks=intraday?[...changes.filter(t=>t[0]<latest[0]&&epoch(t[0])===epoch(latest[0])),latest]:daily
   return '<details style="border-top:1px solid var(--line)"><summary style="cursor:pointer;padding:11px 0;font-size:.87rem">'+esc(book)+' · '+daily.length+(intraday?' day':' days')+' <b class="green">'+am(latest[1])+'</b> / <b class="purple">'+am(latest[2])+'</b></summary>'+
    (ticks.length>1?plot(ticks,intraday,book):'<small>First observation · '+stamp.format(latest[0])+' ET. A chart appears after another check.</small>')+
    (changes.length>1?'<details><summary style="cursor:pointer;padding:8px 0;font-size:.84rem">Latest line changes</summary>'+grid(['Observed ET','A','B'],changes.slice(-12).reverse().map(t=>[stamp.format(t[0]),am(t[1]),am(t[2])]))+'</details>':'')+'</details>'
  }).join('')
  return items?'<section style="padding:9px 0"><strong>Line history by book</strong><div class="opMini"><span class="green">A · '+esc(f.a)+'</span> / <span class="purple">B · '+esc(f.b)+'</span><br>Observed prices only · Gaps mark missing dates.</div>'+items+'</section>':''
 }
 return {merge,view,inspect,seek}
})()
