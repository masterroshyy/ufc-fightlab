// Exercise the compiled Best Bets UI. Use deterministic test picks so
// changes to the daily feed cannot weaken coverage or influence this test.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {setImmediate as flush} from 'node:timers/promises'
import {harness,element,feed,fetches} from './engine-fixture.mjs'

const examples=[
 ['Philadelphia Eagles','Indianapolis Colts','NFL','americanfootball_nfl','nfl/500/phi.png','nfl/500/ind.png'],
 ['Los Angeles Chargers','Las Vegas Raiders','NFL','americanfootball_nfl','nfl/500/lac.png','nfl/500/lv.png'],
 ['Los Angeles Clippers','Indiana Pacers','NBA','basketball_nba','nba/500/lac.png','nba/500/ind.png'],
 ['Philadelphia Flyers','Boston Bruins','NHL','icehockey_nhl','nhl/500/phi.png','nhl/500/bos.png'],
 ['Arsenal','Chelsea','Soccer','soccer_epl','soccer/500/359.png','soccer/500/363.png'],
 ['New York Liberty','Indiana Fever','WNBA','','wnba/500/ny.png','wnba/500/ind.png']
]
const source=file=>JSON.parse(readFileSync(new URL('../src/'+file+'.json',import.meta.url)))
const directories=source('players-seed'),solo=source('solo-seed')
const samples=source('leagues').map(({id,label})=>{
 const athlete=solo[id]?.players[0]
 const teams=directories[id].teams
 const entrant=athlete||teams.find(x=>x.logo)||teams[0]
 return {id,label,entrant,athlete}
})
feed.picks=examples.map(([selection,opponent,sport,sport_key],i)=>({
 ...feed.picks[i],selection,opponent,sport,sport_key
}))
feed.passes=[
 {...feed.passes[0],sport:'Tennis',sport_key:'tennis_atp_example',selection:'Alexander Zverev',opponent:'Other athlete'},
 {...feed.passes[0],sport:'NBA',event_id:'different',selection:'Philadelphia Eagles',opponent:'Indianapolis Colts'},
 ...samples.map(c=>({...feed.passes[0],event_id:c.id,sport:c.label,selection:c.entrant.name}))
]
const ui=harness({Date:class extends Date{static now(){return Date.parse('2031-12-30T22:00:00Z')}}})
ui.open()
await flush()
const landing=element('main').innerHTML
for(const [i,[selection,opponent,,,a,b]] of examples.entries()){
 const pick=feed.picks[i]
 const line=landing.split('data-slip="'+pick.pick_id+'"')[1]?.split('eng-slipmain')[0]
 assert.ok(line?.includes(a),'Expected '+a+' for '+selection)
 ui.Engine.whyBet('slip',pick.pick_id)
 const dialog=element('modal')
 for(const part of [selection,opponent,a,b])assert.ok(dialog.innerHTML.includes(part),part)
 dialog.close()
 ui.Engine.searchQ(selection)
 ui.Engine.simCard('pick',pick.pick_id)
 for(const id of ['engSearchOut','engSimCard']){
  const body=element(id).innerHTML
  assert.ok(body.includes(a)&&body.includes(b),'Both sides of '+selection+' in '+id)
 }
}
ui.Engine.simCard('pass','different')
assert.doesNotMatch(element('engSimCard').innerHTML,/teamlogos\/nfl/)
ui.Engine.simCard('pass','pass-1')
assert.match(element('engSimCard').innerHTML,/data-athlete="atp\/2375"/)
// Saved slips may contain a league's display name without a provider key.
for(const {id,label,entrant,athlete} of samples){
 ui.Engine.simCard('pass',id)
 const html=element('engSimCard').innerHTML
 const marker=athlete?'data-athlete="'+id+'/'+entrant.id+'"':id==='cfl'?'content.cfl.ca/logos/':entrant.logo
 assert.ok(marker&&html.includes(marker),label+' · '+entrant.name)
}
assert.deepEqual(fetches.sort(),['/api/slips','/feed.json'])
console.log('Best Bets logos, same abbreviation across leagues, athlete lookup, explanations and search passed.')
