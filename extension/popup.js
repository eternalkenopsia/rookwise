import {search} from './search.js'
import {normalizeRating,profileFor} from './ratings.js'
import {bookMove,findOpenings,openingNamed} from './book.js'
import {position, play} from './position.js'
const $ = selector => document.querySelector(selector)
const board = $('#board'), line = $('#line')
const choices = $('#choices')
let worker, timer, request = 0
const elo = $('#elo'), full = $('#full')
const rating=$('#rating')
const storage = (globalThis.browser ?? globalThis.chrome)?.storage
const auto = $('#auto')
const blunders = $('#blunders'), mistake = $('#mistake')
const drawMode = $('#draw')
let current, opening='', group='all'
const menu=$('#opening-menu'), query=$('#opening-query'), list=$('#opening-list')

function showOpening() {
  const entry=openingNamed(opening)
  $('#selected-opening').textContent=entry?.name || 'Off'
  const status=$('#book-status')
  status.hidden=!entry
  if (!current) {
    status.textContent=entry?.pgn || ''
    return
  }
  const game=position(current.fen)
  current.book=bookMove(game,opening)
  status.textContent=current.book
    ? '★ '+(game.turn()==='w'?'White':'Black')+' · '+current.book.san+' · Opening arrow'
    : 'Outside the selected line · Stockfish only'
  draw(game,current.flipped,current.moves,current.book,current.blunder)
}

function selectOpening(name) {
  opening=name
  storage?.local.set({opening})
  try { localStorage.setItem('opening',opening) } catch { /* Optional local fallback. */ }
  menu.open=false
  showOpening()
}

function populate() {
  const results=findOpenings(query.value,group)
  $('#match-count').textContent=results.length.toLocaleString('en')+' matches'
  $('#clear-opening').disabled=!opening
  list.replaceChildren()
  list.scrollTop=0
  let index=0
  function more() {
    const end=Math.min(results.length,index+40)
    while (index<end) {
      const {name,eco,pgn}=results[index++]
      const item=document.createElement('button')
      item.textContent=name
      item.setAttribute('aria-pressed',String(name===opening))
      const description=document.createElement('small')
      description.textContent=eco+' · '+pgn
      item.append(description)
      item.onclick=()=>selectOpening(name)
      list.append(item)
    }
    if (index<results.length) {
      const next=document.createElement('button')
      next.textContent='Show more'
      next.onclick=()=>{ next.remove(); more() }
      list.append(next)
    }
  }
  more()
  if (!results.length) list.textContent='Try a shorter name or choose All.'
}
function setGroup(value) {
  group=value
  for (const button of $('#filters').children)
    button.setAttribute('aria-pressed',String(button.dataset.group===group))
  populate()
}
menu.ontoggle=()=>{
  if (!menu.open) return
  query.value=''
  setGroup('all')
  query.focus()
}
query.oninput=populate
query.onkeydown=event=>{
  if (event.key==='Enter') list.querySelector('button')?.click()
}
for (const button of $('#filters').children) button.onclick=()=>setGroup(button.dataset.group)
$('#clear-opening').onclick=()=>selectOpening('')
try {
  elo.value = normalizeRating(Number(localStorage.getItem('elo') ?? '1500'))
  full.checked = localStorage.getItem('full') === 'true'
} catch { /* Storage may be disabled in private browsing. */ }
function updateRating() {
  elo.disabled=rating.disabled=full.checked
  if (!elo.validity.valid) return
  rating.value=elo.value
  rating.style.setProperty('--fill',((rating.value-500)/25)+'%')
  const mode=elo.valueAsNumber<1320 ? 'Simulated pick' : 'Stockfish pick'
  $('#rating-info').textContent=full.checked ? 'Full strength · unrated blunder examples'
    : mode+' · Lichess '+profileFor('',elo.valueAsNumber).band+' samples'
}
rating.oninput=()=>{ elo.value=rating.value; updateRating() }
rating.onchange=()=>{ elo.value=rating.value; changeStrength() }
elo.oninput=updateRating

