// Build a worker-local copy of the same pure model used on the fight card.
// Keep all mutable roster state inside the request. No browser state or imported
// log, saved bet, bankroll, or hypothetical simulator adjustment is read here.
export function irlFightModel(read) {
 const src=name=>read('src/'+name+'.js')
 const data=name=>JSON.parse(read('src/'+name+'.json'))
 const part=(file,start,end)=>{
  const s=src(file),i=s.indexOf(start),j=s.indexOf(end,i+1)
  if(i<0||j<=i)throw Error('Cannot locate UFC model section in '+file+': '+start)
  return s.slice(i,j)
 }
 const {priors,sdIndex}=data('extras')
 const readings=Object.fromEntries(Object.entries(data('weighins')).map(([id,row])=>[id,row.slice(0,2)]))
 const rows=data('replay').rows.map(({id,p})=>({id,p}))
 // Clip the bundled metadata to fields used by these formulas.
 const {frozen,...intelligenceDB}=data('intelligence-data')
 const constants={intelligenceDB,weights:data('weights'),roundFit:data('round-fit'),scaleLedger:readings,
  extras:{priors,sdIndex,portraits:{}},replayData:{rows}}
 return [
  'const irlFightModel=(()=>{',
  ...Object.entries(constants).map(([name,value])=>'const '+name+'='+JSON.stringify(value)),
  src('model'),src('weight'),src('endurance'),
  part('intelligence','const Intelligence=',' // TRAINING BOUNDARY')+'return {shadow}})()',
  part('app','const norm=','const N='),
  part('app','const am=','const noVig='),
  part('app','const dur=','const num='),
  'return function irlFightModel({board,historyDB,roundDB,matrix=[],directory={fighters:[]}}){',
  'let roster,dist,byName,learning={}',
  'const resolve=name=>byName.get(norm(name)),importedRows={},externalLogs={},sdIndex=extras.sdIndex',
  part('directory','const recordOf=','const rosterPageSize='),
  part('app','function mapData()','function forecast(f)'),
  part('app','function priceForecast(f)','function photo('),
  part('weight-ui','function weightSetup(','function weightControls('),
  part('theory','let preferSherdog=','function experiment('),
  part('replay','const FightReplay=',' function score(')+'return {rows}})()',
  src('value-screen'),
  'const raw=f=>theoretical(f,rounds(f)),forecast=f=>IRLMMA.calibrate(raw(f),learning)',
  src('dk-model'),
  'mapData()',
  'return {sides,forecast:raw,priceForecast,shadow(f,pair,m,now){return Intelligence.shadow(f,pair,m,roundDB,board,intelligenceDB,now)},report(fights,quotes,learn){learning=learn;return DKModel.build(fights,0,quotes)}}',
  '}})()'
 ].join('\n;\n')
}
