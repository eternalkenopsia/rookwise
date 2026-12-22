// Centipawn loss is a local accuracy proxy. It cannot reproduce a site's
// proprietary accuracy score or predict the result of a game.
export function chooseDraw(lines, averageLoss=null) {
  const cp=line=>line.unit==='cp' ? line.score : Math.sign(line.score)*100000
  const best=lines[0]
  if (!best || best.unit!=='cp') return best || null
  const budget=averageLoss===null ? 35 : Math.max(15,Math.min(80,averageLoss))
  const options=lines.filter(line=>line.unit==='cp' && best.score-line.score<=budget)
  return options.sort((a,b)=>Math.abs(cp(a))-Math.abs(cp(b)) ||
    cp(b)-cp(a))[0] || best
}

// Evaluate the opponent's actual move against the best move at equal depth.
export function measureLoss(fen,uci,done) {
  const worker=new Worker('stockfish-19-lite-single.js')
  let phase=0, best, score, stopped=false
  const timer=setTimeout(()=>finish(null),5000)
  function finish(loss) {
    if (stopped) return
    stopped=true
    clearTimeout(timer)
    worker.terminate()
    done(loss)
  }
  worker.onerror=()=>finish(null)
  worker.onmessage=({data})=>{
    if (stopped || typeof data!=='string') return
    if (data==='uciok') worker.postMessage('isready')
    if (data==='readyok') {
      worker.postMessage('position fen '+fen)
      worker.postMessage('go depth 10'+(phase ? ' searchmoves '+uci : ''))
    }
    const match=data.match(/^info depth 10 .*?score (cp|mate) (-?\d+) /)
    if (match && !/\b(?:upperbound|lowerbound)\b/.test(data))
      score=match[1]==='cp' ? Number(match[2]) : Math.sign(Number(match[2]))*1000
    if (data.startsWith('bestmove ')) {
      if (score===undefined) return finish(null)
      if (!phase) {
        best=score
        score=undefined
        phase=1
        worker.postMessage('isready')
      } else finish(Math.max(0,Math.min(500,best-score)))
    }
  }
  worker.postMessage('uci')
  return ()=>finish(null)
}
