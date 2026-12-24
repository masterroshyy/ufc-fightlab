
function chart(series,names,labels,fmt=N){
 const r=series[0].length;if(r<2)return ''
 const data=series.flat(),top=Math.max(...data),low=Math.min(...data),gap=top-low||1, hi=top+gap*.1,lo=low-gap*.1
 const px=i=>63+414*i/(r-1),py=v=>14+(hi-v)*119/(hi-lo)
 return `<div class="chart"><svg viewBox="0 0 500 164" role="img" aria-label="${esc(names.join(' and '))} trend">
 ${[low+gap,low+gap/2,low].map(v=>`<path d="M63 ${py(v)}H480" stroke="#383c44"/><text x="56" y="${py(v)+4}" text-anchor="end">${esc(fmt(v))}</text>`).join('')}
 ${series.map((vs,j)=>`<polyline fill="none" stroke="${j?'var(--p)':'var(--g)'}" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" points="${vs.map((v,i)=>px(i)+','+py(v)).join(' ')}"/>
 ${r<=60?vs.map((v,i)=>`<circle fill="${j?'var(--p)':'var(--g)'}" cx="${px(i)}" cy="${py(v)}" r="3.2"><title>${esc(labels[i]+' · '+names[j]+' '+fmt(v))}</title></circle>`).join(''):''}`).join('')}
 <text x="63" y="157">${esc(labels[0])}</text><text x="478" y="157" text-anchor="end">${esc(labels.at(-1))}</text></svg>
 <div class="row btw">${names.map((t,i)=>`<small class="${i?'purple':'green'}">${esc(t)}</small>`).join('')}</div></div>`
}
function career(z){
 const s=z.s,r=z.recent,bouts=z.bouts.filter(t=>t.res)
 const opp=Model.sum(bouts.map(t=>t.elo))/bouts.length
 const parts=[['Striker','Strikers'],['Grappler','Grapplers'],['Balanced','Balanced'],['south','Southpaws'],['orth','Orthodox'],['above','Higher-rated opponents'],['five','5-round bookings'],['break','After 365+ days out']]
 return `<h4>UFC rating over time</h4>${chart([[1500,...z.bouts.map(t=>t.newElo)]],['Elo after each appearance'],['Debut',...z.bouts.map(t=>when(t.date))],x=>N(x,0))}
 ${kv('Mean opponent Elo at fight time',N(opp,0))}${grid(['Metric','Career','Last five'],metricDefs.map(([k,l,fmt])=>[l,(fmt||N)(s[k]),(fmt||N)(r[k])]))}
 <h4>Opponent and scheduling splits</h4>
 ${grid(['Sample','W–L–D','Bouts','Strike ±/m','TD / 15'],parts.map(([key,label])=>{
  const set=z.bouts.filter((r,i)=>key==='above'?r.elo>(z.bouts[i-1]?.newElo||1500):key==='south'?roster[r.opp].stance==='Southpaw':key==='orth'?roster[r.opp].stance==='Orthodox':key==='five'?r.f.n===5:key==='break'?i>0&&(Date.parse(r.date)-Date.parse(z.bouts[i-1].date))>=365*864e5:r.style===key)
  let t=Model.stats(set);return [label,set.length?rec(t):'—',set.length,t.n?N(t.sl-t.sa):'—',N(t.td)]
 }))}${note('Stance uses the latest listed bio. Rating and style use information available before the matchup. The layoff counts calendar days between UFC appearances, regardless of fights elsewhere.')}`
}
function extraContext(f){
 const [a,b]=sides(f)
 if(Math.min(a.s.n,b.s.n)>=3)return ''
 return panel('Outside the UFC',compareHead(a,b)+[['Pro record','record'],['Pro debut','debut'],['Win finish rate','finish'],['Last fight','last'],['Team','team']].map(([k,field])=>`<div class="tape"><b>${esc(a.fm?.[field]||'—')}</b><span>${k}</span><b>${esc(b.fm?.[field]||'—')}</b></div>`).join('')+`<div class="actions">${[a,b].filter(z=>z.fm).map(z=>btn(last(z)+' history',"profile("+z.i+",'Pro history')",'subtle')).join('')}</div>`+note('FightMatrix records include other promotions. Use the timelines to check past opponents and level of competition. The model withholds predictions when either side has no measured UFC performance.'))
}

