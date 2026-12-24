// Public FightMatrix standard ranks. Keep dates attached, no silent replacement on bad responses.
export const matrixSlugs={'heavyweight-265-lbs':'Heavyweight','light-heavyweight-185-205-lbs':'Light Heavyweight',middleweight:'Middleweight',welterweight:'Welterweight',lightweight:'Lightweight',featherweight:'Featherweight',bantamweight:'Bantamweight',flyweight:'Flyweight','womens-bantamweight':"Women's Bantamweight",'womens-flyweight':"Women's Flyweight",'womens-strawweight':"Women's Strawweight"};
const fm='https://www.fightmatrix.com';
const clean=s=>(s||'').replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;/g,' ').replace(/&amp;/g,'&').replace(/&#0?39;|&apos;|`/g,"'").replace(/&quot;/g,'"').replace(/\s+/g,' ').trim()||null;
const numeric=x=>x!=null&&x!==''&&Number.isFinite(+x)?+x:null;
const iso=s=>{const d=s?.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);return d?[d[3],d[1].padStart(2,'0'),d[2].padStart(2,'0')].join('-'):null};
const field=(s,r)=>clean(s.match(r)?.[1]);
const isProfile=url=>/^https:\/\/www\.fightmatrix\.com\/fighter-profile\/[a-zA-Z0-9.%-]{1,190}\/\d{1,10}\/$/.test(url);
export function parseDivision(html,slug) {
  const div=matrixSlugs[slug], date=iso(field(html,/Issue Date:\s*([\d/]+)/)), rows=html.split(/<tr class="rankRowX"/).slice(1);
  if(!div||!date||rows.length<8)throw Error('Rankings not available');
  const out=[];
  for (const piece of rows) {
    const s=piece.split('</table>')[0], stats=s.match(/LoadCustomDataWithRecs\('stat','(.*?)','rec','(.*?)'\)/);
    if(!stats)continue;
    const [name,team,debut,last3,big,qDate,quality,sos,finish,combatAge]=stats[1].split('|').map(clean), form=stats[2].replace(/\*?NC/g,'N').replace(/[^WLDN]/g,'');
    const url=fm+field(s,/href="(\/fighter-profile\/[^"]+)"/),rank=numeric(field(s,/class="tdRank(?:Alt)?">\d+ \[(\d+)\]/)),points=numeric(field(s,/class="tdBar"[^>]*>([\d]+)</)),record=field(s,/font-size: 9pt;">([\d-]+)</),country=field(s,/images\/flag\/([A-Za-z]+)\.png/),age=numeric(field(s,/\((\d+)\)<span>/)),last=iso(field(s,/Last Fight:\s*([\d/]+)/));
    if(!name||!isProfile(url)||!record||!rank)continue;
    out.push({name,div,rank,points,record,age,country,team,debut:iso(debut),last3,big,quality,sos:numeric(sos),finish,combatAge:numeric(combatAge),form,last,date,url});
  }
  if(out.length<rows.length*.98)throw Error('Incomplete ranking results');
  return out;
}
const months='January February March April May June July August September October November December'.split(' ');
export function parseHistory(html){
 const part=html.split('Complete Professional MMA Fight History')[1]?.split('</table>')[0];
 if(!part)throw Error('Pro history unavailable');
 const rows=part.split('<td rowspan="2"').slice(1), out=[];
 for(const row of rows){
   const cells=row.split(/<td\s/), result=field(cells[0],/<b[^>]*>([^<]+)<\/b>/)?.replace('*',''),opp=field(cells[1],/<a[^>]*>([^<]+)<\/a>/), rank=field(cells[1],/<em>(#[^<]+)<\/em>/);
   const data=clean(cells[2].split('</td>')[0].replace(/^[^>]*>/,'')),round=numeric(field(data||'',/Round\s+(\d+)/i)), method=data?.replace(/\s*Round\s+\d+.*/i,'')||null;
   const event=field(cells[3],/<a[^>]*>([^<]+)<\/a>/), dt=cells[3]?.match(/,\s+([A-Z][a-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?\s+(\d{4})/),date=dt&&months.includes(dt[1])?iso((months.indexOf(dt[1])+1)+'/'+dt[2]+'/'+dt[3]):null;
   if(opp&&result)out.push({date,opp,rank,event,result,method,round});
 }
 if(!out.length || out.length!==rows.length)throw Error('Incomplete pro history');
 return out.filter((r,i)=>{
   const cell=rows[i].split('</td>')[0];
   if(/[WLDN]\*<\/b>/.test(cell))return false;
   const marker=/-1\|<span[^>]*>-1<\/span>/.test(rows[i].split('TagToTip')[0]);
   return !marker||!out.some((q,j)=>j!==i&&q.opp===r.opp&&q.result===r.result&&q.round===r.round&&Math.abs(Date.parse(q.date)-Date.parse(r.date))<=86400000)
 });
}
async function fetchFM(url) {
 const response=await fetch(url,{redirect:'error',headers:{'Accept':'text/html'},signal:AbortSignal.timeout(12000)});
 if(!response.ok) throw Error('FightMatrix unavailable');
 return response.text();
}
export async function matrixHistory(url) {
 if(!isProfile(url)) throw Error('Unknown profile');
 return parseHistory(await fetchFM(url));
}
export async function matrixDivision(slug) {
 if(!Object.hasOwn(matrixSlugs,slug))throw Error('Unknown division');
 return parseDivision(await fetchFM(fm+'/mma-ranks/'+slug+'/?OrgFilter=UFC'),slug);
}
export async function updateMatrix(){
 const keys=Object.keys(matrixSlugs),results=[];
 for(let n=0;n<keys.length;n+=3)results.push(...(await Promise.all(keys.slice(n,n+3).map(matrixDivision))).flat());
 return results;
}
