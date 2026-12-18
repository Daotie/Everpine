import { winterRange } from './winterRange'
import { ornament } from './art'
import QRCode from 'qrcode'
import { trees as TREE_SPECS, treeArt, asImage, slots } from './tree'
import { SPACING_X, SPACING_Y, type CollectiveTreeItem, type SpatialGrid, type TreeBounds } from './collectiveLayout'

// Illustration layers are shared by the live canvas and the print renderer.
const illustrations = new Map<string, HTMLImageElement>()
function illustration(name:string, ready:()=>void){
  let image=illustrations.get(name)
  if(!image){
    image=new Image()
    image.src='/'+name+'.webp'
    illustrations.set(name,image)
  }
  if(!image.complete) image.onload=ready
  return image.complete && image.naturalWidth ? image : null
}

interface SpriteEntry {
  canvas: HTMLCanvasElement | null
  ready: Promise<void>
}

const spriteCache = new Map<string, SpriteEntry>()
const ornamentSprites = new Map<number, HTMLImageElement>()
function drawOrnaments(ctx:CanvasRenderingContext2D,t:CollectiveTreeItem, onReady:()=>void) {
  for(let i=0;i<Math.min(t.ornaments.length,6);i++) {
    const id=t.ornaments[i]
    if(!Number.isInteger(id)||id<0||id>99)continue
    let image = ornamentSprites.get(id)
    if(!image){
      image = new Image()
      image.onload = onReady
      image.src = asImage(ornament(id))
      ornamentSprites.set(id,image)
    }
    const mount = slots[(t.ornamentSlots?.[i] ?? [0,1,2,6,12,14][i]) % slots.length]
    if(!mount)continue
    const x = (mount.x - 280) * .15
    const y = (mount.y - 325) * .15
    if(image.naturalWidth){
      ctx.strokeStyle='#664632'
      ctx.lineWidth=.55
      ctx.beginPath()
      ctx.moveTo(x,y-6)
      ctx.lineTo(x,y-2)
      ctx.stroke()
      ctx.drawImage(image,x-5.8,y-4,11.6,11.6)
    }
    else {
      ctx.fillStyle=ORNAMENT_COLORS[id%6]
      ctx.fillRect(x-2,y-2,4,4)
    }
  }
}
const ORNAMENT_COLORS = ['#ff6b63', '#ffd468', '#89e8c3', '#9fd4ff', '#f7b2e6', '#fff2c2']

function spriteKey(t: CollectiveTreeItem): string {
  return `${t.style}|${t.lights}|${t.topper ?? 'n'}|${t.growthStage}`
}

function getTreeSprite(t: CollectiveTreeItem, onReady: () => void): HTMLCanvasElement | null {
  const key = spriteKey(t)
  const cached = spriteCache.get(key)
  if (cached) return cached.canvas

  let done!: () => void
  const entry: SpriteEntry = { canvas: null, ready: new Promise(resolve => { done = resolve }) }
  if (spriteCache.size >= 144) spriteCache.delete(spriteCache.keys().next().value!)
  spriteCache.set(key, entry)

  if (typeof Image === 'undefined' || typeof document === 'undefined') return null
  const img = new Image()
  img.decoding = 'async'
  img.onload = () => {
    const off = document.createElement('canvas')
    off.width = 224
    off.height = 260
    const ctx = off.getContext('2d')
    if (ctx) ctx.drawImage(img, 0, 0, off.width, off.height)
    entry.canvas = off
    done()
    onReady()
  }
  img.onerror = () => {
    done()
  }
  img.src=asImage(treeArt(t.style,t.lights,true,t.topper,t.growthStage))
  return null
}

