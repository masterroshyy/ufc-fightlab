/*
  UFCStats event, bout and round facts, via https://github.com/Greco1899/scrape_ufc_stats.
  updateHistory(existing) appends cards not in the current snapshot, preserving historical
  indices and only returning new round keys. A rebuild from {} rechecks older corrections.
  Input is never mutated. Reject a partial source update so a caller can retain its last good copy.
*/
const BASE='https://raw.githubusercontent.com/Greco1899/scrape_ufc_stats/main/ufc_';
const unalias={
  'Rafael Cerquiera':'Rafael Cerqueira','Sean King III':'Sean King','Kai Kamaka III':'Kai Kamaka',
  'YiSak Lee':'Yi Sak Lee','Michael Aswell Jr.':'Michael Aswell','Zach Reese':'Zachary Reese',
  'Levi Rodrigues Jr.':'Levi Rodrigues','Patricio Pitbull':'Patricio Freire','Waldo Cortes Acosta':'Waldo Cortes-Acosta',
  'Matthieu Letho-Duclos':'Matthieu Duclos','Shem Rock':'Shaqueme Rock','Ben Johnston':'Benjamin Donovan Johnston',
  'Nick Galanti':'Nicholas Galanti','Joe Kropschot':'Joseph Kropschot','Hector Santiago':'Hector de Sousa Santiago',
  'Mahammadali Osmanli':'Mehemmedeli Osmanli','Ilimbek Akylbek':'Ilimbek Akylbek Uulu','Cam Nelson':'Cameron Nelson',
  'Adrian Luna Martinetti':'Juan Adrian Luna','Regina Tarin':'Regina Malpica Rivera','Tina Black':'Valesca Machado',
  'Meng Bo':'Bo Meng','Jose Souza':'Jose Henrique','Muhammad Saidov':'Muhammad Said'
};
const aliasOut=Object.fromEntries(Object.entries(unalias).map(([k,v])=>[v,k]));
// Disambiguate different fighters with the same text name by division and/or known UFCStats ID.
const canonical={'Mike Davis':'fb3e61720be4690c','Joey Gomez':'0778f94eb5d588a5','Michael McDonald':'d0314416a7f26527',
  'Jean Silva':'52ef95b5860fb28c','Anthony Romero':'4419acb81e6f0ea4','Victor Valenzuela':'078695e385ec2f57'};
