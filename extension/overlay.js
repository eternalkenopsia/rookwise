(() => {
  if (globalThis.rookwiseOverlayLoaded) return
  globalThis.rookwiseOverlayLoaded=true
  const api=globalThis.browser ?? globalThis.chrome
  const host=location.hostname.replace(/^www\./,'')
  let sites,flipped=false
  import(api.runtime.getURL('sites.js')).then(module=>{sites=module;scan()})
  const url=api.runtime.getURL('engine.html')
  const frame=document.createElement('iframe')
  frame.src=url
  frame.style.cssText='display:none!important'
  frame.title='Rookwise engine'
  const ns='http://www.w3.org/2000/svg'
  const arrow=document.createElementNS(ns,'svg')
  arrow.setAttribute('viewBox','0 0 8 8')
  arrow.setAttribute('aria-hidden','true')
  arrow.id='rookwise-arrow'
  arrow.style.cssText='position:fixed;pointer-events:none;z-index:1000;opacity:.97;display:none'
  let drawn, orientation
  let board,fen='',observed='',ready=false,result,waiting=false
  function render() {
    if ((!result?.moves?.length && !result?.book) || !board?.isConnected) {
      arrow.style.display='none'
      return
    }
    const rect=board.getBoundingClientRect()
    const flip=flipped
    if (drawn!==result || orientation!==flip) {
      RookwiseArrows.draw(arrow,result.moves || [],flip,result.book,result.blunder,result.drawMove)
      drawn=result
      orientation=flip
    }
    Object.assign(arrow.style,{display:'block',left:rect.left+'px',top:rect.top+'px',width:rect.width+'px',height:rect.height+'px'})
  }
  function send() {
    if (ready) frame.contentWindow.postMessage({position:fen,observed,waiting},'*')
  }
  window.addEventListener('message',event=>{
    if (!frame.isConnected || event.source!==frame.contentWindow || !url.startsWith(event.origin+'/')) return
    const data=event.data
    if (data?.rookwise==='ready') { ready=true; send() }
    if (data?.rookwise==='result' && data.fen===fen) {
      result=data
      render()
    }
  })
  function pageFen(board){
    let fen=''
    const receive=e=>{if(typeof e.detail==='string') fen=e.detail}
    board.addEventListener('rookwise-position',receive)
    board.dispatchEvent(new CustomEvent('rookwise-read',{bubbles:true}))
    board.removeEventListener('rookwise-position',receive)
    return fen
  }
  function scan() {
    if (!sites) return
    let next=''
    board=null
    if (!document.hidden && sites && host==='lichess.org') {
      const state=sites.snapshot(host)
      board=state?.board
      next=state?.fen || ""
      flipped=!!state?.flipped
    } else if (!document.hidden && /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:analysis|game\/(?:review|live|\d+)|play\/(?:computer|online)|live)(?:\/|$)/i.test(location.pathname)) {
      board=[...document.querySelectorAll('wc-chess-board,chess-board,#board-single')]
        .filter(b=>b.clientWidth).sort((a,b)=>b.clientWidth-a.clientWidth)[0]
      if (board) {
        next=pageFen(board)
        flipped=board.classList.contains('flipped')
      }
    }
    waiting=Boolean(next && sites && !sites.isPlayerTurn(next,flipped,host,location.pathname))
    const raw=next
    if (waiting) next=''
    if (next && !frame.isConnected) {
      ready=false
      document.body.append(frame,arrow)
    }
    if (next!==fen || raw!==observed) {
      result=null
      fen=next
      observed=raw
      send()
    }
    render()
  }
  api.runtime.onMessage.addListener((message,sender,reply)=>{
    if (message==='rookwise-board') { scan(); reply({fen,flipped,waiting}) }
    if (message==='rookwise-current') reply(result?.moves?.length ? result : null)
  })
  document.addEventListener('visibilitychange',scan)
  window.addEventListener('scroll',render,true)
  window.addEventListener('resize',render)
  setInterval(scan,180)
  scan()
})()