function changeStrength() {
  updateRating()
  if (!elo.reportValidity()) return
  try {
    if (!full.checked) localStorage.setItem('elo', elo.value)
    localStorage.setItem('full', String(full.checked))
  } catch { /* Keep the setting for this popup. */ }
  saveSettings()
  if (current) analyze(current.fen, current.flipped, current.tabId)
}
function saveSettings() {
  const settings={auto:auto.checked}
  if (full.checked || elo.validity.valid) settings.target=full.checked ? null : elo.valueAsNumber
  storage?.local.set(settings)
}
auto.onchange = saveSettings
drawMode.onchange=()=>{
  storage?.local.set({draw:drawMode.checked})
  if (current) analyze(current.fen,current.flipped,current.tabId)
}
blunders.onchange = () => {
  storage?.local.set({blunders:blunders.checked})
  try { localStorage.setItem('blunders',String(blunders.checked)) } catch { /* Optional fallback. */ }
  if (current) analyze(current.fen,current.flipped,current.tabId)
}
elo.onchange = full.onchange = changeStrength

function reset() {
  request++
  clearTimeout(timer)
  worker?.()
  board.hidden = line.hidden = choices.hidden = mistake.hidden = true
}
function show(status, move, detail = '') {
  $('#result').className=status==='POSITION ERROR' ? 'error' : status==='BOARD' && detail ? 'empty' : ''
  $('#status').textContent = status
  $('#move').hidden = !move
  $('#move').textContent = move
  $('#detail').textContent = detail
}
function draw(game, flipped, moves, book, blunder) {
  mistake.hidden=true
  const cells = game.board().flat()
  if (flipped) cells.reverse()
  board.replaceChildren()
  cells.forEach((piece,i) => {
    const x = i%8, y = Math.floor(i/8), j = flipped ? 63-i : i
    const square = 'abcdefgh'[j%8]+(8-Math.floor(j/8))
    const cell = document.createElement('i')
    cell.title = square
    if ((x+y)%2) cell.classList.add('dark')
    if (piece) {
      cell.textContent = '♚♛♜♝♞♟'['kqrbnp'.indexOf(piece.type)]+'\uFE0E'
      if (piece.color==='w') cell.classList.add('white')
    }
    board.append(cell)
  })
  if (moves || book) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg','svg')
    svg.setAttribute('viewBox','0 0 8 8')
    svg.setAttribute('aria-hidden','true')
    const warning=RookwiseArrows.draw(svg,moves || [],flipped,book,blunder,current?.drawMove)
    if (warning) {
      const title=document.createElement('strong')
      title.textContent=warning.label+' · '+warning.san+warning.mark+' → '+warning.reply
      const evidence=document.createElement('small')
      evidence.textContent=warning.evidence
      mistake.replaceChildren(title,warning.motive+' · '+warning.consequence,evidence)
      mistake.hidden=false
    }
    board.append(svg)
  }
  board.hidden = false
}

function showChoices(moves) {
  choices.replaceChildren()
  moves.forEach(({san,uci,unit,score},i) => {
    const row=document.createElement('div')
    row.style.setProperty('--color',RookwiseArrows.colors[i])
    const scoreText=unit==='mate' ? (score<0?'−':'')+'M'+Math.abs(score)
      : (score>0?'+':'')+(score/100).toFixed(2)
    for (const value of ['#'+(i+1),san,uci.slice(0,2)+' → '+uci.slice(2,4),scoreText]) {
      const field=document.createElement('span')
      field.textContent=value
      row.append(field)
    }
    choices.prepend(row)
  })
  choices.hidden=false
}

