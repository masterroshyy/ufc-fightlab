const rim='M-20.71-50H20.71L50-20.71V20.71L20.71 50H-20.71L-50 20.71V-20.71Z'

const samples=[-7,-2,-5,6,2,8,-3,1]

// Both wordmarks use a decorative price trace. Repeat the lead-in at
// the end so both the line and its illuminated tip loop without a jump.
function signal(){
 const step=7,tip=15,lead=5
 const line=[...samples.slice(-lead),...samples,samples[0]]
  .map((y,i)=>(tip+(i-lead)*step)+','+y).join(' ')
 const track=[...samples,samples[0]].map((y,i)=>`${100*i/samples.length}%{transform:translateY(${y}px)}`).join('')
 return `<style>
  @keyframes fl-scroll{to{transform:translateX(-${step*samples.length}px)}}
  @keyframes fl-tip{${track}}
 </style>
 <defs>
  <clipPath id="fl-window"><rect x="-16" y="-13" width="31" height="26"/></clipPath>
  <linearGradient id="fl-shade" x2="0" y2="1">
   <stop stop-color="#ff214f" stop-opacity=".55"/><stop offset="1" stop-color="#ff214f" stop-opacity="0"/>
  </linearGradient>
 </defs>
 <g transform="scale(.94)" stroke-linecap="round">
  <path class="fl-sweep" d="${rim}" stroke="#ff3556" stroke-width="4" stroke-dasharray="49 282.37"/>
  <path class="fl-sweep" d="${rim}" stroke="#ff98a6" stroke-width="4" stroke-dasharray="13 318.37" stroke-dashoffset="-36"/>
  <path class="fl-sweep" d="${rim}" stroke="#fff0e9" stroke-width="5.7" stroke-dasharray=".1 331.27" stroke-dashoffset="-49"/>
 </g>
 <g clip-path="url(#fl-window)">
  <g class="fl-scroll">
   <polygon fill="url(#fl-shade)" stroke="none" points="${line} ${tip+samples.length*step},13 ${tip-lead*step},13"/>
   <polyline points="${line}" stroke="#ff4764" stroke-width="3.2"/>
  </g>
 </g>
 <g class="fl-tip" stroke="none" transform="translate(0 ${samples[0]})">
  <circle cx="${tip}" r="5.2" fill="#ff174c" opacity=".35"/>
  <circle cx="${tip}" r="2.9" fill="#ffe9e9"/>
 </g>`
}

// Only the static favicon needs heavier contours at 16 pixels.
function octagon(size){
 const [count,weight,inset,step]={
  full:[6,3.25,47,5.1],
  frame:[1,3.25,47,5.1],
  rotor:[5,3.25,41.9,5.1],
  icon:[2,9.5,42,17]
 }[size]
 const rings=Array.from({length:count},(_,i)=>{
  const scale=(inset-i*step)/50
  const angle=-(i+Number(size==='rotor'))*(size==='icon'?20:9)
  const ring=`<path transform="rotate(${angle}) scale(${scale.toFixed(3)})" stroke-width="${(weight/scale).toFixed(2)}" d="${rim}"/>`
  return size==='full'&&i?`<g class="fl-iris" style="--turn:${i*7}deg">${ring}</g>`:ring
 })
 const id=['frame','rotor'].includes(size)?'fl-ruby-'+size:'fl-ruby'
 return `<defs>
  <linearGradient id="${id}" x1="0" y1="0" x2=".79" y2="1">
   <stop stop-color="#ff435a"/><stop offset=".23" stop-color="#eb173c"/>
   <stop offset=".56" stop-color="#a6092b"/><stop offset=".81" stop-color="#ac1230"/><stop offset="1" stop-color="#81112b"/>
  </linearGradient>
 </defs>
 <g transform="translate(50 50)" fill="none" stroke="url(#${id})" stroke-linejoin="round">
  ${rings.join('\n  ')}
  ${size==='full'?signal():''}
 </g>`
}

