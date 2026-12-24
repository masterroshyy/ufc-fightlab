// Read only Sherdog public fighter pages. Treat professional and amateur histories separately.
const origin='https://www.sherdog.com';
const valid=url=>typeof url==='string'&&/^https:\/\/www\.sherdog\.com\/fighter\/[A-Za-z0-9_-]{1,180}-[0-9]{1,9}$/.test(url);
export function sherdogURL(fmHtml){
 if(typeof fmHtml!=='string')return null;
 const found=new Set([...fmHtml.matchAll(/<a\b[^>]*?\shref\s*=\s*(['"])https?:\/\/(?:www\.)?sherdog\.com(\/fighter\/[A-Za-z0-9_-]+-\d+)\s*\1/ig)].map(m=>origin+m[2]).filter(valid));
 return found.size===1?[...found][0]:null;
}
const plain=s=>(s||'').replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/&nbsp;/g,' ').replace(/&#0?39;|&apos;/g,"'").replace(/&quot;/g,'"').replace(/\s+/g,' ').trim()||null;
const get=(s,re)=>plain(s?.match(re)?.[1]);
const month='jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
function iso(s){
 const dt=s?.toLowerCase().match(/([a-z]{3})[\s/]+(\d{1,2})[,\s/]+(\d{4})/);
 if(!dt||!month.includes(dt[1]))return null;
 return dt[3]+'-'+String(month.indexOf(dt[1])+1).padStart(2,'0')+'-'+dt[2].padStart(2,'0');
}
function historyOf(html,type){
 const table=html.split('FIGHT HISTORY - '+type)[1]?.split('</table>')[0];if(!table)return [];
 const out=[];
 for(const m of table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)){
   const cells=[...m[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(t=>t[1]);
   const status=plain(cells[0])?.toLowerCase().replace(/[ .\/-]/g,'');
   const result=({win:'W',loss:'L',draw:'D',nc:'NC',nocontest:'NC'})[status];
   if(!['W','L','D','NC'].includes(result))continue;
   const opp=plain(cells[1]),date=iso(plain(cells[2]?.split(/<br\s*\/?\s*>/i)[1])),event=plain(cells[2]?.split(/<br\s*\/?\s*>/i)[0]);
   const method=plain(cells[3]?.split(/<br\s*\/?\s*>/i)[0]),round=Number(plain(cells[4]))||null,time=plain(cells[5]);
   if(opp&&event)out.push({date,opp,rank:null,event,result,method,round,time:time&&/^\d+:\d\d$/.test(time)?time:null});
 }
 return out;
}
const rec=(rows)=>['W','L','D'].map(r=>rows.filter(x=>x.result===r).length).join('-');
export function parseSherdog(html,url){
 if(!valid(url))throw Error('Invalid Sherdog profile');
 const canonical=get(html,/<meta property="og:url" content="([^"]+)"/i);
 if(!canonical||canonical.split('-').pop()!==url.split('-').pop())throw Error('Unexpected Sherdog identity');
 const name=get(html,/<span class="fn">([^<]+)</i),team=get(html,/class="association"[^>]*>\s*<span itemprop="name">([^<]+)/i);
 const dob=iso(get(html,/itemprop="birthDate">([^<]+)/i));
 const ht=get(html,/itemprop="height">([^<]+)/i)?.match(/(\d+)'\s*(\d+)/);
 const age=Number(get(html,/<td>AGE<\/td>\s*<td><b>(\d+)</i))||null;
 const wt=Number(get(html,/itemprop="weight">([0-9.]+)/i))||null;
 const history=historyOf(html,'PRO'),amateur=historyOf(html,'AMATEUR');
 if(!name||!history.length)throw Error('No professional fight data');
 const w=get(html,/<span>Wins<\/span>\s*<span>(\d+)</i),l=get(html,/<span>Losses<\/span>\s*<span>(\d+)</i);
 const record=rec(history);
 if(w==null||l==null||!record.startsWith(w+'-'+l+'-'))throw Error('Pro record does not match history');
 return {name,url,record,nc:history.filter(x=>x.result==='NC').length,amateurRecord:amateur.length?rec(amateur):null,age,dob,team,height:ht?+ht[1]*12+(+ht[2]):null,wt,history,amateur};
}
export async function sherdogHistory(url){
 if(!valid(url))throw Error('Invalid Sherdog URL');
 const response=await fetch(url,{headers:{accept:'text/html'},redirect:'error',signal:AbortSignal.timeout(12000)});
 if(!response.ok)throw Error('Sherdog unavailable');
 return parseSherdog(await response.text(),url);
}
