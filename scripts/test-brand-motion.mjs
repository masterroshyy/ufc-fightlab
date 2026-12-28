// Header artwork must stay static under its moving HTML wrappers. Verify
// the loop geometry independently of a monitor's refresh rate or pixel ratio.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {logo,icon} from '../src/brand.mjs'

const brand=process.env.LAB_BRAND??'BetLab',fight=brand==='FightLab'
const compact=logo(true), full=logo()
const css=readFileSync(new URL('../src/brand.css',import.meta.url),'utf8')
assert(compact.includes('role="img" aria-label="'+brand+'"'))
assert(compact.includes('viewBox="0 0 '+(fight?435:360)+' 100"'))
assert.doesNotMatch(compact,/fl-(iris|sweep|scroll|tip)\b|stroke-dash|<animate|<script|clipPath/)
assert.equal(compact.match(/<path transform="rotate\(/g).length,6)
assert(full.includes('viewBox="0 0 '+(fight?464:389)+' 100"'))
for(const mark of [compact,full]){
 assert.equal(mark.includes('M0 32V9Q0 0 9 0H33'),fight)
 assert.equal(mark.includes('M51 0H81V6H54'),!fight)
}
assert.equal(full.match(/class="fl-iris"/g).length,5)
assert.doesNotMatch(icon,/animation|@keyframes|fl-compact/)
assert.equal((icon.match(/<path transform="rotate\(/g)||[]).length,2)

const motion=css.slice(css.lastIndexOf('@media(prefers-reduced-motion:no-preference)'))
for(const name of ['fl-rotor','fl-beacon','fl-tape','fl-cursor']){
 assert(compact.includes('<span class="'+name+'">'))
 assert(motion.includes('.fl-compact .'+name+'{animation:'+name+' '))
 assert.match(motion,new RegExp('#fl-arrival\\.show ~ header [^{}]*\\.'+name+'\\b[^{}]*\\{animation-play-state:paused'))
}
assert.doesNotMatch(motion,/stroke-dash|animation:.*(?:left|width)|filter:/)
const trace=compact.match(/<polyline points="([^"]+)"/)[1].split(' ').map(p=>p.split(',').map(Number))
assert.deepEqual(trace.slice(8),trace.slice(0,9).map(([x,y])=>[x+56,y]))
const cursor=[...compact.matchAll(/([.\d]+)%\{transform:translate3d\(0,(-?\d+)%,0\)/g)].map(([,time,y])=>[+time,+y])
assert.deepEqual(cursor,trace.slice(8).map(([x,y])=>[100*(x-56)/56,y-13]))
assert.match(motion,/translate3d\(-50%,0,0\)/)
const frames=[...motion.matchAll(/([.\d]+)%\{transform:translate3d\(([-.\d]+)%,([-.\d]+)%,0\) rotate\(([-.\d]+)deg\)/g)].map(m=>m.slice(1).map(Number))
assert.equal(frames.length,17)
assert.deepEqual(frames[0].slice(1,3),frames.at(-1).slice(1,3))
assert.equal(frames.at(-1)[3]-frames[0][3],360)
for(let i=1;i<frames.length;i++){
 const [t,x,y]=frames[i],[u,a,b]=frames[i-1]
 const speed=Math.hypot(x-a,y-b)/(t-u)
 assert(Math.abs(speed-3.115)<.005,'Constant perimeter speed')
}
console.log('Compact '+brand+' logo checked for loop continuity, price tracking, uniform spark speed, motion preferences and entry pause.')
