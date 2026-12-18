// Screen-space layers are purely scenery. No participant information is retained here.
export function winterRange(ctx:CanvasRenderingContext2D, w:number, h:number, horizon:number, shift:number) {
  ctx.save()
  const mist=ctx.createLinearGradient(0,horizon-h*.5,0,horizon)
  mist.addColorStop(0,'#82baff00')
  mist.addColorStop(1,'#81d1ed66')
  ctx.fillStyle=mist
  ctx.fillRect(0,0,w,horizon)
  for(let layer=0;layer<3;layer++){
    const step=Math.max(26,w/21)
    const offset=shift*(layer+1)*.05
    ctx.fillStyle=['#81a8c755','#426687aa','#183653'][layer]
    ctx.beginPath()
    ctx.moveTo(0,h)
    for(let i=Math.floor(-offset/step);i<=Math.ceil((w-offset)/step);i++){
      const y=horizon-h*(.18-.052*layer)*(.76+.32*Math.cos(i*1.28+layer)+.33*Math.sin(i*3.04+layer))
      ctx.lineTo(i*step+offset,y)
    }
    ctx.lineTo(w,h)
    ctx.fill()
  }
  ctx.fillStyle='#10263b'
  ctx.beginPath()
  for(let i=-2;i<=w/11+2;i++){
    const x=11*i+shift*.22%11
    const top=horizon-(22+16*Math.sin(i*8.4)+13*Math.cos(i*3.5))
    ctx.moveTo(x-10,horizon+3);ctx.lineTo(x,top);ctx.lineTo(x+10,horizon+3)
  }
  ctx.fill()
  const ice=ctx.createLinearGradient(0,horizon,0,h)
  ice.addColorStop(0,'#9ec2dc')
  ice.addColorStop(.06,'#6387ab')
  ice.addColorStop(1,'#18345b')
  ctx.fillStyle=ice
  ctx.fillRect(0,horizon,w,h-horizon)
  for(let i=0;i<58;i++) {
    const x=(i*133.51)%w
    const y=horizon+((i*49.1)%(h-horizon))
    ctx.fillStyle='#cee5ff40'
    ctx.fillRect(x,y,4+i%5*6,1)
  }
  ctx.restore()
}
