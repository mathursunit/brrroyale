import test from 'node:test'
import assert from 'node:assert/strict'
import {season,validate,observations} from './weather.mjs'
const now=new Date('2026-12-22T14:00Z')
const data={season_start:season(now),last_updated:now.toISOString(),rankings:[{id:'a',observed:'2026-12-16',total_snow:12}]}
test('season rollover',()=>{
    assert.equal(season(new Date('2026-08-31')),'2025-09-01')
    assert.equal(season(new Date('2026-09-01')),'2026-09-01')
})
test('reject bad snapshots',()=>{
    validate(data,'total_snow',1,now)
    for(const rankings of [[],[{...data.rankings[0],total_snow:0}],[{...data.rankings[0],observed:'2026-11-01'}]])
        assert.throws(()=>validate({...data,rankings},'total_snow',1,now))
    assert.throws(()=>validate(data,'total_snow',10,now))
    assert.throws(()=>validate({...data,last_updated:'2026-12-18'},'total_snow',1,now))
})
test('distinguish zero from missing and bad readings',()=>{
    const row={date:'2026-09-02',datatype:'SNOW',value:0}
    const read=r=>observations(r,'SNOW','2026-09-01','2026-09-02')
    assert.equal(read([row]).length,1)
    assert.equal(read([{...row,attributes:',X,'}]).length,0)
    assert.throws(()=>read([row,row]))
    assert.throws(()=>read([{...row,value:null}]))
})
