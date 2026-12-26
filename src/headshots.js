// A headshot belongs to a competition and an athlete, never a display name alone.
const Headshots=(()=>{
 const routes={ufc:'mma',nfl:'nfl',nba:'nba',mlb:'mlb',nhl:'nhl',wnba:'wnba',cfb:'college-football',
  cbb:'mens-college-basketball',wcbb:'womens-college-basketball',atp:'tennis',wta:'tennis',pga:'golf',lpga:'golf',
  eur:'golf',liv:'golf',f1:'f1',indycar:'rpm',nascar:'rpm',ipl:'cricket',bbl:'cricket'}
 for(const c of sportLeagues)if(c.kind==='soccer')routes[c.id]='soccer'
 const aiReady=()=>document.documentElement?.dataset?.portraitArt==='on'
 const keyOk=id=>/^[-\w]{1,60}$/.test(id)
 const generated=path=>path.startsWith('/illustrations/')||path.startsWith('blob:')
 const recent=new Map(),pending=new Map()
 function candidates(league,x){
  const paths=[],id=String(x.id??''),provider=league==='ufc'?String(x.espn||''):id
  const push=url=>{if(url&&!paths.includes(url))paths.push(url)}
  const numeric=/^\d{1,10}$/.test(provider)
  if(league==='ufc'&&numeric)push('/portraits/'+provider+'.webp')
  for(const src of [x.photo,x.current?.image,x.alternatePhoto]){
   if(typeof src!=='string'||!/^https:\/\/[^/]+\//i.test(src)||/\/teamlogos?\//i.test(src))continue
   const subject=/\/headshots\/([^/]+)\/players\/(?:full\/)?(\d+)\./i.exec(src)
   if(/\/(?:default-player|placeholder|silhouette|no[-_]?image)[^/]*$/i.test(src))continue
   if(subject){
    if(numeric&&subject[2]!==provider&&league!=='boxing')continue
    const kind=subject[1].toLowerCase()
    if(routes[league]&&kind!==routes[league]&&!(league==='nfl'&&kind==='college-football'))continue
   }
   push(src)
  }
  if(routes[league]&&numeric&&league!=='ufc')push('https://a.espncdn.com/i/headshots/'+routes[league]+'/players/full/'+provider+'.png')
  if(keyOk(id)&&!['cfl'].includes(league)&&!(league==='ufc'&&numeric))push('/athlete-photo/'+league+'/'+id)
  const key=league+'-'+id
  if(Object.hasOwn(illustrations,key)&&norm(illustrations[key])===norm(x.name))push('/illustrations/'+key+'.webp')
  return paths
 }
 function img(league,x,eager=false){
  const key=String(x.id??''),q=candidates(league,x)
  const art=aiReady()&&keyOk(key)&&x.name?league+'/'+key:''
  if(!q.length&&!art)return ''
  // A transparent pixel lets lazy loading defer uncached requests until the row scrolls into view.
  const first=q.shift()||'data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs='
  return '<img class="fl-athlete" loading="'+(eager?'eager':'lazy')+'" decoding="async" referrerpolicy="no-referrer" alt="" data-athlete="'+esc(league+'/'+key)+'" data-person="'+esc(x.name||'Athlete')+
   '" data-art="'+esc(art)+'" data-rest="'+esc(JSON.stringify(q))+'" onload="Headshots.ready(this)" onerror="Headshots.fail(this)" src="'+esc(first)+'">'
 }
 function ready(el){
  if(el.naturalWidth<24||el.naturalHeight<24||el.naturalWidth>el.naturalHeight*3)return fail(el)
  const url=el.getAttribute('src'),ai=generated(url),holder=el.parentElement
  if(!holder)return
  el.classList.add('ds-ready')
  const prev=el.previousElementSibling
  if(prev){prev.hidden=true;prev.style.visibility='hidden'}
  if(ai){
   holder.classList.add('fl-illustration')
   holder.title=el.dataset.person+' · AI-generated likeness'
   holder.removeAttribute('aria-hidden')
   el.alt=holder.title
  }
  if(url.startsWith('blob:'))URL.revokeObjectURL(url)
 }
 async function artwork(path,name){
  const res=await fetch('/api/portrait-art/'+path,{method:'POST',redirect:'error',
   headers:{'Content-Type':'application/json','X-FightLab-Account':accountId,'X-FightLab-Owner':ownerKey},
   body:JSON.stringify({name})})
  if(!res.ok||res.headers.get('X-FightLab-Portrait')!=='ai-generated'||res.headers.get('Content-Type')!=='image/webp')return null
  return res.blob()
 }
 async function fail(el){
  const src=el.getAttribute('src')||''
  if(src.startsWith('blob:'))URL.revokeObjectURL(src)
  const q=JSON.parse(el.dataset.rest||'[]')
  if(q.length){
   const next=q.shift()
   el.dataset.rest=JSON.stringify(q)
   el.src=next
   return
  }
  const path=el.dataset.art
  if(path&&aiReady()&&el.isConnected){
   el.dataset.art=''
   const key=path+'/'+el.dataset.person
   if(!(recent.get(key)>Date.now())){
    if(!pending.has(key))pending.set(key,artwork(path,el.dataset.person).catch(()=>null).finally(()=>pending.delete(key)))
    const blob=await pending.get(key)
    if(blob&&el.isConnected){el.src=URL.createObjectURL(blob);return}
    if(!blob){
     if(recent.size>=500)recent.delete(recent.keys().next().value)
     recent.set(key,Date.now()+3600000)
    }
   }
  }
  el.remove()
 }
 function tag(league,x,opts={}){
  return x?img(league,{...x,alternatePhoto:opts.src},!opts.lazy):''
 }
 return {img,ready,fail,candidates,tag,decorate:ready}
})()
const AthletePortraits=Headshots
