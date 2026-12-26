// A render can replace the current DOM tree while a reader is partway
// through a report. Keep position in memory for that view and that render
// only. No delayed scroll timers and no state shared between accounts.
const ViewPosition=(()=>{
 const scopes=new WeakMap()
 // Parse in an inert template, so the browser never starts a second request
 // for a logo we're about to reuse. Keep the image element (including its
 // decoded pixels or pending request), but take labels and styling from the
 // new view. A single team can appear in several different fixtures.
 function paint(root,html){
  if(!root.replaceChildren||!html.includes('<img')||!root.querySelector('img')){
   root.innerHTML=html
   return
  }
  const selector='.sp-avatar > img,.eng-avatar > img,.avatar > img,span.portrait > img,.rf-photo > img,.nw-photo > img'
  // The same starting URL (including a pending placeholder) can lead to
  // different portraits. Never move an athlete's retry queue to another row.
  const key=img=>JSON.stringify([img.parentElement.classList[0],img.parentElement.classList.contains('sp-crest'),
   img.getAttribute('src'),img.dataset.athlete,img.dataset.person])
  const available=new Map()
  for(const img of root.querySelectorAll(selector)){
   const k=key(img)
   if(!available.has(k))available.set(k,[])
   available.get(k).push(img)
  }
  if(!available.size){root.innerHTML=html;return}
  const template=document.createElement('template')
  template.innerHTML=html
  const pairs=[]
  for(const slot of template.content.querySelectorAll(selector)){
   const previous=available.get(key(slot))?.shift()
   if(!previous)continue
   const marker=document.createComment('')
   slot.replaceWith(marker)
   pairs.push([marker,previous])
  }
  const next=document.adoptNode(template.content)
  for(const [marker,img] of pairs){
   if(img.classList.contains('ds-ready')&&marker.previousElementSibling){
    const fallback=marker.previousElementSibling
    if(fallback.tagName==='B')fallback.hidden=true
    else fallback.style.visibility='hidden'
   }
   marker.replaceWith(img)
   if(img.dataset.athlete&&img.classList.contains('ds-ready'))Headshots.decorate(img)
  }
  root.replaceChildren(next)
 }
 // Background replies should not interrupt a swipe or scrolling inertia.
 // User actions remain synchronous, and a long scroll cannot stall a feed.
 let lastScroll=-Infinity
 if(typeof window!=='undefined')window.addEventListener?.('scroll',()=>{lastScroll=Date.now()},{passive:true,capture:true})
 function idle(){
  const start=Date.now()
  if(start-lastScroll>=135)return
  return new Promise(resolve=>{
   const check=()=>{
    const now=Date.now(),remaining=Math.min(135-(now-lastScroll),1100-(now-start))
    if(remaining>0)setTimeout(check,remaining)
    else resolve()
   }
   check()
  })
 }
 const strips='.tablewrap,.tabs,.boutlist,.sp-rail,.sp-switch,#sp-teams,.rf-rail,#dkRail'
 const sections='.panel,.sp-player-card,.sp-story,.sp-sub,.sp-stage,.sp-players,#lc-body,.live-catchup section,[data-ticket],[data-key]'
 const heading=n=>n?.querySelector(':scope > .sectiontitle h3,:scope > h3,:scope > summary')?.textContent?.trim()
 const identity=n=>n.id||n.dataset.ticket||n.dataset.key||heading(n)||
  n.querySelector('.sp-name')?.getAttribute('onclick')||n.querySelector('a')?.getAttribute('href')||''
 // Tables can move vertically when a team gets a new leader or injury row.
 // A panel's title is more stable than its ordinal position in the page.
 function list(root,selector,key){
  const keys=new Map(),counts=new Map()
  for(const n of root.querySelectorAll(selector)){
   const name=key(n),i=counts.get(name)||0
   counts.set(name,i+1)
   keys.set(name+'#'+i,n)
  }
  return keys
 }
 const stripKey=n=>n.id||n.classList[0]+'|'+(heading(n.closest('.panel,details'))||'')+'|'+(n.querySelector('th')?.textContent||'')
 const detailKey=n=>identity(n)+'|'+(heading(n.closest('.panel'))||'')
 function scroller(node,rows='tbody > tr'){
  const x=node.scrollLeft,y=node.scrollTop
  let label,offset
  const horizontal=rows==='.sp-game'&&node.scrollWidth>node.clientWidth+1
  const edge=horizontal?'left':'top',end=horizontal?'right':'bottom'
  const key=n=>n.getAttribute('onclick')||n.cells?.[0]?.querySelector?.('.sp-name')?.getAttribute('onclick')||n.cells?.[0]?.textContent?.trim()
  if((horizontal?x:y)>0&&node.getBoundingClientRect){
   const line=node.getBoundingClientRect()[edge]
   for(const row of node.querySelectorAll(rows)){
    const r=row.getBoundingClientRect()
    if(r[end]<=line+1)continue
    offset=r[edge]-line;label=key(row)
    break
   }
  }
  return next=>{
   if(!next)return
   next.scrollLeft=x;next.scrollTop=y
   if(!label)return
   const row=Array.from(next.querySelectorAll(rows)).find(n=>key(n)===label)
   if(!row)return
   const shift=row.getBoundingClientRect()[edge]-next.getBoundingClientRect()[edge]-offset
   if(Math.abs(shift)>1)next[horizontal?'scrollLeft':'scrollTop']+=shift
  }
 }
 // The live article has no fixed height. Anchor a particular play or
 // athlete, so a new scoring play at the top doesn't move the reader.
 function reading(){
  const body=document.getElementById('lc-body')
  if(!body?.getBoundingClientRect||body.hidden)return
  const r=body.getBoundingClientRect()
  if(r.bottom>30&&r.top<window.innerHeight-65)return body
 }
 function recapAnchor(root){
  const body=reading()
  if(!body||!root.contains(body))return
  const line=Math.min(120,window.innerHeight*.25)
  const rect=body.getBoundingClientRect()
  if(rect.top>line||rect.bottom<line)return
  const rows='.lc-story,.lc-now,h3,li,.lc-stamp'
  const key=n=>n.tagName==='LI'?(n.querySelector('p')?.textContent||n.querySelector('div')?.textContent)
   :n.tagName==='H3'?n.textContent:n.className
  const row=Array.from(body.querySelectorAll(rows)).find(n=>n.getBoundingClientRect().bottom>line)
  const name=key(row||body),topic=heading(row?.closest('section'))
  const offset=(row||body).getBoundingClientRect().top
  return ()=>{
   const next=document.getElementById('lc-body')
   if(!next||next.hidden)return
   const match=Array.from(next.querySelectorAll(rows)).find(n=>key(n)===name&&heading(n.closest('section'))===topic)
   const section=topic&&Array.from(next.querySelectorAll('section')).find(n=>heading(n)===topic)
   if(match)return {element:match,offset}
   if(section)return {element:section,offset:Math.min(line,Math.max(0,offset))}
   // A shortened or corrected feed must not strand the reader in the
   // player tables below. Keep the closest available part of the article.
   const r=next.getBoundingClientRect()
   return {element:next,offset:Math.max(rect.top,Math.min(0,window.innerHeight*.55-r.height))}
  }
 }
 function capture(root,scope){
  if(!root?.getBoundingClientRect||typeof window==='undefined')return
  if(scope!==undefined){
   const prev=scopes.get(root)
   scopes.set(root,scope)
   if(!scope||prev!==scope)return
  }
  const dialog=root.tagName==='DIALOG',top=dialog?root.scrollTop:window.scrollY
  const open=new Set()
  for(const [k,n] of list(root,'details',detailKey))if(n.open)open.add(k)
  const bars=new Map()
  for(const [k,n] of list(root,strips,stripKey))if(n.scrollTop||n.scrollLeft)bars.set(k,scroller(n))
  const focused=document.activeElement
  const focusKey=n=>n.id||n.getAttribute('onclick')||n.getAttribute('onchange')||n.getAttribute('aria-label')
  const retain=root.contains(focused)&&focused.matches('input,select,button,textarea')&&focusKey(focused)
  const selection=retain&&focused.selectionStart!=null?[focused.selectionStart,focused.selectionEnd]:null
  // On pages with changing heights above the viewport, anchor the visible
  // section under the reader instead of preserving only the raw pixel count.
  const article=!dialog&&recapAnchor(root)
  let anchor,offset
  if(!article&&top>1&&document.elementFromPoint){
   const box=root.getBoundingClientRect()
   const hit=document.elementFromPoint(box.left+box.width*.55,dialog?box.top+Math.min(126,box.height*.35):Math.min(158,window.innerHeight*.28))
   const part=hit?.closest(sections)
   if(part&&root.contains(part)&&identity(part)){
    for(const [k,n] of list(root,sections,identity))if(n===part){anchor=k;offset=n.getBoundingClientRect().top;break}
   }
  }
  return ()=>{
   if(open.size)for(const [k,n] of list(root,'details',detailKey))if(open.has(k))n.open=true
   if(bars.size)for(const [k,n] of list(root,strips,stripKey))bars.get(k)?.(n)
   if(retain&&!focused.isConnected){
    const next=focused.id?document.getElementById(focused.id):Array.from(root.querySelectorAll(focused.tagName)).find(n=>focusKey(n)===retain)
    if(next&&root.contains(next)){
     next.focus({preventScroll:true})
     if(selection&&next.setSelectionRange)next.setSelectionRange(...selection)
    }
   }
   const now=()=>dialog?root.scrollTop:window.scrollY
   const move=y=>{
    if(Math.abs(now()-y)<.5)return
    if(dialog)root.scrollTop=y
    else window.scrollTo({top:y,behavior:'instant'})
   }
   const articleRow=article&&article()
   if(articleRow)offset=articleRow.offset
   const section=articleRow?.element||(anchor&&list(root,sections,identity).get(anchor))
   if(!section){move(top);return}
   const align=()=>move(now()+section.getBoundingClientRect().top-offset)
   align()
   // Help labels are decorated by a MutationObserver. Settle that layout
   // before paint only if the reader hasn't already moved on.
   const at=now()
   queueMicrotask(()=>{if(section.isConnected&&now()===at)align()})
  }
 }
 function reveal(node){
  if(!node?.getBoundingClientRect||window.innerWidth>=930)return
  const rect=node.getBoundingClientRect()
  // Don't slide a score or result to the very top when it's already in view.
  if(rect.top>=-16&&rect.top<=window.innerHeight-215)return
  node.scrollIntoView({block:'start',behavior:'instant'})
 }
 return {capture,scroller,reveal,paint,idle,reading,remember:(node,key)=>scopes.set(node,key)}
})()
