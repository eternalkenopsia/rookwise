import {Chess} from './chess.js'

const pieces={pawn:'p',knight:'n',bishop:'b',rook:'r',queen:'q',king:'k'}
const start=new Chess().fen()
const layout=fen=>fen.split(' ')[0]

// Live game boards normally put the player's pieces at the bottom.
// Analysis and review boards remain free to analyze either side.
export function isPlayerTurn(fen,flipped,host,path) {
  if (!fen) return false
  if (/^\/(?:analysis|study|training|practice|editor|explorer)(?:\/|$)/i.test(path)) return true
  const live=host==='chess.com'
    ? /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:game\/(?:live\/\d+|\d+)|play\/(?:online|computer))(?:\/|$)/i.test(path)
    : host==='lichess.org' && /^\/(?:game\/[a-zA-Z0-9]{8,12}|[a-zA-Z0-9]{8})(?:\/(?:white|black))?\/?$/.test(path)
  if (!live) return true
  const explicit=host==='lichess.org' && path.match(/\/(white|black)\/?$/)?.[1]
  const color=explicit ? (explicit==='white'?'w':'b') : flipped?'b':'w'
  return fen.split(' ')[1]===color
}
function placement(board,flip) {
  const cells=Array(64).fill('1')
  const rect=board.getBoundingClientRect()
  for (const el of board.querySelectorAll('piece:not(.ghost)')) {
    const classes=el.className.split(/\s+/)
    const piece=pieces[classes.find(name=>pieces[name])]
    if(!piece) continue
    const white=classes.includes('white')
    const r=el.getBoundingClientRect()
    const x=(r.left+r.width/2-rect.left)*8/rect.width-.5
    const y=(r.top+r.height/2-rect.top)*8/rect.height-.5
    if(Math.abs(x-Math.round(x))>.08 || Math.abs(y-Math.round(y))>.08) return ''
    let index=Math.round(y)*8+Math.round(x)
    if(flip) index=63-index
    if(cells[index]!=='1') return ''
    cells[index]=white?piece.toUpperCase():piece
  }
  if(!cells.includes('k') || !cells.includes('K')) return ''
  return cells.join('').match(/.{8}/g).map(row=>row.replace(/1+/g,s=>s.length)).join('/')
}

// Recover full rule state only from known legal moves, never by assuming
// whose turn it is or granting unverified castling rights.
export function recover(key,previous,notation) {
  if(previous && layout(previous)===key) return previous
  if(previous){
    const game=new Chess(previous)
    const legal=game.moves({verbose:true})
    const move=legal.find(m=>layout(m.after)===key)
    if(move) return move.after
    // A bot can reply between scans. Check only moves whose source was
    // vacated and whose destination is occupied in the observed position.
    const cells=key.replaceAll('/','').replace(/[1-8]/g,n=>'.'.repeat(Number(n)))
    const at=s=>(8-Number(s[1]))*8+s.charCodeAt(0)-97
    const matches=new Set()
    for (const first of legal) {
      if (cells[at(first.from)]!=='.' || cells[at(first.to)]==='.') continue
      for (const reply of new Chess(first.after).moves({verbose:true})) {
        if (layout(reply.after)===key) matches.add(reply.after)
      }
    }
    if(matches.size===1) return [...matches][0]
  }
  if(key===layout(start)) return start
  const game=new Chess()
  let match=''
  for (const token of notation.slice(0,600)){
    const san=token.replace(/^\d+\.+/,'').replace(/0/g,'O').replace(/[?!]/g,'').trim()
    if(!san) continue
    try {game.move(san)}catch{break}
    if(layout(game.fen())===key) match=game.fen()
  }
  return match
}

// Round move tags vary. Read SAN leaves within the game panel only.
export function notation(root) {
  if (!root) return []
  const moves=[]
  for(const node of root.querySelectorAll('*')) {
    if(node.childElementCount) continue
    const token=node.textContent.trim().replace(/^\d+\.+\s*/,'').replace(/[?!]+$/,'')
    if(/^(?:[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=?[QRBN])?|[O0]-[O0](?:-[O0])?)[+#]?$/.test(token))
      moves.push(token)
  }
  return moves
}

let previous='',lastKey='',lastBoard,cache='',retry=0
export function snapshot(host) {
  if(host!=='lichess.org') return null
  const board=[...document.querySelectorAll('cg-board')].filter(b=>b.clientWidth>150)
    .sort((a,b)=>b.clientWidth-a.clientWidth)[0]
  if(!board) return null
  if(lastBoard!==board){previous='';lastKey='';lastBoard=board}
  const flipped=!!board.closest('.orientation-black')
  let fen=document.querySelector('input.copyable, .analyse__underboard input[aria-label="FEN"]')?.value || ''
  if(!fen.includes('/') || fen.split(' ').length!==6) {
    const key=placement(board,flipped)
    if(!key) return null
    if(lastKey!==key || !cache && performance.now()-retry>1000){
      retry=performance.now()
      const root=document.querySelector('.round__app, .analyse__moves, .study__moves')
      cache=recover(key,previous || start,notation(root))
      lastKey=key
    }
    fen=cache
  } else lastKey=''
  if(fen) previous=fen
  return {board,flipped,fen}
}
