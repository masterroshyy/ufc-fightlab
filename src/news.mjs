// Use public syndication and event listings only. Preserve publication dates and source links.
// Never store article HTML. Input can be the bundled snapshot or the last successful refresh.
const promotions={UFC:'https://www.ufc.com/news',ONE:'https://www.onefc.com/news/',PFL:'https://pflmma.com/news',MVP:'https://www.mostvaluablepromotions.com/news/',RIZIN:'https://www.rizin.tv/',KSW:'https://www.kswmma.com/aktualnosci',BKFC:'https://www.bkfc.com/news',OKTAGON:'https://oktagonmma.com/en/news/'}
const feeds=[
 ['UFC','https://www.ufc.com/rss/news','feed','UFC'],
 ['MMA Fighting','https://www.mmafighting.com/rss/index.xml','feed'],
 ['ESPN','https://site.api.espn.com/apis/site/v2/sports/mma/ufc/news?limit=60','espn'],
 ['ONE Championship','https://www.onefc.com/feed/','feed','ONE'],
 ['MVP','https://www.mostvaluablepromotions.com/feed/','feed','MVP'],
 ['PFL',promotions.PFL,'pfl','PFL'],
 ['UFCalendar · schedule','https://www.ufcalendar.com/events','events'],
 ['UFCalendar · results','https://www.ufcalendar.com/results','events'],
 ['MVP · events','https://www.mostvaluablepromotions.com/events/','mvpEvents'],
 ['MMA Fighting · RIZIN','https://www.mmafighting.com/rss/rizin/index.xml','feed'],
 ['MMA Mania · PFL','https://www.mmamania.com/rss/professional-fighters-league-pfl/index.xml','feed'],
 ['MMA Fighting · MVP MMA','https://www.mmafighting.com/rss/mvp-mma/index.xml','feed'],
 ['BKFC',promotions.BKFC,'bkfc','BKFC'],
 ['OKTAGON',promotions.OKTAGON,'okt','OKTAGON'],
 ['KSW',promotions.KSW,'ksw','KSW'],
 ['MMA News','https://www.mmanews.com/rss.xml','feed'],
 ['Cageside Press','https://cagesidepress.com/feed/','feed'],
 ['MMA Mania','https://www.mmamania.com/rss/index.xml','feed'],
 ['MMA Fighting · PFL','https://www.mmafighting.com/rss/pfl/index.xml','feed']
]
const day=86400000
const entities={amp:'&',apos:"'",quot:'"',lt:'<',gt:'>',nbsp:' ',mdash:'—',ndash:'–',lsquo:'‘',rsquo:'’',ldquo:'“',rdquo:'”',hellip:'…',eacute:'é',oacute:'ó',aacute:'á',ouml:'ö',uuml:'ü'}
const decode=s=>String(s||'').replace(/&(#x[a-f0-9]+|#\d+|\w+);/gi,(v,k)=>{if(k[0]!=='#')return entities[k]??v;const n=+('0'+k.slice(1));return n>0&&n<=0x10ffff?String.fromCodePoint(n):''})
const plain=s=>decode(decode(s).replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1').replace(/<[^>]*>/g,' ')).replace(/\s+/g,' ').trim()
const part=(s,re)=>plain(s.match(re)?.[1])
const norm=s=>s.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g,'')
function stableId(x){let n=2166136261;for(const c of x)n=Math.imul(n^c.charCodeAt(0),16777619);return (n>>>0).toString(36)}
function safeLink(raw,base){
 try{
  if(!raw)return ''
  const u=new URL(decode(raw),base),a=u.hostname.replace(/^www\./,''),b=new URL(base).hostname.replace(/^www\./,'')
  if(!/^https?:$/.test(u.protocol)||u.username||u.password||u.port||!(a===b||b==='site.api.espn.com'&&a==='espn.com'))return ''
  u.protocol='https:';u.hash=''
  for(const name of [...u.searchParams.keys()])if(/^(utm_|fbclid|gclid|ref$)/i.test(name))u.searchParams.delete(name)
  return u.href
 }catch{return ''}
}
const matchers=[
 ['UFC',/\b(UFC|Ultimate Fighting Championship|DWCS|Contender Series)\b/i],['PFL',/\b(PFL|Professional Fighters League)\b/i],['MVP',/\b(MVP(?:W)?(?: MMA)?|Most Valuable Promotions|Paul vs\.? (?:C[eé]dric )?Doumb[eé])\b/i],['ONE',/\bONE (?:Championship|Friday Fights|Fight Night|SAMURAI|[1-9]\d\d)\b/i],['RIZIN',/\bRIZIN\b/i],['KSW',/\bKSW\b/i],['BKFC',/\bBKFC\b|Bare Knuckle Fighting Championship/i],['OKTAGON',/\bOKTAGON\b/i],['ACA',/\bACA [0-9]/],['Cage Warriors',/Cage Warriors/i]
]
function category(t){
 for(const [label,re] of [['Weigh-ins',/weigh[- ]in|official weights|waga |misses weight/i],['Rumor',/rumou?r|reportedly|teases?|potential|target(?:s|ed|ing)|eyeing|in talks|could face/i],['Rankings',/rankings|pound.for.pound|p4p/i],['Results',/results|recap|stoppage|scores |defeats?|beats? |wins? |submits |KOs |knocks out|knockout victory|wyniki/i],['Business',/extension|promotions and|signs|merg(?:e|er)|deal|launch|contract|retir(?:es|ement)|cut from|join forces|sale/i],['Matchups',/card |announced|added|set for|matchup|scheduled|confirm|headline|booked|replaces|faces |rematch|starcie|vs\.? /i],['Interview',/says|recalls|talks|reacts|explains|opens up|reflects|interview|“|‘|„/i]]){
  if(re.test(t))return label
 }
 return 'News'
}
function sportOf(orgs,t,tags=''){
 const test=t+' '+tags
 if(orgs.includes('BKFC')||/bare.knuckle/i.test(t))return 'Bare knuckle'
 if(/boxing|Paul vs\.? (?:C[eé]dric )?Doumb|Jake Paul.{1,80}Doumb|Doumb.{1,80}Jake Paul|Zuffa Boxing/i.test(t))return 'Boxing'
 if(orgs.includes('MVP')&&!/MVP MMA|Rousey|\bMMA\b|\bPFL\b|Professional Fighters League/i.test(test))return 'Boxing'
 if(orgs.includes('ONE')){
  if(/\bMMA\b/i.test(t))return 'MMA'
  const kinds=['Muay Thai','Kickboxing','Grappling','MMA'].filter(x=>test.toLowerCase().includes(x.toLowerCase())||x==='MMA'&&/Mixed Martial Arts/i.test(test))
  return kinds.length===1?kinds[0]:'Mixed'
 }
 if(/\bBoxing\b/i.test(tags)&&!orgs.some(x=>['UFC','RIZIN'].includes(x)))return 'Boxing'
 if(/\b(?:RAF|wrestling)\b/i.test(t)&&!orgs.length)return 'Wrestling'
 return 'MMA'
}
function feedRows(doc){
 let rows=[]
 for(const [,item] of doc.matchAll(/<(?:entry|item)\b[^>]*>([\s\S]*?)<\/(?:entry|item)>/gi)){
  let title=part(item,/<title[^>]*>([\s\S]*?)<\/title>/i)
  let url=part(item,/<link>([\s\S]*?)<\/link>/i)||part(item,/<link\s+[^>]*href="([^"]+)"/i)
  let date=part(item,/<(?:pubDate|published)>([^<]+)</i)
  const tags=[...item.matchAll(/<category[^>]*term="([^"]*)"|<category>(.*?)<\/category>/g)].map(m=>plain(m[1]||m[2])).filter(x=>!/^latest ufc\/mma news$/i.test(x))
  const info=part(item,/<(?:summary|description)[^>]*>([\s\S]*?)<\/(?:summary|description)>/i).slice(0,380)
  rows.push({date,url,title,tags:tags.join(' '),info})
 }
 return rows
}
function articlesFrom(kind,doc){
 if(kind==='feed')return feedRows(doc)
 if(kind==='espn')return JSON.parse(doc).articles.filter(x=>x.type==='HeadlineNews'||x.type==='Story').map(x=>({title:x.headline,url:x.links?.web?.href,date:x.published,info:x.description||''}))
 if(kind==='pfl'){
  let data=JSON.parse(doc.match(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/i)[1])
  return data['@graph'].flatMap(x=>x.mainEntity?.itemListElement||[]).map(({item})=>({title:item.headline,date:item.datePublished.slice(0,10),url:item.url,info:plain(item.description).slice(0,350)}))
 }
 if(kind==='bkfc')return doc.split(/class="news-card_content[^"]*"/).slice(1).map(x=>({date:part(x,/class="news-card_date">([^<]+)/),title:part(x,/<h3[^>]*>([\s\S]*?)<\/h3>/),url:part(x,/href="([^"]+)"/)}))
 if(kind==='ksw')return [...doc.matchAll(/<article\b[^>]*>([\s\S]*?)<\/article>/gi)].map(([,x])=>({title:part(x,/<h3[^>]*>([\s\S]*?)<\/h3>/),url:part(x,/href="([^"]+)"/),date:part(x,/(\d{2}-\d{2}-20\d\d)/).split('-').reverse().join('-')}))
 if(kind==='okt'){
   let props=JSON.parse(doc.match(/<script[^>]*__NEXT_DATA__[^>]*>([\s\S]*?)<\/script>/i)[1]).props.pageProps
   return props.dehydratedState.queries.flatMap(q=>q.state?.data?.pages?.flat()||[]).map(x=>({title:x?.title?.cs,date:x?.publishedAt,url:x?.actionButtons?.find(k=>k.type==='readMore')?.action?.url?.cs}))
 }
 return []
}
const orgCodes={ufc:'UFC',one:'ONE',rizin:'RIZIN',ksw:'KSW',pfl:'PFL',bkfc:'BKFC',oktagon:'OKTAGON',mvp:'MVP',fnc:'FNC',afl:'AFL',wow:'WOW',aca:'ACA',cage:'Cage Warriors',jungle:'Jungle Fight'}
function calendar(doc,base){
 // URL slugs sometimes retain an original date after a reschedule. Use rendered times and the venue day instead.
 const raw=JSON.parse(doc.match(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/i)[1])
 const byPath=new Map(raw.itemListElement.map(x=>[new URL(x.url).pathname,x.name]))
 const events=[]
 for(const [,tag] of doc.matchAll(/<article\b[^>]*>([\s\S]*?)<\/article>/gi)){
  const slug=part(tag,/href="(\/events\/[^"#?/]+)"/),url=safeLink(slug,base)
  const org=orgCodes[slug.split('/').pop().split('-')[0]],name=byPath.get(slug)
  const time=Date.parse(part(tag,/<time datetime="([^"]+)"/i)),dom=+part(tag,/<time datetime="[^"]+">(\d+)<\/time>/i)
  if(!org||!url||!name||!Number.isFinite(time))continue
  const date=[0,-1,1].map(n=>new Date(time+n*day).toISOString().slice(0,10)).find(s=>!dom||+s.slice(8)===dom)
  if(!date)continue
  const fields=[...tag.matchAll(/class="w2-ls-sep">([^<]+)/g)].map(x=>plain(x[1]))
  const main=part(tag,/<a class="w2-sm-link"[^>]*>([\s\S]*?)<\/a>/)
  const detail=part(tag,/<div class="w2-sm-time"><b>([^<]+)<\/b>/)
  const result=detail?[main,detail].filter(Boolean).join(' · '):''
  const location=fields.length>1?fields[1]:fields[0]&&fields[0].includes(',')?fields[0]:''
  const sport=org==='ONE'&&/friday fights|inner circle/i.test(name)&&/muay thai/i.test(tag)&&!/\bMMA\b/i.test(tag)?'Muay Thai':sportOf([org],name)
  events.push({title:plain(name),url,org,date,start:new Date(time).toISOString(),location,sport,result})
 }
 return events
}
function mvpEvents(doc,base){
 const events=[]
 for(const block of doc.split('<!-- Event Name -->').slice(1)){
  const title=part(block,/<p[^>]*>([^<]+)<\/p>/i),dayText=part(block,/<h2[^>]*>([^<]+)<\/h2>/i).split(' - ').at(-1)
  const t=Date.parse(dayText+' 12:00:00 GMT'),ms=1000*Number(part(block,/data-et-time="(\d+)"/))
  const url=safeLink(part(block,/href="(https:\/\/www\.mostvaluablepromotions\.com\/event\/[^"]+)"/),base)
  const location=part(block,/📍\s*([^<]+)/)
  if(!title||!url||!Number.isFinite(t))continue
  const date=new Date(t).toISOString().slice(0,10)
  events.push({title,url,location,org:'MVP',sport:sportOf(['MVP'],title),date,...(ms&&Math.abs(ms-t)<day?{start:new Date(ms).toISOString()}:{})})
 }
 return events
}
// Editorial notes for the original launch snapshot, keyed by the exact published article path.
// Other stories keep their source headline and extract only concrete event, division or timing facts.
const briefs={
 'dustin-poirier-irreversible-damage-brain':['Dustin Poirier discusses the toll of his fighting career','The retired former interim UFC champion described his own concerns about lasting brain damage.','Interview'],
 'jan-blanchowicz-rips-very-weird-jiri-prochakza-for-turning-him-down-maybe-hes-afraid':['Jan Błachowicz questions Jiří Procházka’s response to his challenge','Błachowicz wants a fight between the former UFC light heavyweight champions. No booking was announced.','Interview'],
 'im-literally-living-my-dream-olivia-bahsous-recalls-second-round-stoppage-of-rabiatul-yunus':['Olivia Bahsous reflects on stopping Rabiatul Yunus','The Canadian Muay Thai fighter finished Yunus in round two in Bangkok.','Interview'],
 'mvp-mma-champion-taylor-lapilus-wonder-if-jake-pauls-jaw-has-recovered-enough-to-eat-a-punch-from-cedric-doumbe':['PFL champion Taylor Lapilus picks Cédric Doumbé over Jake Paul','Lapilus expects a stoppage in the December 24 boxing match in Dubai.','Interview'],
 'good-riddance-dazn-reportedly-exploring-sale-after-losing-nearly-1-billion-in-2025':['DAZN reportedly weighing a possible sale','Other possibilities include a merger or a commercial partnership, according to a Reuters report cited by MMA Mania.','Rumor'],
 'ufc-337s-sean-strickland-cant-muster-a-f-k-to-train-for-upcoming-title-fight-i-feel-guilty':['Sean Strickland discusses his motivation ahead of UFC 337','The middleweight champion is preparing for a February 20 rematch with Nassourdine Imavov.','Interview'],
 'sean-strickland-says-he-cant-muster-the-fs-to-give-ahead-of-ufc-337-title-defense':['Strickland describes a tough start to training for his title defense','He faces Nassourdine Imavov again at UFC 337 in February.','Interview'],
 'ben-tynan-vs-marlon-godoy-heavyweight-mma-clash-headlines-one-fight-night-51-five-more-bouts-confirmed':['Ben Tynan and Marlon Godoy to headline ONE Fight Night 51','ONE confirmed six bouts in Bangkok, with the heavyweight MMA fight topping the January 29 US broadcast.','Matchups'],
 'video-gable-steveson-trains-with-jon-jones-rival-daniel-cormier-ahead-of-ufc-336':['Gable Steveson trains with Daniel Cormier','The video shows Steveson preparing for UFC 336.','News'],
 'zuffa-boxing-atlantic-city-friday-february-5-live-paramount-plus':['Zuffa Boxing 16 heads to Atlantic City on February 5','The UFC announcement lists Richardson Hitchins against Julian Rodriguez as the main event.','Matchups'],
 'forget-max-holloway-mike-perry-vs-conor-mcgregor-needs-discussed-ufc-comeback':['Mike Perry suggested as a possible opponent for Conor McGregor','The matchup is a talking point. No official booking was announced.','Rumor'],
 'artur-szpilka-kolejny-egzamin-zdany-teraz-mam-jeszcze-ciezsze-zadanie':['Artur Szpilka looks ahead after claiming the interim belt','Szpilka won the interim heavyweight title at KSW 124. Source in Polish.','Interview'],
 'patryk-kaczmarczyk-to-byloby-dla-mnie-cos-historycznego':['Patryk Kaczmarczyk sets new goals after his second title defense','The KSW featherweight champion retained his belt in Gliwice. Source in Polish.','Interview'],
 'polsko-francuskie-starcie-dodane-do-karty-walk-gali-xtb-ksw-125':['Poland and France meet at featherweight on the KSW 125 card','KSW announced a matchup involving Wojciech Kazieczko. Source in Polish.','Matchups'],
 'piotr-kuberski-sport-ma-laczyc-nie-dzielic':['Piotr Kuberski discusses winning the KSW middleweight title','Kuberski defeated Paweł Pawlak in Gliwice. Source in Polish.','Interview'],
 'wyjatkowa-oferta-na-xtb-ksw-124-w-gliwicach-tylko-w-canal':['KSW 124 broadcast details for Poland','Canal+ carried the event in Poland. Source in Polish.'],
 'mistrzowskie-starcie-bartosinskiego-z-lopaczykiem-na-gali-ksw-126-we-wroclawiu':['Bartosiński to face Łopaczyk for the belt at KSW 126','KSW returns to Wrocław on February 20 at the Orbita arena. Source in Polish.','Matchups'],
 'wyniki-porannego-wazenia-przed-gala-xtb-ksw-124-w-gliwicach':['KSW 124 official weigh-in results','The headliners made weight in Gliwice. Source in Polish.','Weigh-ins'],
 'ewelina-wozniak-wroci-do-akcji-na-gali-xtb-ksw-125':['Ewelina Woźniak returns at KSW 125','She faces a promotion newcomer. Source in Polish.','Matchups'],
 'patryk-kaczmarczyk-czuje-ze-wszystko-idzie-w-bardzo-dobrym-tempie':['Patryk Kaczmarczyk previews his KSW 124 title defense','The featherweight champion was scheduled to defend his title for a second time. Source in Polish.','Interview'],
 'rip-pfl-hello-mvp-mma-how-will-you-remember-professional-fighters-league':['PFL closes its run under the original banner in Lyon','MMA Mania looks back at the league as it moves to the MVP MMA brand.','Business'],
 'complete-pfl-lyon-results':['Taylor Lapilus wins the PFL bantamweight belt in Lyon','Lapilus stopped Mitch McKee 16 seconds into the opening round.'],
 'mvp-christmas-eve-official-weights-for-paul-vs-doumbe':['Jake Paul and Cédric Doumbé weigh in for Dubai','The promotion released the scale readings for the December 24 boxing card.'],
 'ex-ufc-star-poirier-says-irreversible-brain-damage':['Dustin Poirier discusses his health after retirement','The former interim UFC champion said that fighting had affected his long-term health.','Interview'],
 'big-cuts-coming-mvp-head-promises-details-on-pfl-merger-over-the-next-few-weeks':['MVP plans an update on the PFL merger','The promoter expects to outline its MMA plans in the coming weeks. The report confirms no roster cuts.'],
 'three-massive-bkfc-fights-added-to-knucklemania-vii-in-miami':['BKFC adds three fights to KnuckleMania VII','The new matchups are part of the Miami card.'],
 'rankingowe-starcie-w-kategorii-koguciej-na-gali-xtb-ksw-125':['KSW announces a ranked bantamweight bout for KSW 125','Former title challenger Marcello Morelli is on the Warsaw card. Source in Polish.'],
 'xtb-ksw-124-wyniki-na-zywo':['KSW 124 results from Gliwice','Piotr Kuberski beat Paweł Pawlak by second-round TKO. Source in Polish.'],
 'battle-of-kings-terminator-vs-giraffe-three-belts-what-awaits-at-oktagon-100':['Three titles on the line at OKTAGON 100','The December 29 event is scheduled for Prague’s O2 arena.']
}
function story(item,provider,base,fixed,now){
 const {date,info='',tags=''}=item,url=safeLink(item.url,base)
 const dayOnly=!!date&&!String(date).includes(':')
 const time=dayOnly?Date.parse(date+' 12:00:00 GMT'):Date.parse(date)
 let title=plain(item.title)
 if(!title||!url||!Number.isFinite(time)||time>now+(dayOnly?day/2:0)||time<now-100*day||title.length>390)return null
 const source=provider.split(' · ')[0],focus=title+' '+(tags.split(/ +/).length>14?'':tags)
 let orgs=matchers.filter(([,re])=>re.test(focus)).map(([label])=>label)
 if(!orgs.length)orgs=matchers.filter(([,re])=>re.test(info.slice(0,200))).map(([label])=>label)
 if(fixed&&!orgs.includes(fixed))orgs.unshift(fixed)
 if(/Zuffa Boxing/i.test(title))orgs=['Zuffa Boxing']
 if(/Paul[–-]Doumb|Overeem.Man[u]+wa boxing|MVPW[ -]\d/i.test(title))orgs=['MVP']
 if(/\bMVP MMA\b/i.test(title+' '+info)||/Jake Paul.{1,80}Doumb|Doumb.{1,80}Jake Paul|Paul vs\.? Doumb/i.test(title))orgs.push('MVP')
 if(/Michael.{1,24}Page/i.test(title)&&!/Most Valuable Promotions|MVP MMA/i.test(focus))orgs=orgs.filter(x=>x!=='MVP')
 if(orgs.length>3&&!fixed)orgs=matchers.filter(([,re])=>re.test(title)).map(([label])=>label)
 const sport=sportOf(orgs,title,tags)
 if(!orgs.length)orgs.push('Other')
 const hints=[]
 for(const pat of [/\b(?:UFC|ONE Fight Night|ONE Friday Fights|KSW|RIZIN|OKTAGON|BKFC|PFL)\s*\d{1,3}\b/i,/\b(?:light heavyweight|heavyweight|middleweight|welterweight|lightweight|featherweight|bantamweight|flyweight|strawweight)\b/i,/\b(?:January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}\b/i]){
  const found=info.match(pat)?.[0]
  if(found&&!title.toLowerCase().includes(found.toLowerCase()))hints.push(found)
 }
 const code=new URL(url).pathname.split('/').filter(Boolean).pop()
 const custom=Object.hasOwn(briefs,code)?briefs[code]:null
 const summary=custom?.[1]||hints.join(' · ')
 if(custom)title=custom[0]
 if(title.length>164)title=title.slice(0,161).replace(/\s+\S*$/,'')+'…'
 return {id:stableId(url),title,url,date:new Date(time).toISOString(),dayOnly,source,orgs:[...new Set(orgs)],category:custom?.[2]||category(title),sport,summary,provider}
}
export async function fetchNews(previous={},options={}){
 const now=Number(options.now||Date.now()),checked=new Date(now).toISOString(),providerRows=new Array(feeds.length)
 let at=0
 async function pull(){
  while(at<feeds.length){
   const idx=at++,[source,url,kind,fixed]=feeds[idx]
   const prior=previous?.sources?.find(x=>x.source===source),eventFeed=kind==='events'||kind==='mvpEvents'
   try{
    const response=await fetch(url,{signal:AbortSignal.timeout(9000),headers:{Accept:'application/rss+xml, application/atom+xml, text/html, application/json, */*'}})
    if(!response.ok)throw Error('HTTP '+response.status)
    const doc=await response.text()
    if(doc.length>3500000)throw Error('Unexpected size')
    const articles=eventFeed?[]:articlesFrom(kind,doc).map(x=>story(x,source,url,fixed,now)).filter(Boolean)
    const events=(kind==='events'?calendar(doc,url):kind==='mvpEvents'?mvpEvents(doc,url):[]).filter(e=>Date.parse(e.date)>now-270*day&&Date.parse(e.date)<now+380*day).map(e=>({...e,source,id:stableId(e.url)}))
    const count=articles.length+events.length
    if(!count||kind==='events'&&count<5)throw Error('No valid listings')
    providerRows[idx]={articles,events,meta:{source,url,checked,updated:checked,live:true,count}}
   }catch(err){
    const issue=/^HTTP \d{3}$/.test(err.message)?err.message:err.name==='TimeoutError'?'Timeout':'No valid listings'
    providerRows[idx]={articles:[],events:[],meta:{source,url,checked,updated:prior?.updated||null,live:false,count:prior?.count||0,issue}}
   }
  }
 }
 await Promise.all(Array.from({length:6},pull))
 const sources=providerRows.map(x=>x.meta),ok=new Set(sources.filter(s=>s.live).map(s=>s.source))
 const group=new Map(),seen=new Set()
 for(const story of [...providerRows.flatMap(p=>p.articles),...(previous?.articles||[])]){
  if(Date.parse(story.date)<now-100*day||group.has(story.url))continue
  const key=norm(story.title)
  if(seen.has(key))continue
  seen.add(key);group.set(story.url,story)
 }
 // Keep distinct outlets even on busy days without letting one feed crowd out the rest.
 const articles=[...group.values()].sort((a,b)=>b.date.localeCompare(a.date)),limits=Object.create(null)
 const byEvent=new Map()
 for(const event of [...providerRows.flatMap(p=>p.events),...(previous?.events||[]).filter(e=>!ok.has(e.source)||e.result)]){
  if(!byEvent.has(event.url)&&Date.parse(event.date)>now-270*day)byEvent.set(event.url,event)
 }
 return {updated:ok.size?checked:previous?.updated||null,articles:articles.filter(x=>(limits[x.source]=(limits[x.source]||0)+1)<=75).slice(0,620),events:[...byEvent.values()].sort((a,b)=>a.date.localeCompare(b.date)),promotions,sources}
}
