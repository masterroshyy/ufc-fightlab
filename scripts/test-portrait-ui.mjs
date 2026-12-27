// Test identity routing in the non-MMA views without remote images or a DOM.
// The image resolver is a spy. Its candidate validation is tested separately.
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const read=file=>readFileSync(new URL('../src/'+file,import.meta.url),'utf8')
const sportLeagues=JSON.parse(read('leagues.json'))
const calls=[],redrawn=[]
const Headshots={
 tag(league,person,opts){
  calls.push({league,person,opts})
  return '<img data-kind="athlete">'
 },
 decorate(img){redrawn.push(img.dataset.athlete)}
}
const saved=new Map()
const globals={
 accountStorage:{getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)},notify() {},
 sportLeagues,Headshots,AthletePortraits:Headshots,esc:s=>String(s??'').replaceAll('<','&lt;'),
 norm:s=>String(s||'').toLowerCase(),venueArt:()=>'',Arena:{timeLabel:()=>''},
 LeagueModel:{individual:k=>['boxing','tennis','racing','golf'].includes(k)},
 api:async()=>response
}
let response
const run=source=>Function(...Object.keys(globals),source)(...Object.values(globals))
const sport=run(read('sports.js').split(' return {archiveNav,')[0]
 .replace('/* DETAILS */',()=>read('sport-detail.js'))+`
 return {face,bioCard,portrait,athletes,rememberPhotos,profileData,canDuel,
  pinPlayer,pinnedPlayers,logChart,pinned,select(p){selectedPlayer=p},
  reset(id){c=leagues.get(id);athleteArt.clear();extra.clear();data={players:[]};state={games:[],fieldPlayers:[]}},
  search(players){extra.set('results',players)}}
})();return Sports`)
const focus=run(read('focus.js')+';return MatchFocus')
const person={name:'Sample Player',id:'73',teamId:'44'}
const photo='https://a.espncdn.com/photo/2026/sample.png'
const logo='https://a.espncdn.com/i/teamlogos/nba/73.png'
const full={...person,photo}
const roster=JSON.parse(read('players-seed.json')),individual=JSON.parse(read('solo-seed.json'))
for(const {id,kind} of sportLeagues){
 sport.reset(id)
 const first=(individual[id]?.players||roster[id]?.players)[0]
 assert(first,id)
 assert.match(sport.face(first),/data-kind="athlete"/)
 assert.equal(calls.at(-1).league,id)
 assert.equal(calls.at(-1).person.id,first.id)
 assert.equal(calls.at(-1).opts.lazy,true)
 assert.match(sport.bioCard(first),/data-kind="athlete"/)
 assert.equal(calls.at(-1).opts.lazy,false)
 if(globals.LeagueModel.individual(kind)){
  assert.match(sport.portrait(first,'sp-crest'),/data-kind="athlete"/)
  const g={league:id,a:'One',b:'Two',state:'pre'}
  const both={title:'Event',kind,points:[],sides:[person,first],description:''}
  const view=focus.content(both,g,0)
  assert.equal(view.match(/data-kind="athlete"/g).length,2)
  if(['golf','racing'].includes(kind)){
   const grid=focus.content({...both,field:true,entries:[first]},g,0)
   assert.match(grid,/mf-entrant.*data-kind="athlete"/)
  }
 }else{
  const team={...person,logo}
  assert.doesNotMatch(sport.face(team,'team'),/data-kind="athlete"/)
  assert(sport.portrait(team).includes(logo))
 }
}
assert.equal(sportLeagues.length,33)
sport.reset('rugby')
const jersey={logs:[{stats:[{label:'Jersey',value:'6'}]}]}
assert.equal(sport.logChart(jersey),'')
assert.equal(sport.logChart(jersey,'Jersey'),'')
const shortcut={dataset:{id:'73',league:'rugby'},setAttribute(k,v){this[k]=v}}
sport.select(full)
sport.pinPlayer(shortcut)
assert(sport.pinned(full))
assert.equal(shortcut['aria-pressed'],'true')
assert.deepEqual(sport.pinnedPlayers(),[{league:'rugby',id:full.id,name:full.name}])
assert(!sport.pinned({...full,name:'Another player'}))
sport.reset('nba')
assert(!sport.pinned(full))
sport.pinPlayer(shortcut)
assert.equal(sport.pinnedPlayers().length,1)
sport.reset('rugby')
sport.pinPlayer(shortcut)
assert.equal(shortcut['aria-pressed'],'false')
assert.equal(sport.pinnedPlayers().length,0)
sport.reset('nba')
sport.rememberPhotos([full])
sport.face(person)
assert.equal(calls.at(-1).opts.src,photo)
for(const patch of [{name:'A Different Person'},{id:'18'},{teamId:'10'}]){
 sport.face({...person,...patch})
 assert.notEqual(calls.at(-1).opts.src,photo)
}
sport.reset('atp')
sport.face(person)
assert.notEqual(calls.at(-1).opts.src,photo)
sport.search([full])
assert.deepEqual(sport.athletes(true),[full])
assert.deepEqual(sport.athletes(),[])
assert.equal(sport.canDuel(person),false)
response={...full,id:'1'}
assert.equal(await sport.profileData(person),person)
response=full
assert.equal((await sport.profileData(person)).photo,photo)
sport.bioCard(person)
assert.equal(calls.at(-1).opts.src,photo)
const live=run(read('live-players.js')+';return livePlayers')
const game={id:'2',state:'in',a:{id:'44',name:'Home'},b:{id:'2',name:'Visitors'}}
for(const report of [{players:[{...full,stats:[{label:'PTS',value:'8'}]}]},{leaders:[{...full,label:'PTS',value:'8'}]}]){
 const [key]=live({kind:'basketball'},game,{game,...report})
 assert.equal(key.id,person.id)
 assert.equal(key.photo,photo)
}
// Two pending portraits may have the same URL and display name. Reordering
// them must reuse the matching node and restore any generated-art disclosure.
const mounted=[],make=id=>({
 dataset:{athlete:'boxing/'+id,person:'Shared Name'},
 parentElement:{classList:{0:'sp-avatar',contains:()=>false}},
 classList:{contains:k=>k==='ds-ready'},getAttribute:()=>'/pending',
 replaceWith(marker){marker.destination=id}
})
const prior=['1','2'].map(make),slots=['2','3','1'].map(make)
const document={
 createElement:()=>({content:{querySelectorAll:()=>slots}}),
 createComment:()=>({previousElementSibling:{tagName:'B'},replaceWith(img){mounted.push([this.destination,img.dataset.athlete])}}),
 adoptNode:node=>node
}
const view=Function('document','Headshots','AthletePortraits',read('view-position.js')+';return ViewPosition')(document,Headshots,Headshots)
view.paint({replaceChildren(){},querySelector:()=>prior[0],querySelectorAll:()=>prior},'<img>')
assert.deepEqual(mounted,[['2','boxing/2'],['1','boxing/1']])
assert.deepEqual(redrawn,['boxing/2','boxing/1'])
console.log('Portrait routing verified in 33 competitions, team and athlete separation, search, profiles, focus, live reports and reordered image slots.')
