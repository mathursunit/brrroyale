import {validate} from './weather.mjs'
import cities from '../src/data/cities.json' with {type:'json'}
for (const [name, tag] of [['season_current','US_Top10'],['snowfall_ny','NY_Top10'],['coldest_cities',null]]) {
    const response = await fetch('https://brr.mysunsar.com/data/'+name+'.json',{signal:AbortSignal.timeout(15000)})
    if (!response.ok) throw Error(name+' HTTP '+response.status)
    const data = await response.json()
    validate(data,tag?'total_snow':'lowest_temp',cities.filter(c=>!tag||c.tags.includes(tag)).length)
    console.log(name,data.last_updated,data.rankings.length)
}