// One animation and the same outlined T, L, A and B serve both deployments.
export const brand=process.env.LAB_BRAND??'BetLab'
if(!['FightLab','BetLab'].includes(brand))throw Error('LAB_BRAND must be BetLab or FightLab')
const fight=brand==='FightLab',wordWidth=fight?344:269
const prefix=fight?`<g fill="#f6f5f4" fill-rule="evenodd">
 <path d="M0 32V9Q0 0 9 0H33V6H10Q6.6 6 6.6 9.4V13.4H31V19H6.6V32Z"/>
 <path d="M47 0H53.7V32H47Z"/>
 <path d="M104.5 6H79.7Q74.6 6 74.6 11.1V21Q74.6 26 79.7 26H93.8Q98.5 26 98.5 21.5V19H85.5V13.4H105V21.6Q105 32 94 32H79Q68 32 68 21V11Q68 0 79 0H104.5Z"/>
 <path d="M120 0H126.6V13.4H149V0H155.6V32H149V19.2H126.6V32H120Z"/>
`:`<g fill="#f6f5f4" fill-rule="evenodd">
 <path transform="translate(-308)" d="M308 0H332.9Q343 0 343 8.6Q343 13.5 339.3 15.5Q344 17.2 344 23.1Q344 32 333.9 32H308ZM314.6 5.7V13.3H332.6Q336.4 13.3 336.4 9.5Q336.4 5.7 332.6 5.7ZM314.6 18.4V26.3H333.1Q337.4 26.3 337.4 22.35Q337.4 18.4 333.1 18.4Z"/>
 <path d="M51 0H81V6H54Q51 6 51 9V13H79V19H51V23Q51 26 54 26H81V32H51Q44.4 32 44.4 25V7Q44.4 0 51 0Z"/>
`
const lettering=`${prefix} <g transform="translate(${fight?0:-75})">
 <path d="M168 0H203V6H188.8V32H182.2V6H168Z"/>
 <path d="M215 0H221.6V26H245V32H221Q215 32 215 26Z"/>
 <path d="M255 32L270 2.8Q271.4 0 274.5 0H277.2Q280.4 0 281.8 2.8L297 32H289.7L286.5 25.6H265.4L262.2 32ZM268 20.2H283.8L276.7 5.9H275.2Z"/>
 <path d="M308 0H332.9Q343 0 343 8.6Q343 13.5 339.3 15.5Q344 17.2 344 23.1Q344 32 333.9 32H308ZM314.6 5.7V13.3H332.6Q336.4 13.3 336.4 9.5Q336.4 5.7 332.6 5.7ZM314.6 18.4V26.3H333.1Q337.4 26.3 337.4 22.35Q337.4 18.4 333.1 18.4Z"/>
 </g>
</g>`

// Fork (BetLab): the header mark is only 24–33 CSS pixels wide. Keep
// the gradients, rings and spark as static artwork. Animate their HTML
// wrappers so the compositor can move each surface without repainting paths.
function compactLogo(){
 const layer=(name,art)=>`<span class="${name}"><svg viewBox="0 0 100 100" aria-hidden="true">${art}</svg></span>`
 // Two identical 56-unit periods. At the right edge of the window, the
 // moving line and the dot sample the same point, including at wraparound.
 const trace=[...samples,...samples,samples[0]].map((v,i)=>`${i*7},${13+v}`).join(' ')
 const tip=samples.map((v,i)=>`${100*i/samples.length}%{transform:translate3d(0,${v}%,0)}`).join('')
 return `<span class="fl-brand fl-compact" role="img" aria-label="${brand}">
 <svg viewBox="0 0 ${91+wordWidth} 100" aria-hidden="true"><g transform="translate(91 34)">${lettering}</g></svg>
 <span class="fl-emblem" aria-hidden="true">
  ${layer('fl-frame-ring',octagon('frame'))}
  ${layer('fl-rotor',octagon('rotor'))}
  ${layer('fl-beacon',`<defs><linearGradient id="fl-glint">
    <stop stop-color="#ff3556" stop-opacity="0"/><stop offset=".54" stop-color="#ff3556"/><stop offset="1" stop-color="#ff98a6"/>
   </linearGradient></defs>
   <rect x="29" y="47.9" width="21" height="4.2" rx="2.1" fill="url(#fl-glint)"/>
   <circle cx="50" cy="50" r="2.9" fill="#fff0e9"/>`)}
  <span class="fl-clip"><span class="fl-tape">
   <svg viewBox="0 0 112 26" preserveAspectRatio="none" aria-hidden="true">
    <defs><linearGradient id="fl-header-fill" x2="0" y2="1">
     <stop stop-color="#ff214f" stop-opacity=".55"/><stop offset="1" stop-color="#ff214f" stop-opacity="0"/>
    </linearGradient></defs>
    <polygon points="${trace} 112,26 0,26" fill="url(#fl-header-fill)"/>
    <polyline points="${trace}" fill="none" stroke="#ff4764" stroke-width="3.6" stroke-linejoin="round"/>
   </svg>
  </span></span>
  ${layer('fl-cursor','<circle cx="65" cy="50" r="5.2" fill="#ff174c" opacity=".35"/><circle cx="65" cy="50" r="2.9" fill="#ffe9e9"/>')}
 </span>
 <style>@keyframes fl-cursor{${tip}100%{transform:translate3d(0,${samples[0]}%,0)}}</style>
</span>`
}

export function logo(compact=false){
 if(compact)return compactLogo()
 return `<svg class="fl-brand" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${120+wordWidth} 100" role="img" aria-label="${brand}">
 <g transform="scale(1)">
  <g class="fl-emblem">${octagon('full')}</g>
 </g>
 <g transform="translate(120 34)">${lettering}</g>
</svg>`
}

export const icon=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
 <rect width="100" height="100" rx="22" fill="#09090c"/>
 ${octagon('icon')}
</svg>`
