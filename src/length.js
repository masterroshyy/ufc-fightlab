const LengthModel=(()=>{
 function rates(z,time){
 const bouts=z.bouts.filter(r=>r.res!=null),late=bouts.filter(t=>t.f.r>=3),deep=late.filter(t=>t.f.r>=4)
 const s=Model.stats(late),wins=late.filter(r=>r.res===1).length
 return [
   (z.elo-1500)/120,
   Math.log(1+deep.length),
   Math.log(1+late.length),
   (2*wins-late.length)/(late.length+6),
   (s.x[1]-s.y[1])/(s.min+60),
   (s.x[9]-s.y[9])/(s.ct+3600)*4,
   Math.max(0,(Model.age(z,time)||30)-30)/6,
   (z.s.win[0]+z.s.win[1])/(z.s.w+4),
   z.s.sl==null?0:(z.s.x[2]-8*z.s.min)/(z.s.min+40)/3
 ]
 }
 function input(a,b,time){const x=rates(a,time),y=rates(b,time);return x.map((v,i)=>Math.min(2,Math.max(-2,v-y[i])))}
 return {rates,input}
})()
