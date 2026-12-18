import {Chess} from './chess.js'

const pieces={pawn:'p',knight:'n',bishop:'b',rook:'r',queen:'q',king:'k'}
const start=new Chess().fen()
const layout=fen=>fen.split(' ')[0]
const selectors={
  'lichess.org':'.main-board cg-board, .cg-wrap cg-board',
  '365chess.com':'.board-b72b1',
  'chesskid.com':'.chess-board__board, wc-chess-board, chess-board',
  'database.chessbase.com':'[boardalignment]'
}

function placement(board,flip) {
  const cells=Array(64).fill('1')
  const rect=board.getBoundingClientRect()
  for (const el of board.querySelectorAll('piece:not(.ghost),.piece,[data-piece],[squareindex][class*="ChessPiece"]')) {
    const cls=el.className
    if (typeof cls!=='string') continue
    const long=cls.match(/(white|black)\s*(king|queen|bishop|knight|rook|pawn)/i)
    const short=el.dataset.piece || cls.match(/\b([wb][kqrbnp])\b/)?.[1]
    if (!long && !short) continue
    const white=long ? long[1].toLowerCase()==='white' : short[0]==='w'
    const piece=long ? pieces[long[2].toLowerCase()] : short[1].toLowerCase()
    let index
    if(el.hasAttribute('squareindex')){
      const n=Number(el.getAttribute('squareindex'))
      index=(7-n%8)*8+Math.floor(n/8)
    } else {
      const square=el.closest('[data-square]')?.dataset.square
      const code=cls.match(/square-(\d)(\d)\b/)
      if(square) index=(8-Number(square[1]))*8+square.charCodeAt(0)-97
      else if(code) index=(8-Number(code[2]))*8+Number(code[1])-1
      else {
        const r=el.getBoundingClientRect()
        const x=(r.left+r.width/2-rect.left)*8/rect.width-.5
        const y=(r.top+r.height/2-rect.top)*8/rect.height-.5
        if(Math.abs(x-Math.round(x))>.05 || Math.abs(y-Math.round(y))>.05) return ''
        index=Math.round(y)*8+Math.round(x)
        if(flip) index=63-index
      }
    }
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

export function boardRect(board){
  const first=board.querySelector('[squareindex="0"]')
  const last=board.querySelector('[squareindex="63"]')
  if(!first || !last) return board.getBoundingClientRect()
  const a=first.getBoundingClientRect(),b=last.getBoundingClientRect()
  return {left:Math.min(a.left,b.left),top:Math.min(a.top,b.top),width:a.width*8,height:a.height*8}
}

let previous='',lastKey='',lastBoard,cache=''
export function snapshot(host,readPage) {
  const selector=selectors[host]
  if(!selector) return null
  const board=[...document.querySelectorAll(selector)].filter(b=>b.clientWidth>150)
    .sort((a,b)=>b.clientWidth-a.clientWidth)[0]
  if(!board) return null
  if(lastBoard!==board){previous='';lastKey='';lastBoard=board}
  const flipped=!!board.closest('.orientation-black,.flipped,.board-flipped') ||
    board.querySelector('[data-square]')?.dataset.square==='h1' ||
    board.querySelector('.coordinates text')?.textContent==='1' ||
    (board.hasAttribute('boardalignment') && board.getAttribute('boardalignment')!=='default')
  let fen=''
  if(host==='lichess.org') fen=document.querySelector('input.copyable, .analyse__underboard input[aria-label="FEN"]')?.value || ''
  if(host==='365chess.com') fen=document.querySelector('#ab-fen,#be-fen,input[id*="fen" i]')?.value || ''
  if(host==='chesskid.com') fen=readPage(board)
  if(!fen.includes('/') || fen.split(' ').length!==6) {
    const key=placement(board,flipped)
    if(!key) return null
    if(lastKey!==key || !cache && performance.now()-retry>1200){
      retry=performance.now()
      const moves=[...document.querySelectorAll('[class*="CBMove_movePart__"],.round__app move,.analyse__moves move,.study__moves move,.move-node,.node')].map(e=>e.textContent.trim())
      cache=recover(key,previous,moves)
      lastKey=key
    }
    fen=cache
  } else {lastKey=''}
  if(fen) previous=fen
  return {board,flipped,fen}
}
let retry=0
