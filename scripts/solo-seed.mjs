import fs from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
import { soloBoard } from '../src/solo-feed.mjs'

const all=JSON.parse(await fs.readFile(new URL('../src/leagues.json',import.meta.url)))
const sports=all.filter(c=>['boxing','tennis','racing','golf'].includes(c.kind))
const snapshot={}
const stamp=Date.now()
let index=0
async function capture(){
 while(index<sports.length){
  const c=sports[index++]
  let board
  for(let attempt=0;attempt<3&&!board;attempt++){
   try{
    const data=await soloBoard(c,'',stamp)
    if(!data.players.length||(!data.events.length&&!data.games.length))throw Error('Incomplete slate')
    if(['racing','tennis'].includes(c.kind)||c.league==='pga'){
     if(!data.players.some(p=>p.rank===1))throw Error('Missing rankings')
    }
    if(c.kind==='boxing'&&data.players.filter(p=>p.rank).length<100)throw Error('Missing rankings')
    board=data
   }catch(e){console.error(c.id,e.message)}
  }
  if(!board)throw Error('Failed to prepare '+c.label)
  for(const g of [...board.games,...board.history])g.odds=null
  console.log(c.id,board.players.length,'athletes',board.games.length,'matchups',board.history.length,'results',board.events.length,'events')
  snapshot[c.id]=board
 }
}
await Promise.all(Array.from({length:3},capture))
const output=JSON.stringify(Object.fromEntries(sports.map(c=>[c.id,snapshot[c.id]])))
const bytes=gzipSync(output,{level:9}).length
console.log('Compressed bytes:',bytes)
if(bytes>700000)throw Error('Snapshot over worker budget')
await fs.writeFile(new URL('../src/solo-seed.json',import.meta.url),output)

