import fs from 'node:fs/promises'
import {setTimeout as delay} from 'node:timers/promises'
import {season, observations, validate} from './weather.mjs'
import cities from '../src/data/cities.json' with {type:'json'}

const now = new Date()
const start = season(new Date(now - 86400000))
const end = new Date(now - 86400000).toISOString().slice(0,10)
if (!process.env.NOAA_TOKEN || start > end) throw Error('Missing NOAA token or no completed season day')

async function collect(city) {
    const url = new URL('https://www.ncei.noaa.gov/cdo-web/api/v2/data')
    const params = new URLSearchParams({stationid:city.station_id,
        startdate:start, enddate:end, limit:1000, units:'standard'})
    url.search = 'datasetid=GHCND&datatypeid=SNOW&datatypeid=TMIN&' + params.toString().replace('%3A', ':')
    for (let attempt=1; attempt<=3; attempt++) {
        await delay(350)
        try {
            const response = await fetch(url,{headers:{token:process.env.NOAA_TOKEN,connection:'close'},signal:AbortSignal.timeout(25000)})
            if (!response.ok) throw Error('HTTP '+response.status)
            const {results=[],metadata} = await response.json()
            if (metadata?.resultset?.count > results.length) throw Error('Truncated response')
            return results
        } catch (error) {
            console.warn(city.id, error.message)
            if (attempt===3) throw error
            await delay(1500*attempt)
        }
    }
}

const snow = [], cold = []
for (const city of cities) {
    const results = await collect(city)
    const base = {id:city.id,city:city.name,state:city.state,tags:city.tags}
    const flakes = observations(results,'SNOW',start,end)
    const temps = observations(results,'TMIN',start,end)
    console.log(city.id,flakes.length,temps.length)
    if (flakes.length) snow.push({...base,observed:flakes.at(-1).date,avg_annual:city.annual_average,
        total_snow:Number(flakes.reduce((sum,r)=>sum+r.value,0).toFixed(1)),
        last_24h:flakes.at(-1).date===end ? flakes.at(-1).value : null})
    if (temps.length) {
        const low = temps.reduce((a,b)=>a.value<=b.value?a:b)
        cold.push({...base,observed:temps.at(-1).date,lowest_temp:low.value,record_date:low.date})
    }
}
const pending = []
for (const [file,tag] of [['season_current','US_Top10'],['snowfall_ny','NY_Top10'],['coldest_cities',null]]) {
    const path = 'public/data/'+file+'.json'
    const prior = JSON.parse(await fs.readFile(path))
    const key = tag ? 'total_snow':'lowest_temp'
    const rows = tag ? snow.filter(c=>c.tags.includes(tag)):cold
    rows.sort((a,b)=>tag ? b[key]-a[key]:a[key]-b[key])
    const rankings = rows.map((r,i)=>({...r,rank:i+1,previous_rank:
        (prior.season_start===start && prior.rankings.find(p=>p.id===r.id)?.rank) || i+1}))
    const data = {last_updated:now.toISOString(),season_start:start,rankings}
    if (file==='season_current') data.storm_events=snow.filter(r=>r.last_24h>=4).map(r=>({
        city:r.city,state:r.state,snow_24h:r.last_24h,message:r.city+' reported '+r.last_24h+' inches on '+end}))
    validate(data,key,cities.filter(c=>!tag||c.tags.includes(tag)).length,now)
    if (prior.season_start===start && prior.rankings.some(p=>{
        const next=rankings.find(r=>r.id===p.id)
        return !next || next.observed<p.observed || (tag ? next[key]<p[key]:next[key]>p[key])
    })) throw Error('Regressing observations in '+file)
    pending.push([path,data])
}
for (const [path,data] of pending) await fs.writeFile(path,JSON.stringify(data,null,2)+'\n')
