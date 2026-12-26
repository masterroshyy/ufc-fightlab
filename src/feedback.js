// The account comes from the signed session. The server independently enforces both roles.
const Feedback=(()=>{
 const kinds={bug:'Bug report',suggestion:'Suggestion'}
 const states={new:'New',reviewing:'Reviewing',resolved:'Resolved'}
 const tabs={board:'Scoreboard',players:'Athletes',teams:'Standings',sim:'Simulator',odds:'Odds tracker',bets:'My bets',news:'News',report:'Model report'}
 const sections={card:'Fight card',sim:'Simulator',roster:'Roster',markets:'Odds tracker',movement:'Line movement',journal:'Journal',plays:'Top plays',picks:'Card picks',optimizer:'Profit Optimizer',calculator:'Bet slip',hedge:'Hedge saver',ideas:'Ideas',news:'News',recap:'Recap',other:'Other promotions',audit:'Model report'}
 const art={
  note:'M20.5 14.5a3 3 0 0 1-3 3h-8l-6 4V6a3 3 0 0 1 3-3h11a3 3 0 0 1 3 3ZM8 8h8m-8 4h5',
  inbox:'M3 12l3-8h12l3 8v7a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1ZM3 12h5l2 3h4l2-3h5',
  bug:'M8 8V7a4 4 0 0 1 8 0v1M6 8h12v7a6 6 0 0 1-12 0ZM12 12v9M6 10 3 7m3 7H2m4 3-3 3m15-10 3-3m-3 7h4m-4 3 3 3',
  suggestion:'M9 17c0-4-4-4-4-8a7 7 0 0 1 14 0c0 4-4 4-4 8ZM10 21h4',
  done:'M4 12l5 5L20 6'
 }
 const glyph=name=>`<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${art[name]}"/></svg>`
 // Only known app destinations are shared or linked. Never pass URLs, searches or saved bets.
 function destination(route){
  if(!route)route='card'
  if(typeof route!=='string'||route.length>200)return
  const [section,id,tab,game,extra]=route.split('/')
  if(extra!==undefined)return
  if(section==='sport'||section==='irl'){
   const league=section==='irl'&&id==='ufc'?'UFC':sportLeagues.find(x=>x.id===id)?.label
   if(!league)return
   if(section==='irl')return {page:league+' · Results archive',route:'irl/'+id}
   const key=tab||'board'
   if(!Object.hasOwn(tabs,key))return
   const suffix=key==='board'&&/^\d{1,18}$/.test(game)?'/'+game:''
   return {page:league+' · '+tabs[key],route:'sport/'+id+'/'+key+suffix}
  }
  if(!Object.hasOwn(sections,section))return
  const detail=/^(picks\/\d{1,12}|sim\/[a-z0-9]{16}\/[a-z0-9]{16})$/.test(route)
  return {page:'UFC · '+sections[section],route:detail?route:section}
 }
 let trigger,dialog,reviewer,sending=false,loading=false,saving=false,attempt=null,items=[],revision=0
 const find=selector=>dialog.querySelector(selector)
 const title=(name,aux='')=>`<div class="fb-head"><h2 id="fb-title">${name}</h2>${aux}<button type="button" class="fb-icon" aria-label="Close" data-dismiss>${icon('x',21)}</button></div>`
 function badge(n){
  const count=trigger.querySelector('b')
  count.textContent=n>99?'99+':String(n)
  count.hidden=!n
  trigger.setAttribute('aria-label','Feedback inbox'+(n?', '+n+' new':''))
 }
 async function summary(){
  if(document.hidden||dialog.open||loading||saving)return
  const token=++revision
  try{
   const {newCount}=await api('feedback?summary=1')
   if(token===revision&&Number.isInteger(newCount))badge(newCount)
  }catch{} // Opening the inbox always fetches the full list and surfaces any error.
 }
 function compose(surface){
  if(sending)return
  const ctx=destination(location.hash.slice(1))||{page:'Dashboard',route:''}
  if(surface)ctx.page+=' · '+surface
  const retry=attempt?.route===ctx.route&&attempt.page===ctx.page?attempt:null
  dialog.innerHTML=title('Send feedback')+`
   <form class="fb-compose">
    <div class="fb-context">${icon('pin',17)}<span>${esc(ctx.page)}</span></div>
    <fieldset><legend>Feedback type</legend><div class="fb-types">
     ${Object.entries(kinds).map(([value,name])=>`<label><input type="radio" name="type" value="${value}" ${(retry?.type||'bug')===value?'checked':''}>${glyph(value)}${name}</label>`).join('')}
    </div></fieldset>
    <label class="fb-caption" for="fb-message">Details <span id="fb-count"></span></label>
    <textarea id="fb-message" name="message" required maxlength="3000" rows="5" aria-describedby="fb-hint"></textarea>
    <p id="fb-hint">SysAdmin will receive your message and the page shown above.</p>
    <p class="fb-error" role="alert"></p>
    <div class="fb-actions"><button type="button" class="fb-clear" data-dismiss>Cancel</button><button class="btn primary" type="submit">Send feedback</button></div>
   </form>`
  const form=find('form'),field=find('textarea'),button=find('[type=submit]'),error=find('.fb-error')
  field.value=retry?.message||''
  function update(){
   field.placeholder=form.elements.type.value==='bug'?'What happened? What did you expect?':'What would you change and how would it help?'
   find('#fb-count').textContent=field.value.length.toLocaleString()+' / 3,000'
   button.disabled=!field.value.trim()||sending
  }
  form.oninput=()=>{error.textContent='';update()}
  update()
  form.onsubmit=async e=>{
   e.preventDefault()
   if(sending||!field.value.trim())return
   const payload={...ctx,type:form.elements.type.value,message:field.value.trim()}
   if(!attempt||Object.keys(payload).some(k=>attempt[k]!==payload[k]))attempt={...payload,id:crypto.randomUUID()}
   sending=true
   button.disabled=field.disabled=find('fieldset').disabled=true
   button.textContent='Sending…'
   error.textContent=''
   try{
    const result=await api('feedback',attempt)
    if(!result.ok||result.id!==attempt.id)throw Error()
    attempt=null
    dialog.innerHTML=`<div class="fb-confirm"><span>${glyph('done')}</span><h2 id="fb-title">Sent to SysAdmin</h2><p>Your ${kinds[payload.type].toLowerCase()} is in the feedback inbox.</p><button type="button" class="btn primary" data-dismiss>Done</button></div>`
    if(dialog.open)find('button').focus()
    else notify('Feedback sent to SysAdmin.')
   }catch(err){
    button.disabled=field.disabled=find('fieldset').disabled=false
    button.textContent='Try again'
    error.textContent=err.message?.includes('inbox is full')?err.message:'Couldn’t confirm delivery. Your message is still here. Please try again.'
    if(!dialog.open)notify('Couldn’t confirm delivery. Open Feedback to retry.')
   }finally{sending=false}
  }
 }
 const authorName=item=>item.author==='zach'?'Zach':'Chris'
 function card(item){
  const {id,type,createdAt,status,message,page,route}=item
  const link=route&&destination(route)
  const day=new Date(createdAt).toLocaleString(undefined,{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'})
  return `<article class="fb-item">
    <div class="fb-row">
     <strong class="fb-kind ${type==='bug'?'fb-bug':''}">${glyph(type==='bug'?'bug':'suggestion')}${esc(kinds[type])} · ${authorName(item)}</strong>
     <select data-report="${esc(id)}" data-status="${esc(status)}" aria-label="Status for ${esc(page)} · ${esc(day)}" ${saving||loading?'disabled':''}>${opts(Object.entries(states),status)}</select>
    </div>
    <p class="fb-content" dir="auto">${esc(message)}</p>
    <div class="fb-meta">${link?`<a href="#${esc(link.route)}" title="Open this page in FightLab">${esc(page)}</a>`:`<span>${esc(page)}</span>`}<time datetime="${esc(createdAt)}">${esc(day)}</time></div>
   </article>`
 }
 function list(){
  const type=find('#fb-type').value,status=find('#fb-status').value,query=find('[type=search]').value.trim().toLowerCase()
  const filtered=items.filter(x=>(!type||x.type===type)&&(!status||x.status===status)&&(!query||(authorName(x)+' '+x.page+' '+x.message).toLowerCase().includes(query)))
  const fresh=items.filter(x=>x.status==='new').length
  badge(fresh)
  find('.fb-counts').textContent=fresh+' new · '+(filtered.length===items.length?items.length+' total':filtered.length+' of '+items.length+' shown')
  find('.fb-items').innerHTML=filtered.length?filtered.map(card).join(''):
   items.length?'<div class="fb-empty">No matches found.<button type="button" data-reset>Clear filters</button></div>':
   `<div class="fb-empty">${glyph('inbox')}<strong>No feedback yet</strong><p>Bug reports and suggestions will appear here.</p></div>`
 }
 function busy(value){
  find('[data-refresh]').disabled=value
  dialog.querySelectorAll('[data-report]').forEach(x=>x.disabled=value)
 }
 async function refresh(){
  if(loading||saving)return
  revision++
  loading=true
  busy(true)
  const error=find('.fb-error')
  error.textContent=''
  find('.fb-counts').textContent='Checking for feedback…'
  try{
   const result=await api('feedback')
   if(!Array.isArray(result.items))throw Error()
   items=result.items
   list()
  }catch{
   find('.fb-counts').textContent=items.length?'Showing previously loaded feedback':''
   error.textContent='Couldn’t load feedback. Select Refresh to try again.'
  }finally{loading=false;busy(false)}
 }
 async function changeStatus(input){
  if(saving||loading)return
  const id=input.dataset.report,status=input.value
  saving=true
  busy(true)
  const error=find('.fb-error')
  error.textContent=''
  try{
   const result=await api('feedback/status',{id,status})
   if(!result.ok||result.item?.id!==id)throw Error()
   items=items.map(x=>x.id===id?result.item:x)
   list()
  }catch{
   input.value=input.dataset.status
   error.textContent='Couldn’t confirm the status change. Refresh and try again.'
  }finally{
   saving=false
   busy(false)
   if(dialog.open){
    const selector=Array.from(dialog.querySelectorAll('[data-report]')).find(s=>s.dataset.report===id)
    ;(selector||find('#fb-status')).focus({preventScroll:true})
   }
  }
 }
 function inbox(){
  if(loading||saving)return
  dialog.innerHTML=`<section class="fb-toolbar">
    ${title('Feedback inbox',`<button type="button" class="fb-icon" title="Refresh" aria-label="Refresh feedback" data-refresh>${icon('sync',19)}</button>`)}
    <p class="fb-counts" role="status"></p>
    <div class="fb-filters">
     <label>${icon('search',18)}<input type="search" aria-label="Search feedback" placeholder="Search feedback"></label>
     <select id="fb-type" aria-label="Filter by type">${opts([['','All types'],...Object.entries(kinds)],'')}</select>
     <select id="fb-status" aria-label="Filter by status">${opts([['','All statuses'],...Object.entries(states)],'')}</select>
    </div>
    <p class="fb-error" role="alert"></p>
   </section><div class="fb-items"></div>`
  find('[data-refresh]').onclick=refresh
  find('.fb-filters').oninput=()=>{dialog.scrollTop=0;list()}
  find('.fb-items').onchange=e=>{if(e.target.matches('[data-report]'))changeStatus(e.target)}
  if(items.length)list()
  refresh()
 }
 function open(surface=''){
  if(dialog.open)return
  if(reviewer)inbox()
  else compose(surface)
  dialog.showModal()
  dialog.scrollTop=0
 }
 function init(){
  if(typeof document==='undefined'||!document.createElement||!['triage','chris','zach'].includes(accountId))return
  trigger=el('fl-feedback')
  dialog=el('fl-feedback-dialog')
  if(!trigger||!dialog||!trigger.hidden)return
  reviewer=accountId==='triage'
  dialog.classList.toggle('fb-inbox',reviewer)
  dialog.setAttribute('aria-labelledby','fb-title')
  trigger.innerHTML=reviewer?glyph('inbox')+'<span>Feedback inbox</span><b hidden></b>':glyph('note')+'Feedback'
  trigger.setAttribute('aria-label',reviewer?'Feedback inbox':'Feedback')
  trigger.setAttribute('aria-haspopup','dialog')
  trigger.hidden=false
  trigger.onclick=()=>open()
  dialog.addEventListener('click',e=>{
   if(e.target.closest('[data-dismiss],a[href]'))dialog.close()
   if(e.target.closest('[data-reset]')){
    find('.fb-filters').querySelectorAll('input,select').forEach(node=>node.value='')
    list()
    find('[type=search]').focus()
   }
   if(e.target===dialog){
    const r=dialog.getBoundingClientRect()
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()
   }
  })
  if(reviewer){
   summary()
   setInterval(summary,120000)
   document.addEventListener('visibilitychange',summary)
  }else{
   // Native dialogs cover the floating control. Offer feedback from an open detail or guide too.
   const addShortcut=(bar,surface)=>{
    if(!bar||bar.querySelector('.fb-shortcut'))return
    const button=document.createElement('button')
    button.type='button';button.className='fb-shortcut';button.title='Feedback';button.setAttribute('aria-label','Send feedback')
    button.innerHTML=glyph('note')
    button.onclick=()=>open(surface)
    bar.insertBefore(button,bar.lastElementChild)
   }
   addShortcut(document.querySelector('#fh-dictionary .fh-flex'),'Guide')
   if(modal&&typeof MutationObserver!=='undefined')new MutationObserver(()=>addShortcut(modal.querySelector('.sectiontitle.sticky'),'Detail view')).observe(modal,{childList:true})
  }
 }
 return {init}
})()