async function analyze(raw, flipped, tabId) {
  reset()
  current = null
  if (!elo.reportValidity()) {
    show('STRENGTH','Enter 500–3000 Elo')
    return
  }
  const target = full.checked ? null : elo.valueAsNumber
  const checkBlunders=blunders.checked
  let game
  try { game = position(raw) }
  catch (error) {
    show('POSITION ERROR','Check the FEN',error.message)
    manual(true)
    showOpening()
    return
  }
  manual(false)
  const fen = game.fen(), side = game.turn()==='w'?'White':'Black'
  flipped ??= side==='Black'
  current = {fen:raw, flipped, tabId}
  showOpening()
  if (game.isGameOver()) {
    show('GAME OVER',game.isCheckmate()?'Checkmate':game.isStalemate()?'Stalemate':'Draw',side+' to move')
    return
  }
  show(side.toUpperCase()+' TO MOVE','Thinking…')
  const id = request
  const fail = () => {
    if (request!==id) return
    reset()
    show('ENGINE ERROR','Analysis stopped','Try reading the board again.')
  }
  timer = setTimeout(fail,15000)
  try {
    const display = ({moves,pickSan,blunder,observed,drawLoss,drawMove}) => {
      if (request!==id) return
      try {
        const {depth,variation}=moves[0]
        current.moves=moves
        current.blunder=blunder
        current.drawMove=drawMove
        draw(game,flipped,moves,current.book,blunder)
        const source=target>=1320 ? '' : observed ? ' · sampled move' : ' · estimated'
        show(side.toUpperCase()+' TO MOVE · DEPTH '+depth,'',
          drawMode.checked ? '½ Draw-seeking suggestion · '+pickSan+
            (drawLoss==null ? ' · no opponent sample' : ' · opponent loss '+Math.round(drawLoss)+' cp') :
          target ? target+' Elo pick · '+pickSan+source : 'Full strength')
        showChoices(moves)
        if (variation.length>1) {
          const pv = position(fen)
          line.textContent = '#1  '+variation.map(m => play(pv,m).san).join(' ')
          line.hidden = false
        }
        clearTimeout(timer)
      } catch { fail() }
    }
    // Limited strength can select different moves on repeated searches.
    // Reuse the board's choice when the automatic overlay is active.
    if (auto.checked && tabId != null) {
      const api = globalThis.browser ?? globalThis.chrome
      for (let i=0; i<14 && request===id && auto.checked; i++) {
        let cached
        try { cached = await api.tabs.sendMessage(tabId,'rookwise-current') }
        catch { break }
        if (cached?.moves?.length && cached.fen===raw && cached.target===target &&
            !!cached.draw===drawMode.checked &&
            cached.blunders===checkBlunders) return display(cached)
        await new Promise(resolve=>setTimeout(resolve,200))
      }
    }
    if (request===id) worker = search(fen,target,display,fail,checkBlunders,drawMode.checked ? {} : null)
  } catch { fail() }
}

async function refresh() {
  reset()
  current = null
  const id = request
  show('BOARD','Reading board…')
  let result, tabId
  try {
    const api = globalThis.browser ?? globalThis.chrome
    const [tab] = await api.tabs.query({active:true,currentWindow:true})
    if (/^https:\/\/(?:www\.)?(?:chess\.com|lichess\.org)\//.test(tab.url || '')) {
      tabId=tab.id
      const read=()=>api.tabs.sendMessage(tab.id,'rookwise-board')
      result=await read().catch(()=>null)
      // Tabs opened before the extension was installed may have no listener.
      if (!result) {
        if (new URL(tab.url).hostname.endsWith('chess.com')) {
          await api.scripting.executeScript({target:{tabId},world:'MAIN',files:['reader.js']})
        }
        await api.scripting.executeScript({target:{tabId},files:['arrows.js','overlay.js']})
      }
      for (let attempt=0; !result?.fen && attempt<5; attempt++) {
        await new Promise(resolve=>setTimeout(resolve,200))
        result=await read()
      }
      result ||= {}
    }
  } catch { result = {} }
  if (request!==id) return
  if (result?.waiting) {
    show('LIVE GAME','Waiting for your turn','Suggestions resume when it is your turn.')
    manual(false)
    showOpening()
    return
  }
  if (result?.fen) return analyze(result.fen,result.flipped,tabId)
  show('BOARD', result?'Board unavailable':'No board detected',
    result?'Refresh the page or enter the position using FEN.':'Open a supported board or enter a FEN position.')
  manual(false)
  showOpening()
}
function manual(open) {
  $('#manual').hidden=!open
  $('#enter').setAttribute('aria-expanded',String(open))
  if (open) $('#fen').focus()
}
$('#enter').onclick=()=>manual(true)
$('#cancel').onclick=()=>{ manual(false); if ($('#result').classList.contains('error')) refresh() }
$('#refresh').onclick = refresh
$('form').onsubmit = event => {
  event.preventDefault()
  analyze($('#fen').value)
}
async function start() {
  try {
    opening=localStorage.getItem('opening') || ''
    blunders.checked=localStorage.getItem('blunders')==='true'
  } catch { /* Storage disabled. */ }
  if (storage) {
    const saved = await storage.local.get(['auto','target','opening','blunders','draw'])
    drawMode.checked=saved.draw ?? false
    blunders.checked=saved.blunders ?? false
    opening=saved.opening ?? opening
    auto.checked = saved.auto !== false
    if (saved.target !== undefined) {
      full.checked = elo.disabled = saved.target === null
      if (saved.target!==null) {
        elo.value=normalizeRating(saved.target)
        if (saved.target!==elo.valueAsNumber) saveSettings()
      }
    } else saveSettings()
  }
  updateRating()
  showOpening()
  refresh()
}
start()
