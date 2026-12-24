import fs from 'node:fs'
import assert from 'node:assert/strict'
import {teamSeed} from '../src/team-feeds.mjs'
import client,{mockBucket} from './test-client.mjs'
import worker from '../dist/server/index.js'
const src=file=>fs.readFileSync(file,'utf8')
const {WeatherVenues:V,WeatherModel:W,LeagueModel:M}=Function(['weather-venues','weather-model','sport-model'].map(f=>src('src/'+f+'.js')).join(';\n')+';return {WeatherVenues,WeatherModel,LeagueModel}')()
const seeds=JSON.parse(src('src/team-seed.json'))
const c={id:'nfl',kind:'football'}
for(const id of ['nfl','cfb','mlb','epl','bbl']){
 const games=seeds[id].games
 for(const g of games)assert(V.find(g.venue,id),id+' missing '+g.venue)
}
assert(!V.find('Unknown Field'))
const wet={wind:25,temp:32,mm:2}
const severe=W.effect(c.kind,'open',wet)
assert(Math.abs(severe.scale-.916)<1e-9)
for(const roof of ['fixed','unknown','retractable'])assert.equal(W.effect(c.kind,roof,wet).scale,1)
assert.equal(W.effect(c.kind,'fixed',wet,{roof:'open'}).scale,1)
assert.equal(W.effect(c.kind,'open',wet,{roof:'closed'}).scale,1)
assert.equal(W.effect(c.kind,'open',{chance:100}).scale,1)
assert.equal(W.effect('baseball','open',{temp:90,wind:25}).scale,1.04)
assert.equal(W.effect('baseball','open',{temp:70,wind:25},{direction:'in'}).scale,.965)
assert.equal(W.effect('soccer','open',{wind:8,mm:.5}).scale,1)
assert(W.effect('soccer','open',wet).scale<1)
assert.equal(W.effect('tennis','open',wet).scale,1)
assert.equal(W.effect('football','retractable',wet,{roof:'open'}).scale,severe.scale)
const board=teamSeed(seeds.nfl),g=board.games[0],state=M.build(c,board.history,Date.parse(g.start))
const odds=JSON.stringify(g.odds)
const base=M.forecast(state,g),model=M.forecast(state,g,{factors:severe})
assert.deepEqual(base.probs,M.forecast(state,g,{factors:W.effect('football','fixed',wet)}).probs)
assert(M.avg(model.totals)<M.avg(base.totals)-2)
assert.deepEqual(model.probs,M.forecast(state,g,{factors:severe}).probs)
assert.equal(JSON.stringify(g.odds),odds)
assert.deepEqual(M.forecast(state,g,{audit:true,factors:severe}).probs,M.forecast(state,g,{audit:true}).probs)
const h=3600000,first=Math.floor(Date.now()/h)*h+6*h
const game={...g,start:new Date(first+1200000).toISOString(),venue:'Lincoln Financial Field',state:'pre'}
const conditions={hourly_units:{temperature_2m:'°F',precipitation:'mm',wind_speed_10m:'mp/h'},hourly:{
 time:[0,1,2,3].map(i=>(first+i*h)/1000),temperature_2m:[38,35,32,28],precipitation_probability:[0,25,40,55],
 wind_speed_10m:[13,17,21,22],precipitation:[20,0,1,2],wind_gusts_10m:[10,20,21,30]}}
const BUCKET=mockBucket(),save=async game=>BUCKET.put('sport-v1/nfl/board/latest.json',JSON.stringify({stored:Date.now(),data:{games:[game]}}))
const req=()=>new Request('https://test/api/sports/nfl/weather/'+game.id)
const get=async()=> (await client.fetch(req(),{BUCKET},{})).json()
assert.notEqual((await worker.fetch(req(),{},{})).status,200)
let calls=0
global.fetch=async(url,init)=>{
 calls++
 assert.equal(new URL(url).hostname,'api.open-meteo.com')
 assert.equal(init.redirect,'error')
 assert.equal(new Headers(init.headers).has('cookie'),false)
 return Response.json(conditions)
}
await save(game)
const value=await get()
assert.equal(value.rows.length,3)
assert.equal(value.rows[0].time,new Date(first).toISOString())
assert.equal(value.rows[0].mm,0)
assert.deepEqual(W.summary(value.rows),{wind:17,temp:35,mm:1,chance:55,snow:null,gust:30})
assert.deepEqual(value,await get())
assert.equal(calls,1)
await save({...game,venue:'U.S. Bank Stadium'})
assert.equal((await get()).reason,'covered')
await save({...game,dateOnly:true})
assert.equal((await get()).reason,'time')
await save({...game,start:new Date(first+8*24*h).toISOString()})
assert.equal((await get()).reason,'range')
assert.equal(calls,1)
await save({...game,venue:'Soldier Field'})
global.fetch=async()=>{throw Error('Unavailable')}
assert.equal((await get()).reason,'unavailable')
await save({...game,venue:'Lucas Oil Stadium'})
global.fetch=async url=>{
 const host=new URL(url).hostname
 if(host==='api.open-meteo.com')return Response.json({...conditions,hourly:{}})
 assert.equal(host,'api.weather.gov')
 if(url.includes('/points/'))return Response.json({properties:{forecastHourly:'https://api.weather.gov/gridpoints/IND/70,90/forecast/hourly'}})
 return Response.json({properties:{updated:new Date().toISOString(),periods:[0,1,2].map(i=>({startTime:new Date(first+i*h).toISOString(),endTime:new Date(first+(i+1)*h).toISOString(),temperature:35,temperatureUnit:'F',windSpeed:'16 mph'}))}})
}
const backup=await get()
assert.equal(backup.source,'National Weather Service')
assert.equal(backup.roof,'retractable')
assert.equal(backup.rows[0].mm,null)
console.log('Passed game-hour forecasts, cache, fallback, roof, stale and incomplete data, scenario isolation and comparison checks')

