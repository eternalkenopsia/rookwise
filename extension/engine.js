import {search} from './search.js'
import {position} from './position.js'
import {bookMove} from './book.js'
import {normalizeRating} from './ratings.js'
import {measureLoss} from './draw.js'
const api = globalThis.browser ?? globalThis.chrome
const origins=new Set(api.runtime.getManifest().host_permissions.map(url=>new URL(url).origin))
let cancel, fen, timer, ranked, book
const settings = {auto:true,target:1500,opening:'',blunders:false,draw:false}
let previous='',wasWaiting=false,losses=[],stopMeasure

function observe(next,waiting) {
  if (!settings.draw || !next) {
    previous=''; wasWaiting=false
    return
  }
  if (next===previous) return
  if (previous && wasWaiting && !waiting) {
    try {
      const move=position(previous).moves({verbose:true})
        .find(m=>m.after.split(' ')[0]===next.split(' ')[0])
      if (move) {
        stopMeasure?.()
        stopMeasure=measureLoss(previous,move.lan,loss=>{
          if (loss===null) return
          losses.push(loss)
          losses=losses.slice(-8)
          if (settings.draw && fen) update()
        })
      }
    } catch { /* Skip transitions that cannot be reconstructed. */ }
  }
  previous=next
  wasWaiting=waiting
}

function publish() {
  parent.postMessage({rookwise:'result',fen,book,...ranked},'*')
}

function updateBook() {
  book=null
  if (settings.auto && fen && settings.opening) {
    try { book=bookMove(position(fen),settings.opening) }
    catch { /* Wait for the next valid position. */ }
  }
  publish()
}

function update() {
  settings.target=normalizeRating(settings.target)
  cancel?.()
  clearTimeout(timer)
  ranked=null
  updateBook()
  if (!settings.auto || !fen) return
  timer = setTimeout(() => {
    try {
      const game = position(fen)
      if (game.isGameOver()) return
      cancel = search(game.fen(),settings.target,result => {
        ranked={...result,target:settings.target}
        publish()
      },()=>cancel?.(),settings.blunders,settings.draw ? {
        averageLoss:losses.length ? losses.reduce((a,b)=>a+b,0)/losses.length : null
      } : null)
    } catch { /* Board is still loading or not standard chess. */ }
  },100)
}
Object.assign(settings,await api.storage.local.get(Object.keys(settings)))
api.storage.onChanged.addListener((changes,area)=>{
  if (area!=='local') return
  for (const key of Object.keys(settings)) if (changes[key]) settings[key]=changes[key].newValue
  if (changes.draw) {
    stopMeasure?.()
    previous=''; wasWaiting=false; losses=[]
  }
  if (changes.auto || changes.target || changes.blunders || changes.draw) update()
  else if (changes.opening) updateBook()
})
window.addEventListener('message',event=>{
  if (event.source!==parent || !origins.has(event.origin)) return
  const next=event.data?.position
  if (typeof next!=='string' || next.length>160) return
  const raw=event.data?.observed
  if (typeof raw==='string' && raw.length<=160) observe(raw,!!event.data.waiting)
  if (next===fen) return
  fen=next
  update()
})
parent.postMessage({rookwise:'ready'},'*')
