// Public observation sources. Removal does not identify a termination reason.
export const ROSTER_URL = 'https://www.roster.watch/'
export const MOVES_URL = ROSTER_URL+'log.html'
const unescape=s=>s.replace(/&(?:#39|apos|quot|amp|nbsp|#x27|#039|#34);/gi,a=>({ '&quot;':'"', '&amp;':'&','&nbsp;':' ','&#34;':'"' }[a.toLowerCase()]||"'")).trim()
function iso(value) {
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
 const t=new Date(value)
 return Number.isFinite(+t)&&t.toISOString().slice(0,10)===value?value:null
}
function nameOf(s){
 const name=unescape(s).replace(/\s+/g,' ')
 return name.length<=100 && /^[\p{L}\p{M} .,'’\-()ʻ]+$/u.test(name) ? name : null
}
export function parseMoves(html) {
 const moves=[], seen=new Set()
 if(typeof html!=='string')return moves
 let date=null
 for(const row of html.matchAll(/<h3\b[^>]*>([^<]*)<\/h3>|<p\b[^>]*class=["']?fight-entry\b[^>]*>([\s\S]*?)<\/p>/ig)) {
  if(row[1]!==undefined){date=iso(row[1].trim()); continue}
  if(!date)continue
  const fields=row[2].replace(/<[^>]+>/g,' ').match(/Fighter\s+(added|removed):\s*(.+?)\s*$/is)
  if(!fields)continue
  const name=nameOf(fields[2]),action=fields[1].toLowerCase()
  const id=[date,name,action].join('|')
  if(!name||seen.has(id))continue
  seen.add(id)
  moves.push({date,name,action,source:MOVES_URL})
 }
 return moves.sort((a,b)=>b.date.localeCompare(a.date))
}
export function getRoster(html) {
 const roster=[]
 if(typeof html!=='string')return roster
 for(const [,attrs,inner] of html.matchAll(/<tr\b([^>]*\bdata-fighter\s*=[^>]*)>([\s\S]*?)<\/tr>/ig)){
  const data=Object.create(null)
  for(const m of attrs.matchAll(/\bdata-([a-z0-9_]+)=(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi))data[m[1]]=unescape(m[2]??m[3]??m[4])
  const name=nameOf(data.fighter||'')
  if(!name)continue
  const link=inner.match(/href=["']?(\/fighters\/[\w%-]+\.html)["'\s>]/i)?.[1]
  const countries=[...inner.matchAll(/<div\b[^>]*?\btitle=(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>/gi)].map(m=>unescape(m[1]??m[2]??m[3])).filter(v=>/^[\p{L}\p{M} .,'’\-()]+$/u.test(v)&&v.length<=60)
  const flag=data.country?.replace(/[^\p{Regional_Indicator}\u{1f3f4}\u{e0020}-\u{e007f} ]/gu,'').trim()||''
  let divisions=[]
  try{
   const list=JSON.parse(data.weightclass)
   if(Array.isArray(list))divisions=list.filter(v=>typeof v==='string'&&/^[a-z' ]{1,40}$/.test(v))
  }catch{}
  const rank=Number(data.rank)
  const num=k=>/^\d{1,3}$/.test(data[k])?Number(data[k]):null
  const bouts=num('bouts')
  roster.push({name,profile:link?ROSTER_URL+link.slice(1):null,divisions,dob:iso(data.dob),flag,country:countries.join(' / '),bouts,wins:bouts===0?0:num('wins'),losses:bouts===0?0:num('losses'),rank:rank===-1||Number.isInteger(rank)&&rank>=1&&rank<=15?rank:null,prev:iso(data.prev),next:iso(data.next),debut:iso(data.debut)})
 }
 return roster
}
