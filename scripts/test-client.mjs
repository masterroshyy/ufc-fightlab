// The unit suite uses ephemeral passcodes and a real test login.
// This file is never part of the published worker.
import worker from '../dist/server/index.js'
import {randomBytes,randomInt} from 'node:crypto'
export const config=()=>({
 FIGHTLAB_SESSION:randomBytes(32).toString('hex'),
 FIGHTLAB_TRIAGE_PIN:String(randomInt(100000,500000)),
 FIGHTLAB_ZACH_PIN:String(randomInt(500000,1000000)),
 FIGHTLAB_CHRIS_PIN:String(randomInt(1,100000)).padStart(6,'0'),
 FIGHTLAB_JOBS:randomBytes(32).toString('hex')
})
export function mockBucket(){
 const mem=new Map()
 return {
  get:async k=>mem.get(k)??null,
  put:async(k,v,{onlyIf}={})=>{
   if(onlyIf?.etagDoesNotMatch==='*'&&mem.has(k))return null
   if(onlyIf?.etagMatches&&mem.get(k)?.etag!==onlyIf.etagMatches)return null
   const row={json:async()=>JSON.parse(v),etag:randomBytes(12).toString('hex')}
   mem.set(k,row);return row
  }
 }
}
const env={...config(),BUCKET:mockBucket()}
const auth=await worker.fetch(new Request('https://test/api/access',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({account:'triage',pin:env.FIGHTLAB_TRIAGE_PIN})}),env,{})
if(!auth.ok)throw Error('Test login failed.')
const cookie=auth.headers.get('set-cookie').split(';')[0]
export default {fetch(req,settings,ctx){
 req.headers.set('cookie',cookie)
 return worker.fetch(req,{...env,...settings},ctx)
}}
