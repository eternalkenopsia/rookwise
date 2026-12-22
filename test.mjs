import http from 'node:http'
import fs from 'node:fs'
import {spawn} from 'node:child_process'
import path from 'node:path'
import assert from 'node:assert/strict'
import {position,play,readBoard} from './extension/position.js'
import {collectLines} from './extension/search.js'
import {bookMove,findOpenings} from './extension/book.js'
import {Chess} from './extension/chess.js'
import {recover,snapshot,notation,isPlayerTurn} from './extension/sites.js'
import {chooseDraw} from './extension/draw.js'
const drawLines=[120,80,40,0].map((score,i)=>({unit:'cp',score,uci:String(i)}))
assert.equal(chooseDraw(drawLines,60).score,80)
assert.equal(chooseDraw(drawLines,null).score,120)
assert.equal(chooseDraw([{unit:'mate',score:2}]).score,2)
const replay=new Chess()
const initial=replay.fen()
for (const [host,path] of [['chess.com','/game/live/123'],['lichess.org','/game/Puy5bXR0kSyD']]) {
  const black=initial.replace(' w ',' b ')
  assert.equal(isPlayerTurn(initial,false,host,path),true)
  assert.equal(isPlayerTurn(black,false,host,path),false)
  assert.equal(isPlayerTurn(initial,true,host,path),false)
  assert.equal(isPlayerTurn(black,true,host,path),true)
}
assert.equal(isPlayerTurn(initial,true,'lichess.org','/analysis'),true)
assert.equal(isPlayerTurn(initial,false,'lichess.org','/abcdefgh/black'),false)
replay.move('e4')
assert.equal(recover(replay.fen().split(' ')[0],initial,[]),replay.fen())
replay.move('c5')
assert.equal(recover(replay.fen().split(' ')[0],null,['1.e4','c5']),replay.fen())
assert.equal(recover(replay.fen().split(' ')[0],initial,[]),replay.fen())
assert.equal(recover(replay.fen().split(' ')[0],null,[]),'')
const panel={querySelectorAll:()=>['1','e4','e5','2','Nf3','Nc6'].map(textContent=>({textContent}))}
assert.deepEqual(notation(panel),['e4','e5','Nf3','Nc6'])
const gameView=new Chess()
for(const san of notation(panel)) gameView.move(san)
for(const flip of [false,true]) {
  const fakeBoard={clientWidth:400,closest:()=>flip,
    getBoundingClientRect:()=>({width:400,height:400,left:0,top:0}),
    querySelectorAll:()=>gameView.board().flat().filter(Boolean).map(p=>{
      const x=p.square.charCodeAt(0)-97,y=8-Number(p.square[1])
      return {className:(p.color==='w'?'white ':'black ')+['king','queen','rook','bishop','knight','pawn']['kqrbnp'.indexOf(p.type)],
        getBoundingClientRect:()=>({width:50,height:50,left:50*(flip?7-x:x),top:50*(flip?7-y:y)})}
    })}
  globalThis.document={querySelectorAll:()=>[fakeBoard],querySelector:s=>s.includes('round__app')?panel:null}
  assert.equal(snapshot('lichess.org').fen,gameView.fen())
}
assert.equal(snapshot('other.example'),null)
import {temptations,findBlunder} from './extension/blunders.js'
import {estimatedPick,normalizeRating,observedPick,profileFor} from './extension/ratings.js'
const trap='r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3'
const ranked=['g7g6','d8e7','d8f6'].map(uci=>({uci,score:25,unit:'cp',depth:15}))
const tempting=temptations(trap,ranked)
assert.equal(tempting[0].uci,'g8f6')
assert.equal(temptations(trap,ranked.slice(0,2)).length,0)
assert.equal(temptations(trap,[{...ranked[0],unit:'mate'},...ranked.slice(1)]).length,0)
const threat={uci:'g8f6',score:-1,unit:'mate',depth:15,variation:['g8f6','h5f7']}
assert.deepEqual([499,500,1319,1320,1500,3000,3190,null].map(normalizeRating),
  [500,500,1319,1320,1500,3000,3000,null])
