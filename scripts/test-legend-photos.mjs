// Check the verified photo index against immutable identities offline.
// This is not a network availability test.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const read=key=>JSON.parse(readFileSync(new URL('../src/'+key+'.json',import.meta.url),'utf8'))
const {fighters}=read('history')
const photos=read('legend-photos'),players={...read('portraits'),...read('legends')}
const used=new Set()
for(const [name,{photo,source}] of Object.entries(photos)){
 const matches=fighters.filter(f=>f.name===name)
 assert.equal(matches.length,1,'Ambiguous or missing name: '+name)
 const id=players[matches[0].id]?.[0]
 assert.match(id,/^\d+$/)
 assert.ok(!used.has(id),'Duplicate ESPN portrait: '+id)
 used.add(id)
 assert.equal(photo,'https://a.espncdn.com/i/headshots/mma/players/full/'+id+'.png',name)
 assert.equal(source,'https://www.espn.com/mma/fighter/_/id/'+id,name)
}
assert.ok(used.size>=63)
assert.equal(photos['Georges St-Pierre'].photo,'https://a.espncdn.com/i/headshots/mma/players/full/2335659.png')
console.log('Verified',used.size,'distinct UFC portrait references against athlete and ESPN IDs.')
