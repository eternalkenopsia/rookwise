import {position,play} from './position.js'

const worth={p:1,n:3,b:3,r:5,q:9,k:100}

export function temptations(fen,moves,profile=null,shallow=null) {
  const best=moves[0]
  if (moves.length!==3 || best.unit!=='cp' || best.score < -175 ||
      best.score > 300 || best.depth<8) return []
  const game=position(fen)
  const targets=game.board().flat().filter(p=>p && p.color!==game.turn() && 'qr'.includes(p.type))
  const candidates=[]
  for (const move of game.moves({verbose:true})) {
    if (move.promotion || moves.some(m=>m.uci===move.lan)) continue
    const seen=profile?.seen(move.san) || 0
    // In a well-sampled position only test moves played by this band.
    if (profile?.total>=10 && (!seen || seen/profile.total<.005)) continue
    game.move(move)
    const attackers=game.attackers(move.to,game.turn())
    const gain=worth[move.captured] || 0
    // Exclude obvious giveaways, such as a queen moving onto a pawn attack.
    const giveaway=attackers.length && gain<worth[move.piece] &&
      (!game.isAttacked(move.to,move.color) ||
       attackers.some(sq=>worth[game.get(sq).type]+gain<worth[move.piece]))
    const threat=targets.some(p=>p.square!==move.to && worth[p.type]>worth[move.piece] &&
      game.attackers(p.square,move.color).includes(move.to))
    game.undo()
    if (giveaway && !seen && (!profile || profile.rating>=1200)) continue
    const develops='nb'.includes(move.piece) && move.from[1]===(move.color==='w'?'1':'8') &&
      move.to[1]!==move.from[1] && !'ah'.includes(move.to[0])
    const check=move.san.endsWith('+')
    const castles=move.san.startsWith('O-O')
    let priority=(threat?6:0)+(develops?2:0)+(check?3:0)+(castles?3:0)+
      (gain ? 3+Math.min(gain,4) : 0)
    const depth=shallow?.get(move.lan) || 0
    const promising=depth>=(!profile || profile.rating<1200 ? 3 : profile.rating<1800 ? 5 : 6)
    if (promising) priority+=8+depth
    if (!priority && !seen) continue
    if (profile) {
      const {mistakes}=profile.stats
      const type=gain ? 0 : check ? 1 : castles ? 2 : 'nb'.includes(move.piece) ? 3 : 4
      const share=mistakes[type]/mistakes.reduce((a,b)=>a+b,0)
      priority+=share*8+(seen ? 30+seen*10 : 0)
    }
    const motive=threat?'Attacks a major piece':gain?'Tempting capture':
      check?'Tempting check':castles?'Castling':develops?'Routine development':promising?'Looks sound at low depth':'Played in this position'
    candidates.push({uci:move.lan,san:move.san,priority,motive,seen,promising})
  }
  return candidates.sort((a,b)=>b.priority-a.priority).slice(0,4)
}

// Require the original search and the focused comparison to agree about
// the swing. Only flag moves with a concrete reply that we can show.
export function findBlunder(fen,best,candidates,lines,profile=null) {
  const reference=lines.find(line=>line.uci===best.uci)
  if (!reference || reference.unit!=='cp' || reference.depth<8) return null
  let selected=null, highest=-Infinity
  for (const candidate of candidates) {
    const line=lines.find(item=>item.uci===candidate.uci)
    if (!line || line.depth!==reference.depth || line.variation.length<2) continue
    const loss=Math.min(best.score,reference.score)-line.score
    // Without direct evidence, avoid attributing obvious tactical oversights
    // to advanced players. These cutoffs are estimates, not measured ratings.
    if (profile && !candidate.seen) {
      if (profile.rating>=1800 && line.unit==='mate' && line.score===-1) continue
      if (profile.rating>=2200 && (line.unit==='mate' || loss>350)) continue
      if (profile.rating>=2600) continue
    }
    if (line.unit==='mate') {
      if (line.score>=0 || line.score < -4) continue
    } else if (!profile) {
      if (loss<200 || line.score>0) continue
    } else {
      const minimum=profile.rating<1000 ? 75 : profile.rating<1800 ? 50 : 40
      if (loss<minimum || (loss<100 && reference.depth<10)) continue
      if (!candidate.seen && (loss>=(profile.rating<1200 ? 400 : 200) ||
          (profile.rating>=1800 && !candidate.promising))) continue
    }
    const game=position(fen)
    play(game,line.uci)
    const reply=play(game,line.variation[1])
    if (!profile && !reply.captured && !game.isCheck()) continue
    const drop=line.unit==='mate' ? Infinity : loss
    const mark=drop>=200 ? '??' : drop>=100 ? '?' : '?!'
    const label=drop>=200 ? 'Blunder' : drop>=100 ? 'Mistake' : 'Inaccuracy'
    // Prefer actual examples, then weight popularity by the band's observed
    // loss distribution. A rare catastrophic miss shouldn't crowd out a slip.
    const bin=[25,50,100,200,400,800].filter(n=>drop>=n).length
    const frequency=profile?.stats.losses[bin] || 1
    const weight=(candidate.seen ? 100+Math.log(candidate.seen) : candidate.priority/12)
      +Math.log(frequency)
    if (weight<=highest) continue
    highest=weight
    const consequence=line.unit==='mate' ? 'Mate in '+Math.abs(line.score)
      : 'Evaluation loss '+(loss/100).toFixed(2)
    const evidence=!profile ? 'Unrated example' : candidate.seen
      ? 'Lichess '+profile.band+' · played in '+candidate.seen+' of '+profile.total+' samples'
      : 'Estimated for '+profile.band+' · no exact example'
    selected={...candidate,label,mark,reply:reply.san,consequence,evidence}
  }
  return selected
}
