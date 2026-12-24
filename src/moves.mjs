// Dated listing changes, with independently sourced context where available.
const logURL='https://www.roster.watch/log.html',calURL='https://www.ufcalendar.com/ufc/roster/moves';
const annual=y=>'https://en.wikipedia.org/wiki/'+y+'_in_UFC';
const norm=n=>n.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'').replace(/^christopherewert$/,'chrisewert').replace(/^shaquemerock$/,'shemrock').replace(/^josemedina$/,'josedanielmedina').replace(/^philiprowe$/,'philrowe').replace(/^jesussantosaguilar$/,'jesusaguilar');
const key=m=>m.date+'|'+m.kind+'|'+norm(m.name);
const clean=s=>s.replace(/<[^>]+>/g,'').replace(/&(?:#39|apos|#x27);/gi,"'").replace(/&nbsp;/g,' ').trim().replace(/\s+/g,' ');
const validName=s=>/^[\p{L}\p{M}\d .'’,-]{2,85}$/u.test(s);
const validDate=s=>/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
export function parseRosterWatch(html){
 let date;const rows=[];
 for(const m of html.matchAll(/<h3\b[^>]*>\s*(\d{4}-\d\d-\d\d)\s*<\/h3>|Fighter\s+(added|removed)\s*:\s*<\/span>([^]*?)<\/p>/gi)){
  if(m[1]){date=m[1];continue}
  const name=clean(m[3]),kind=m[2].toLowerCase()==='added'?'Added':'Removed';
  if(!validDate(date)||!validName(name))throw Error('Roster Watch format');
  rows.push({date,name,kind,source:'Roster Watch',url:logURL});
 }
 if(!rows.length||rows.length!==(html.match(/Fighter\s+(?:added|removed)\s*:/gi)||[]).length)throw Error('Roster Watch entries missing');
 return rows
}
export function parseCalendar(html){
 const rows=[];
 for(const m of html.matchAll(/<time\s+dateTime="(\d{4}-\d\d-\d\d)"[^>]*>[^<]*<\/time>\s*<span\b[^>]*>([^<]+)<\/span>([^]*?)<\/li>/gi)){
  const date=m[1],reason=clean(m[2]),hit=m[3].match(/<a[^>]*href="\/fighters\/[^"]+"[^>]*>(.*?)<\/a>/i);
  if(!hit||!validDate(date))continue;
  const name=clean(hit[1]),kind=({Joined:'Added',Returned:'Added',Left:'Removed',Retired:'Removed'})[reason];
  if(!['Added','Removed'].includes(kind)||!validName(name))continue;
  rows.push({date,name,kind,reason,source:'UFCalendar',url:calURL,report:calURL,reportDate:date});
 }
 if(!rows.length)throw Error('UFCalendar entries missing');
 return rows;
}
export function parseDepartures(html,year){
 const from=html.indexOf('id="Releases_and_retirements"'),to=html.indexOf('</table>',from);
 if(from<0||to<0)return [];
 const rows=[],shared=[],months='January February March April May June July August September October November December'.split(' ');
 for(const m of html.slice(from,to).matchAll(/<tr\b[^>]*>([^]*?)<\/tr>/g)){
  const fields=Array.from(m[1].matchAll(/<td\b([^>]*)>([^]*?)<\/td>/g));if(!fields.length)continue;
  const row=[];
  for(let i=0;i<7;i++){
   const c=shared[i]||fields.shift();if(!c)break;
   row.push(c[2]);c.count=(c.count??Number(c[1].match(/rowspan="?([0-9]+)"?/)?.[1]||1))-1;shared[i]=c.count>0?c:null;
  }
  if(row.length!==7||fields.length)continue;
  const [mon,day,,name,,why]=row.map(clean),ref=row[6].match(/href="#cite_note-([\w.-]+)"/)?.[1];
  const date=year+'-'+String(months.indexOf(mon)+1).padStart(2,'0')+'-'+day.padStart(2,'0');
  if(!ref||!validName(name)||!validDate(date))continue;
  const reason=/^Released$/i.test(why)?'Released':/^Retired$/i.test(why)?'Retired':/^Contract (expired|concluded)$/i.test(why)?'Contract ended':/^(Re-)?signed with /i.test(why)?'Signed elsewhere':/^Requested .* release$/i.test(why)?'Requested release':/^Passed away$/i.test(why)?'Passed away':null;
  if(!reason)continue;
  const url=annual(year)+'#cite_note-'+ref;
  rows.push({date,name,kind:'Removed',source:'Wikipedia',url,reason,report:url,reportDate:date});
 }
 return rows
}
async function read(url){
 const r=await fetch(url,{signal:globalThis.AbortSignal?.timeout?.(12000)});
 if(!r.ok)throw Error('HTTP '+r.status);
 const s=await r.text();if(s.length>5000000)throw Error('Unexpected document size');
 return s
}
export async function updateMoves(existing=[],reader=read,year=new Date().getUTCFullYear()){
 const [a,b,c]=await Promise.allSettled([reader(logURL).then(parseRosterWatch),reader(calURL).then(parseCalendar),reader(annual(year)).then(h=>parseDepartures(h,year))]);
 if(!a.value?.length&&!b.value?.length)throw Error('Roster feeds unavailable. Keep prior observations.');
 const map=new Map(existing.map(m=>[key(m),{...m}]));
 for(const m of a.value||[])map.set(key(m),{...map.get(key(m)),...m});
 const primary=new Map();
 for(const m of map.values())if(m.source==='Roster Watch'){
  const id=norm(m.name)+m.kind;
  if(!primary.has(id))primary.set(id,[]);primary.get(id).push(m);
 }
 for(const m of [...existing.filter(x=>x.source!=='Roster Watch'),...(b.value||[]),...(c.value||[])]){
  const candidates=primary.get(norm(m.name)+m.kind)||[];
  const diff=x=>Math.abs(Date.parse(x.date)-Date.parse(m.date))/86400000;
  const best=candidates.filter(x=>diff(x)<=(m.source==='UFC'?120:m.reason==='Signed elsewhere'?90:45)).sort((a,b)=>diff(a)-diff(b))[0];
  if(!best){if(!map.has(key(m)))map.set(key(m),m);continue}
  if(key(best)!==key(m)&&map.get(key(m))?.source!=='Roster Watch')map.delete(key(m));
  if(m.reason&&!best.report)Object.assign(best,{reason:m.reason,report:m.report,reportDate:m.reportDate});
 }
 const data=[...map.values()];
 for(const m of data)if(map.has(key({...m,kind:m.kind==='Added'?'Removed':'Added'})))m.ambiguous=true;
 return data.sort((a,b)=>b.date.localeCompare(a.date)||a.name.localeCompare(b.name));
}
