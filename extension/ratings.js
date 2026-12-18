import data from './rating-data.js'

export function normalizeRating(value) {
  if (value===null) return null
  return Number.isFinite(value) ? Math.min(3000,Math.max(500,Math.round(value))) : 1500
}

export function profileFor(fen,target) {
  const rating=normalizeRating(target)
  if (rating===null) return null
  const i=data.stats.findLastIndex(row=>rating>=row.min)
  const stats=data.stats[i]
  const band=data.stats[i+1] ? stats.min+'–'+(data.stats[i+1].min-1) : stats.min+'+'
  const counts=data.positions[fen.split(' ').slice(0,4).join(' ')] || {}
  const seen=san=>counts[san]?.[i] || 0
  const total=Object.keys(counts).reduce((sum,san)=>sum+seen(san),0)
  return {rating,band,stats,total,seen}
}

function weighted(items,weight,random) {
  let remainder=random()*items.reduce((sum,item)=>sum+weight(item),0)
  for (const item of items) {
    remainder-=weight(item)
    if (remainder<0) return item
  }
  return items.at(-1)
}

// Only sample legal SAN moves from this exact position in the selected band.
export function observedPick(profile,legal,random=Math.random) {
  if (profile.total<10) return null
  const matches=legal.filter(san=>profile.seen(san)>0)
  return weighted(matches,profile.seen,random) || null
}

// For positions without enough observations, sample a loss interval from
// rated, evaluated games, then choose a move in the nearest available interval.
export function estimatedPick(profile,lines,random=Math.random) {
  if (!lines.length) return null
  const {losses}=profile.stats
  const wanted=weighted(losses.map((_,i)=>i),i=>losses[i],random)
  const best=lines[0]
  const bins=[25,50,100,200,400,800]
  function bin(line) {
    if (line.unit==='mate') return line.score>0 || best.unit==='mate' && best.score<0 ? 0 : 6
    if (best.unit==='mate') return 6
    return bins.filter(n=>best.score-line.score>=n).length
  }
  const distance=Math.min(...lines.map(line=>Math.abs(bin(line)-wanted)))
  const options=lines.filter(line=>Math.abs(bin(line)-wanted)===distance)
  return weighted(options,line=>1/(1+options.indexOf(line)),random).uci
}