const sample=profileFor(trap,1500)
assert.equal(sample.band,'1400–1599')
assert.equal(sample.total,127)
assert.equal(sample.seen('Nf6'),13)
const observed=temptations(trap,ranked,sample)
assert.equal(observed[0].uci,'g8f6')
assert.match(findBlunder(trap,ranked[0],observed,[ranked[0],threat],sample).evidence,/13 of 127/)
assert.equal(findBlunder(trap,ranked[0],tempting,[ranked[0],threat],profileFor(trap,3000)),null)
assert.equal(observedPick(sample,['g6','Nf6'],()=>.99),'Nf6')
assert.equal(observedPick(profileFor('',500),['g6','Nf6']),null)
const scores=[0,-50,-200].map((score,i)=>({score,unit:'cp',uci:ranked[i].uci}))
assert.equal(estimatedPick(profileFor('',500),scores,()=>.62),scores[1].uci)
assert.equal(estimatedPick(profileFor('',1300),scores,()=>.62),scores[0].uci)
console.log('Rated move samples and simulated strength passed')
const alternate=[ranked[0],ranked[1],{...ranked[2],uci:'g8h6'}]
const quiet={uci:'d8f6',score:-35,unit:'cp',depth:15,variation:['d8f6','b1c3']}
const example=score=>findBlunder(trap,alternate[0],temptations(trap,alternate,sample),
  [alternate[0],threat,{...quiet,score}],sample)
