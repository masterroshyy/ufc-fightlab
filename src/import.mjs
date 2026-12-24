// Local text importer for professional MMA history supplied by the user.
// A pasted row is a claim by the user, never represented as a licensed data feed.
// Preferred: Date | Result | Opponent | Method | Round | Event. Also accepts TSV and quoted CSV.
// Header fields can be reordered. Discard amateur, exhibition, canceled and future matches.
const MONTHS=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
function day(raw){
 let y,m,d;
 const s=raw.replace(/(\d)(st|nd|rd|th)\b/gi,'$1').replace(/,/g,' ').trim().replace(/\s+/g,' ').toLowerCase();
 const x=s.match(/^(\d{4})[ .\/-](\d\d?|[a-z]{3,9})[ .\/-](\d\d?)$/),
       a=s.match(/^(\d\d?|[a-z]{3,9})[ .\/-](\d\d?)[ .\/-](\d{4})$/),
       b=s.match(/^(\d\d?)[ .\/-]([a-z]{3,9})[ .\/-](\d{4})$/);
 if(x)[,y,m,d]=x;
 else if(a)[,m,d,y]=a;
 else if(b)[,d,m,y]=b;
 else return null;
 m=/^\d+$/.test(m)?+m:1+MONTHS.indexOf(m.slice(0,3));
 const t=new Date(Date.UTC(+y,m-1,+d));
 if(+y<1900||t.getUTCFullYear()!==+y||t.getUTCMonth()!==m-1||t.getUTCDate()!==+d||t.getTime()>Date.now())return null;
 return t.toISOString().slice(0,10);
}
const result=x=>({win:'W',won:'W',w:'W',l:'L',loss:'L',lost:'L',draw:'D',d:'D',nc:'NC',nocontest:'NC'})[x.toLowerCase().replace(/[ .\/-]/g,'')]||null;
const skip=/\b(?:cancel(?:l?ed|lation)|scrapped|scheduled|upcoming|amateur|ammy|exhibition|grappling|kickboxing|muay thai|boxing|bare knuckle|bjj|wrestling)\b/i;
const method=/^(?:T?KO(?:\/TKO)?|\(T\)KO|TKO|SUB(?:MISSION)?|DEC(?:ISION)?|S-DEC|U-DEC|M-DEC|UD|SD|MD|DQ|DISQUALIFICATION|NC|No Contest|Draw|Split Decision|Majority Decision|Unanimous Decision|Technical Decision|Technical Submission|Forfeit)\b/i;
function cells(line){
 if(line.includes('\t'))return line.split('\t').map(x=>x.trim());
 if(line.includes('|'))return line.split('|').map(x=>x.trim());
 if(line.includes(' • '))return line.split(' • ').map(x=>x.trim());
 if(line.includes(';'))return line.split(';').map(x=>x.trim());
 if((line.match(/,/g)||[]).length>=3){
   let row=[],word='',quoted=false;
   for(let j=0;j<line.length;j++){
     let c=line[j];
     if(c==='"'){if(quoted&&line[j+1]==='"'){word+='"';j++;}else quoted=!quoted;}
     else if(c===','&&!quoted){row.push(word.trim());word='';}else word+=c;
   }
   if(quoted)return [];
   row.push(word.trim());return row;
 }
 return line.split(/\s{2,}/).map(x=>x.trim());
}
function toRound(s){
 const r=String(s||'').match(/(?:^|\s)(?:r(?:d|ound)?\.?\s*)?(\d{1,2})\b/i);
 return r&&+r[1]>0&&+r[1]<=30?+r[1]:null;
}
function rowOf(date,code,opp,how,round,event){
 const d=day(date||''),r=result(code||'');
 if(!d||!['W','L','D','NC'].includes(r)||!opp||!how||!event||![opp,how,event].every(t=>typeof t==='string'&&t.length<=180&&!/[<>\x00-\x1f]/.test(t)&&!/^[-=@+]/.test(t)))return null;
 if(!/\p{L}/u.test(opp)||opp.length>90||skip.test(opp+' '+event)||/^(?:tba|unknown|opponent|n\/a)$/i.test(opp))return null;
 return {date:d,opp:opp.replace(/^vs\.?\s+/i,'').trim(),rank:null,event,result:r,method:how,round:toRound(round)};
}
function loose(tokens){
 tokens=tokens.map(x=>x.trim()).filter(Boolean);
 if(tokens.length<4||tokens.length>30||skip.test(tokens.join(' ')))return null;
 let code=tokens.find(x=>result(x)),date=tokens.find(x=>day(x)),how=tokens.find(x=>method.test(x)&&!result(x));
 if(!date){
   let k=tokens.findIndex(x=>/^\d{4}$/.test(x));
   if(k>=0&&k+1<tokens.length&&day(tokens[k]+' '+tokens[k+1])) {date=tokens[k]+' '+tokens[k+1];tokens.splice(k,2,date);}
 }
 if(!code||!how||!date)return null;
 const timing=tokens.find(x=>/^(?:\d+:\d{2}\s*[·|,•-]?\s*)?R(?:ound|d)?\.?\s*\d{1,2}(?:\s*[·|,•-]?\s*\d+:\d{2})?$/i.test(x));
 const info=tokens.filter(x=>x!==code&&x!==date&&x!==how&&x!==timing&&!/^(?:[0-9:, .-]+(?:NC)?|(?:round|rd|r)\.?\s*\d{1,2}|pro mma|pro|mma|main card|prelims|main event|co-main event|view bout)$/i.test(x));
 if(info.length!==2)return null;
 const rd=timing?.match(/R(?:ound|d)?\.?\s*(\d+)/i)?.[1]||tokens.find(x=>/^(?:r(?:d|ound)?\.?\s*)?\d{1,2}$/i.test(x))||how.match(/\br(?:d|ound)?\.?\s*\d+\b/i)?.[0];
 return rowOf(date,code,info[0],how,rd,info[1]);
}
export function parseTapology(text){
 if(typeof text!=='string'||text.length>350000)return [];
 const lines=text.replace(/\r\n?/g,'\n').replace(/[\u00A0\u2009\u202F]/g,' ').replace(/[\u200B\uFEFF]/g,'').split('\n').map(x=>x.trim()).filter(Boolean);
 const parsed=new Map();
 const add=r=>{if(r)parsed.set(r.date+'|'+r.opp.toLowerCase(),r)};
 let header=null,block=[];
 for(const line of lines) {
  if(line.length>1200||/[<>]/.test(line)){block=[];continue;}
  if(/^(?:amateur|exhibition|kickboxing|muay thai|boxing|grappling)(?:\b|$)/i.test(line)){add(loose(block));block=[];break;}
  if(skip.test(line)){add(loose(block));block=[];continue;}
  let c=cells(line);
  if(c.length>=4){
    add(loose(block));block=[];
    const ids=c.map(x=>x.toLowerCase().replace(/\s+/g,' '));
    if(ids.includes('date')&&ids.some(x=>['opp','opponent','opponent name'].includes(x))){
      header=[['date'],['result','outcome','w/l','w/l/d'],['opp','opponent','opponent name'],['method','finish','win method'],['round','rd','r'],['event','promotion','event name']].map(a=>ids.findIndex(x=>a.includes(x)));continue;
    }
    if(header){add(rowOf(...header.map(i=>c[i])));continue;}
    if(c.length===6&&day(c[0])&&result(c[1])){add(rowOf(...c));continue;}
    add(loose(c));continue;
  }
  if(c.length>1&&c.length<4&&(block.length||result(c[0]))){
    if(result(c[0])){add(loose(block));block=[];}
    block.push(...c);continue;
  }
  if(result(line)||/^(?:W|L|D|NC)\s+(?:KO|TKO|SUB|DEC|DQ)\b/i.test(line)){
    add(loose(block));block=[];
    if(!result(line)){let [r,...rest]=line.split(/\s+/);block.push(r,rest.join(' '));continue;}
  }
  if(block.length||result(line))block.push(line);
 }
 add(loose(block));
 return [...parsed.values()].sort((a,b)=>b.date.localeCompare(a.date));
}
