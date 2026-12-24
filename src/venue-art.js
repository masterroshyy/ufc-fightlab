// Plan views. Draw the two halves from one set of markings to keep them aligned.
function venueArt(kind){
 const line=(d,attrs='')=>'<path d="'+d+'" '+attrs+'/>'
 const circle=(x,y,r,attrs='')=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" '+attrs+'/>'
 const rect=(x,y,w,h,r=0)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'"/>'
 const halves=(w,s)=>s+'<g transform="translate('+w+' 0) scale(-1 1)">'+s+'</g>'
 const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('')
 const art=(w,h,s)=>'<svg class="sp-venue" aria-hidden="true" focusable="false" viewBox="-18 -18 '+(w+36)+' '+(h+36)+'" fill="none" stroke="currentColor" stroke-linejoin="round">'+s+'</svg>'
 switch(kind){
 case 'basketball':
  return art(940,500,rect(0,0,940,500)+line('M470 0V500')+circle(470,250,60)+circle(470,250,20)+
   halves(940,line('M0 30H142A237.5 237.5 0 0 1 142 470H0M0 170H190V330H0M190 190a60 60 0 0 1 0 120M40 220v60M40 210H52.5a40 40 0 0 1 0 80H40')+
   line('M190 190a60 60 0 0 0 0 120','stroke-dasharray="13 9"')+circle(52.5,250,7.5)+
   line('M70 160v10m40-10v10m30-10v10m30-10v10M70 330v10m40-10v10m30-10v10m30-10v10')))
 case 'football':
  return art(1200,533,rect(0,0,1200,533)+repeat(21,i=>line('M'+(100+50*i)+' 0V533'))+
   repeat(4,i=>line('M100 '+[12,236,297,521][i]+'H1100','stroke-dasharray="1.25 8.75" stroke-width="9"'))+
   halves(1200,line('M0 236H18V297H0M100 0V533','stroke-width="2.5"')+
    repeat(4,i=>line('M'+(200+i*100)+' 69l-10 6 10 6m0 371-10 6 10 6'))))
 case 'hockey':
  return art(2000,850,rect(0,0,2000,850,280)+line('M1000 0V850M750 0V850M1250 0V850','stroke-width="2.25"')+circle(1000,425,150)+circle(1000,425,9)+
   halves(2000,line('M110 58V792M110 385h45a50 50 0 0 1 0 80h-45M110 395H93a15 15 0 0 0-15 15v30a15 15 0 0 0 15 15h17')+
     [205,645].map(y=>circle(310,y,150)+circle(310,y,11)+circle(800,y,10)+line('M286 '+(y-30)+'v22h-31m0 16h31v22m48-60v22h31m0 16h-31v22')).join('')))
 case 'soccer':
  return art(1050,680,rect(0,0,1050,680)+line('M525 0V680')+circle(525,340,91.5)+circle(525,340,4)+
   halves(1050,line('M0 138H165V542H0M0 248H55V432H0M165 267a91.5 91.5 0 0 1 0 146M0 303H-14V377H0M0 10a10 10 0 0 0 10-10M0 670a10 10 0 0 1 10 10')+circle(110,340,4)))
 case 'tennis':
  return art(780,360,rect(0,0,780,360)+line('M0 45H780M0 315H780M180 45V315M600 45V315M180 180H600M0 180H6M780 180H774')+
   line('M390 -12V372','stroke-width="2.2"')+circle(390,-12,4)+circle(390,372,4))
 case 'rugby':
  return art(1200,700,rect(0,0,1200,700)+line('M600 0V700')+halves(1200,
   line('M100 0V700M320 0V700M87 322H113M87 378H113')+line('M150 0V700M500 0V700M100 50H600M100 150H600M100 550H600M100 650H600','stroke-dasharray="45 43"')))
 case 'lacrosse':
  return art(1100,600,rect(0,0,1100,600)+line('M550 0V600M544 294l12 12m-12 0 12-12')+
   halves(1100,circle(150,300,30)+line('M350 0V600M0 100H350M0 500H350M150 290v20l-13-10zM450 100H550M450 500H550')))
 case 'baseball':
  return art(940,540,line('M104 74L470 440 836 74Q470-72 104 74ZM380 350 470 260 560 350M355 325A119 119 0 0 1 585 325M462 432h16v9l-8 7-8-7Z')+
   circle(470,355,13)+line('M464 355h12M454 440H438V418H454ZM486 440H502V418H486Z')+
   [380,470,560].map((x,i)=>line('M'+x+' '+(i===1?253:343)+'l7 7-7 7-7-7z')).join('')+
   line('M120 90Q470-50 820 90','stroke-dasharray="9 7"'))
 case 'cricket':
  return art(1020,780,'<ellipse cx="510" cy="390" rx="504" ry="375"/>'+rect(447,380,126,20)+rect(273,216,474,348,174)+
   halves(1020,line('M446 376v28M454 366v48M454 376h-24M454 404h-24')+circle(446,390,2)))
 case 'boxing':
  return art(920,530,repeat(4,i=>rect(224+i*7,29+i*7,472-i*14,472-i*14,6))+
   halves(920,line('M224 29l42 42M224 501l42-42M244 83l34-34m-34 398 34 34')+circle(224,29,10)+circle(224,501,10)))
 case 'racing':{
  const course='M121 300L429 351Q459 356 482 337L576 253Q602 229 627 252L683 304Q713 332 743 306L899 168Q933 132 887 113L743 57Q705 41 683 74L644 133Q629 153 598 148L460 121Q427 113 408 143L365 214Q350 238 323 233L122 196Q66 187 61 237Q54 289 121 300Z'
  return art(960,410,line(course,'stroke-width="12" stroke-opacity=".48"')+line(course,'stroke-dasharray="7 7"')+
    line('M173 309l45 26 112 19 49-11M251 309l-6 36M260 312l-6 36M795 260l-8-9m16 2-8-9m16 2-8-9m16 2-8-9'))
 }
 case 'golf':
  return art(940,480,line('M66 296C105 226 142 273 228 218S361 100 457 142 637 167 713 120 884 115 875 181 794 255 716 239 590 264 519 307 442 385 345 335 237 289 193 328 24 381 66 296Z')+
   line('M110 317Q324 141 478 230T795 164','stroke-dasharray="7 8"')+
   line('M736 174C737 137 790 114 826 136S846 198 804 205 737 212 736 174ZM788 165V92l43 15-43 15M272 168c54-45 95-62 101-37s-120 55-101 37ZM527 326c-61 46 38 5 44-20s-22 2-44 20Z')+
   rect(91,309,28,16,3)+circle(788,165,4)+circle(788,165,103,'stroke-dasharray="3 10"'))
 default:return ''
 }
}
