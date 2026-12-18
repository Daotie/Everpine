import { treeArt, asImage, slots } from '../tree'
import { ornament } from '../art'
import { onPage, pageIds } from '../pages'
import type { Tree } from '../api'

async function image(src:string){
  const img = new Image()
  img.src=src
  await img.decode()
  return img
}

// No URL, tree id, QR or letter body is drawn into a keepsake.
export async function albumCover(tree:Tree) {
  const canvas=document.createElement('canvas')
  canvas.width=1600
  canvas.height=2160
  const c=canvas.getContext('2d',{alpha:false})
  if(!c) throw Error('当前设备无法绘制纪念册。')
  const bg=c.createLinearGradient(0,0,0,2160)
  bg.addColorStop(0,'#0d213d')
  bg.addColorStop(1,'#335477')
  c.fillStyle=bg
  c.fillRect(0,0,1600,2160)
  try {
    const backdrop=await image('/'+(['harbor','aurora','dusk','post'][tree.scene]||'harbor')+'.webp')
    const ratio=Math.max(1600/backdrop.width,2160/backdrop.height)
    c.drawImage(backdrop,(1600-backdrop.width*ratio)/2,(2160-backdrop.height*ratio)/2,backdrop.width*ratio,backdrop.height*ratio)
  } catch { /* Offline fallback keeps the tree readable. */ }
  c.fillStyle='#06132c66'
  c.fillRect(0,0,1600,2160)
  c.strokeStyle='#e6c084'
  c.lineWidth=3
  c.strokeRect(54,54,1492,2052)
  c.strokeRect(67,67,1466,2026)
  c.fillStyle='#ffe2a5'
  c.textAlign='center'
  c.font='56px Georgia'
  c.fillText('E V E R P I N E   ·   '+tree.year,800,208)
  c.font='bold 92px "Songti SC",serif'
  c.fillText((tree.nickname||'匿名朋友')+'的冬日纪念册',800,368,1310)
  const pine=await image(asImage(treeArt(tree.style,tree.lights,false,tree.topper)))
  c.save()
  c.translate(240,416)
  c.scale(2,2)
  c.drawImage(pine,0,0,560,650)
  const sprites=await Promise.all(onPage(tree.wishes,pageIds(tree.wishes)[0]??0).map(async w=>({
    pos:slots[w.slot!%slots.length],
    image:await image(asImage(ornament(w.ornament).replace('<svg ','<svg width="176" height="176" ')))
  })))
  for(const s of sprites) c.drawImage(s.image,s.pos.x-32,s.pos.y-32,64,64)
  c.restore()
  c.fillStyle='#0c203deb'
  c.fillRect(69,1760,1462,330)
  c.fillStyle='#fff3d4'
  c.font='54px "Songti SC",serif'
  c.fillText(tree.greeting || 'A little warmth, privately shared.',800,1898,1300)
  c.font='42px sans-serif'
  c.fillText(tree.wishes.length+' 封祝福    ·    冬枝',800,2008)
  const result=canvas.toDataURL('image/jpeg',.93)
  canvas.width=canvas.height=0
  if(!result.startsWith('data:image/jpeg;base64,')) throw Error('未能生成封面。')
  return result
}
