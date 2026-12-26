// Resolve only bundled athletes. Never use a caller-supplied URL or search term.
const AthletePhoto=(()=>{
 const index=new Map(),cache=new Map()
 const compact=x=>String(x||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]/gi,'').toLowerCase()
 const validLeague=league=>league==='ufc'||sportLeagues.some(c=>c.id===league)
 const source=async (league,id)=>{
  if(!validLeague(league)||!/^[-\w]{1,60}$/.test(id))return null
  if(!index.has(league)){
   const build=async()=>{
    const players=new Map(),names=new Map()
    const input=league==='ufc'?['history','roster']:['players-seed/'+league,'solo-seed/'+league]
    for(const path of input){
     if(!files[path])continue
     const data=await base(path)
     for(const x of data.fighters||data.players||[]){
      const id=String(x.uid||x.id||'')
      if(!id||!x.name)continue
      const old=players.get(id)
      if(old)continue
      const name=compact(x.name)
      names.set(name,(names.get(name)||0)+1)
      players.set(id,{id,name:x.name,dob:x.dob,photo:x.photo})
     }
    }
    for(const player of players.values())player.unique=names.get(compact(player.name))===1
    return players
   }
   if(index.size>=4)index.delete(index.keys().next().value)
   index.set(league,build().catch(()=>{index.delete(league);return new Map()}))
  }
  return (await index.get(league)).get(id)||null
 }
 const read=async url=>{
  const res=await fetch(url,{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(5000)})
  if(!res.ok||res.redirected||Number(res.headers.get('content-length'))>2000000)return null
  return res.json()
 }
 async function directory(league,player){
  const sport=league==='ufc'?'mma':sportLeagues.find(c=>c.id===league)?.sport
  if(!player.unique||!sport)return null
  if(league==='ufc'&&!player.dob)return null
  const data=await read('https://site.web.api.espn.com/apis/search/v2?query='+encodeURIComponent(player.name)+'&limit=12&type=player')
  const rows=data?.results?.find(r=>r.type==='player')?.contents||[]
  const matches=rows.filter(x=>x.sport===sport&&compact(x.displayName)===compact(player.name)&&/~a:\d+$/.test(x.uid))
  if(matches.length!==1)return null
  const x=matches[0],key=x.uid.split('~a:').pop()
  if(league==='ufc'){
   const bio=await read('https://sports.core.api.espn.com/v2/sports/mma/athletes/'+key)
   if(String(bio?.id)!==key||compact(bio.displayName)!==compact(player.name)||
      bio.dateOfBirth?.slice(0,10)!==player.dob)return null
   return 'https://a.espncdn.com/i/headshots/mma/players/full/'+key+'.png'
  }
  // Local boxing and CFL identifiers cannot be substituted for ESPN athlete IDs.
  if(league==='cfl'||league!=='boxing'&&key!==player.id)return null
  const href=x.image?.default||x.headshot?.href
  return typeof href==='string'&&/^https:\/\/a\.espncdn\.com\/i\/headshots\/[a-z0-9-]+\/players\/(?:full\/)?\d+\.(?:png|jpe?g)(?:\?[^#]*)?$/i.test(href)&&
   href.split('?')[0].split('/').pop().split('.')[0]===key?href:null
 }
 async function find(league,id){
  const key=league+'/'+id
  const old=cache.get(key)
  if(old?.until>Date.now())return old.value
  if(!validLeague(league))return null
  const lookup=async()=>{
   if(league==='collegebase'||league==='lacrosse'){
    const link=await SchoolPortraits.find(league,id)
    if(link||id.startsWith('school-'))return link
   }
   const player=await source(league,id)
   if(!player)return null
   if(league==='ufc'){
    const matched=await ArchivePortrait.find(id)
    if(matched)return 'https://a.espncdn.com/i/headshots/mma/players/full/'+matched+'.png'
   }
   return directory(league,player)
  }
  if(cache.size>256)cache.delete(cache.keys().next().value)
  const value=lookup().catch(()=>null)
  cache.set(key,{until:Date.now()+600000,value})
  return value
 }
 async function image(league,id){
  const url=await find(league,id)
  if(url){
   try{
    const res=await fetch(url,{redirect:'error',credentials:'omit',signal:AbortSignal.timeout(6000)})
    const mime=res.headers.get('content-type')?.split(';')[0].toLowerCase()
    if(res.ok&&!res.redirected&&['image/png','image/jpeg','image/webp','image/avif'].includes(mime)&&Number(res.headers.get('content-length'))<6000000){
     return response(res.body,mime,200,'private, max-age=86400')
    }
   }catch{}
  }
  return response('','text/plain',404,'private, max-age=600')
 }
 const enabled=env=>!!(env.FIGHTLAB_PORTRAIT_KEY&&env.FIGHTLAB_PORTRAIT_MODEL&&Number(env.FIGHTLAB_PORTRAIT_DAILY_LIMIT)>0)
 async function art(req,env,league,id,account,owner){
  if(!account||!owner||req.headers.get('X-FightLab-Owner')!==owner||req.headers.get('X-FightLab-Account')!==account||!enabled(env))return json({},404)
  const x=await source(league,id)
  if(!x?.unique||compact((await req.json()).name)!==compact(x.name))return json({},404)
  return (await PortraitArt.get(env,league,id,x))||json({},404)
 }
 return {source,find,image,art,enabled}
})()
