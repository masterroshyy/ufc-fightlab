// Platinum helmet. Meshes use forward, height and lateral coordinates. The
// shell, jaw liner and face guard each turn around their own exploded view axis.
const drawHelmet=(()=>{
 const {sin,cos,sqrt,atan2,min,max,PI}=Math,rad=PI/180,tau=2*PI
 const ease=x=>x<=0?0:x>=1?1:x*x*(3-2*x)
 const ramp=(t,start,end)=>ease((t-start)/(end-start))
 const pulse=(t,a,b,c,d)=>ramp(t,a,b)*(1-ramp(t,c,d))
 function line(n,point){
  const out=new Float32Array(3*(n+1))
  for(let i=0;i<=n;i++)out.set(point(i/n),i*3)
  return out
 }
 function shell(angle,y,k=1){
  const h=(y-240)/186,r=k*(h<0?sqrt(max(0,1-h*h)):1-.13*h*h)
  return [202*r*cos(angle*rad),y,164*r*sin(angle*rad)]
 }
 const edge=[[0,202],[0,193],[35,199],[48,208],[55,225],[57,248],[54,274],[47,312],[44,348],[47,378],[56,397],[71,403],[85,395],[108,372],[0,366]]
 function makeMesh(small,lite){
  const du=small?15:lite?7.5:5,n=small?10:lite?17:24
  const vertical=[],horizontal=[]
  for(let u=-90;u<=180;u+=du){
   vertical.push(line(n,v=>{
    const a=min(1,v*1.5)*PI/2
    return shell(u+6*cos(a),240-186*cos(a)+max(0,v*3-2)*190)
   }))
  }
  for(let i=small?3:1;i<=29;i+=small?3:lite?2:1){
   const y=i<18?240-186*cos(PI*i/36):240+16*(i-18)
   horizontal.push(line(270/du,v=>{
    const u=270*v-90
    return shell(u,y+16*cos((u-22)*rad)*min(1,(y-54)/85))
   }))
  }
  function rail(angle,j){
   const a=angle*rad
   return [(j===2?75:70)+(j===2?168:192)*cos(a),[260,280,346][j]+[39,52,66][j]*cos(a),(j===2?150:169)*sin(a)]
  }
  const half=sign=>{
   const bars=[],braces=[]
   for(let j=0;j<3;j++){
    const end=j===2?78:90
    bars.push(line(n,q=>rail(sign*end*q,j)))
   }
   const join=(a,b,dip=0)=>line(dip?(small?3:9):1,q=>[
    a[0]+q*(b[0]-a[0])+dip*sin(PI*q),a[1]+q*(b[1]-a[1]),a[2]+q*(b[2]-a[2])])
   braces.push(join([117,211,sign*142],rail(sign*54,0)),
    line(small?3:8,q=>[117-47*q,211+69*q*q,sign*(142+27*q)]),
    join(rail(sign*90,0),rail(sign*90,1)),join(rail(sign*78,2),shell(sign*62,342)))
   for(const a of [6,54])braces.push(join(rail(a*sign,0),rail(a*sign,2),11))
   return {bars,braces}
  }
  const port=(u,y,w,h,slant,k)=>line(small?14:32,q=>shell(u+w*cos(tau*q)-slant*sin(tau*q),y+h*sin(tau*q),k))
  const ear=[1.32,1.16,1].map(k=>port(86,309,12.5*k,32*k,7*k,1.004))
  const hinge=[1,.6].map(k=>port(62,342,5*k,12*k,0,1.012))
  const clamps=[-13,12].map(u=>line(9,q=>shell(u+2.5*cos(q*PI),165+30*q,1.038)))
  const pads=[1,.92,.73,.63].map(r=>line(small?12:36,q=>[88*r*cos(tau*q),306+86*r*sin(tau*q),-117]))
  return {du,vertical,horizontal,ear,hinge,clamps,pads,near:half(1),far:half(-1)}
 }
 const cache=[]
 // Two receiver routes. Distances along each segment are measured once so
 // the moving tip maintains its speed as it breaks toward the sideline.
 const plays=[[[0,0],[-29,-8],[-29,-123],[16,-171]],[[0,0],[-82,-15],[-82,-211],[-46,-239]]]
 for(const route of plays){
  route[0][2]=0
  for(let i=1;i<route.length;i++){
   const p=route[i-1],q=route[i]
   q[2]=p[2]+Math.hypot(q[0]-p[0],q[1]-p[1])
  }
 }
 function drawShell(ctx,t,w,show,relay,compact,vertical,lite,link){
  const mesh=cache[compact?1:lite?2:0]||=makeMesh(compact,lite)
  const {du}=mesh
  const flight=link?.weight??0
  const solo=compact?0:(1-show)*(1-flight)
  // Blend the shell's position, bearing and reflection as a single
  // surface, including when the facemask is partway through assembly.
  const angle=link?link.time*tau/15:w
  const wave=(fn,offset=0)=>(1-flight)*fn(2*w+offset)+flight*fn(2*angle+offset)
  // Release the clips before the mask, seat them last. A single damped
  // overshoot on each axis gives the pieces a little weight at the stops.
  const split=solo*pulse(t,1.45,2.88,4.94,6.18)
  const guard=solo*(pulse(t,1.68,3.03,5.21,6.32)-.036*pulse(t,6.18,6.35,6.36,6.58))
  const liner=solo*pulse(t,1.97,3.25,4.79,6.07)
  const studs=solo*pulse(t,1.18,2.57,5.56,6.56)
  const play=solo*pulse(t,8.01,9.15,12.84,13.94)
  const turn=sin(2.8*(t-3.78))
  const impact=show*pulse(relay,1.55,1.72,1.74,2.12)
  const release=show*pulse(relay,2.12,2.21,2.26,2.72)
  const brace=show*pulse(relay,1.19,1.5,1.5,1.6)
  const kick=22*impact-13*release-6*brace
  const charge=show*pulse(relay,1.5,1.65,2.08,2.43)
  const scale=(1-.316*split-.195*play)*(1-.025*impact)
  const drift=(1-show)*9*wave(sin),lift=(1-show)*wave(cos)
  const rootX=280+drift+(vertical?0:kick)
  const rootY=237+5*lift+(vertical?kick:0)
  const yaw=43+drift+split*(9+8*turn)-play*4+kick*(vertical?.05:.18)
  const tilt=.035+.033*lift+split*.07*turn+kick*(vertical?.004:.001)
  const x0=rootX+split*57+play*32,y0=rootY-64*split+play*10
  const light=242+224*wave(sin,.23)
  ctx.save()
  ctx.lineJoin=ctx.lineCap='round'
  const metal=ctx.createLinearGradient(light-250,180,light+250,265)
  metal.addColorStop(0,'#9299a9');metal.addColorStop(.37,'#d1d6e1')
  metal.addColorStop(.51,'#ffffff');metal.addColorStop(.63,'#cfd2d9');metal.addColorStop(1,'#939bab')
  const stroke=(color,width)=>{ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke()}
  const fill=color=>{ctx.fillStyle=color;ctx.fill()}
  function tube(width){
   const size=width*scale
   if(!compact&&!lite)stroke('#05060a',size+2)
   stroke(metal,compact?size+2:size)
   if(!compact){stroke('#545967',size*.65);if(!lite)stroke('#dce1eb',size*.15)}
  }
  // A shared projection scratch pair avoids allocating thousands of points
  // per frame. The horn of the mask and the shell use the same perspective.
  let cs,sn,pitch,ox,oy,X,Y
  function pose(angle,p,x,y){
   cs=cos(angle*rad);sn=sin(angle*rad);pitch=p;ox=x;oy=y
  }
  function project(f,y,s){
   const z=cs*f+sn*s,k=scale/(1-z/3250)
   X=ox+(cs*s-sn*f)*k;Y=oy+(y-240+z*pitch)*k
  }
  function surface(angle,y,k=1){
   const h=(y-240)/186,r=k*(h<0?sqrt(max(0,1-h*h)):1-.13*h*h)
   project(202*r*cos(angle*rad),y,164*r*sin(angle*rad))
  }
  function trace(points,first=0,end=points.length){
   for(let i=first;i<end;i+=3){
    project(points[i],points[i+1],points[i+2])
    if(i===first)ctx.moveTo(X,Y)
    else ctx.lineTo(X,Y)
   }
  }
  function path(points){ctx.beginPath();trace(points)}
  function pin(x,y,r,color){
   ctx.beginPath();ctx.arc(x,y,r,0,tau);fill(color)
  }
  function guide(a,b,c,d,strength){
   ctx.globalAlpha=.48*strength
   ctx.beginPath()
   for(let i=0;i<12;i++){
    const p=i/12,q=(i+.55)/12
    ctx.moveTo(a+(c-a)*p,b+(d-b)*p);ctx.lineTo(a+(c-a)*q,b+(d-b)*q)
   }
   stroke('#c5d0ec',1.6);ctx.globalAlpha=1
  }
  function mask(near){
   const {bars,braces}=near?mesh.near:mesh.far
   pose(yaw-guard*(11+16*turn),tilt+guard*.085,rootX-guard*69+play*32,rootY+guard*62+play*10)
   ctx.beginPath()
   for(const p of braces)trace(p)
   for(const p of bars)trace(p)
   if(near)tube(11.4)
   else{stroke('#646a78',10*scale);if(!compact)stroke('#272b35',5*scale)}
  }
  // Far-side padding, then the rails which wrap behind the shell.
  pose(yaw,tilt,x0,y0)
  for(let i=0;i<mesh.pads.length;i+=compact?3:1){
   path(mesh.pads[i]);fill('#0a0b0f');stroke('#464957',1.5)
  }
  mask(false)
  pose(yaw,tilt,x0,y0)
  const left=atan2(202*sn,164*cs)/rad-90,right=left+180
  const last=edge.length-1
  edge[0][0]=left;edge[last][0]=right
  function trim(){
   const steps=compact?2:5
   ctx.beginPath()
   for(let i=0;i<last;i++){
    const p=edge[max(0,i-1)],a=edge[i],b=edge[i+1],c=edge[min(last,i+2)]
    for(let j=0;j<steps;j++){
     const u=j/steps,u2=u*u,u3=u*u2
     const wp=u2-.5*(u+u3),wa=1-2.5*u2+1.5*u3,wb=.5*u+2*u2-1.5*u3,wc=(u3-u2)*.5
     surface(wp*p[0]+wa*a[0]+wb*b[0]+wc*c[0],wp*p[1]+wa*a[1]+wb*b[1]+wc*c[1])
     ctx.lineTo(X,Y)
    }
   }
   surface(right,366);ctx.lineTo(X,Y)
  }
  function outline(){
   trim()
   const n=compact?22:48
   for(let i=0;i<=n;i++){
    surface(i<n/2?right:left,240-186*sin(i*PI/n));ctx.lineTo(X,Y)
   }
   surface(left,202);ctx.lineTo(X,Y);ctx.closePath()
  }
  outline()
  const enamel=ctx.createRadialGradient(x0-63,y0-133,0,x0-35,y0-87,245*scale)
  enamel.addColorStop(0,'#292d38');enamel.addColorStop(1,'#07080b')
  fill(enamel)
  ctx.save();ctx.clip()
  // A curved, oblique ribbon with two narrow reflections, a shaded return
  // and a bright meniscus sweeps over the metal, below the wire layer.
  function titanium(travel,amount){
   const crest=x0+scale*(travel*824-321),span=214*scale
   const alloy=ctx.createLinearGradient(crest-span,y0-35,crest,y0+28)
   alloy.addColorStop(0,'#69748c00');alloy.addColorStop(.22,'#c7d1e5')
   alloy.addColorStop(.33,'#ffffff');alloy.addColorStop(.39,'#9fa9bd')
   alloy.addColorStop(.52,'#2f3441');alloy.addColorStop(.74,'#555b6f')
   alloy.addColorStop(.92,'#f5fbff');alloy.addColorStop(1,'#bac6db')
   const opacity=ctx.globalAlpha
   ctx.globalAlpha=amount*opacity
   ctx.beginPath();ctx.moveTo(crest-1.75*span,y0-244*scale)
   for(let i=0;i<=24;i++){
    const h=i/24
    ctx.lineTo(crest+scale*(58-116*h+29*sin(h*tau*1.12+travel*4)+12*cos(h*13+travel*6)),y0+scale*(470*h-244))
   }
   ctx.lineTo(crest-1.75*span,y0+226*scale)
   fill(alloy);stroke('#eef5ff',2.5*scale)
   ctx.globalAlpha=opacity
  }
  if(solo&&t>.05&&t<2.02)titanium((t-.05)/1.97,.88*solo)
  if(solo&&t>13.17&&t<14.98)titanium((t-13.17)/1.81,.68*solo)
  if(flight&&!compact&&show<1)titanium((link.time-.05)/1.97,.88*flight*(1-show))
  if(charge){
   ctx.globalAlpha=.65*charge
   ctx.beginPath();ctx.arc(x0,y0,290,0,tau);fill(metal);ctx.globalAlpha=1
   titanium(ramp(relay,1.5,2.26),charge)
  }
  const grid=ctx.createLinearGradient(light-182,85,light+179,235)
  grid.addColorStop(0,'#727987');grid.addColorStop(.32,'#9ca5b6');grid.addColorStop(.5,'#f2f6ff')
  grid.addColorStop(.67,'#9ca5b6');grid.addColorStop(1,'#5c6372')
  ctx.lineJoin='bevel'
  const from=max(0,Math.floor((left+90)/du)),to=min(mesh.vertical.length-1,Math.ceil((right+90)/du))
  ctx.beginPath()
  for(let i=max(0,from-1);i<to;i++)trace(mesh.vertical[i])
  for(const line of mesh.horizontal)trace(line,from*3,3*(to+1))
  stroke(grid,compact?3.8:lite?1.8:1.19)
  ctx.restore()
  outline();stroke(metal,compact?8:4.5*scale)
  trim();stroke(metal,10*scale)
  if(!compact){stroke('#343844',5*scale);stroke(metal,1.4*scale)}
  for(let i=0;i<3;i+=compact?2:1){
   path(mesh.ear[i]);if(i===2)fill('#080910');stroke(i===2?metal:'#959ba7',i===2?3:1.2)
  }
  // The visible jaw liner drops away from the cheek, revealing its inner
  // ring and radial stitching. Draw it ahead of the shell only while apart.
  if(liner>0){
   surface(86,309)
   const tx=X,ty=Y,px=tx-49*liner,py=ty+182*liner
   guide(tx,ty,px,py,liner)
   const face=.42+.28*liner+.20*liner*turn,rx=46*face*liner,ry=50*liner
   for(let ring=0;ring<6;ring++){
    const r=1-.115*ring
    ctx.beginPath()
    for(let i=0;i<=36;i++){
     const a=i*tau/36
     ctx.lineTo(px+rx*r*cos(a)+(6-ring)*liner*2,py+ry*r*sin(a))
    }
    if(!ring||ring===5)fill('#0d1018')
    stroke(ring===0||ring===5?metal:'#737c8e',ring===0?3:1.5)
   }
   ctx.beginPath()
   for(let i=0;i<18;i++){
    const a=i*tau/18+t
    ctx.moveTo(px+rx*.46*cos(a)+2*liner,py+ry*.46*sin(a))
    ctx.lineTo(px+rx*.97*cos(a)+12*liner,py+ry*.97*sin(a))
   }
   stroke('#b5bdcc',1.3)
  }
  // Eyebrow trim, then shoulder clips and the rails closest to the viewer.
  ctx.beginPath()
  const browCount=compact?8:26
  for(let i=0;i<=browCount;i++){
   const angle=left+(53-left)*i/browCount
   surface(angle,193+16*((angle-22)/53)**2,1.03);ctx.lineTo(X,Y)
  }
  tube(13)
  for(const clamp of mesh.clamps){path(clamp);tube(26)}
  mask(true)
  pose(yaw,tilt,x0,y0)
  for(const p of mesh.hinge){path(p);fill('#080911');stroke(metal,2.2)}
  function stud(u,y,dx,dy,k){
   surface(u,y,1.04)
   const sx=X,sy=Y,ex=X+dx*studs,ey=Y+dy*studs
   const r=k*(7+7*studs),twist=studs*(tau+.5*turn)
   if(studs>0){
    guide(sx,sy,ex,ey,studs)
    for(let i=1;i<=3;i++){
     const x=ex-dx*studs*.055*i,z=ey-dy*studs*.055*i
     pin(x,z,r*.67,'#141724');stroke(metal,1.35)
    }
   }
   pin(ex,ey,r,metal);pin(ex,ey,r*.78,'#242935')
   const ax=cos(twist)*r*.63,ay=sin(twist)*r*.63
   ctx.beginPath();ctx.moveTo(ex-ax,ey-ay);ctx.lineTo(ex+ax,ey+ay);stroke(metal,2.15)
  }
  if(!compact){
   stud(-13,181,-95,-63,.92);stud(12,181,-50,-78,.92);stud(62,342,107,84,1.08)
  }
  if(play>0){
   // At the line of scrimmage the two front rails unwind into a short
   // post and a deep corner. Each has a runner and a fading return line.
   for(let j=0;j<2;j++){
    const p=mesh.far.bars[j]
    const index=3*Math.round((p.length/3-1)*.38)
    project(p[index],p[index+1],p[index+2])
    const bx=X,by=Y,route=plays[j]
    const length=route[3][2]*pulse(t,9.04+j*.29,10.55+j*.67,11.8+j*.39,12.89-j*.12)
    if(length<=0)continue
    let tx=bx,ty=by,dx=0,dy=0
    ctx.globalAlpha=play*min(1,length/38)
    ctx.beginPath();ctx.moveTo(bx,by)
    for(let i=1;i<route.length;i++){
     const a=route[i-1],b=route[i],d=b[2]-a[2]
     dx=(b[0]-a[0])/d;dy=(b[1]-a[1])/d
     const run=min(d,length-a[2])
     tx=bx+play*(a[0]+run*dx);ty=by+play*(a[1]+run*dy)
     ctx.lineTo(tx,ty)
     if(length<=b[2])break
    }
    stroke('#c0d9ff20',13);stroke('#5a6680',6.8);stroke('#f0f6ff',3.6)
    pin(bx,by,6,'#0a0c12');stroke('#fff',2.4)
    ctx.beginPath();ctx.moveTo(tx-12*dx+7*dy,ty-12*dy-7*dx);ctx.lineTo(tx,ty)
    ctx.lineTo(tx-12*dx-7*dy,ty-12*dy+7*dx);stroke('#f7faff',4)
    pin(tx,ty,9,'#d8efff24');pin(tx,ty,3,'#fff')
    ctx.globalAlpha=1
   }
  }
  ctx.restore()
 }
 // The Blitz follows the original 15 seconds. Precompute the spark rays
 // and stroke the whole burst in one path, including on smaller portraits.
 const rays=new Float32Array(80)
 for(let i=0;i<40;i++){
  const r=72+157*Math.abs(sin(i*72))
  rays[2*i]=r*cos(i*2.4);rays[2*i+1]=r*sin(i*2.4)
 }
 return function drawHelmet(ctx,phase,relay=-1,compact=false,vertical=false,lite=false,link=null){
  const t=20*(phase%1),show=relay<0||compact?0:pulse(relay,0,.5,5.1,5.8)
  if(t<15)return drawShell(ctx,t,t*tau/15,show,relay,compact,vertical,lite,link)
  const u=(t-15)/5
  // Match the shell's angular speed at each splice. The small account
  // control keeps its single, gently rotating helmet throughout.
  if(compact)return drawShell(ctx,t,PI*(2*u+ease(u))/3,0,relay,true,vertical,lite)
  const enter=pulse(u,.035,.265,.735,.965)
  const w=tau*u-2/3*sin(tau*u)*(1-enter)
  const pair=enter*(1-show)*(1-(link?.weight??0))
  if(!pair)return drawShell(ctx,t,w,show,relay,false,vertical,lite,link)
  const lunge=pair*pulse(u,.335,.482,.512,.67)
  const squeeze=pair*pulse(u,.477,.498,.52,.57)
  const hit=pair*pulse(u,.47,.49,.51,.696)
  ctx.save()
  ctx.lineCap='round'
  for(let i=0;i<4;i++){
   const r=ramp(u,.45+i*.028,.74+i*.028)
   if(!r||r>=1)continue
   ctx.globalAlpha=pair*(1-r)*.78
   ctx.beginPath();ctx.ellipse(256,265,14+96*r,30+237*r,0,0,tau)
   ctx.strokeStyle='#d7ecff';ctx.lineWidth=lite?3.8:2.8;ctx.stroke()
  }
  // Both sides use the same projected mesh. Collapse the pair to the
  // right helmet as the relay takes over, then resume from the held pose.
  const spread=139*pair-29*lunge+6*squeeze
  const scale=1-.51*pair+.055*lunge-.024*squeeze
  for(let side=-1;side<=1;side+=2){
   ctx.save()
   ctx.translate(256+side*spread,262);ctx.rotate(side*(.07*pair-.17*lunge))
   ctx.translate(0,-6-13*lunge);ctx.scale(side*scale,scale);ctx.translate(-256,-256)
   ctx.globalAlpha=side<0?.84*pair:1-.13*pair
   drawShell(ctx,t,w,show,relay,false,vertical,lite,link)
   ctx.restore()
  }
  if(hit){
   ctx.globalAlpha=hit
   const flare=ctx.createRadialGradient(256,262,0,256,262,106)
   flare.addColorStop(0,'#ffffff');flare.addColorStop(.14,'#cfecffbb')
   flare.addColorStop(.38,'#9abfff58');flare.addColorStop(1,'#578dff00')
   ctx.beginPath();ctx.arc(256,262,106,0,tau);ctx.fillStyle=flare;ctx.fill()
   const d=ramp(u,.474,.73)
   ctx.beginPath()
   for(let i=0;i<(lite?36:80);i+=2){
    const x=rays[i]*d,y=rays[i+1]*d
    ctx.moveTo(256+.8*x,262+.8*y);ctx.lineTo(256+x,262+y)
   }
   ctx.strokeStyle='#f1faff';ctx.lineWidth=lite?2.5:1.8;ctx.stroke()
  }
  ctx.restore()
 }
})()
