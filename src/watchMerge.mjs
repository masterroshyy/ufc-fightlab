
export function mergeRoster(source,watch,data,moves){
 const norm=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ł/g,'l').replace(/đ/g,'d').replace(/[^a-z0-9]/g,'')
 const f=source.fighters.map(z=>({...z,watch:false}))
 const byUid=new Map(f.filter(z=>z.uid).map(z=>[z.uid,z]))
 const byNorm=new Map(f.map(z=>[norm(z.name),z]))
 const known=new Map(data.extra.map(z=>[z.uid,z]))
 for(let w of watch){
  let k=norm(w.name),id=data.uids[k],r=byUid.get(id)||byNorm.get(k)
  if(!r){
   r={...known.get(id),name:known.get(id)?.name||w.name,uid:id||null,status:known.has(id)?'Signed':'Watch only',div:known.get(id)?.div||w.divisions?.[0]?.replace(/\b\w/g,l=>l.toUpperCase())||'Unknown',country:known.get(id)?.country||w.country,conflict:!known.has(id)}
   f.push(r);byNorm.set(k,r);if(id)byUid.set(id,r)
  }
  r.watch=true;r.watchPage=w.profile;r.watchName=w.name;r.country=r.country||w.country
 }
 const last=new Map()
 for(let m of moves)if(!last.has(norm(m.name))&&!m.ambiguous)last.set(norm(m.name),m)
 for(let z of f){
  let d=data.direct[z.uid],change=[last.get(norm(z.name)),last.get(norm(z.watchName))].filter(Boolean).sort((a,b)=>b.date.localeCompare(a.date))[0]
  z.latest=change
  if(d){
   z.ufc=z.ufc||d.ufc
   if(z.watch&&z.conflict&&z.listed&&d.status==='Active'&&!d.report){z.conflict=false;z.status='Listed'}
   if(d.report&&(!change||change.date<=d.date)&&!z.card){z.status='Review';z.conflict=true;z.report=d.report}
  }
  if(change?.kind==='Added'&&change.date>='2026-12-23'&&z.watch&&z.conflict&&!z.report){
    z.status='New listing';z.conflict=false
  }
  if(change?.kind==='Removed'&&change.date>='2026-12-23'&&!z.watch&&!z.card&&z.status!=='Suspended'){
   z.status='Review';z.conflict=true
  }
 }
 return {...source,fighters:f,watchCount:watch.length}
}

