import {entries,byPosition} from './book-data.js'
import {play} from './position.js'

const byName=new Map(entries.map(entry=>[entry.name,entry]))
const popular=[
  'Sicilian Defense','Caro-Kann Defense','Caro-Kann Defense: Alien Gambit',
  'London System',"Queen's Gambit",'Italian Game','Ruy Lopez','French Defense',
  "King's Indian Defense",'Scandinavian Defense',"King's Gambit",'Scotch Game',
  'Sicilian Defense: Najdorf Variation','Sicilian Defense: Dragon Variation',
  'Sicilian Defense: Smith-Morra Gambit','Vienna Game: Vienna Gambit',
  'Italian Game: Evans Gambit','Danish Gambit',"Petrov's Defense: Stafford Gambit",
  'Englund Gambit','Indian Defense: Budapest Gambit','Benko Gambit','Blackmar-Diemer Gambit',
  'English Opening','Catalan Opening','Réti Opening','Rapport-Jobava System',
  "Queen's Gambit Declined",'Slav Defense','Semi-Slav Defense','Nimzo-Indian Defense',
  'Grünfeld Defense','Pirc Defense','Dutch Defense','Modern Defense',
  'Italian Game: Two Knights Defense, Fried Liver Attack',"Scholar's Mate",
  'Zukertort Opening: Tennison Gambit, ICBM Trap','The Cow Opening','Blackburne Shilling Gambit'
]
const aliases={
  'Caro-Kann Defense':'karo khann caro khan karo kann carokann',
  'Sicilian Defense':'sicilian game sicilian opening',
  'Caro-Kann Defense: Alien Gambit':'alien gamlbit',
  'Zukertort Opening: Tennison Gambit, ICBM Trap':'intercontinental ballistic missile',
  "Légal's Mate":'legal trap',
  'Ruy Lopez':'spanish game spanish opening',
  'Polish Opening':'orangutan sokolsky',
  'Rapport-Jobava System':'jobava london',
  "Petrov's Defense":'russian game petroff',
  "King's Indian Defense":'kid',
  "Queen's Gambit Declined":'qgd',
  "Queen's Gambit Accepted":'qga'
}
const fold=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
  .replace(/['’]/g,'').replace(/[^a-z0-9]+/g,' ').replace(/defence/g,'defense').trim()
const catalog=entries.map(item=>({...item,
  keywords:fold(item.name+' '+item.eco+' '+(aliases[item.name] || '')),
  priority:popular.includes(item.name) ? popular.indexOf(item.name) : Infinity
})).sort((a,b)=>a.priority-b.priority || a.name.localeCompare(b.name,'en'))

export function findOpenings(query='',group='all') {
  const tokens=fold(query).split(' ')
  return catalog.filter(item=>{
    if (group==='popular' && !Number.isFinite(item.priority)) return false
    if (group==='gambit' && !/gambit/i.test(item.name)) return false
    if (group==='defense' && !/defense/i.test(item.name)) return false
    return tokens.every(token=>item.keywords.includes(token))
  })
}
export const openingNamed=name=>byName.get(name)

// Match by board state, including turn and special rights but not clocks.
// An opening family also covers its named branches and alternate move orders.
function belongs(name,selection) {
  if (selection==='London System') return name.includes('London System')
  return name===selection || name.startsWith(selection+':') ||
    name.startsWith(selection+',') || name.startsWith(selection+' Accepted') ||
    name.startsWith(selection+' Declined')
}
export function bookMove(game,selection) {
  if (!byName.has(selection) || game.isGameOver()) return null
  const key=game.fen().split(' ').slice(0,4).join(' ')
  const counts=new Map()
  for (const [id,uci] of byPosition[key] || []) {
    if (belongs(entries[id].name,selection)) counts.set(uci,(counts.get(uci)||0)+1)
  }
  // Prefer the move that keeps the most catalogued continuations available.
  const first=[...counts].sort((a,b)=>b[1]-a[1])[0]
  if (!first) return null
  const uci=first[0]
  const move=play(game,uci)
  game.undo()
  return {uci,san:move.san}
}
