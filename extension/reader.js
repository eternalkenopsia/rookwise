// Only the page world can access the board's game object.
(() => {
  document.addEventListener('rookwise-read',event=>{
    const board=event.target
    if (!board.matches?.('wc-chess-board,chess-board,#board-single,.chess-board__board')) return
    const game=board.game
    const fen=game?.getFEN?.() || game?.getFen?.() || board.getAttribute('fen')
    if (typeof fen==='string') board.dispatchEvent(new CustomEvent('rookwise-position',{detail:fen}))
  })
})()
