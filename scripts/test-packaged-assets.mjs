// Fork (BetLab): compare the actual output of the build with source data.
// Each directory must be lossless, including nested solo event fields.
import assert from 'node:assert/strict'
import fs from 'node:fs'
const source=fs.readFileSync('dist/server/index.js','utf8')
const {base,dashboard}=await import('data:text/javascript;base64,'+
 Buffer.from(source+'\nexport {base,dashboard}').toString('base64'))
for(const key of ['history','rounds']){
 const input=JSON.parse(fs.readFileSync('src/'+key+'.json','utf8'))
 assert.deepEqual(await base(key),input,key)
}
let directories=0,assets=0
for(const name of ['players','solo']){
 const input=JSON.parse(fs.readFileSync('src/'+name+'-seed.json','utf8'))
 for(const [league,expected] of Object.entries(input)){
  const key=name+'-seed/'+league
  assert.deepEqual(await base(key),expected,key)
  directories++
 }
}
for(const file of fs.readdirSync('assets',{recursive:true})){
 if(!/\.(ttf|webp)$/.test(file))continue
 const response=await dashboard.fetch(new Request('https://example.test/'+file),{},{},'triage')
 assert.equal(response.status,200,file)
 assert.equal(response.headers.get('content-type'),file.endsWith('.ttf')?'font/ttf':'image/webp',file)
 assert.ok(Buffer.from(await response.arrayBuffer()).equals(fs.readFileSync('assets/'+file)),file)
 assets++
}
assert.ok(directories&&assets)
console.log(directories,'directories and',assets,'compiled fonts and images match their source')
