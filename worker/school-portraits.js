// Resolve only IDs in the immutable roster compiled into this build. Profile
// URLs and image hosts never come from the client or a saved user record.
const SchoolPortraits=(()=>{
 const sports={collegebase:'baseball',lacrosse:'mens-lacrosse'}
 const roster=new Map(),recent=new Map()
 const origins={
  "collegebase": {
    "60": "arizonawildcats.com",
    "65": "calbears.com",
    "72": "seminoles.com",
    "75": "floridagators.com",
    "76": "gousfbulls.com",
    "78": "georgiadogs.com",
    "83": "gocards.com",
    "84": "wkusports.com",
    "87": "umterps.com",
    "88": "msuspartans.com",
    "89": "mgoblue.com",
    "93": "goduke.com",
    "94": "ecupirates.com",
    "95": "gopack.com",
    "96": "goheels.com",
    "108": "ohiostatebuckeyes.com",
    "110": "okstate.com",
    "112": "soonersports.com",
    "113": "osubeavers.com",
    "126": "texaslonghorns.com",
    "129": "jmusports.com",
    "133": "gohuskies.com",
    "136": "wvusports.com",
    "138": "gseagles.com",
    "146": "goccusports.com",
    "150": "hailstate.com",
    "163": "fausports.com",
    "199": "utsports.com",
    "201": "texastech.com"
  },
  "lacrosse": {
    "48": "bluehens.com",
    "104": "goterriers.com",
    "120": "umterps.com",
    "150": "goduke.com",
    "153": "goheels.com",
    "159": "dartmouthsports.com",
    "163": "goprincetontigers.com",
    "164": "scarletknights.com",
    "183": "cuse.com",
    "194": "ohiostatebuckeyes.com",
    "225": "brownbears.com",
    "254": "utahutes.com",
    "257": "richmondspiders.com",
    "269": "gomarquette.com",
    "349": "goarmywestpoint.com",
    "2005": "goairforcefalcons.com",
    "2083": "bucknellbison.com",
    "2172": "denverpioneers.com",
    "2182": "drexeldragons.com",
    "2329": "lehighsports.com",
    "2349": "goriverhawks.com",
    "2382": "mercerbears.com",
    "2529": "sacredheartpioneers.com",
    "2599": "redstormsports.com",
    "2619": "stonybrookathletics.com"
  }
}
 async function athlete(league,id){
  if(typeof league!=='string'||!Object.hasOwn(sports,league)||typeof id!=='string'||!/^school-\d{1,9}-\d{1,12}$/.test(id))return null
  if(!roster.has(league)){
   const data=await base('players-seed/'+league),players=new Map()
   for(const p of data.players||[]){
    const parts=/^school-(\d+)-(\d+)$/.exec(p.id)
    if(!parts||!p.name||parts[1]!==p.teamId||!Object.hasOwn(origins[league],p.teamId))continue
    const root='https://'+origins[league][p.teamId]
    const prefix=root+'/sports/'+sports[league]+'/roster/'
    if(!p.link?.startsWith(prefix)||!new RegExp('^[a-z0-9-]+/'+parts[2]+'$').test(p.link.slice(prefix.length)))continue
    players.set(p.id,players.has(p.id)?null:{root,link:p.link,name:p.name})
   }
   roster.set(league,players)
  }
  return roster.get(league).get(id)
 }
 const decode=s=>s.replace(/&(?:amp|#38);/gi,'&').replace(/&(?:apos|#39|#x27|#8217);/gi,"'").replace(/&(?:nbsp|#160);/gi,' ')
 const clean=s=>decode(String(s||'')).normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g,'')
 function attrs(tag){
  const d=Object.create(null)
  for(const [,key,a,b] of tag.matchAll(/\s([a-z0-9_:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi))d[key.toLowerCase()]=decode(a??b)
  return d
 }
 function imagePath(link,root){
  if(!link||link.length>2048)return null
  try{
   let u=new URL(link,root)
   // An image resizer may encode the official, unmodified image URL.
   // Only inspect the string. Never contact the resizer or accept its host.
   if(u.searchParams.has('url'))u=new URL(u.searchParams.get('url'),root)
   if(u.origin!==root||u.username||u.password||u.hash)return null
   if(!/^\/images\/[a-z0-9_.+%/-]+\.(?:png|jpe?g|webp|avif)$/i.test(u.pathname))return null
   const path=decodeURIComponent(u.pathname).toLowerCase()
   if(/(?:\.{2}|[\\?#%]|logo|sponsor|banner|placeholder|default|no[_ -]?(?:image|photo)|team[_ -]?photo|silhouette|favicon|generic|action[_ -]?shot)/.test(path))return null
   u.search=''
   return u.href
  }catch{return null}
 }
 function discover(html,p){
  const target=clean(p.name)
  if(target.length<4)return null
  const body=html.replace(/<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,' ')
  const meta=Object.create(null),matched=new Set()
  const pageTitle=body.match(/<title[^>]*>([^<]{1,400})<\/title>/i)?.[1]
  for(const [tag] of body.matchAll(/<meta\s[^<>]{1,4200}>/gi)){
   const a=attrs(tag),key=(a.property||a.name||'').toLowerCase()
   if(a.content)meta[key]=a.content
  }
  const titles=[pageTitle,meta['og:title']].filter(Boolean)
  if(!titles.length||!titles.every(t=>clean(t.trim().split(/\s+[|–—-]\s+/)[0])===target))return null
  for(const [tag] of body.matchAll(/<img\s[^<>]{1,4200}>/gi)){
   const a=attrs(tag)
   if(clean((a.alt||'').replace(/^(?:portrait|headshot|photo) of | (?:portrait|headshot)$/gi,''))!==target)continue
   const url=imagePath(a['data-src']||a['data-original']||a.src,p.root)
   if(url)matched.add(url)
  }
  const og=imagePath(meta['og:image']||meta['og:image:url'],p.root)
  if(og&&meta['og:image:alt']&&clean(meta['og:image:alt'])!==target&&matched.has(og))return null
  if(og&&(matched.has(og)||clean(meta['og:image:alt'])===target&&matched.size===0))return og
  return matched.size===1?[...matched][0]:null
 }
 async function page(res){
  if(!res.body||!/^text\/html\b/i.test(res.headers.get('content-type')||'')||Number(res.headers.get('content-length'))>1500000)return null
  const reader=res.body.getReader(),decoder=new TextDecoder()
  let html='',size=0
  while(true){
   const item=await reader.read()
   if(item.done)return html+decoder.decode()
   size+=item.value.byteLength
   if(size>1500000){await reader.cancel();return null}
   html+=decoder.decode(item.value,{stream:true})
  }
 }
 async function request(p){
  const options={redirect:'manual',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(5200)}
  const res=await fetch(p.link,options)
  if(res.status!==200||res.redirected||res.url&&res.url!==p.link)return null
  const html=await page(res),url=html&&discover(html,p)
  if(!url)return null
  const image=await fetch(url,{...options,method:'HEAD'})
  if(image.status!==200||image.redirected||image.url&&image.url!==url)return null
  const type=(image.headers.get('content-type')||'').split(';')[0].trim()
  const length=image.headers.get('content-length')
  if(!/^image\/(?:jpeg|png|webp|avif)$/i.test(type)||length!=null&&!(+length>0&&+length<=8000000))return null
  return url
 }
 async function find(league,id){
  try{
   const p=await athlete(league,id)
   if(!p)return null
   const cached=recent.get(p.link)
   if(cached&&Date.now()<cached.until)return cached.url
   const url=await request(p).catch(()=>null)
   if(recent.size>=256)recent.delete(recent.keys().next().value)
   recent.set(p.link,{url,until:Date.now()+(url?3600000:300000)})
   return url
  }catch{return null}
 }
 return {find}
})()