assert.equal(example(-35).mark,'?!')
assert.equal(example(-35).reply,'Nc3')
assert.match(example(-35).evidence,/19 of 127/)
assert.equal(example(-95).mark,'?')
assert.equal(example(-5).mark,'??')
const checkTrap=changes=>findBlunder(trap,ranked[0],tempting,[ranked[0],{...threat,...changes}])
assert.equal(checkTrap({}).reply,'Qxf7#')
assert.equal(checkTrap({score:1}),null)
assert.equal(checkTrap({unit:'cp',score:-95}),null)
assert.equal(checkTrap({depth:7}),null)
assert.equal(checkTrap({unit:'cp',score:-300,variation:['g8f6','b1c3']}),null)
console.log('Blunder candidate and severity checks passed')
const afterE4=new Chess()
afterE4.move('e4')
const beforeBook=afterE4.fen()
assert.equal(findOpenings().length,3182)
assert.equal(findOpenings('karo khann')[0].name,'Caro-Kann Defense')
assert.equal(findOpenings('sicilian game')[0].name,'Sicilian Defense')
assert.equal(findOpenings('alien','gambit')[0].name,'Caro-Kann Defense: Alien Gambit')
assert.equal(findOpenings('grunfeld','defense')[0].name,'Grünfeld Defense')
assert.equal(bookMove(afterE4,'Sicilian Defense').san,'c5')
assert.equal(bookMove(afterE4,'Caro-Kann Defense').san,'c6')
assert.equal(bookMove(afterE4,"Queen's Gambit"),null)
assert.equal(afterE4.fen(),beforeBook)
const alien='Caro-Kann Defense: Alien Gambit'
for (const knight of ['Nc3','Nd2']) {
  const game=new Chess()
  for (const token of ['e4','c6','d4','d5',knight,'dxe4','Nxe4','Nf6','Ng5','h6']) game.move(token)
  assert.equal(bookMove(game,alien).san,'Nxf7')
}
const transposed=new Chess()
for (const token of ['Nf3','c5','e4']) transposed.move(token)
assert.equal(bookMove(transposed,'Sicilian Defense: Najdorf Variation').san,'d6')
console.log('Opening search, transpositions and fallback passed')
const lines=collectLines(3)
function info(depth,rank,score,move) {
  lines.add('info depth '+depth+' seldepth 18 multipv '+rank+' score '+score+' nodes 120 pv '+move)
}
info(8,1,'mate 3','g6g7')
info(8,2,'cp 150','g6g5')
info(8,3,'cp -10','g6g2')
info(9,1,'mate 1','g6g7')
info(9,2,'cp 189','g6g2')
assert.deepEqual(lines.get().map(m=>m.uci),['g6g7','g6g5','g6g2'])
info(9,3,'cp 180','g6g5')
assert.deepEqual(lines.get().map(m=>m.score),[1,189,180])
const limited=collectLines(4)
for (const [rank,score,uci] of [[1,4,'e2e3'],[2,24,'d2d4'],[3,20,'g1f3'],[4,32,'e2e4']]) {
  limited.add('info depth 19 seldepth 30 multipv '+rank+' score cp '+score+' nodes 120 pv '+uci)
}
assert.deepEqual(limited.get().map(m=>m.uci),['e2e4','d2d4','g1f3'])
const mate='7k/8/5KQ1/8/8/8/8/8 w - - 0 1'
assert.equal(play(position(mate),'g6g7').san,'Qg7#')
assert.equal(play(position('4k3/8/8/8/8/8/8/4K2R w K - 0 1'),'e1g1').san,'O-O')
assert.equal(play(position('4k3/8/8/3pP3/8/8/8/K7 w - d6 0 2'),'e5d6').san,'exd6')
assert.equal(play(position('4k3/P7/8/8/8/8/8/K7 w - - 0 1'),'a7a8q').san,'a8=Q+')
assert.throws(()=>position('oops'))
globalThis.location={hostname:'www.chess.com',pathname:'/news'}
assert.equal(readBoard(),null)
globalThis.document={querySelectorAll:()=>[{clientWidth:300,game:{getFEN:()=>mate},classList:{contains:()=>false}}]}
for (location.pathname of ['/analysis/game/live/123','/play/computer','/game/review/1']) assert.equal(readBoard().fen,mate)
const black = '7k/8/8/8/8/8/4P3/K7 b - - 0 1'
for (location.pathname of ['/game/123456789012','/en/game/123/','/game/live/123','/en/game/live/123','/live','/play/online']) {
  for (const flipped of [false,true]) {
    const fen = flipped ? black : mate
    globalThis.document.querySelectorAll = () => [
      {clientWidth:0}, {clientWidth:350,game:{getFEN:()=>fen},classList:{contains:key=>key==='flipped' && flipped}}
    ]
    assert.deepEqual(readBoard(),{fen,flipped})
    assert.equal(position(readBoard().fen).turn(),flipped?'b':'w')
  }
}
for (location.pathname of ['/game/','/game/123abc','/game/settings']) assert.equal(readBoard(),null)
location.pathname='/game/123'
location.hostname='other.example'
assert.equal(readBoard(),null)
console.log('Rules and simulated board tests passed')
if (!process.argv[2]) process.exit()
const profile=fs.mkdtempSync(path.resolve('test-profile-'))
const server=http.createServer((req,res)=>{
 const file=req.url.slice(1)
 if (file.startsWith('report?')) {
   console.log(decodeURIComponent(file))
   res.end()
   finish(file==='report?passed' ? 0 : 1)
   return
 }
 const mime={svg:'image/svg+xml',js:'text/javascript',html:'text/html',css:'text/css',wasm:'application/wasm'}[file.split('.').pop()]
 if (!mime || !/^[\w.-]+$/.test(file)) {res.writeHead(404);res.end();return}
 res.setHeader('Content-Type',mime)
 res.setHeader('Content-Security-Policy',JSON.parse(fs.readFileSync('extension/manifest.json')).content_security_policy.extension_pages)
 if (file==='test.js') return res.end(`
 const commands=[]
 window.Worker=class extends Worker {
   postMessage(command){commands.push(command);super.postMessage(command)}
 }
 const wait = () => new Promise(resolve=>setTimeout(resolve,2400))
 const elo=document.querySelector('#elo'), full=document.querySelector('#full')
 const check = condition => {if(!condition) {fetch('/report?failed'); throw Error('Strength test failed')}}
 const slider=document.querySelector('#rating')
 check(elo.value==='1500' && slider.value==='1500' && elo.min==='500' && elo.max==='3000')
 full.checked=true
 full.dispatchEvent(new Event('change'))
 document.querySelector('#fen').value='${mate}'
 document.querySelector('form').requestSubmit()
 await wait()
 check(commands.includes('setoption name UCI_LimitStrength value false') && commands.includes('setoption name MultiPV value 3'))
 const ranks=()=>Array.from(document.querySelectorAll('#choices div'),row=>row.firstChild.textContent).join(',')
 check(ranks()==='#3,#2,#1' && document.querySelector('#choices div:last-child span:nth-child(2)').textContent==='Qg7#')
 check(document.querySelector('#choices div:last-child span:last-child').textContent==='M1' && document.querySelectorAll('#board svg path').length===3)
 const sample=document.createElementNS('http://www.w3.org/2000/svg','svg')
 const toggle=document.querySelector('#blunders')
 check(!toggle.checked && document.querySelector('#mistake').hidden)
 const trio=['e2e4','d2d4','g1f3'].map(uci=>({uci}))
 const extra={uci:'b1c3'}
 for (const flip of [true,false]) {
   check(RookwiseArrows.draw(sample,trio,flip,null,extra)===extra)
   check(sample.textContent==='??321' && sample.querySelectorAll('path').length===4)
   RookwiseArrows.draw(sample,trio,flip,null,null,trio[0])
   check(sample.textContent.includes('½') && sample.querySelectorAll('path').length===4)
   check(!RookwiseArrows.draw(sample,trio,flip,{uci:'c2c4'},extra))
   check(sample.textContent==='★321' && sample.querySelectorAll('path').length===4)
   check(!RookwiseArrows.draw(sample,trio,flip,null,trio[0]))
   check(sample.textContent==='321')
   RookwiseArrows.draw(sample,['a7a8q','a7a8r','a7a8n'].map(uci=>({uci})),flip)
   check(new Set([...sample.querySelectorAll('g')].map(g=>g.getAttribute('transform'))).size===3)
   check(sample.textContent==='3N2R1Q')
 }
 full.click()
 await wait()
 check(commands.includes('setoption name MultiPV value 4') && ranks()==='#3,#2,#1')
 check(commands.includes('setoption name UCI_LimitStrength value true') && commands.includes('setoption name UCI_Elo value 1500') && document.querySelector('#detail').textContent.startsWith('1500 Elo pick'))
 elo.value='1834'
 elo.dispatchEvent(new Event('change'))
 await wait()
 check(localStorage.getItem('elo')==='1834' && commands.includes('setoption name UCI_Elo value 1834') && document.querySelector('#detail').textContent.startsWith('1834 Elo pick'))
 for (const [fen,expected] of [['7k/8/5K2/8/8/8/8/7R b - - 0 1','#1'],['7k/8/5K2/8/8/8/8/R7 b - - 0 1','#2,#1']]) {
   document.querySelector('#fen').value=fen
   document.querySelector('form').requestSubmit()
   await wait()
   check(ranks()===expected && !document.querySelector('#choices').hidden)
 }
 const menu=document.querySelector('#opening-menu')
 const query=document.querySelector('#opening-query')
 const select=async text=>{
   menu.open=true
   await new Promise(resolve=>setTimeout(resolve,70))
   query.value=text
   query.dispatchEvent(new Event('input'))
   document.querySelector('#opening-list button').click()
 }
 document.querySelector('#fen').value='${beforeBook}'
 document.querySelector('form').requestSubmit()
 await select('karo khann')
 const status=document.querySelector('#book-status')
 check(status.textContent.includes('c6') && document.querySelector('svg path[fill="#e5afff"]'))
 await select('Sicilian game')
 check(status.textContent.includes('c5') && localStorage.getItem('opening')==='Sicilian Defense')
 await wait()
 check(ranks()==='#3,#2,#1' && document.querySelector('svg path[fill="#e5afff"]'))
 await select('queens gambit')
 check(status.textContent.includes('Outside') && !document.querySelector('svg path[fill="#e5afff"]'))
 menu.open=true
 await new Promise(resolve=>setTimeout(resolve,70))
 document.querySelector('#clear-opening').click()
 check(status.hidden && !localStorage.getItem('opening'))
 elo.value='1500'
 elo.dispatchEvent(new Event('change'))
 toggle.click()
 check(localStorage.getItem('blunders')==='true')
 const trapFen='${trap}'
 const run=async fen=>{
   document.querySelector('#fen').value=fen
   document.querySelector('form').requestSubmit()
   await new Promise(resolve=>setTimeout(resolve,3000))
 }
 await run(trapFen)
 const mistake=document.querySelector('#mistake')
 const marked=mistake.querySelector('strong')?.textContent.match(/· (.+?)([?!]+) → /)
 check(!mistake.hidden && marked && marked[2].length<=2)
 const counts=${JSON.stringify(Object.fromEntries(new Chess(trap).moves().map(san=>[san,sample.seen(san)])))}
 check(counts[marked[1]] && mistake.textContent.includes(counts[marked[1]]+' of 127'))
 check(document.querySelectorAll('#board svg path').length===4 && document.querySelector('#board svg').textContent===marked[2]+'321')
 await run('${new Chess().fen()}')
 check(document.querySelectorAll('#board svg path').length===(mistake.hidden ? 3 : 4))
 const setRating=async level=>{
   commands.length=0
   slider.value=String(level)
   slider.dispatchEvent(new Event('input'))
   slider.dispatchEvent(new Event('change'))
   await new Promise(resolve=>setTimeout(resolve,3000))
   check(elo.value===slider.value && localStorage.getItem('elo')===slider.value)
   check(!document.querySelector('#choices').hidden)
   const native=commands.filter(s=>s.startsWith('setoption name UCI_Elo'))
   check(level<1320 ? !native.length : native.length===1 && native[0].endsWith('value '+level))
 }
 await setRating(500)
 check(document.querySelector('#detail').textContent.includes('sampled move'))
 await run('7k/8/5K2/8/8/8/8/R7 b - - 0 1')
 check(document.querySelector('#detail').textContent.includes('estimated'))
 await setRating(1319)
 await setRating(1320)
 await setRating(3000)
 toggle.click()
 await run(trapFen)
 check(mistake.hidden && document.querySelectorAll('#board svg path').length===3)
 fetch('/report?passed')
 `)
 if (file==='popup.html') return res.end(fs.readFileSync('extension/popup.html','utf8').replace('</html>','<script type="module" src="test.js"></script></html>'))
 res.end(fs.readFileSync('extension/'+file))
})
let child
function finish(code){child.kill();server.close();process.exit(code)}
server.listen(0,'127.0.0.1',()=>{
 child=spawn(process.argv[2],['-headless','-no-remote','-profile',profile,'http://127.0.0.1:'+server.address().port+'/popup.html'],{windowsHide:true,stdio:'inherit'})
 setTimeout(()=>finish(1),60000)
})
