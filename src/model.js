// Single implementation shared by the pre-fight feature builder, backtest and app.
const Model=(()=>{
const day=86400000, sum=a=>a.reduce((s,n)=>s+n,0),clip=(x,h=3)=>Math.max(-h,Math.min(h,x)),sig=x=>1/(1+Math.exp(-x)),dot=(x,w)=>sum(x.map((a,i)=>a*w[i]))
const labels=['UFC Elo','Career win rate','Recent results','Opponent strength','Strike margin','Accuracy','Strike defense','Knockdowns','Takedown margin','Takedown defense','Control margin','Submission pressure','Finish margin','Reach','Height','Age','Age over 32','Layoff','UFC experience','Recent striking','Style history','Striking pace','KO losses','Grappling matchup']
function empty(bio={}){return {...bio,elo:1500,bouts:[],div:'',last:null}}
function classify(m){return /KO/i.test(m)?0:/SUB/i.test(m)?1:/dec/i.test(m)?2:-1}
const age=(z,t)=>z.dob?(Date.parse(z.asOf||t)-Date.parse(z.dob))/(day*365.2425):null
function stats(bouts){
 let x=Array(22).fill(0),y=x.slice(),w=0,l=0,d=0,nc=0,time=0,ct=0,known=0,n=0,win=[0,0,0],loss=win.slice(),total=0
 for(const b of bouts){
  let m=classify(b.f.method)
  if(b.res===1){w++;if(m>=0)win[m]++}else if(b.res===-1){l++;if(m>=0)loss[m]++}else if(b.res===0)d++;else nc++
  total+=b.f.sec||0
  if(!b.x||!b.y||!b.f.sec) continue
  n++;time+=b.f.sec
  if(b.x[9]!=null&&b.y[9]!=null){ct+=b.f.sec;known++}
  for(let i=0;i<22;i++){x[i]+=b.x[i]||0;y[i]+=b.y[i]||0}
 }
 let min=time/60, rate=(num,den)=>den?num/den:null, def=(n,t)=>t?1-n/t:null
 const s={w,l,d,nc,n,total,x,y,time,min,win,loss,ct,known,sl:rate(x[1],min),sa:rate(y[1],min),acc:rate(x[1],x[2]),def:def(y[1],y[2]),td:rate(15*x[5],min),ta:rate(15*x[6],min),tda:rate(x[5],x[6]),tdd:def(y[5],y[6]),ctrl:rate(x[9],ct),oppctrl:rate(y[9],ct),sub:rate(15*x[7],min),kd:rate(15*x[0],min)}
 s.style=n<2||min<5?'Unclassified':s.ta>=5||(s.ctrl>=.32&&s.ta>=2)||s.sub>=2?'Grappler':s.ta<=2&&(s.ctrl??0)<.2&&s.sub<1.2?'Striker':'Balanced'
 return s
}
function profile(z){z.s=stats(z.bouts);z.recent=stats(z.bouts.slice(-5));z.style=z.s.style;return z}
function values(z,q,t){
 const s=z.s,r=z.recent,{x,y,w,l,win,loss,min,ct}=s,k=w+l,yrs=age(z,t)??30
 const opp=z.bouts.filter(b=>b.res),style=opp.filter(b=>b.style===q.style&&b.style!=='Unclassified')
 const days=z.last?(Date.parse(z.asOf||t)-Date.parse(z.last))/day:180
 return [(z.elo-1500)/100,(w-l)/(k+6)*2,(r.w-r.l)/(r.w+r.l+4)*2,sum(opp.map(b=>b.elo-1500))/(k+3)/75,(x[1]-y[1])/(min+30),(x[1]-.45*x[2])/(x[2]+150)*10,(.45*y[2]-y[1])/(y[2]+150)*10,(x[0]-y[0])*15/(min+35),(x[5]-y[5])*10/(min+35),(.35*y[6]-y[5])/(y[6]+15)*5,(x[9]-y[9])/(ct+1800)*4,(x[7]-y[7])*15/(min+45),((win[0]+win[1])-(loss[0]+loss[1]))/(k+6)*3,(z.reach??72)/4,(z.ht??70)/3,(yrs-30)/5,Math.max(0,yrs-32)/5,Math.max(0,days-210)/365,Math.log1p(k)/2,(r.x[1]-r.y[1])/(r.min+25),sum(style.map(b=>b.res))/(style.length+6)*3,(x[2]-8*min)/(min+30)/3,loss[0]/(k+6)*4,(x[6]*15/(min+45))*((q.s.y[5]-.35*q.s.y[6])/(q.s.y[6]+12))]
}
function features(a,b,t){
 let av=values(a,b,t),bv=values(b,a,t)
 let v=av.map((x,i)=>clip(x-bv[i]))
 if(!a.reach||!b.reach)v[13]=0
 if(!a.ht||!b.ht)v[14]=0
 if(!a.dob||!b.dob)v[15]=v[16]=0
 return v
}
function methodFeatures(a,b,n,div,t){
 let s=a.s,o=b.s, {x,min,win,w}=s, {y,loss,l}=o, d=String(div).toLowerCase().replace(/^w /,'women ')
 return [1,+(n===5),+d.includes('women'),+d.includes('heavy'),+(/fly|bantam|straw|feather/.test(d)),(age(b,t)??30)/10-3,
 ...[0,1].flatMap(i=>[win[i]/(w+4)*3,loss[i]/(l+4)*3]),x[0]*15/(min+30),y[0]*15/(o.min+30),x[7]*15/(min+45),y[7]*15/(o.min+45),
 x[9]/(s.ct+900)*3,y[9]/(o.ct+900)*3,(x[1]-3.5*min)/(min+25),(y[1]-3.5*o.min)/(o.min+25),Math.log1p(w+l)/2].map(x=>clip(x))
}
function build(data,onBefore){
 let list=data.fighters.map((v,i)=>profile(empty({...v,i}))),dist={},fs=data.fights
 for(let i=0;i<fs.length;){
  const date=data.events[fs[i].e].date; let j=i
  while(j<fs.length&&data.events[fs[j].e].date===date)j++
  const updates=[]
  for(let h=i;h<j;h++){
   let f=fs[h],a=list[f.a],b=list[f.b],method=classify(f.method)
   if(onBefore&&f.w&&a.s.n&&b.s.n&&date>='2001-01-01')onBefore(a,b,f,date,method)
   const delta=f.w==null?0:36*((f.w+1)/2-1/(1+10**((b.elo-a.elo)/400)))
   if(method>=0&&method<2&&f.w&&[3,5].includes(f.n)&&f.r<=f.n&&date>='2001-01-01'){
    const key=f.n+'-'+method; (dist[key]??=Array(f.n).fill(1))[f.r-1]++
   }
   for(let [z,q,res,x,y,change] of [[a,b,f.w,f.x,f.y,delta],[b,a,f.w==null?null:-f.w,f.y,f.x,-delta]]){
    let bout={f,date,res,x,y,opp:q.i,style:q.style,elo:q.elo,newElo:z.elo+change}
    updates.push(()=>{z.elo+=change;z.last=date;z.div=/weight/i.test(f.div)&&!/^catch/i.test(f.div)?f.div:(z.div||f.div);z.bouts.push(bout);profile(z)})
   }
  }
  updates.forEach(fn=>fn()); i=j
 }
 return {list,dist}
}
function forecast(a,b,n,div,t,model){
 if(!a?.s.n||!b?.s.n||a===b)return null
 const v=features(a,b,t),parts=v.map((x,i)=>x*model.win[i])
 const methods=(z,q)=>{let x=methodFeatures(z,q,n,div,t),u=model.method.map(w=>Math.exp(dot(x,w)));return u.map(y=>y/sum(u))}
 return {p:sig(sum(parts)),parts,m:[methods(a,b),methods(b,a)]}
}
return {build,stats,empty,profile,features,methodFeatures,forecast,age,labels,sum,sig,dot,classify}
})()
