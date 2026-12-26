// Only render protected views. A direct link, refresh or history navigation
// must take the same path as the visible navigation.
const Viewing=(()=>{
 const read=()=>{try{return accountStorage.getItem('blind-room')==='1'}catch{return false}}
 let locked=read()
 const blind=()=>locked
 const safe=()=>typeof Ringside!=='undefined'&&Ringside.masked()
 const on=()=>blind()||safe()
 const target=()=>blind()?'club':'live'
 const allowed=k=>blind()?k==='club':!safe()||['home','live','ringside','analyst'].includes(k)
 function sync(){
  Analyst.clear()
  if(typeof MatchFocus!=='undefined')MatchFocus.clear?.()
  const chip=el('px-pin')
  if(on()&&chip){chip.hidden=true;chip.innerHTML=''}
  if(el('notice'))el('notice').textContent=''
  if(modal?.open)modal.close()
  if(typeof Arena!=='undefined')Arena.unfloat()
  if(typeof document!=='undefined'&&document.documentElement?.dataset){
   document.documentElement.dataset.viewing=blind()?'blind':safe()?'safe':'normal'
  }
 }
 function protect(value,persist=true){
  locked=!!value
  if(persist)try{accountStorage.setItem('blind-room',value?'1':'0')}catch{}
  sync()
  Arena.open(target()==='club'?'club':safe()?'live':'club')
 }
 function blocked(){
  if(!on())return false
  const b=blind()
  popup(b?'Blind predictions are on':'Protected viewing is on',
   sub(b?'Keep your call independent. Odds, projections and other dashboard pages stay hidden until you leave blind mode. Your locked vote cannot be edited.':'This screen can display current results. Turn off the viewing delay and result protection to continue.')+
   '<div class="ar-controls">'+btn(b?'Keep blind mode':'Keep protection','modal.close()','primary')+btn(b?'Leave blind mode':'Turn off protection','Viewing.exit()','subtle')+'</div>')
  return true
 }
 function exit(){
  modal.close()
  if(blind())return protect(false)
  Ringside.protect(false)
  Ringside.setDelay(0)
  Arena.open('home')
 }
 function banner(){
  if(!on())return ''
  return '<aside class="ar-guard"><div><b>'+esc(blind()?'Blind mode':Ringside.concealed()?'Results hidden':'Watch delay · '+Ringside.delay()+' seconds')+'</b><p>'+(blind()?'Only the voting room is open. Benchmarks and other forecasts are hidden.':'Live boards, results, news and ticket updates are protected.')+'</p></div>'+
    btn(blind()?'Leave blind mode':'Viewing controls',blind()?'Viewing.blocked()':"Arena.open('live')",'subtle','lock')+'</aside>'
 }
 function start(){
  if(on()){sync();subLocation('arena/'+target())}
  window.addEventListener('storage',e=>{
   if(!e.key?.endsWith(':'+ownerKey+':blind-room')||locked===read())return
   protect(read(),false)
  })
 }
 return {blind,safe,on,allowed,target,protect,blocked,exit,banner,start,sync}
})()
