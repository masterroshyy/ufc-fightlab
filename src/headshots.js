// A headshot belongs to a competition and an athlete, never a display name alone.
const Headshots=(()=>{
 const routes={ufc:'mma',nfl:'nfl',nba:'nba',mlb:'mlb',nhl:'nhl',wnba:'wnba',cfb:'college-football',
  cbb:'mens-college-basketball',wcbb:'womens-college-basketball',atp:'tennis',wta:'tennis',pga:'golf',lpga:'golf',
  eur:'golf',liv:'golf',f1:'f1',indycar:'rpm',nascar:'rpm',ipl:'cricket',bbl:'cricket'}
 for(const c of sportLeagues)if(c.kind==='soccer')routes[c.id]='soccer'
 const localUFC=new Set(extras.localPortraits)
 const aiReady=()=>document.documentElement?.dataset?.portraitArt==='on'
 const keyOk=id=>/^[-\w]{1,60}$/.test(id)
 const generated=path=>path.startsWith('/illustrations/')||path.startsWith('blob:')
 const recent=new Map(),pending=new Map()
 // Only memoize a decoded photo for one identity in this tab. Failed
 // probes cool down briefly to prevent a redraw from restarting a full search.
 const successes=new Map(),misses=new Map()
 function remember(map,key,value){
  if(map.size>=1200)map.delete(map.keys().next().value)
  map.set(key,value)
 }
 const keyOf=(path,name)=>JSON.stringify([path,norm(name)])
 function supplied(src,league,provider){
  if(typeof src!=='string'||src.length>1800||!src.startsWith('https://'))return ''
  try{
   const u=new URL(src)
   if(u.username||u.password||u.port||u.hash)return ''
   const path=u.pathname
   if(/default[-_]?player|logo|placeholder|no[-_]?photo|silhouette|[{}]/i.test(decodeURIComponent(path)))return ''
   if(league==='cfl'&&u.hostname==='content.cfl.ca'){
    const match=/^\/headshots\/(\d+)-headshot-\d+\.webp$/.exec(path)
    return match&&'cfl-'+match[1]===provider?u.href:''
   }
   // Keep calendar thumbnails out of these slots. A 160px full-body
   // poster still decodes successfully but clips faces in the simulator.
   if(!/(^|\.)(espncdn\.com|espn\.com|espncricinfo\.com|cricinfo\.com)$/i.test(u.hostname))return ''
   if(!/\.(?:png|webp|jpe?g|avif)$/i.test(path))return ''
   if(/\/headshots\//i.test(path)){
    const match=/\/headshots\/([^/]+)\/players\/(?:full\/)?(\d+)\./i.exec(path)
    if(!match||match[2]!==provider)return ''
    const allowed=routes[league]===match[1]||league==='nfl'&&match[1]==='college-football'
      ||league==='nba'&&match[1]==='mens-college-basketball'||league==='wnba'&&match[1]==='womens-college-basketball'
      ||league==='rugby'&&match[1]==='rugby'||league==='collegebase'&&match[1]==='college-baseball'
      ||league==='lacrosse'&&match[1]==='lacrosse'
    if(!allowed)return ''
   }else if(!/^\/(?:photo|i\/athletes)\//.test(path))return ''
   return u.href
  }catch{return ''}
 }
 // Official club roster entries matched on full name, club and jersey
 // number. Keep the provider codes scoped to the matching ESPN player.
 function clubPhoto(league,id,x){
  const source=league==='ucl'?'bundesliga':league
  const match=extras.clubPhotos[source]?.[id]
  if(!match||norm(match[0])!==norm(x.name)||x.teamId&&String(x.teamId)!==match[1])return ''
  if(source==='mls')return 'https://images.mlssoccer.com/image/private/w_250,h_250,c_thumb,g_auto,q_auto,f_jpg/mls/'+match[2]
  return 'https://assets.bundesliga.com/player/dfl-obj-'+match[2]+'-dfl-clu-'+match[3]+'-dfl-sea-0001ka-circle.png'
 }
 function candidates(league,x,alternate){
  if(!x||league!=='ufc'&&!sportLeagues.some(c=>c.id===league))return []
  const paths=[],id=String(x.id??''),identity=keyOf(league+'/'+id,x.name)
  // The photo index can disambiguate namesakes independently of market IDs.
  const provider=league==='ufc'?String(extras.archivePhotos?.[id]?.[0]||extras.portraits?.[id]?.[0]||x.espn||''):id
  const push=url=>{if(url&&!paths.includes(url)&&!(misses.get(url)>Date.now()))paths.push(url)}
  const numeric=/^[1-9]\d{0,9}$/.test(provider)
  const ufcSource=league==='ufc'&&numeric?'/portraits/'+provider+'.webp':''
  if(ufcSource&&localUFC.has(provider))push(ufcSource)
  if(id&&x.name)push(successes.get(identity))
  // These profile photos are indexed by UFC Stats ID. Their ESPN pages
  // currently have no usable headshot, even when an ESPN ID exists.
  if(league==='ufc'&&Object.hasOwn(extras.mmaHeadshots,id))push(extras.mmaHeadshots[id])
  if(ufcSource){
   // Use the embedded WebP when available. For the rest, avoid waiting
   // on a proxy timeout before requesting the very same ESPN portrait.
   push('https://a.espncdn.com/i/headshots/mma/players/full/'+provider+'.png')
   push(ufcSource)
  }
  for(const src of [x.photo,x.current?.image,alternate])push(supplied(src,league,provider))
  // Fork (BetLab): only use reference photos indexed for this competition
  // and identity. A matching name alone cannot select a photo.
  const ref=extras.competitionPhotos?.[league]?.[id]
  if(Array.isArray(ref)&&norm(x.name)===norm(ref[0])&&ref[1]?.startsWith('https://'))push(ref[1])
  // Premier League photo codes matched to ESPN by name, club and birthday.
  // Champions League shares the ESPN player IDs. Keep stats on those IDs.
  if(numeric&&(league==='epl'||league==='ucl')){
   const match=extras.premierPhotos[id]
   if(match&&norm(match[0])===norm(x.name))push('https://resources.premierleague.com/premierleague25/photos/players/110x140/'+match[1]+'.png')
  }
  if(numeric&&(league==='mls'||league==='bundesliga'||league==='ucl'))push(clubPhoto(league,id,x))
  // UEFA 2026/27 portraits matched by name, club and shirt number.
  // ESPN shares player IDs across competitions, never across sports here.
  if(numeric&&['ucl','laliga','seriea','ligue1','epl','bundesliga'].includes(league)){
   const match=extras.clubPhotos.ucl?.[id]
   if(match&&String(x.teamId)===match[1]&&norm(x.name)===norm(match[0])){
    push('https://img.uefa.com/imgml/TP/players/1/2027/324x324/'+match[2]+'.jpg')
   }
  }
  // Cross-check the club as well as the ESPN ID and player name. The
  // FotMob roster matches were also verified against the shirt number.
  if(numeric&&x.teamId){
   const soccer=routes[league]==='soccer'
   const source=soccer?'fotmob':league
   if(soccer||league==='ipl'||league==='bbl'){
    const match=extras.clubPhotos?.[source]?.[id]
    if(match&&String(x.teamId)===match[1]&&norm(x.name)===norm(match[0])){
     push(soccer?'https://images.fotmob.com/image_resources/playerimages/'+match[2]+'.png':match[2])
    }
   }
  }
  if(routes[league]&&numeric&&league!=='ufc')push('https://a.espncdn.com/i/headshots/'+routes[league]+'/players/full/'+provider+'.png')
  // Only use the provider resolver after an actual source or ID match was unavailable.
  if(keyOk(id)&&league!=='cfl'&&!(league==='ufc'&&numeric))push('/athlete-photo/'+league+'/'+id)
  const key=league+'-'+id
  if(Object.hasOwn(illustrations,key)&&norm(illustrations[key])===norm(x.name))push('/illustrations/'+key+'.webp')
  return paths
 }
 function tag(league,x,opts={}){
  if(!x)return ''
  const key=String(x.id??''),q=candidates(league,x,opts.src)
  const art=aiReady()&&keyOk(key)&&x.name?league+'/'+key:''
  if(!q.length&&!art)return ''
  const first=q.shift()||'data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs='
  return '<img class="fl-athlete'+(opts.className?' '+esc(opts.className):'')+'" loading="'+(opts.lazy?'lazy':'eager')+'" decoding="async" referrerpolicy="no-referrer" alt="'+esc(opts.alt||'')+'" data-athlete="'+esc(league+'/'+key)+'" data-person="'+esc(x.name||'Athlete')+
   '" data-art="'+esc(art)+'" data-rest="'+esc(JSON.stringify(q))+'" onload="Headshots.ready(this)" onerror="Headshots.fail(this)" src="'+esc(first)+'">'
 }
 function decorate(el){
  const holder=el.parentElement
  if(!holder)return
  const prev=el.previousElementSibling
  if(prev){prev.hidden=true;prev.style.visibility='hidden'}
  if(generated(el.getAttribute('src'))){
   holder.classList.add('fl-illustration')
   holder.title=el.dataset.person+' · AI-generated likeness'
   holder.removeAttribute('aria-hidden')
   el.alt=holder.title
  }
 }
 function ready(el){
  if(el.naturalWidth<24||el.naturalHeight<24||el.naturalWidth>el.naturalHeight*3)return fail(el)
  const url=el.getAttribute('src')
  // Fork (BetLab): a roster pose needs different framing from a portrait.
  // Apply coordinates only to the exact file measured, never to a retry.
  const [league,id]=el.dataset.athlete.split('/')
  const ref=extras.competitionPhotos?.[league]?.[id]
  if(ref?.[2]&&url===ref[1]&&norm(el.dataset.person)===norm(ref[0])&&el.style){
   const [x,y,z]=ref[2]
   el.style.setProperty('--bl-frame','translate('+x+'%,'+y+'%) scale('+z+')')
  }else el.style?.removeProperty?.('--bl-frame')
  if(el.dataset.athlete.startsWith('ufc/')&&!generated(url)&&
     (el.naturalWidth<240||el.naturalHeight<180))return fail(el)
  if(!generated(url)&&!el.dataset.athlete.endsWith('/'))remember(successes,keyOf(el.dataset.athlete,el.dataset.person),url)
  el.classList.add('ds-ready')
  decorate(el)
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
  if(src&&!/^(?:blob:|data:)/.test(src))remember(misses,src,Date.now()+120000)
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
  const prev=el.previousElementSibling
  if(prev){prev.hidden=false;prev.style.visibility=''}
  el.remove()
 }
 return {tag,ready,fail,candidates,decorate}
})()
