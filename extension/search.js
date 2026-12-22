import {position,play} from './position.js'
import {temptations,findBlunder} from './blunders.js'
import {estimatedPick,normalizeRating,observedPick,profileFor} from './ratings.js'
import {chooseDraw} from './draw.js'

// Scores are relative to the side to move. Prefer faster wins and slower losses.
function value({unit,score}) {
  if (unit==='cp') return score
  return score>0 ? 100000-score : -100000-score
}

// UCI streams one line per rank. Keep a complete set together even if the
// clock stops the next depth halfway through reporting its alternatives.
export function collectLines(count, shallow) {
  let batch = [], complete = []
  return {
    add(data) {
      const match = data.match(/^info depth (\d+) .*?multipv (\d+) score (cp|mate) (-?\d+) .*? pv (.+)$/)
      if (!match || /\b(?:upperbound|lowerbound)\b/.test(data)) return
      const [,d,r,unit,value,pv] = match
      const depth = Number(d), rank = Number(r)
      const variation = pv.trim().split(/\s+/).slice(0,5)
      const uci = variation[0]
      if (rank===1) batch = []
      if (rank!==batch.length+1 || rank>count ||
          batch.some(line=>line.depth!==depth || line.uci===uci)) return
      batch.push({uci,depth,variation,unit,score:Number(value)})
      if (batch.length===count) {
        complete = batch
        if (shallow && depth>=3 && depth<=7) {
          for (const move of batch.slice(0,3)) {
            if (move.unit==='cp' && batch[0].unit==='cp' && batch[0].score-move.score<=35)
              shallow.set(move.uci,Math.max(depth,shallow.get(move.uci)||0))
          }
        }
      }
    },
    get(limit=3) {
      const candidates = complete.length ? complete : batch
      return [...candidates].sort((a,b)=>value(b)-value(a)).slice(0,limit)
    }
  }
}

export function search(fen, target, done, fail, blunders=false, draw=null) {
  const game = position(fen)
  target=normalizeRating(target)
  const native=!draw && target!==null && target>=1320
  const simulated=!draw && target!==null && !native
  const profile=profileFor(fen,target)
  const legal=game.moves()
  const observed=simulated ? observedPick(profile,legal) : null
  const sampleAll=simulated && !observed
  // Limited Stockfish can move its fourth choice to the first slot in the
  // final output. Include all four candidates before ranking by score.
  const count = Math.min(draw ? 8 : native ? 4 : 3, legal.length)
  const shallow=blunders && profile ? new Map() : null
  let lines = collectLines(count,shallow)
  let ranked, candidates, timeout, probeCount, reference
  let cancelled = false
  const worker = new Worker('stockfish-19-lite-single.js')
  function finish(blunder=null) {
    if (cancelled) return
    cancel()
    if (ranked) done({...ranked,blunders,blunder})
    else fail()
  }
  worker.onerror = () => finish()
  worker.onmessage = ({data}) => {
    if (cancelled || typeof data!=='string') return
    if (data==='uciok') {
      worker.postMessage('setoption name MultiPV value '+count)
      worker.postMessage('setoption name UCI_LimitStrength value '+native)
      if (native) worker.postMessage('setoption name UCI_Elo value '+target)
      worker.postMessage('isready')
    }
    if (data==='readyok') {
      worker.postMessage('position fen '+fen)
      if (ranked) {
        const roots=[reference.uci,...candidates.map(c=>c.uci)]
        worker.postMessage('go movetime 450'+(sampleAll ? '' : ' searchmoves '+roots.join(' ')))
      } else worker.postMessage('go movetime 1600')
    }
    if (data.startsWith('info depth ')) lines.add(data)
    if (!data.startsWith('bestmove ')) return
    try {
      if (ranked) {
        const probe=lines.get(probeCount)
        if (sampleAll && probe.length) {
          ranked.pickSan=play(position(fen),estimatedPick(profile,probe)).san
        }
        return finish(findBlunder(fen,reference,candidates,probe,profile))
      }
      const all = lines.get(draw ? count : 3)
      const selected=draw ? chooseDraw(all,draw.averageLoss) : null
      const moves=all.slice(0,3)
      if (!moves.length) return finish()
      for (const move of moves) move.san = play(position(fen),move.uci).san
      if (selected) selected.san=play(position(fen),selected.uci).san
      const pickSan = observed || play(game,data.split(' ')[1]).san
      reference=all[0]
      ranked={moves,pickSan:draw ? selected?.san : pickSan,observed:Boolean(observed),
        draw:!!draw,drawMove:selected,drawLoss:draw?.averageLoss ?? null}
      candidates=blunders ? temptations(fen,all.slice(0,3),profile,shallow) : []
      if (!candidates.length && !sampleAll) return finish()
      // Reuse the worker for a short unrestricted check of the tempting
      // alternatives. The original top three and Elo pick stay intact.
      probeCount=sampleAll ? legal.length : candidates.length+1
      lines=collectLines(probeCount)
      timeout=setTimeout(()=>finish(),1800)
      worker.postMessage('setoption name UCI_LimitStrength value false')
      worker.postMessage('setoption name MultiPV value '+probeCount)
      worker.postMessage('isready')
    } catch { finish() }
  }
  function cancel() {
    cancelled = true
    clearTimeout(timeout)
    worker.terminate()
  }
  worker.postMessage('uci')
  return cancel
}