/** Fast procedural mini-tree fallback / far-LOD silhouette preserving each tree's real colors. */
export function drawRealTreeUnit(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  t: CollectiveTreeItem,
  size: number,
  glowBoost: number,
  onReady: () => void
) {
  const sprite = getTreeSprite(t, onReady)
  if (sprite) {
    if (glowBoost > 0.02) {
      ctx.save()
      ctx.fillStyle = `rgba(255, 222, 138, ${(0.22 + glowBoost * 0.45).toFixed(2)})`
      ctx.beginPath()
      ctx.arc(x, y - size * 0.06, size * 0.56, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
    const w = size
    const h = size * (130 / 112)
    ctx.drawImage(sprite, x - w / 2, y - h / 2, w, h)
    if (t.ornaments?.length) {
      ctx.save()
      ctx.translate(x,y)
      ctx.scale(size/84,size/84)
      drawOrnaments(ctx,t,onReady)
      ctx.restore()
    }
  } else {
    drawFarTree(ctx, x, y, t, glowBoost, size)
  }
}

function drawFarTree(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  t: CollectiveTreeItem,
  glowBoost: number,
  size = 94
) {
  const spec = TREE_SPECS[t.style] ?? TREE_SPECS[0]
  const [, , dark, mid, edge] = spec
  const s = (0.92 + t.growthStage * 0.075) * size / 94

  ctx.save()
  ctx.translate(x, y)
  ctx.scale(s, s)

  if (glowBoost > 0.02) {
    ctx.fillStyle = `rgba(255, 222, 138, ${(0.22 + glowBoost * 0.45).toFixed(2)})`
    ctx.beginPath()
    ctx.arc(0, -4, 34 + glowBoost * 10, 0, Math.PI * 2)
    ctx.fill()
  }

  // Trunk
  ctx.fillStyle = '#6e4537'
  ctx.fillRect(-4, 18, 8, 13)

  // Three layered silhouette triangles using the tree's real palette
  ctx.fillStyle = dark
  ctx.beginPath()
  ctx.moveTo(0, -34)
  ctx.lineTo(-27, 22)
  ctx.lineTo(27, 22)
  ctx.closePath()
  ctx.fill()

  ctx.fillStyle = mid
  ctx.beginPath()
  ctx.moveTo(0, -34)
  ctx.lineTo(-22, 10)
  ctx.lineTo(22, 10)
  ctx.closePath()
  ctx.fill()

  ctx.fillStyle = edge
  ctx.beginPath()
  ctx.moveTo(0, -34)
  ctx.lineTo(-14, -6)
  ctx.lineTo(14, -6)
  ctx.closePath()
  ctx.fill()

  // Warm star dot when lights are enabled
  if (t.lights !== 3) {
    ctx.fillStyle = t.lights === 1 ? '#b8f3ff' : '#ffe494'
    ctx.beginPath()
    ctx.arc(0, -35, 3.2 + glowBoost * 2.2, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

// Pre-rasterize only occupied cells for very distant views. The grid is replaced
// after a membership update. Weak keys release the atlas with the prior snapshot.
const overviews = new WeakMap<SpatialGrid, {canvas:HTMLCanvasElement; count:number}>()
function distantAtlas(grid:SpatialGrid, bounds:TreeBounds) {
  const cached=overviews.get(grid)
  if (cached) return cached
  const factor=Math.min(.18, 1800 / Math.max(bounds.width,bounds.height))
  const canvas=document.createElement('canvas')
  canvas.width=Math.ceil(bounds.width*factor)
  canvas.height=Math.ceil(bounds.height*factor)
  const c=canvas.getContext('2d')!
  c.scale(canvas.width / bounds.width,canvas.height / bounds.height)
  c.translate(-bounds.minX,-bounds.minY)
  let count=0
  const shapes = new Map<string,Path2D>()
  const lights = new Map<string,Path2D>()
  for(const n of grid.nodes){
    if(!n.tree)continue
    count++
    const spec=TREE_SPECS[n.tree.style] || TREE_SPECS[0]
    const color=spec[2]
    const path=shapes.get(color) || new Path2D()
    const spread=44*spec[7]
    path.moveTo(n.x,n.y-54)
    path.lineTo(n.x-spread,n.y+36)
    path.quadraticCurveTo(n.x,n.y+50,n.x+spread,n.y+36)
    path.closePath()
    shapes.set(color,path)
    if(n.tree.lights!==3){
      const lamp=n.tree.lights===1?'#def8ff':n.tree.lights===2?'#ffb579':'#ffdf95'
      const light=lights.get(lamp)||new Path2D()
      light.moveTo(n.x+10,n.y-5)
      light.arc(n.x,n.y-5,10,0,Math.PI*2)
      lights.set(lamp,light)
    }
  }
  for(const [color,path] of [...shapes,...lights]){
    c.fillStyle=color
    c.fill(path)
  }
  const entry={canvas,count}
  overviews.set(grid,entry)
  return entry
}

export interface RenderViewport {
  width: number
  height: number
  dpr: number
  panX: number
  panY: number
  zoom: number
  time: number
  selectedSlot: number | null
  hoveredSlot: number | null
  mySlots: Set<number>
  arrivals: Map<number, number> // slot -> arrival timestamp ms
  lightWaveStart: number | null // ms timestamp for celebratory wave
  reducedMotion: boolean
  hideSnow?: boolean
}

export function renderCollectiveCanvas(
  ctx: CanvasRenderingContext2D,
  grid: SpatialGrid,
  bounds: TreeBounds,
  vp: RenderViewport,
  requestRedraw: () => void
): { drawnTrees: number; drawnSlots: number } {
  const { width, height, panX, panY, zoom, time } = vp

  // 1. Deep winter night sky gradient
  const sky = ctx.createLinearGradient(0, 0, 0, height)
  sky.addColorStop(0, '#071326')
  sky.addColorStop(0.55, '#0e2340')
  sky.addColorStop(1, '#152e4f')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, width, height)

  const valley=illustration('solstice',requestRedraw)
  if(valley){
    const ratio = valley.naturalWidth / valley.naturalHeight
    const h = Math.max(height, width / ratio) * 1.035
    const w = h * ratio
    const drift = vp.reducedMotion ? 0 : Math.tanh(panX / width) * width * .015
    ctx.drawImage(valley,(width-w)/2+drift,(height-h)/2,w,h)
    const vignette=ctx.createLinearGradient(0,0,0,height)
    vignette.addColorStop(0,'#031025c2')
    vignette.addColorStop(.22,'#061b3735')
    vignette.addColorStop(.78,'#061b3748')
    vignette.addColorStop(1,'#0a204294')
    ctx.fillStyle=vignette
    ctx.fillRect(0,0,width,height)
  }
  // Subtle ambient stars in screen space
  ctx.fillStyle = 'rgba(255, 246, 220, 0.55)'
  for (let i = 0; i < 64; i++) {
    const sx = ((i * 197.3 + 41) % 1000) / 1000 * width
    const sy = ((i * 311.7 + 19) % 1000) / 1000 * height * 0.78
    const r = i % 7 === 0 ? 1.8 : 1.0
    const twinkle = vp.reducedMotion ? 0.55 : 0.35 + 0.45 * Math.sin(time * 0.0018 + i)
    ctx.globalAlpha = twinkle
    ctx.beginPath()
    ctx.arc(sx, sy, r, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1

  if(!valley) winterRange(ctx, width, height, height*.82, panX)
  // 2. Transform into collective world coordinates
  ctx.save()
  ctx.translate(width / 2 + panX, height / 2 + panY)
  ctx.scale(zoom, zoom)

  const worldMinX = (-width / 2 - panX) / zoom - 90
  const worldMaxX = (width / 2 - panX) / zoom + 90
  const worldMinY = (-height / 2 - panY) / zoom - 110
  const worldMaxY = (height / 2 - panY) / zoom + 110

  // A vacant position is only a guide. No canopy, trunk or pre-lit tree exists beneath members.
  const waveElapsed = vp.lightWaveStart === null ? -1 : time - vp.lightWaveStart
  const span = (bounds.rows - 1) * SPACING_X * .55 + 44
  const floor = (bounds.rows - 1) * SPACING_Y + 45
  ctx.save()
  ctx.setLineDash([3 / zoom, 6 / zoom])
  ctx.lineWidth = 1.15 / zoom
  ctx.strokeStyle = '#e4f1ff66'
  ctx.beginPath()
  ctx.moveTo(0,-65)
  for(const sign of [1,-1]){
    ctx.moveTo(0,-65)
    const tiers = Math.min(7, Math.ceil(bounds.rows / 2))
    for (let i=1;i<=tiers;i++) {
      const px=sign*span*i/tiers
      const py=-65+(floor+65)*i/tiers
      ctx.lineTo(px,py)
      if(i<tiers)ctx.lineTo(px*.86,py)
    }
  }
  ctx.moveTo(-span,floor)
  ctx.quadraticCurveTo(0,floor+32,span,floor)
  ctx.stroke()
  ctx.restore()
  // 3. Query ONLY visible nodes inside viewport via SpatialGrid
  const cached = zoom < .09 && !vp.arrivals.size && grid.nodes.length > 700
    ? distantAtlas(grid,bounds) : null
  if(cached)ctx.drawImage(cached.canvas,bounds.minX,bounds.minY,bounds.width,bounds.height)
  if(cached && waveElapsed>=0){
    // Modulate the actual occupied atlas via a filtered strip, leaving all vacant cells transparent.
    const u = vp.reducedMotion ? .5 : 1 - waveElapsed/1800
    const top = Math.max(0,u-(vp.reducedMotion ? .5 : .12))
    const bottom = Math.min(1,u+(vp.reducedMotion ? .5 : .12))
    if(bottom>top){
      ctx.save()
      ctx.globalCompositeOperation='lighter'
      ctx.globalAlpha=.72
      ctx.drawImage(cached.canvas,0,top*cached.canvas.height,cached.canvas.width,(bottom-top)*cached.canvas.height,
        bounds.minX,bounds.minY+top*bounds.height,bounds.width,(bottom-top)*bounds.height)
      ctx.restore()
    }
  }
  const allInView=worldMinX<=bounds.minX && worldMinY<=bounds.minY && worldMaxX>=bounds.maxX && worldMaxY>=bounds.maxY
  const visible = cached && allInView && !vp.mySlots.size && vp.selectedSlot===null && vp.hoveredSlot===null
    ? [] : grid.queryRect(worldMinX, worldMinY, worldMaxX, worldMaxY)
  let drawnTrees = !visible.length && cached && allInView ? cached.count : 0
  let drawnSlots = 0
  if (zoom >= .23) visible.sort((a,b) => a.y - b.y)
  const skipEmpty = zoom < .16
  const detailed = zoom >= .23 && (visible.length <= 135 || new Set(visible.filter(n => n.tree).map(n => spriteKey(n.tree!))).size <= 132)

  for (let i = 0; i < visible.length; i++) {
    const node = visible[i]
    if (!node.tree) {
      if (skipEmpty) continue
      drawnSlots++
      ctx.strokeStyle = '#e2effbc4'
      ctx.lineWidth = 1.1 / zoom
      ctx.beginPath()
      ctx.arc(node.x,node.y,Math.min(13,5/zoom),0,Math.PI*2)
      ctx.stroke()
      ctx.fillStyle = '#f9fdff99'
      ctx.fillRect(node.x-1/zoom,node.y-1/zoom,2/zoom,2/zoom)
      continue
    }

    drawnTrees++
    const t = node.tree
    const isMine = vp.mySlots.has(node.slot)
    const isSelected = vp.selectedSlot === node.slot
    const isHovered = vp.hoveredSlot === node.slot
    if(cached && !isMine && !isSelected && !isHovered)continue

    // Fly along an arc before settling, including on the distant overview.
    const arrival = vp.arrivals.get(node.slot)
    const p = arrival === undefined || vp.reducedMotion ? 1 : Math.max(0, Math.min(1, (time - arrival) / 1150))
    let arrivalGlow = 0
    if (p < 1) {
      ctx.save()
      const flight = (1 - Math.min(1,p / .77)) ** 2
      const side = node.slot % 2 ? 1 : -1
      const lift = 1 - Math.min(1, p / .8)
      const scale = 1 - flight * .55 + Math.sin(Math.max(0,p - .77) * 27) * (1 - p) * .48
      ctx.translate(node.x + side * flight * 150 / zoom, node.y - (lift * 145 + Math.sin(lift * Math.PI) * 42) / zoom)
      ctx.rotate(side * flight * .24)
      ctx.scale(scale,scale)
      ctx.translate(-node.x,-node.y)
      arrivalGlow = Math.max(0,1 - Math.abs(p - .78) * 4.5)
      ctx.fillStyle = '#ffd07899'
      ctx.beginPath()
      ctx.arc(node.x,node.y,(1 - p) * 12 / zoom,0,Math.PI*2)
      ctx.fill()
    }

    // Celebratory festival wave from bottom row to apex
    let waveGlow = 0
    if (waveElapsed >= 0 && waveElapsed < 3200 && !vp.reducedMotion) {
      const rowNorm = 1 - node.row / Math.max(1, bounds.rows)
      const waveFront = waveElapsed / 1800
      const dist = Math.abs(rowNorm - waveFront)
      if (dist < 0.22) waveGlow = 1 - dist / 0.22
    }

    const totalGlow = Math.min(1, (vp.reducedMotion && waveElapsed >= 0 ? .8 : 0) + arrivalGlow + waveGlow + (isMine ? 0.35 : 0) + (isSelected ? 0.5 : 0))

    // Highlight halo for own tree / selected / hovered
    if (isMine || isSelected || isHovered) {
      ctx.save()
      ctx.translate(node.x, node.y)
      ctx.strokeStyle = isSelected ? '#ffe08a' : isMine ? '#7cf2c2' : 'rgba(255, 240, 198, 0.65)'
      ctx.lineWidth = Math.max(2 / zoom, isSelected || isMine ? 3 : 2)
      ctx.beginPath()
      ctx.arc(0, 0, Math.max(46,8/zoom), 0, Math.PI * 2)
      ctx.stroke()
      ctx.restore()
    }

    if(zoom < .09 && !isMine && !isSelected && !isHovered){
      ctx.fillStyle = totalGlow > .15 ? '#ffe6aa' : (TREE_SPECS[t.style] ?? TREE_SPECS[0])[3]
      ctx.beginPath()
      ctx.moveTo(node.x,node.y-49)
      ctx.lineTo(node.x-42,node.y+36)
      ctx.quadraticCurveTo(node.x,node.y+48,node.x+42,node.y+36)
      ctx.fill()
      if(t.lights!==3){
        ctx.fillStyle='#fff0ba'
        ctx.beginPath(); ctx.arc(node.x,node.y-25,8,0,Math.PI*2); ctx.fill()
      }
      ctx.globalAlpha=1
    } else if (!detailed && !isSelected && !isMine && !isHovered) {
      // Far LOD: crisp lightweight colored tree silhouette
      drawFarTree(ctx, node.x, node.y, t, totalGlow)
    } else {
      // Mid & Close LOD: cached real-tree sprite matching user's exact species/lights/topper/growthStage
      const sprite = getTreeSprite(t, requestRedraw)
      if (!sprite) {
        drawFarTree(ctx, node.x, node.y, t, totalGlow)
      } else {
        ctx.save()
        ctx.translate(node.x, node.y)
        if (totalGlow > 0.05) {
          ctx.fillStyle = `rgba(255, 224, 140, ${(totalGlow * 0.32).toFixed(2)})`
          ctx.beginPath()
          ctx.arc(0, 0, 46, 0, Math.PI * 2)
          ctx.fill()
        }
        ctx.shadowColor='#061428ba'
        ctx.shadowBlur=zoom>.55?5:0
        ctx.shadowOffsetY=3
        ctx.drawImage(sprite, -48, -56, 96, 112)

        ctx.shadowBlur=ctx.shadowOffsetY=0
        ctx.shadowColor='transparent'
        if (zoom >= .52) {
          ctx.save()
          ctx.scale(96/84,96/84)
          drawOrnaments(ctx,t,requestRedraw)
          ctx.restore()
        }
        if (isHovered || isSelected || isMine) {
          const label = t.nickname || '匿名朋友'
          ctx.font = '600 12px "Microsoft YaHei","PingFang SC",sans-serif'
          const tw = Math.min(110, ctx.measureText(label).width + 14)
          ctx.fillStyle = isMine ? 'rgba(20, 96, 78, 0.9)' : 'rgba(11, 29, 53, 0.85)'
          ctx.beginPath()
          ctx.roundRect(-tw / 2, 34, tw, 20, 10)
          ctx.fill()
          ctx.fillStyle = isMine ? '#d6fff0' : '#fff7e4'
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.fillText(Array.from(label).slice(0, 8).join(''), 0, 44, tw-10)
        }
        ctx.restore()
      }
    }
    if(p<1)ctx.restore()
  }

  ctx.restore()

  // Gentle screen-space snowfall
  if (!vp.reducedMotion && !vp.hideSnow) {
    ctx.fillStyle = 'rgba(255, 250, 240, 0.42)'
    for (let f = 0; f < 34; f++) {
      const fx = ((f * 97.1 + time * 0.012 * (0.4 + (f % 3) * 0.25)) % width + width) % width
      const fy = ((f * 67.3 + time * 0.025 * (0.5 + (f % 4) * 0.2)) % height + height) % height
      ctx.beginPath()
      ctx.arc(fx, fy, 1.2 + (f % 3) * 0.8, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  return { drawnTrees, drawnSlots }
}

/** Generate a 1200x1920 high-resolution PNG share poster for The Everpine Collective. */
export async function renderCollectivePoster(
  grid: SpatialGrid,
  bounds: TreeBounds,
  stats: { totalTrees: number; stageName: string; tagline: string },
  url: string
): Promise<string> {
  const canvas = document.createElement('canvas')
  canvas.width = 1200
  canvas.height = 1920
  const ctx = canvas.getContext('2d')!

  illustration('solstice',()=>{})
  await Promise.all([...illustrations.values()].map(img=>img.decode().catch(()=>{})))
  // Fit the full giant tree nicely into the upper 1360px of the poster
  const zoom = Math.min(1040 / bounds.width, 1140 / bounds.height, 1.45)
  const panY = -120 - bounds.centerY * zoom
  // Resolve actual tree, topper and ornament textures before the one-shot export.
  if (zoom >= .23) {
    const trees = grid.nodes.flatMap(n=>n.tree ? [n.tree] : [])
    if (new Set(trees.map(spriteKey)).size <= 132) {
      const pending = new Set<Promise<void>>()
      ctx.save()
      for (const tree of trees) {
        getTreeSprite(tree,()=>{})
        pending.add(spriteCache.get(spriteKey(tree))!.ready)
        if (zoom >= .52) drawOrnaments(ctx,tree,()=>{})
      }
      ctx.restore()
      await Promise.all([...pending, ...Array.from(ornamentSprites.values(), img=>img.decode().catch(()=>{}))])
    }
  }
  renderCollectiveCanvas(
    ctx,
    grid,
    bounds,
    {
      width: 1200,
      height: 1920,
      dpr: 1,
      panX: 0,
      panY,
      zoom,
      time: 0,
      selectedSlot: null,
      hoveredSlot: null,
      mySlots: new Set(),
      arrivals: new Map(),
      lightWaveStart: null,
      reducedMotion: true,
    },
    () => {}
  )

  // Bottom ceremonial poster footer band
  const band = ctx.createLinearGradient(0, 1400, 0, 1920)
  band.addColorStop(0, 'rgba(9, 24, 44, 0)')
  band.addColorStop(0.25, 'rgba(9, 24, 44, 0.94)')
  band.addColorStop(1, 'rgba(7, 19, 36, 0.99)')
  ctx.fillStyle = band
  ctx.fillRect(0, 1400, 1200, 520)

  ctx.fillStyle = '#ffda8c'
  ctx.font = '600 22px Georgia, serif'
  ctx.fillText('Everpine', 84, 1545)

  ctx.fillStyle = '#fff8e8'
  ctx.font = '700 64px "Songti SC","STSong",serif'
  ctx.fillText('冬枝 · 共生之树', 84, 1630)

  ctx.fillStyle = '#d7e6f5'
  ctx.font = '400 28px "Microsoft YaHei","PingFang SC",sans-serif'
  ctx.fillText(`已有 ${stats.totalTrees} 棵真实冬枝汇成一树 · 当前阶段「${stats.stageName}」`, 84, 1696, 760)
  ctx.fillStyle = '#9bb6d2'
  ctx.font = '400 24px "Microsoft YaHei","PingFang SC",sans-serif'
  ctx.fillText(stats.tagline || 'A little warmth, privately shared.', 84, 1748)
  ctx.fillText('扫码加入共生之树，种下属于你的冬枝', 84, 1814)

  const qrUrl = await QRCode.toDataURL(url, {
    errorCorrectionLevel: 'M',
    margin: 4,
    width: 240,
    color: { dark: '#0c2038', light: '#fffdf7' },
  })
  const qrImg = await new Promise<HTMLImageElement>((resolve, reject) => {
    const im = new Image()
    im.onload = () => resolve(im)
    im.onerror = reject
    im.src = qrUrl
  })
  ctx.fillStyle = '#fffdf7'
  ctx.beginPath()
  ctx.roundRect(880, 1558, 240, 240, 18)
  ctx.fill()
  ctx.drawImage(qrImg, 888, 1566, 224, 224)

  return canvas.toDataURL('image/png')
}
