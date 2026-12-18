import { Chess } from './chess.js'

export function position(fen) {
  if (!fen || fen.length > 160 || fen.trim().split(/\s+/).length !== 6)
    throw Error('Use a complete six-field FEN.')
  const game = new Chess(fen.trim())
  const other = game.turn() === 'w' ? 'b' : 'w'
  if (game.isAttacked(game.findPiece({color: other, type:'k'})[0], game.turn()))
    throw Error('The side that just moved left its king in check.')
  for (const [color, rank] of [['w',1],['b',8]]) {
    const rights = game.getCastlingRights(color)
    for (const [side,file] of [['k','h'],['q','a']]) {
      const has = (f,type) => game.get(f+rank)?.type === type && game.get(f+rank).color === color
      if (rights[side] && !(has('e','k') && has(file,'r'))) throw Error('Check castling rights.')
    }
  }
  return game
}

export function play(game, uci) {
  return game.move({from:uci.slice(0,2), to:uci.slice(2,4), promotion:uci[4]})
}

// Serialized into the active page. Keep this function self-contained.
export function readBoard() {
  if (!/^(www\.)?chess\.com$/.test(location.hostname) ||
      !/^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:analysis|game\/(?:review|live|\d+)|play\/(?:computer|online)|live)(?:\/|$)/i.test(location.pathname))
    return null
  const boards = [...document.querySelectorAll('wc-chess-board,chess-board,#board-single')]
    .filter(b => b.clientWidth).sort((a,b) => b.clientWidth-a.clientWidth)
  const board = boards[0]
  if (!board) return {}
  const game = board.game
  const fen = game?.getFEN?.() || game?.getFen?.() || board.getAttribute('fen')
  return {fen, flipped:board.classList.contains('flipped')}
}
