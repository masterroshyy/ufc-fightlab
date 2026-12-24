// Only look up events already on this league's board. Never forward visitor headers.
const VenueForecast=(()=>{
 const hour=3600000
 const valid=(n,a,b)=>Number.isFinite(n)&&n>=a&&n<=b?n:null
 const coords=(lat,lon)=>valid(lat,-90,90)!=null&&valid(lon,-180,180)!=null&&(lat!==0||lon!==0)
 const normalize=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'')
 const countries={nfl:'US',mlb:'US',cfb:'US',collegebase:'US',lacrosse:'US',epl:'GB',laliga:'ES',seriea:'IT',ligue1:'FR',bundesliga:'DE','liga-mx':'MX',bbl:'AU',ipl:'IN',rugby:'GB',cfl:'CA'}
 const names={usa:'US',unitedstates:'US',england:'GB',wales:'GB',scotland:'GB',unitedkingdom:'GB',canada:'CA',australia:'AU',mexico:'MX',france:'FR',germany:'DE',italy:'IT',spain:'ES',india:'IN'}
 async function get(url){
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),4800)
  try{
   const r=await fetch(url,{redirect:'error',signal:ctrl.signal,headers:{Accept:'application/json','User-Agent':'FightLab-Weather/1.0 (https://github.com/masterroshyy/ufc-fightlab)'}})
   if(!r.ok)throw Error('Feed unavailable')
   const stamp=Date.parse(r.headers.get('date'))
   if(Date.now()-stamp>hour||Number(r.headers.get('age'))>3600)throw Error('Expired')
   return await r.json()
  }finally{clearTimeout(timer)}
 }
 async function locate(c,g,known){
  if(known)return {...known,precision:'Stadium'}
  if(coords(g.lat,g.lon))return {lat:g.lat,lon:g.lon,precision:'Venue'}
  const parts=g.venue?.split(',').map(v=>v.trim())||[]
  const city=g.city||(['racing','tennis'].includes(c.kind)&&parts.length>=2?parts.at(-2):'')
  if(!city||city.length>80)return null
  const country=g.country||(!g.city?parts.at(-1):'')
  const code=names[normalize(country)]||(/^[a-z]{2}$/i.test(country)?country.toUpperCase():!country?countries[c.id]:'')
  const region=g.region||(!code?country:'')
  if(!region&&!code)return null
  const params=new URLSearchParams({name:[city,region].filter(Boolean).join(', '),count:'10',language:'en',...(code?{countryCode:code}:{})})
  const res=await get('https://geocoding-api.open-meteo.com/v1/search?'+params)
  const matches=(res.results||[]).filter(x=>normalize(x.name)===normalize(city)&&(!code||x.country_code===code)&&/^PPL/.test(x.feature_code)&&coords(x.latitude,x.longitude))
  if(matches.length!==1)return null
  const row=matches[0]
  return {lat:row.latitude,lon:row.longitude,precision:'City estimate',place:[row.name,row.admin1,row.country_code].filter(Boolean).join(', ')}
 }
 function sample(t,temp,wind,gust,chance,mm,snow,bearing){
  return {time:new Date(t).toISOString(),temp:valid(temp,-110,150),wind:valid(wind,0,200),gust:valid(gust,0,250),
   chance:valid(chance,0,100),mm:valid(mm,0,300),snow:valid(snow,0,100),bearing:valid(bearing,0,360)}
 }
 async function meteo(loc,first,count){
  const vars=['temperature_2m','wind_speed_10m','wind_gusts_10m','precipitation_probability','precipitation','snowfall','wind_direction_10m']
  const date=t=>new Date(t).toISOString().slice(0,10)
  const q=new URLSearchParams({latitude:loc.lat.toFixed(4),longitude:loc.lon.toFixed(4),hourly:vars.join(','),temperature_unit:'fahrenheit',wind_speed_unit:'mph',timeformat:'unixtime',timezone:'GMT',start_date:date(first),end_date:date(first+count*hour)})
  const d=await get('https://api.open-meteo.com/v1/forecast?'+q),h=d.hourly,u=d.hourly_units
  if(u?.temperature_2m!=='°F'||u?.wind_speed_10m!=='mp/h'&&u?.wind_speed_10m!=='mph'||u?.precipitation!=='mm')throw Error('Unexpected units')
  const rows=[]
  for(let j=0;j<count;j++){
   const t=first+j*hour,i=h.time.indexOf(t/1000)
   // Precipitation and max gust describe the hour ending at the next timestamp.
   if(i<0||h.time[i+1]!==t/1000+3600)throw Error('Missing hour')
   const r=sample(t,...vars.map((key,k)=>h[key]?.[i+(k>=2&&k<=5?1:0)]))
   if(r.wind==null||r.temp==null)throw Error('Missing forecast')
   rows.push(r)
  }
  return {source:'Open-Meteo',rows}
 }
 async function nws(loc,first,count){
  const point=await get('https://api.weather.gov/points/'+loc.lat.toFixed(4)+','+loc.lon.toFixed(4))
  const url=point.properties?.forecastHourly
  if(!/^https:\/\/api\.weather\.gov\/gridpoints\/[A-Z]{3,4}\/\d+,\d+\/forecast\/hourly$/.test(url))throw Error('Unavailable')
  const data=(await get(url)).properties,rows=[]
  if(!(Math.abs(Date.now()-Date.parse(data.updated||data.generatedAt))<12*hour))throw Error('Expired')
  for(let j=0;j<count;j++){
   const t=first+j*hour,p=data.periods.find(x=>Date.parse(x.startTime)<=t&&Date.parse(x.endTime)>t)
   if(p?.temperatureUnit!=='F'||!/^\d+ mph$/.test(p.windSpeed))throw Error('Missing hour')
   const row=sample(t,p.temperature,parseInt(p.windSpeed),null,p.probabilityOfPrecipitation?.value)
   if(row.temp==null||row.wind==null)throw Error('Missing forecast')
   rows.push(row)
  }
  return {source:'National Weather Service',rows}
 }
 async function load(b,c,g,force){
  const start=Date.parse(g.start),now=Date.now()
  const venue=WeatherVenues.find(g.venue||'',c.id)
  const roof=venue?.roof||(g.indoor===true?'fixed':g.indoor===false||['golf','racing','rugby','lacrosse','cricket'].includes(c.kind)?'open':'unknown')
  const identity=JSON.stringify([g.start,g.venue,g.city,g.region,g.country,g.lat,g.lon,roof])
  const key='weather-v1/'+c.id+'/'+g.id
  const base={start:g.start,roof,venue:g.venue||'',checked:new Date(now).toISOString()}
  if(roof==='fixed'||['basketball','boxing'].includes(c.kind))return {...base,reason:'covered'}
  if(g.dateOnly)return {...base,reason:'time'}
  if(g.state!=='pre'||!(start>now&&start-now<=7*24*hour))return {...base,reason:'range'}
  const cached=await read(b,key).catch(()=>null)
  const age=now-Date.parse(cached?.data?.checked)
  if(cached?.identity===identity&&age>=0&&age<(force?30000:cached.data.rows?15*60000:120000))return cached.data
  const first=Math.floor(start/hour)*hour,count=['soccer','rugby','lacrosse'].includes(c.kind)?2:3
  let data
  try{
   const loc=await locate(c,g,venue)
   if(!loc)data={...base,reason:'location'}
   else{
    const wx=await meteo(loc,first,count).catch(err=>{
     if(loc.lat<18||loc.lat>72||loc.lon> -65||loc.lon< -170)throw err
     return nws(loc,first,count)
    })
    data={...base,...wx,precision:loc.precision,place:loc.place||g.city||g.venue||''}
   }
  }catch{data={...base,reason:'unavailable'}}
  if(b)await put(b,key,{identity,data}).catch(()=>{})
  return data
 }
 return {load}
})()
