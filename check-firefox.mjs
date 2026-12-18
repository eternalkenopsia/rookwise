import {spawn} from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import {readBoard} from './extension/position.js'
import http from 'node:http'
import {Chess} from './extension/chess.js'
const profile=fs.mkdtempSync(path.resolve('test-profile-'))
let server, extension=path.resolve('extension'), page='https://www.chess.com/analysis'
if (process.argv[2]==='--fixture') {
 // Exercise the overlay when the public site is unavailable. Only the test
 // copy uses the loopback origin. Build the test position from legal moves.
 const chess=new Chess()
 const states=[chess.fen()]
 for (const move of ['e4','e5','Bc4','Nc6','Qh5']) {
   chess.move(move)
   states.push(chess.fen())
 }
 server=http.createServer((req,res)=>{
   res.setHeader('Content-Type','text/html')
   res.end(`<!doctype html><title>Local board fixture</title><chess-board style="display:block;width:440px;height:440px"></chess-board>
     <script>const board=document.querySelector('chess-board'),states=${JSON.stringify(states)}
     let clicks=0
     board.game={getFEN:()=>states[Math.floor(clicks/2)]}
     board.onclick=()=>clicks++</script>`)
 })
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 const origin='http://127.0.0.1:'+server.address().port
 page=origin+'/analysis'
 extension=path.join(profile,'fixture-extension')
 fs.cpSync('extension',extension,{recursive:true})
 const file=path.join(extension,'manifest.json')
 const manifest=JSON.parse(fs.readFileSync(file))
 const urls=['http://127.0.0.1/*']
 manifest.host_permissions=urls
 for (const section of [...manifest.content_scripts,...manifest.web_accessible_resources]) section.matches=urls
 fs.writeFileSync(file,JSON.stringify(manifest))
 const engine=path.join(extension,'engine.js')
 fs.writeFileSync(engine,fs.readFileSync(engine,'utf8').replace('!origins.has(event.origin)', 'event.origin!=='+JSON.stringify(origin)))
}
const firefox=spawn('C:/Program Files/Mozilla Firefox/firefox.exe',['-headless','-no-remote','-profile',profile,'--remote-debugging-port','0','about:blank'],{windowsHide:true})
const timeout=setTimeout(()=>{firefox.kill();process.exit(1)},95000)
try {
 const url=await new Promise(resolve=>firefox.stderr.on('data',d=>{
 const m=String(d).match(/WebDriver BiDi listening on (ws:\/\/[^\s]+)/)
 if(m) resolve(m[1])
 }))
 const socket=new WebSocket(url+'/session')
 await new Promise(resolve=>socket.onopen=resolve)
 let id=0
 function send(method,params={}) {
  return new Promise((resolve,reject)=>{
    socket.onmessage=({data})=>{
      const msg=JSON.parse(data)
      if(msg.id===id) msg.error?reject(Error(msg.message)):resolve(msg.result)
    }
    socket.send(JSON.stringify({id:++id,method,params}))
  })
 }
 await send('session.new',{capabilities:{alwaysMatch:{}}})
 console.log(await send('webExtension.install',{extensionData:{type:'path',path:extension}}))
 const {context}= (await send('browsingContext.getTree')).contexts[0]
 await send('browsingContext.navigate',{context,url:page,wait:'interactive'})
 for(let i=0;i<14;i++) {
   await new Promise(r=>setTimeout(r,2200))
   const result=await send('script.evaluate',{target:{context},expression:'JSON.stringify([document.title,document.querySelector("#rookwise-arrow")?.style.display,document.querySelectorAll("wc-chess-board,chess-board").length,('+readBoard.toString()+')()])',awaitPromise:false})
   console.log(result.result?.value ?? result.exceptionDetails?.text)
   if (result.result?.value?.includes('Server Error - Chess.com')) throw Error('Analysis page returned a server error')
   if(result.result?.value?.includes('"block"')) break
 }
 async function evaluate(expression) {
   const response=await send('script.evaluate',{target:{context},expression,awaitPromise:false})
   if (response.type==='exception') throw Error(response.exceptionDetails.text)
   return response.result.value
 }
 const arrow='document.querySelector("#rookwise-arrow")'
 const board='document.querySelector("wc-chess-board,chess-board")'
 const visible=arrow+'.style.display==="block"'
 if (!await evaluate(visible)) throw Error('Missing starting arrow')
 async function checkRanks() {
   if (!await evaluate(arrow+'.querySelectorAll("path").length===3 && '+arrow+'.textContent==="321"'))
     throw Error('Expected three ranked arrows')
 }
 await checkRanks()
 await evaluate('document.querySelector(".cc-modal-list-content-container button[aria-label=Close]")?.click()')
 await new Promise(r=>setTimeout(r,600))
 const [x,y,size]=JSON.parse(await evaluate(`JSON.stringify((r=>[r.x,r.y,r.width])(${board}.getBoundingClientRect()))`))
 if (process.env.ROOKWISE_PREVIEW) {
   const shot=await send('browsingContext.captureScreenshot',{context,clip:{type:'box',x,y,width:size,height:size}})
   fs.writeFileSync(path.join(profile,'preview.png'),Buffer.from(shot.data,'base64'))
   console.log(profile)
 }
 const point=row=>({type:'pointerMove',x:Math.round(x+4.5*size/8),y:Math.round(y+row*size/8),duration:150})
 await send('input.performActions',{context,actions:[{type:'pointer',id:'mouse',actions:[
   point(6.5),{type:'pointerDown',button:0},{type:'pointerUp',button:0},point(4.5),{type:'pointerDown',button:0},{type:'pointerUp',button:0}
 ]}]})
 const wait=ms=>new Promise(r=>setTimeout(r,ms))
 await wait(450)
 const fen=await evaluate(board+'.game.getFEN()')
 console.log('After e4',fen)
 if (!fen.includes(' b ') || await evaluate(visible)) throw Error('Position change did not clear the arrow')
 await wait(2500)
 await checkRanks()
 const transform=arrow+'.firstChild.getAttribute("transform")'
 const original=await evaluate(transform)
 console.log(original)
 if (!await evaluate(visible) || !/ [01]\.5\)/.test(original)) throw Error('Missing black reply')
 const frame=(await send('browsingContext.getTree',{root:context})).contexts[0].children
   .find(child=>child.url.startsWith('moz-extension://') && child.url.endsWith('/engine.html'))
 if (!frame) throw Error('Missing extension engine')
 async function setOptions(settings) {
   const response=await send('script.evaluate',{target:{context:frame.context},
     expression:'browser.storage.local.set('+JSON.stringify(settings)+')',awaitPromise:true})
   if (response.type==='exception') throw Error(response.exceptionDetails.text)
   await wait(350)
 }
 const setOpening=opening=>setOptions({opening})
 const guide=arrow+'.querySelector(\'path[fill="#e5afff"]\')'
 for (const [name,expected] of [['Sicilian Defense','c5'],['Caro-Kann Defense','c6']]) {
   await setOpening(name)
   const move=await evaluate(guide+'?.getAttribute("d")')
   const origin=await evaluate(guide+'?.getAttribute("transform")')
   const length=Number(move?.split('H')[1]?.split(' ')[0])+.42
   if (!origin?.includes(' 1.5) rotate(90)') || Math.abs(length-(expected==='c5'?2:1))>.01)
     throw Error('Incorrect opening arrow for '+name)
   console.log(name,origin,expected)
 }
 await setOpening("Queen's Gambit")
 if (await evaluate('!!'+guide)) throw Error('Unexpected out-of-book arrow')
 await setOpening('')
 await checkRanks()
 await evaluate(board+'.classList.toggle("flipped")')
 await wait(450)
 const flipped=await evaluate(transform)
 console.log(flipped)
 if (!/ [67]\.5\)/.test(flipped)) throw Error('Flip failed')
 await evaluate(board+'.classList.toggle("flipped")')
 await setOptions({blunders:true})
 // Set up the Scholar's Mate trap on the analysis board only.
 const clickSquare=square=>[
   {type:'pointerMove',x:Math.round(x+(square.charCodeAt(0)-96.5)*size/8),
     y:Math.round(y+(8.5-Number(square[1]))*size/8),duration:100},
   {type:'pointerDown',button:0},{type:'pointerUp',button:0}
 ]
 for (const [from,to] of [['e7','e5'],['f1','c4'],['b8','c6'],['d1','h5']]) {
   await send('input.performActions',{context,actions:[{type:'pointer',id:'mouse',
     actions:[...clickSquare(from),...clickSquare(to)]}]})
   await wait(300)
 }
 await wait(2900)
 console.log('Trap',await evaluate(board+'.game.getFEN()'),await evaluate(arrow+'.textContent'))
 if (!await evaluate(visible+' && '+arrow+'.textContent==="??321" && '+arrow+'.querySelectorAll("path").length===4'))
   throw Error('Expected blunder marker after Qh5')
 await setOptions({target:3000})
 await wait(2400)
 await checkRanks()
 await setOptions({target:500})
 await wait(2600)
 if (!await evaluate(visible+' && '+arrow+'.textContent==="??321"'))
   throw Error('Expected the observed 500–799 example')
 console.log('Rating switch 1500 → 3000 → 500 passed')
 if (process.env.ROOKWISE_PREVIEW) {
   const shot=await send('browsingContext.captureScreenshot',{context,clip:{type:'box',x,y,width:size,height:size}})
   fs.writeFileSync(path.join(profile,'trap.png'),Buffer.from(shot.data,'base64'))
 }
 await setOptions({blunders:false})
 await wait(2200)
 await checkRanks()
 // Change the URL on the analysis board without navigating or playing a live move.
 await evaluate("history.replaceState(null, '', '/news')")
 await wait(450)
 if (await evaluate(visible)) throw Error('Arrow still visible on unsupported route')
 await evaluate("history.replaceState(null, '', '/game/123456789012')")
 await wait(2800)
 if (!await evaluate(visible) || (!server && !await evaluate('('+readBoard.toString()+')()?.fen')))
   throw Error('Numeric game URL failed')
 console.log('Numeric game URL passed on analysis board')
 // Optional read-only check on a public game page. No input actions here.
 if (/^\d+$/.test(process.argv[2])) {
   await send('browsingContext.navigate',{context,url:'https://www.chess.com/game/'+process.argv[2],wait:'interactive'})
   for (let i=0;i<10;i++) {
     await wait(1000)
     if (await evaluate(arrow+'?.style.display==="block"')) break
   }
   console.log('Public game page',await evaluate('JSON.stringify({route:location.pathname, board:!!'+board+',fen:!!('+readBoard.toString()+')()?.fen,arrow:'+arrow+'?.style.display})'))
 }
 await send('browser.close')
} finally {clearTimeout(timeout);firefox.kill();server?.close()}
