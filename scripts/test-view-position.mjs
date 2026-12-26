// Offline geometry doubles for the live board. No browser, feeds or built worker.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const source=readFileSync(new URL('../src/view-position.js',import.meta.url),'utf8')
let article
const document={getElementById:id=>id==='lc-body'?article:null}
const window={innerHeight:720,scrollY:800,scrollTo({top}){this.scrollY=top}}
const view=Function('document','window',source+';return ViewPosition')(document,window)

// The first partially visible row must keep its exact offset on either axis.
function strip(keys,horizontal=false){
 const node={scrollTop:0,scrollLeft:0,clientWidth:140,scrollWidth:horizontal?keys.length*90:320,
  getBoundingClientRect:()=>({top:16,left:12})}
 node.querySelectorAll=selector=>keys.map((key,i)=>{
  assert.equal(selector,horizontal?'.sp-game':'tbody > tr')
  const action=k=>k==='onclick'?key:null
  return {
   getAttribute:horizontal?action:()=>null,
   cells:[{querySelector:s=>s==='.sp-name'?{getAttribute:action}:null}],
   getBoundingClientRect(){
    const top=16+i*42-node.scrollTop,left=12+i*90-node.scrollLeft
    return {top,left,bottom:top+42,right:left+90}
   }
  }
 })
 return node
}
const players=strip(['A','B','C','D'])
players.scrollTop=53
players.scrollLeft=27
const restore=view.scroller(players)
const added=strip(['X','A','B','C','D'])
restore(added)
assert.deepEqual([added.scrollTop,added.scrollLeft],[95,27])
const missing=strip(['A','C','D'])
restore(missing)
assert.equal(missing.scrollTop,53,'A missing player falls back to the old offset')
const games=strip(['A','B','C','D'],true)
games.scrollLeft=108
const reordered=strip(['A','C','B','D'],true)
view.scroller(games,'.sp-game')(reordered)
assert.equal(reordered.scrollLeft,198)

// A recap can mention the same play under different headings. The reader
// is 20px into the play under "Scoring", at the 120px reading line.
const root={contains:n=>n===article,getBoundingClientRect:()=>({}),querySelectorAll:()=>[]}
function recap(groups){
 let y=750
 const rows=[],sections=[]
 const box=(start,height)=>({isConnected:true,getBoundingClientRect(){
  const top=start-window.scrollY
  return {top,bottom:top+height,height}
 }})
 for(const [title,...plays] of groups){
  const section={...box(y,30+90*plays.length),querySelector:()=>({textContent:title})}
  sections.push(section)
  rows.push({...box(y,30),tagName:'H3',textContent:title,closest:()=>section})
  y+=30
  for(const textContent of plays){
   rows.push({...box(y,90),tagName:'LI',querySelector:()=>({textContent}),closest:()=>section})
   y+=90
  }
 }
 return {...box(750,y-750),querySelectorAll:s=>s==='section'?sections:rows}
}
article=recap([['Latest','Kick'],['Scoring','Kick','Safety']])
assert.equal(view.capture(root,'game'),undefined)
const samePlay=view.capture(root,'game')
article=recap([['Latest','Kick'],['Scoring','Touchdown','Kick','Safety']])
samePlay()
await Promise.resolve()
assert.equal(window.scrollY,890,'Follow the same play under the same heading')
const corrected=view.capture(root,'game')
article=recap([['Latest','Kick'],['Scoring','Touchdown','Safety']])
corrected()
await Promise.resolve()
assert.equal(window.scrollY,770,'Keep the section visible if the play was removed')
const shortened=view.capture(root,'game')
article=recap([['Latest','Kick']])
shortened()
await Promise.resolve()
assert.equal(window.scrollY,750,'Keep the article in view when a whole section disappears')
assert.equal(view.capture(root,'different-game'),undefined)
console.log('Player rows, game strip, live play and corrected recap anchoring passed.')
