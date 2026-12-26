import http from 'node:http'
import {execFileSync} from 'node:child_process'
import {Readable} from 'node:stream'
import fs from 'node:fs'
let last=0,worker
import {randomBytes} from 'node:crypto'
const mem=new Map(),BUCKET={get:async k=>mem.get(k),put:async(k,v,opts)=>{
 const cond=opts?.onlyIf
 if(cond?.etagDoesNotMatch==='*'&&mem.has(k)||cond?.etagMatches&&cond.etagMatches!==mem.get(k)?.etag)return null
 const ob={json:()=>JSON.parse(v),etag:randomBytes(16).toString('hex')}
 mem.set(k,ob);return ob
}}
// Isolated preview uses an unrelated demonstration credential and in-memory records.
const preview={BUCKET,FIGHTLAB_TRIAGE_PIN:'000000',FIGHTLAB_CHRIS_PIN:'222222',FIGHTLAB_ZACH_PIN:'333333',FIGHTLAB_SESSION:randomBytes(32).toString('hex')}
function load(){execFileSync('node',['scripts/compile.mjs']);return import('../dist/server/index.js?'+Date.now()).then(w=>worker=w.default)}
await load();for(let dir of ['src','worker'])fs.watch(dir,()=>{clearTimeout(last); last=setTimeout(load,150)})
const port=process.env.PORT||process.argv[process.argv.indexOf('--port')+1]||3000
http.createServer(async(req,res)=>{
 try{
 const x=await worker.fetch(new Request('http://'+req.headers.host+req.url,{method:req.method,headers:{...req.headers,'oai-authenticated-user-id':'demo'},...(req.method==='POST'?{body:Readable.toWeb(req),duplex:'half'}:{})}),preview,{waitUntil:()=>{}})
 res.writeHead(x.status,Object.fromEntries(x.headers)); if(x.body) Readable.fromWeb(x.body).pipe(res);else res.end()
 }catch(e){console.error(e);res.writeHead(500);res.end('Preview unavailable')}
}).listen(+port||3000,'0.0.0.0',()=>console.log('Ready on '+(+port||3000)))
