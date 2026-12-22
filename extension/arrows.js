// Shared by the isolated content script and extension popup.
globalThis.RookwiseArrows = (() => {
  const colors = ['#52ef9d','#65c5ff','#ffb952']
  function svgNode(tag, attrs) {
    const node = document.createElementNS('http://www.w3.org/2000/svg',tag)
    for (const [key,value] of Object.entries(attrs)) node.setAttribute(key,value)
    return node
  }
  function draw(svg,moves,flip,book,blunder,drawMove=null) {
    function center(square) {
      const x=square.charCodeAt(0)-96.5, y=8.5-Number(square[1])
      return flip ? [8-x,8-y] : [x,y]
    }
    const displayed = moves.map(m=>({...m,kind:'rank'}))
    if (book && !moves.some(m=>m.uci===book.uci)) displayed.push({...book,kind:'book'})
    // The opening guide has priority when it already occupies slot four.
    const warning=moves.length===3 && displayed.length===3 && blunder &&
      !displayed.some(m=>m.uci===blunder.uci) ? blunder : null
    if (warning) displayed.push({...warning,kind:'warning'})
    if (drawMove) displayed.push({...drawMove,kind:'draw'})
    const arrows = displayed.map(({uci,kind},i)=>{
      const [x,y] = center(uci), [a,b] = center(uci.slice(2))
      const angle=Math.atan2(b-y,a-x)
      return {x,y,a,b,angle,length:Math.hypot(a-x,b-y),i,uci,kind}
    })
    svg.replaceChildren()
    const labels=[]
    for (const item of arrows.slice().reverse()) {
      const {x,y,a,b,angle,length,i,uci,kind}=item
      // Parallel moves such as e2-e3 and e2-e4 need separate shafts.
      const parallel=arrows.filter(m=>m.angle===angle && m.x===x && m.y===y)
      const offset=(parallel.indexOf(item)-(parallel.length-1)/2)*.24
      const dx=Math.cos(angle), dy=Math.sin(angle)
      const startX=x-offset*dy, startY=y+offset*dx
      const tip=length-.06
      const guide=kind==='book'
      const mistake=kind==='warning'
      const color=mistake ? '#ff646e' : kind==='draw' ? '#c29aff' : guide ? '#e5afff' : colors[i]
      svg.append(svgNode('path',{
        transform:`translate(${startX} ${startY}) rotate(${angle*180/Math.PI})`,
        d:`M.16 -.078 H${tip-.36} v-.14 L${tip} 0 l-.36 .218 v-.14 H.16Z`,
        fill:color,stroke:'#102625','stroke-width':.025,'stroke-linejoin':'round'
      }))
      // Separate badges even when promotions have identical endpoints.
      const shared=arrows.filter(m=>m.a===a && m.b===b)
      let cx=a, cy=b
      if (shared.length>1) {
        const slots=shared.length>4 ? shared.map((_,n)=>[.34*Math.cos(2*Math.PI*n/shared.length),.34*Math.sin(2*Math.PI*n/shared.length)])
          : shared.length===4 ? [[-.24,-.24],[-.24,.24],[.24,-.24],[.24,.24]]
          : shared.length===2 ? [[-.24,0],[.24,0]]
          : [[-.24,-.19],[0,.24],[.24,-.19]]
        shared.sort((m,n)=>m.x-n.x || m.y-n.y || (n.i-m.i)*dy)
        const [sx,sy]=slots[shared.indexOf(item)]
        cx+=sx
        cy+=sy
      }
      labels.push({cx,cy,color,rank:mistake ? (warning.mark || '??') : kind==='draw' ? '½' : guide ? '★' : i+1,promotion:uci[4]?.toUpperCase()})
    }
    for (const {cx,cy,color,rank,promotion} of labels) {
      const g=svgNode('g',{transform:`translate(${cx} ${cy})`})
      g.append(svgNode('circle',{r:.205,fill:'#102625',stroke:color,'stroke-width':.04}))
      const size=promotion ? .19 : String(rank).length===2 ? .24 : .29
      const text=svgNode('text',{'text-anchor':'middle',y:size*.35,fill:color,
        'font-family':'Arial, sans-serif','font-weight':'bold','font-size':size})
      text.textContent=String(rank)+(promotion || '')
      g.append(text)
      svg.append(g)
    }
    return warning
  }
  return {draw,colors}
})()
