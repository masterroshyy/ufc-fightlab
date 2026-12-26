// Included inside Sports. All charts are tied to a verified fixture and score.
 function liveInsight(g,r){
  const s=g.situationData||{},a=e(g.a.abbr||g.a.name),b=e(g.b.abbr||g.b.name)
  const cap=(label,value='')=>'<div class="px-caption"><b>'+e(label)+'</b><span>'+e(value)+'</span></div>'
  let body=''
  if(g.verification)body+='<small class="px-verify">'+e(g.verification.source)+' · '+({match:'Scores agree',recovered:'Recovered score',checking:'Score feeds differ · rechecking'}[g.verification.state]||'Awaiting verification')+' · '+e(when(g.verification.checked,'seconds'))+' ET</small>'
  if(c.kind==='football'&&Number.isFinite(s.yardLine)&&s.yardLine>=0&&s.yardLine<=100){
   const team=sides(g).find(t=>getId(t)===String(s.possession))
   const f=s.possessionText?.match(/^(\S+)\s+(\d+)$/)
   const pos=f&&[g.a.abbr,g.b.abbr].includes(f[1])?(f[1]===g.a.abbr?+f[2]:100-f[2]):s.yardLine
   const to=n=>Number.isInteger(n)?' · '+n+' TO':''
   body+=cap(s.downDistanceText||'Field position',team?team.name+' possession':'')+
    '<div class="px-gridiron"><i style="left:'+pos+'%"></i></div><div class="px-caption"><span>'+a+to(s.homeTimeouts)+'</span><span>50</span><span>'+b+to(s.awayTimeouts)+'</span></div>'
  }
  if(c.kind==='baseball'&&Number.isFinite(s.outs)){
   body+='<div class="px-duo"><div class="px-diamond">'+['onThird','onSecond','onFirst'].map(k=>'<i class="'+(s[k]?'on':'')+'" title="'+k+'"></i>').join('')+'</div><div>'+cap('Count',(s.balls??'–')+' – '+(s.strikes??'–')+' · '+s.outs+' out')+e([s.batter,s.pitcher].filter(Boolean).join(' vs '))+'</div></div>'
  }
  if(r?.trend?.length>1){
   const series=r.trend,x=i=>600*i/(series.length-1)
   const points=series.map((v,i)=>x(i).toFixed(1)+','+(100-100*v).toFixed(1)).join(' ')
   const moves=series.slice(1).map((v,i)=>({i:i+1,d:v-series[i]})).sort((u,v)=>Math.abs(v.d)-Math.abs(u.d))
   const best=moves[0]
   body+=cap((g.a.abbr||g.a.name)+' win probability',pct(series.at(-1))+' · ESPN')+
    '<svg viewBox="0 0 600 100" preserveAspectRatio="none" class="px-line" role="img" aria-label="Home win probability from ESPN, in play order"><path d="M0 50H600" stroke="var(--m)" stroke-dasharray="5 5"/><polyline fill="none" stroke="var(--g)" stroke-width="2.5" vector-effect="non-scaling-stroke" points="'+points+'"/><circle cx="'+x(best.i)+'" cy="'+(100-100*series[best.i])+'" r="4" fill="var(--sky)"/></svg>'+
    '<small>Largest change · '+(best.d>0?a:b)+' +'+N(Math.abs(best.d)*100,1)+' pts · '+series.length+' updates</small>'
  }
  if(typeof inplay==='function')body+=inplay(g,r)
  if(r?.shots?.length&&['basketball','hockey'].includes(c.kind)){
   const basket=c.kind==='basketball',h=basket?48:100
   const coords=r.shots.filter(([x,y])=>x<=(basket?50:100)&&y<=h)
   const goals=basket?'<path d="M17 0V19H33V0M3 0V10A23 23 0 0 0 47 10V0"/><circle cx="25" cy="4" r="1"/><circle cx="25" cy="19" r="6"/>':'<path d="M50 0V100M25 0V100M75 0V100"/><circle cx="50" cy="50" r="10"/>'
   if(coords.length)body+=cap(basket?'Shot locations':'Shot coordinates',coords.length+' reported')+
    '<div class="px-shots">'+[1,0].map(k=>{
     const shots=coords.filter(x=>x[2]===k)
     return '<div><svg viewBox="0 0 '+(basket?50:100)+' '+h+'" role="img" aria-label="Reported shot locations"><g fill="none" stroke="var(--m)" stroke-width=".25">'+goals+'</g>'+shots.map(([x,y,,hit,text])=>'<circle cx="'+x+'" cy="'+y+'" r="'+(basket?.76:1.4)+'" stroke-width=".32" stroke="var(--'+(k?'g':'sky')+')" fill="'+(hit?'var(--'+(k?'g':'sky')+')':'var(--panel)')+'"><title>'+e(text)+'</title></circle>').join('')+'</svg><b>'+(k?a:b)+'</b> · '+shots.filter(t=>t[3]).length+' / '+shots.length+'</div>'
    }).join('')+'</div><small>Filled marks are scores. Only reported coordinates are plotted.</small>'
  }
  if(r?.drives?.length)body+='<details><summary>Drive history · '+r.drives.length+'</summary>'+table(['Period','Team','Drive','Result'],r.drives.slice().reverse().map(d=>[d.q||'–',e(d.team),e(d.text),e(d.result)]))+'</details>'
  if(r?.log?.length){
   const run=r.log.slice().reverse().filter(x=>x.score&&x.team)
   if(c.kind==='basketball'&&run.length){
    const side=run.at(-1).team,k=side===getId(g.a)?0:1
    const last=run.findLast(x=>x.team!==side)
    if(last){const pts=run.at(-1).score[k]-last.score[k];if(pts>0)body+=cap('Current run',(k?g.b.abbr:g.a.abbr)+' '+pts+'–0')}
   }
   body+='<details><summary>Recent play log · '+r.log.length+'</summary><div class="px-over">'+r.log.map(p=>'<p><small>'+e([p.period,p.clock].filter(Boolean).join(' · '))+'</small> '+e(p.text)+'</p>').join('')+'</div></details>'
  }
  const pf=(r?.players||[]).map(p=>[p,p.stats.find(s=>/^(?:[a-z]+ )?PF$/i.test(s.label))]).filter(([,v])=>v&&Number(v.value)>=4)
  if(pf.length)body+=cap('Fouls',pf.map(([p,x])=>p.name+' ('+x.value+')').join(' · '))
  return body?'<div class="px-live">'+body+'</div>':''
 }