const outcomes=new Map([['W/L',1],['L/W',-1],['D/D',0],['NC/NC',null]]);
function assert(ok,msg){if(!ok)throw new Error('UFCStats mirror: '+msg)}
function dateIso(d){
  if(!d || d==='--') return null;
  const parts=d.replace(',','').split(' '), month='JanFebMarAprMayJunJulAugSepOctNovDec'.indexOf(parts[0].slice(0,3))/3+1;
  assert(parts.length===3&&Number.isInteger(month)&&month>0&&/^\d{4}$/.test(parts[2]),'date format');
  return parts[2]+'-'+String(month).padStart(2,'0')+'-'+parts[1].padStart(2,'0');
}
function seconds(t){
  if(!t || t==='--')return null;
  const [m,s]=t.split(':').map(Number);
  assert(Number.isInteger(m)&&Number.isInteger(s)&&s<60,'time format');
  return 60*m+s;
}
function idOf(s){const id=s.split('/').pop();assert(/^[a-f0-9]{16}$/i.test(id),'ID format');return id}
function splitRow(line) {
  if(!line.includes('"'))return line.split(',').map(s=>s.trim());
  const fields=[];let q=false, field='';
  for (let i=0;i<line.length;i++) {
    let ch=line[i];
    if(ch==='"') {
      if(q&&line[i+1]==='"'){field+='"';i++}else q=!q;
    } else if(ch===','&&!q) {fields.push(field.trim());field=''}
    else field+=ch;
  }
  assert(!q,'unterminated quoted field');
  fields.push(field.trim()); return fields;
}
async function pull(file){
  const r=await fetch(BASE+file+'.csv',{headers:{Accept:'text/csv,text/plain,*/*'},signal:globalThis.AbortSignal?.timeout?.(25000)});
  assert(r.ok,file+' returned '+r.status);
  const text=await r.text();
  assert(text.length>1000&&text.length<30000000,file+' unexpected size');
  return text;
}
async function scan(reader,file,header,process,only){
  const text=await reader(file);let pos=0, first=true;
  while(pos<text.length){
    let end=text.indexOf('\n',pos);
    if(end<0)end=text.length;
    const line=text.slice(pos,end).trim(); pos=end+1;
    if(!line)continue;
    if(first){assert(line===header,file+' columns changed');first=false;continue}
    // Skip stale cards cheaply on periodic refresh, still support quoted event titles.
    if(only&&line[0]!=='"'&&!only.has(line.slice(0,line.indexOf(',')).trim()))continue;
    const row=splitRow(line);if(!only||only.has(row[0]))process(row);
  }
  assert(!first,file+' empty');
}
function statline(s){
  // Knockdowns, significant strikes, total strikes, takedowns, submissions, reversals,
  // control seconds, then head/body/leg/distance/clinch/ground (landed, attempted).
  const pair=i=>s[i].split(' of ').map(Number);
  const z=[+s[4],...pair(5),...pair(7),...pair(8),+s[10],+s[11],seconds(s[12]),...pair(13),...pair(14),...pair(15),...pair(16),...pair(17),...pair(18)];
  assert(z.length===22&&z.every((v,i)=>Number.isInteger(v)&&v>=0||i===9&&v===null),'round data invalid');
  return z;
}
function totals(list,side){
  const sum=Array(22).fill(0);
  for(const r of list) for(let i=0;i<22;i++){
    const v=r[side][i];sum[i]=(v===null||sum[i]===null)?null:sum[i]+v;
  }
  return sum;
}
function division(title,id){
  // UFC 335 official weigh-ins list the BMF title fight at 155 lb.
  if(id==='fc11508eb5ae83b0')return 'Lightweight';
  return title.match(/(?:Women's )?(?:Light Heavyweight|Super Heavyweight|Heavyweight|Middleweight|Welterweight|Lightweight|Featherweight|Bantamweight|Flyweight|Strawweight|Catch Weight|Open Weight)/i)?.[0]||'Open Weight';
}
export async function updateHistory(history={},reader=pull){
  const fighters=[...(history.fighters||[])],events=[...(history.events||[])],fights=[...(history.fights||[])];
  const eventIds=new Set(events.map(e=>e.id)), eventNames=new Set(events.map(e=>e.name));
  const add=[], rounds={};
  await scan(reader,'event_details','EVENT,URL,DATE,LOCATION',([name,url,date,location])=>{
    const id=idOf(url);
    if(!eventIds.has(id)&&!eventNames.has(name)) add.push({name,id,date:dateIso(date),location});
  });
  // Two UFCStats fights listed under Road to UFC 4.6 are absent from the event index.
  // Date and venue from https://www.ufc.com/event/road-ufc-season-4-semifinals.
  if(!eventNames.has('UFC - Road to UFC 4.6')&&!add.some(e=>e.name==='UFC - Road to UFC 4.6'))
    add.push({name:'UFC - Road to UFC 4.6',id:null,date:'2025-08-22',location:'Shanghai, China'});
  if(!add.length) return history;
  add.sort((a,b)=>a.date.localeCompare(b.date));
  const addEvent=new Map(add.map((e,i)=>[e.name,events.length+i]));
  events.push(...add);
  const official=new Map(),nicknames=new Map(),ids=new Map(fighters.map((f,i)=>[f.id,i]));
  await scan(reader,'fighter_details','FIRST,LAST,NICKNAME,URL',([first,last,nick,url])=>{
    official.set(idOf(url),(first+' '+last).trim()); if(nick)nicknames.set(idOf(url),nick);
  });
  const missingIds=new Map();
  for(let i=0;i<fighters.length;i++) if(!fighters[i].id) missingIds.set(fighters[i].name,i);
  await scan(reader,'fighter_tott','FIGHTER,HEIGHT,WEIGHT,REACH,STANCE,DOB,URL',([native,h,w,r,stance,dob,url])=>{
    const id=idOf(url), name=aliasOut[native]||official.get(id)||native;
    const [ft,inch]=h.split("'").map(v=>parseInt(v,10));
    const bio={name,id,dob:dateIso(dob),ht:ft*12+inch||null,wt:parseInt(w,10)||null,reach:parseFloat(r)||null,stance:stance||null,nick:nicknames.get(id)||null};
    // Tape and roster files disagree on these IDs. Restore unambiguous known exceptions.
    // UFC.com/athlete/{tyrell-fortune,john-mitchell,regina-malpica-rivera}; Sherdog IDs 204623 and 233553.
    if(id==='bc7f4b2d4c2724a2'&&native==='Regina Malpica') Object.assign(bio,{name:'Tyrell Fortune',ht:75,wt:240,reach:75.5,dob:'1990-07-04',stance:null});
    else if(id==='ccf25f81fcdaecb4'&&native==='Alexander Trujillo')Object.assign(bio,{name:'John Mitchell',ht:null,wt:155,reach:null,dob:'1995-07-21',stance:null});
    else if((id==='4e30f2761b6bd3b5'&&native==='Jose Montanha')||(id==='1f8cd7634e8286ff'&&native==='Henrique Da Silva Lopes')) Object.assign(bio,{ht:null,wt:null,reach:null,dob:null,stance:null});
    else {
      if(name!==native)bio.alias=native;
      if(id==='9f5609dba6584ab2'&&native==='Regina Malpica Rivera')Object.assign(bio,{ht:67,wt:125,reach:66});
    }
    const i=ids.get(id)??missingIds.get(name)??fighters.length;
    ids.set(id,i);fighters[i]=bio;
  });
  const lookup=new Map();
  for (let i=0;i<fighters.length;i++){
    const f=fighters[i];
    for (const k of [f.name,f.alias].filter(Boolean)) {
      const a=lookup.get(k)||[];a.push(i);lookup.set(k,a);
    }
  }
  function fighter(name,div){
    const list=lookup.get(name)||lookup.get(unalias[name])||[];
    if(list.length===1)return list[0];
    if(list.length>1){
      const uid=name==='Bruno Silva'?(div==='Middleweight'?'12ebd7d157e91701':'294aa73dbf37d281'):canonical[name];
      const match=list.find(i=>fighters[i].id===uid);
      if(match!==undefined)return match;
      const w={Strawweight:115,Flyweight:125,Bantamweight:135,Featherweight:145,Lightweight:155,Welterweight:170,Middleweight:185,'Light Heavyweight':205};
      const candidates=list.filter(i=>fighters[i].wt===w[div.replace("Women's ","")]);
      assert(candidates.length===1,'ambiguous fighter '+name);return candidates[0];
    }
    const i=fighters.length;lookup.set(name,[i]);
    fighters.push({name,id:null,dob:null,ht:null,wt:null,reach:null,stance:null,nick:null});
    return i;
  }
  const idsSeen=new Set(fights.map(f=>f.id)), pending=[], grouped=new Map(), eventHits=new Set();
  await scan(reader,'fight_results','EVENT,BOUT,OUTCOME,WEIGHTCLASS,METHOD,ROUND,TIME,TIME FORMAT,REFEREE,DETAILS,URL',([ev,bout,outcome,weight,method,rnd,time,fmt,ref,detail,url])=>{
    const id=idOf(url);if(idsSeen.has(id))return;
    const names=bout.split(' vs. '),r=+rnd,t=seconds(time), e=addEvent.get(ev);
    assert(outcomes.has(outcome)&&names.length===2&&Number.isInteger(r)&&r>0&&t!==null,'bout data invalid');
    const periods=(fmt.match(/\(([^)]+)\)/)?.[1]||'').split('-').map(Number);
    const sec=periods.slice(0,r-1).reduce((sum,m)=>sum+m*60,t);
    const n=parseInt(fmt,10)||1, div=division(weight,id);
    const fight={e,a:fighter(names[0],div),b:fighter(names[1],div),w:outcomes.get(outcome),div,method,r,t,sec,n,id,x:null,y:null,detail:detail||null,ref:ref||null};
    if(weight.includes('Title')||weight.includes('Championship'))fight.title=weight;
    const key=ev+'\t'+bout, group=grouped.get(key)||[];
    const unit={names,fight,rows:[[],[]]};group.push(unit);grouped.set(key,group);
    eventHits.add(e);idsSeen.add(id);pending.push(fight);
  },addEvent);
  assert(eventHits.size===add.length,'new event data is incomplete');
  await scan(reader,'fight_stats','EVENT,BOUT,ROUND,FIGHTER,KD,SIG.STR.,SIG.STR. %,TOTAL STR.,TD,TD %,SUB.ATT,REV.,CTRL,HEAD,BODY,LEG,DISTANCE,CLINCH,GROUND',s=>{
    if(!s[3])return;
    const group=grouped.get(s[0]+'\t'+s[1]); if(!group)return;
    const ri=Number(s[2].split(' ')[1])-1, side=group[0].names.indexOf(s[3]);
    assert(ri>=0&&side>=0,'unknown round or fighter');
    // Sakuraba and Silveira met twice at the same event. Both feeds have the same ordering.
    const unit=group.find(g=>!g.rows[side][ri]);
    assert(unit,'duplicate stat line');unit.rows[side][ri]=statline(s);
  },addEvent);
  for(const group of grouped.values()) for(const {fight,rows} of group){
    if(!rows[0].length&&!rows[1].length&&events[fight.e].date<'2000-01-01')continue;
    const arr=[];
    for(let i=0;i<fight.r;i++){
      assert(rows[0][i]&&rows[1][i],'rounds incomplete for '+fight.id);arr.push([rows[0][i],rows[1][i]]);
    }
    rounds[fight.id]=arr;fight.x=totals(arr,0);fight.y=totals(arr,1);
  }
  // Source lists main events first. Reverse within a day to preserve tournament order.
  fights.push(...pending.reverse());
  fights.sort((a,b)=>events[a.e].date.localeCompare(events[b.e].date)||a.e-b.e);
  return {fighters,events,fights,rounds};
}
