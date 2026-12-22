const day = 86400000
export function season(now) {
    const year = now.getUTCFullYear() - Number(now.getUTCMonth() < 8)
    return year + '-09-01'
}

export function validate(data, key, expected, now = new Date()) {
    const rows = data.rankings
    if (!rows?.length || data.season_start !== season(new Date(now - day)) ||
        !(Math.abs(now - Date.parse(data.last_updated)) < 48 * 3600000))
        throw Error('Missing rankings or stale refresh')
    if (rows.length < Math.ceil(expected * 0.7) || new Set(rows.map(r => r.id)).size !== rows.length)
        throw Error('Insufficient station coverage')
    if (rows.some(r => !Number.isFinite(r[key]) || !(now - Date.parse(r.observed) < 11 * day) ||
        r.observed < data.season_start || Date.parse(r.observed) > now))
        throw Error('Invalid value or stale observation')
    if (key === 'total_snow' && (rows.some(r => r[key] < 0) ||
        (now.getUTCMonth() !== 8 && rows.every(r => r[key] === 0))))
        throw Error('Suspicious snow totals')
}

export function observations(results, type, start, end) {
    const rows = results.filter(r => r.datatype === type && !r.attributes?.split(',')[1])
        .map(r => ({date:r.date.slice(0,10), value:r.value}))
        .sort((a,b) => a.date.localeCompare(b.date))
    if (rows.some(r => !Number.isFinite(r.value) || r.date < start || r.date > end ||
        (type === 'SNOW' ? r.value < 0 || r.value > 120 : Math.abs(r.value) > 150)) ||
        new Set(rows.map(r => r.date)).size !== rows.length) throw Error('Malformed NOAA data')
    const days = (Date.parse(end) - Date.parse(start))/day + 1
    if (!rows.length || Date.parse(end)-Date.parse(rows.at(-1).date) > 9*day ||
        rows.length < 0.85 * Math.max(1,days-9)) return []
    return rows
}
