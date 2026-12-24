const source='https://www.ufcalendar.com/ufc/roster',supplementalSource='https://en.wikipedia.org/wiki/List_of_current_UFC_fighters',rankingSource='https://www.ufc.com/rankings';
const raw=s=>String(s??'').replace(/&(?:#x([0-9a-f]+)|#(\d+)|(amp|lt|gt|quot|apos|nbsp|ndash|mdash|rsquo));/gi,(_,h,d,k)=>k?({amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',ndash:'–',mdash:'—',rsquo:"'"})[k.toLowerCase()]:String.fromCodePoint(Math.min(0x10ffff,h?parseInt(h,16):Number(d))));
const clean=s=>raw(String(s||'').replace(/<style\b[^>]*>[\s\S]*?<\/style>|<sup\b[^>]*>[\s\S]*?<\/sup>|<[^>]*>/gi,'')).replace(/\s+/g,' ').trim().slice(0,96);
const safe=s=>clean(s).replace(/[–—−]/g,'-').replace(/\s+-\s+/g,'-');
const norm=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ł/g,'l').replace(/đ/g,'d').replace(/[^a-z0-9]/g,'');
const divs=['Flyweight','Bantamweight','Featherweight','Lightweight','Welterweight','Middleweight','Light Heavyweight','Heavyweight',"Women's Strawweight","Women's Flyweight","Women's Bantamweight"];
const division=x=>divs.find(s=>norm(s)===norm(x).replace(/s$/,'').replace(/^w(?!omen|elter)/,'womens'))||clean(x);
function basic(name,div){return {name,div,country:'',age:null,nick:'',ht:null,record:'',status:'Listed',rank:null,p4p:null,ufc:null,signed:null,until:null,listed:false,wiki:false,conflict:false,profile:null,uid:null}}
const match=(s,re)=>re.exec(s)?.[1]||'';
function ufcalendar(html){
 const rosterDate=match(html,/Status checked ([^<]{5,28})</); const entries=[];
 for(const chunk of html.split(/<h2\b[^>]*>/).slice(1)){
  const div=division(chunk.split('<')[0].trim());
  if(!divs.includes(div))continue;
  for(const [,slug,b] of chunk.matchAll(/<a [^>]*href="\/fighters\/([a-zA-Z0-9_-]+)"[^>]*>([\s\S]*?)<\/a>/g)){
   const name=clean(match(b,/class="block truncate font-semibold">([^<]+)/)||b.split('<')[0]); if(!name)continue;
   const record=match(b,/<span[^>]*>(\d+-\d+(?:-\d+)?(?: \(\d+ NC\))?)<\/span>/);
   const country=clean(match(b,/class="flag-box [^"]*" title="([^"]+)"/));
   const image=match(b,/src="(https:\/\/d33t2v9cbr12gb\.cloudfront\.net\/fighters\/[\w.-]+)"/);
   entries.push({...basic(name,div),record,country,listed:true,profile:'https://www.ufcalendar.com/fighters/'+slug,...(image?{image}:{})});
  }
 }
 const expected=Number(match(html,/(\d+) fighters the UFC lists as active/i));
 if(entries.length<550||entries.length>1200||new Set(entries.map(e=>e.div)).size!==11||(expected&&expected!==entries.length))throw Error('Incomplete UFCalendar roster');
 return {rosterDate,entries}
}
function wiki(html){
 const entries=[],departures=[],suspended=[];
 for(const sec of html.split(/<section\b[^>]*aria-labelledby="/).slice(1)){
  const section=sec.split('"',1)[0].replace(/_/g,' ');
  const div=division(section.split('(')[0].trim());
  const type=section.startsWith('Recent releases')?'release':section.startsWith('Recent signings')?'signed':section.startsWith('Suspended fighters')?'susp':divs.includes(div)?'roster':null;
  if(!type)continue;
  const table=(sec.split('</table>')[0].split(/<table\b[^>]*>/)[1]||'');
  for(const [,row] of table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)){
   const c=Array.from(row.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/g),m=>m[1]);if(c.length<8)continue;
   const idx=(type==='signed'||type==='release')?2:1;
   const name=clean(c[idx]).replace(/\s*[*†‡]+$/g,'').trim();
   if(!name||name.length>55)continue;
   if(type==='release'){departures.push({name,div:division(clean(c[5])),date:clean(c[0]),reason:clean(c[4])});continue}
   if(type==='susp'){suspended.push({name,div:division(clean(c[3])),until:clean(c[8])});continue}
   const country=clean(match(c[idx-1],/\balt="([^"]+)"/)||match(c[idx-1],/\btitle="([^"]+)"/));
   const h=clean(c[3]).match(/^(\d+) ft(?: (\d+) in)?/), age=Number(clean(c[2]));
   const x=basic(name,type==='signed'?division(clean(c[4])):div);
   Object.assign(x,{wiki:true,country,record:safe(c.at(-1)),nick:clean(c[type==='signed'?3:4])});
   if(type==='signed')Object.assign(x,{signed:clean(c[0]),status:'Signed'});
   else Object.assign(x,{age:age>=16&&age<65?age:null,ht:h?(Number(h[1])*12+Number(h[2]||0)):null});
   entries.push(x);
  }
 }
 if(entries.length<500)throw Error('Incomplete supplemental roster');
 return {entries,departures,suspended}
}
function rankings(html){
 const ranks=[],seen=new Set();
 for(const chunk of html.split('<div class="view-grouping-header">').slice(1)){
  const div=division(chunk.split('<')[0].trim()),p4p=div.includes('Pound-for-Pound');
  if(seen.has(div)||(!p4p&&!divs.includes(div)))continue;
  seen.add(div);
  const section=chunk.split('</table>')[0];
  const add=(row,rank)=>{
   const link=row.match(/<a [^>]*href="(\/athlete\/[a-z0-9_-]+)"[^>]*>([^<]+)<\/a>/i);
   if(!link)return;
   ranks.push({div,p4p,name:clean(link[2]),ufc:'https://www.ufc.com'+link[1],rank});
  };
  if(!p4p)add(match(section,/<h5>([\s\S]*?)<\/h5>/),0);
  for(const [,row] of section.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)){
   const rank=Number(match(row,/views-field-weight-class-rank">\s*(\d+)/));
   if(rank&&rank<=20)add(row,rank);
  }
 }
 if(ranks.length<145||seen.size<11)throw Error('Incomplete UFC rankings');
 return ranks;
}
// Aliases for fighter names used differently across these four feeds. Never fuzzy match.
// A same-name lookup must resolve uniquely, using division for namesakes.
const aliases={
 heilialateng:'alatengheili', ilimbekakylbekuulu:'ilimbekakylbek',mehemmedeliosmanli:'mahammadaliosmanli',
 romangabrielpuga:'romanpuga',seankingiii:'seanking',thomasgantt:'tommygantt',cameronnelson:'camnelson',
 josehenriquesouza:'josehenrique',josephkropschot:'joekropschot',matthieulethoduclos:'matthieuduclos',celiu:'liuce',
 christopherewert:'chrisewert',marcusalmeida:'marcusbuchecha',valescamachado:'tinablack',aiezaramosbertolso:'aiezabertolso',
 gregoryfoster:'gregfoster',parkbohyun:'bohyunpark',parkjunyong:'junyongpark',abusupiyanmagomedov:'abusmagomedov',
 sharabutdinmagomedov:'sharamagomedov',zacharyreese:'zachreese',osmandiaz:'ozzydiaz',cameronrowston:'camrowston',
 wesleyschultz:'wesschultz',leeyisak:'yisaklee',koseokhyeon:'seokhyeonko',carlosdiegoferreira:'diegoferreira',
 gabrielgreen:'gabegreen',maheshatehayisaer:'maheshate',stanleydorsainvil:'standorsainvil',choidooho:'doohochoi',
 josemigueldelgado:'josedelgado',yoojoosang:'joosangyoo',josemaurodelano:'josedelano',timothycuamba:'timmycuamba',
 bernardosopaj:'benardosopaj',leechangho:'changholee',yousuyoung:'suyoungyou',brunogustavodasilva:'brunosilva',
 parkhyunsung:'hyunsungpark',choidonghun:'donghunchoi',eduardohenrique:'eduardochapolin',daryazheleznyakova:'dariazhelezniakova',
 beatrizmesquita:'biamesquita',ninanikolijamilosevic:'ninamilosevic',mizukiinoue:'mizuki',montserratruiz:'montserratconejoruiz',giovannacanuto:'gigicanuto'
};
function key(name){const k=norm(name.replace(/\s*\(c\)\s*$/i,''));return Object.hasOwn(aliases,k)?aliases[k]:k}
function indexByName(arr){
 const m=new Map();
 for(const x of arr){const k=key(x.name);if(!m.has(k))m.set(k,[]);m.get(k).push(x)}
 return (name,div)=>{const a=m.get(key(name))||[],matched=a.filter(t=>t.div===div);return a.length===1?a[0]:matched.length===1?matched[0]:null};
}
function combine({primary,supplement,ranks,market,prior,updated}){
 const fighters=primary.entries, find=indexByName(fighters);
 for(const x of supplement.entries){
   x.name=x.name.replace(/\s*\(c\)\s*$/i,'');
   const f=find(x.name,x.div);
   if(!f){fighters.push(x);continue}
   if(x.wiki){
    f.wiki=true;f.age=x.age;f.nick=x.nick;f.ht=x.ht;f.signed=x.signed;f.country=f.country||x.country;
    if(x.signed)f.status='Signed';
    if(x.div!==f.div)f.alternateDiv=x.div;
    const cleanRecord=r=>r.split(' ')[0].replace(/^(\d+-\d+)-0$/,'$1');
    if(f.record&&x.record&&cleanRecord(f.record)!==cleanRecord(x.record))f.alternateRecord=x.record;
   }
 }
 const get=indexByName(fighters);
 for(const r of ranks){
  let f=get(r.name,r.div);
  if(!f){if(r.p4p)continue;f=basic(r.name,r.div);fighters.push(f)}
  if(r.p4p)f.p4p=r.rank;
  else{
   (f.ranks??=[]).push({div:r.div,rank:r.rank});
   if(f.rank===null||r.div===f.div||r.rank===0){f.rank=r.rank;f.rankDiv=r.div}
   if(!f.wiki)f.status='Ranked';
  }
  f.ufc=r.ufc;
 }
 for(const x of supplement.suspended){
  const f=get(x.name,x.div);if(f){f.status='Suspended';f.until=x.until}
 }
 const s=indexByName(fighters);
 for(const card of market?.cards||[])for(const fight of card.fights||[])for(const k of ['a','b']){
  const name=fight[k],div=division(fight.division);
  let f=s(name,div);
  if(!f){
   f=basic(name,div);f.status='Scheduled';f.record=fight[k+'r']||'';fighters.push(f);
  }
  f.card=card.id;f.espn=fight[k+'id'];f.country=f.country||fight[k+'c']||'';f.age=f.age||fight[k+'stats']?.age||null;
 }
 const old=indexByName(prior?.fighters||[]);
 for(const f of fighters){
   if(!f.card&&!f.wiki&&f.rank===null&&f.p4p===null&&f.status!=='Suspended'){f.conflict=true;f.status='Unverified'}
   if(f.status==='Listed'&&!f.listed&&!f.card){f.conflict=true;f.status='Unverified'}
   const prev=old(f.name,f.div);
   if(prev?.uid&&(!prev.profile||!f.profile||prev.profile===f.profile))f.uid=prev.uid;
 }
 return {updated,source,supplementalSource,rankingSource,rosterDate:primary.rosterDate,fighters,departures:supplement.departures};
}

export function readRosterSources(calendar,reference,media){
 return {calendar:ufcalendar(calendar),reference:wiki(reference),media:rankings(media)}
}
export async function fetchSources({timeout=14000,market=null,prior=null,saved={}}={}){
 const get=async url=>{
  const r=await fetch(url,{signal:AbortSignal.timeout(timeout),headers:{Accept:'text/html','User-Agent':'FightLab/1.0 (UFC roster tracker; https://octagon-fightlab-ra.rustysugar33.chatgpt.site)'}})
  if(!r.ok)throw Error('HTTP '+r.status)
  return await r.text()
 }
 const tasks={calendar:[source,ufcalendar],reference:[supplementalSource,wiki],media:[rankingSource,rankings]}
 const changes={},state={},updated=new Date().toISOString()
 await Promise.all(Object.entries(tasks).map(async ([k,[url,parser]])=>{
   try{
    const item=parser(await get(url))
    if(k==='reference'&&item.entries.length<610||k==='media'&&item.filter(q=>!q.p4p&&q.rank===0).length!==11)throw Error('Incomplete')
    changes[k]={value:item,checked:updated}
    state[k]={live:true,checked:updated}
   }catch(e){
    state[k]={live:false,checked:saved[k]?.checked||null,issue:/^HTTP [0-9]+$/.test(e.message)?e.message:'Feed incomplete or unavailable'}
   }
 }))
 const values={...saved,...changes}
 if(!Object.keys(changes).length||Object.keys(tasks).some(k=>!values[k]?.value))return {state,changes,document:null}
 const document=combine({primary:structuredClone(values.calendar.value),supplement:structuredClone(values.reference.value),ranks:values.media.value,market,prior,updated})
 if(document.fighters.length<600||document.fighters.length>1200)throw Error('Roster change outside normal range')
 return {state,changes,document}
}
export async function fetchRoster(args={}){
 const out=await fetchSources(args)
 if(!out.document)throw Error('No complete roster')
 return out.document
}
