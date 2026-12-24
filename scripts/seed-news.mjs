// Run with Node 20+ in the checkout. In proxy-only build environments, curl honors HTTPS_PROXY.
// The hosted Worker directly uses fetch and does not execute this script.
import {readFile,writeFile} from 'node:fs/promises'
import {promisify} from 'node:util'
import {execFile} from 'node:child_process'
import {fetchNews} from '../src/news.mjs'
const execute=promisify(execFile)
if(process.env.HTTPS_PROXY||process.env.https_proxy||process.env.NEWS_CURL){
 globalThis.fetch=async(url,{signal})=>{
  const {stdout}=await execute('curl',['--proto','=https','--proto-redir','=https','-LfsS','--compressed','--max-time','9',url],{signal,maxBuffer:3500000})
  return new Response(stdout)
 }
}
const path=new URL('../src/news.json',import.meta.url)
const previous=await readFile(path,'utf8').then(JSON.parse).catch(()=>({}))
const next=await fetchNews(previous)
console.table(next.sources.map(({source,count,live,issue})=>({source,count,live,issue:issue||''})))
if(!next.sources.some(x=>x.live)||!next.articles.length||!next.events.length)throw Error('No usable refresh')
if(!process.argv.includes('--check'))await writeFile(path,JSON.stringify(next))
console.log(next.articles.length,'articles,',next.events.length,'events')
