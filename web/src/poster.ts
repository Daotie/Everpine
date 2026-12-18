import QRCode from 'qrcode'
import {dateText, shareLink, type Tree} from './api'
import {zone} from './dates'
import {fingerprint} from './keys'
import {treeArt, asImage, slots} from './tree'
import {growthStage} from './growth'
import {foregroundArt} from './forests'
import {onPage, pageIds} from './pages'
import {ornament} from './art'

export const templates = [
  {id:'harbor', name:'冬港夜色'},
  {id:'stamp', name:'奶油邮票'},
  {id:'aurora', name:'极光雪夜'},
  {id:'print', name:'松林印画'}
] as const
export type Template = typeof templates[number]['id']
const defaultTitle='把祝福挂在冬枝上'
export const suggestedTitle=(accepting:boolean)=>accepting===false?'冬枝上的祝福':defaultTitle
export type PosterOptions = {template:Template, title:string, nickname:boolean, ornaments:boolean}

type Ctx = CanvasRenderingContext2D
type Ink = string | CanvasGradient
type Art = {
  tree: HTMLImageElement
  sprites: {x:number, y:number, sprite:HTMLImageElement}[]
  foreground?: HTMLImageElement
  count:number
  page:number
  pages:number
  scale:number
  nickname:string
  time:string
  qr: ReturnType<typeof QRCode.create>['modules']
  local:boolean
  accepting:boolean
}
const ivory='#fff8e4', gold='#fdd68a', red='#b24535', spruce='#144e44'
const sans='"Microsoft YaHei", "PingFang SC", system-ui, sans-serif'
const serif='"Songti SC", "STSong", "SimSun", serif'
const roman='Georgia, "Times New Roman", serif'
const tau=Math.PI*2
const width=1200, height=1920

async function image(src:string) {
  const im=new Image()
  im.src=src
  await im.decode()
  return im
}
function rules(c:Ctx, d:string, color:Ink, size=2) {
  c.strokeStyle=color
  c.lineWidth=size
  c.stroke(new Path2D(d))
}
function shape(c:Ctx, d:string, fill:Ink) {
  c.fillStyle=fill
  c.fill(new Path2D(d))
}
function disk(c:Ctx,x:number,y:number,r:number,color:Ink) {
  c.fillStyle=color
  c.beginPath()
  c.arc(x,y,r,0,tau)
  c.fill()
}
function ring(c:Ctx,x:number,y:number,r:number,color:Ink,line=2) {
  c.beginPath()
  c.arc(x,y,r,0,tau)
  c.strokeStyle=color
  c.lineWidth=line
  c.stroke()
}
function rectangle(c:Ctx,x:number,y:number,w:number,h:number,fill:Ink) {
  c.fillStyle=fill
  c.fillRect(x,y,w,h)
}
function star(c:Ctx,x:number,y:number,r:number,ink:Ink) {
  c.save()
  c.translate(x,y)
  c.scale(r/10,r/10)
  shape(c,'M0-11Q1 -1 9 0Q1 1 0 11Q-1 1-9 0Q-1-1 0-11Z',ink)
  c.restore()
}
function gradient(c:Ctx,from:number,to:number,a:string,b:string) {
  const fill=c.createLinearGradient(0,from,0,to)
  fill.addColorStop(0,a)
  fill.addColorStop(1,b)
  return fill
}
// Reproducible flecks and paper grain, including after saving a second copy.
function seeded(seed:number) {
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
}
function paper(c:Ctx,tone:string) {
  rectangle(c,0,0,width,height,tone)
  const grain=document.createElement('canvas')
  grain.width=grain.height=192
  const g=grain.getContext('2d')!
  const r=seeded(24)
  const pixels=g.createImageData(192,192)
  for(let i=0;i<pixels.data.length;i+=4) {
    const tint=r()>.54?236:46
    pixels.data[i]=tint+9
    pixels.data[i+1]=tint
    pixels.data[i+2]=tint-17
    pixels.data[i+3]=Math.floor(r()*15)
  }
  g.putImageData(pixels,0,0)
  const p=c.createPattern(grain,'repeat')
  if(p){c.fillStyle=p;c.fillRect(0,0,width,height)}
}
function snow(c:Ctx,top:number,bottom:number,count:number) {
  const r=seeded(1224)
  for(let i=0;i<count;i++) {
    const x=r()*1200,y=top+r()*(bottom-top)
    if(y<423&&x>108&&x<1092)continue
    if(i%13===0)star(c,x,y,6+r()*11,'#ffeabaf0')
    else disk(c,x,y,.9+r()*3.8,i%3?'#fffdf6aa':'#fffdf66b')
  }
}
function text(c:Ctx,words:string,x:number,y:number,max:number,size:number,ink:string,
              family=sans,weight=500,align:CanvasTextAlign='center') {
  c.textAlign=align
  c.textBaseline='middle'
  c.fillStyle=ink
  c.font=weight+' '+size+'px '+family
  const length=c.measureText(words).width
  if(length>max)c.font=weight+' '+(size*max/length).toFixed(2)+'px '+family
  c.fillText(words,x,y,max)
}
function title(c:Ctx,words:string,x:number,y:number,max:number,size:number,color:string,
               align:CanvasTextAlign='center',brush=true) {
  const hand=brush&&words===defaultTitle
  const family=hand?'Brush, '+serif:serif
  c.font='700 '+size+'px '+family
  // Keep longer titles in a fixed two-line area. Avoid splitting emoji clusters.
  if(!hand&&c.measureText(words).width>max*1.38) {
    const segments=typeof Intl.Segmenter==='function'
      ?Array.from(new Intl.Segmenter('zh',{granularity:'grapheme'}).segment(words),p=>p.segment)
      :Array.from(words)
    let at=Math.ceil(segments.length/2)
    if(/[，。！？、,.!?\s]/.test(segments[at]??''))at++
    const first=segments.slice(0,at).join('').trim(),second=segments.slice(at).join('').trim()
    if(first&&second) {
      const fontSize=Math.min(62,size*.71,max*size/Math.max(c.measureText(first).width,c.measureText(second).width))
      text(c,first,x,y-36,max,fontSize,color,family,700,align)
      text(c,second,x,y+36,max,fontSize,color,family,700,align)
      return
    }
  }
  text(c,words,x,y,max,size,color,family,hand?400:700,align)
}
function brand(c:Ctx,x:number,y:number,color:string,accent:string) {
  c.save()
  c.translate(x,y)
  star(c,0,-20,8,accent)
  shape(c,'M0-14Q-4-5-14-3L-7-4Q-11 3-18 6L-10 5Q-14 11-23 15Q-12 18-2 14V23H2V14Q12 18 23 15Q14 11 10 5L18 6Q11 3 7-4L14-3Q4-5 0-14',accent)
  text(c,'Everpine',36,1,200,45,color,roman,700,'left')
  rules(c,'M236 -14V15',accent,1.5)
  text(c,'冬枝',259,2,96,33,color,serif,700,'left')
  c.restore()
}
function envelope(c:Ctx,x:number,y:number,angle:number,scale:number) {
  c.save()
  c.translate(x,y)
  c.rotate(angle)
  c.scale(scale,scale)
  shape(c,'M-43-26H43V26H-43Z','#ffefc7')
  rules(c,'M-43 26L-11-1M43 26L11-1M-43-26L0 8L43-26','#c78547',2)
  shape(c,'M0 12C-22-2-6-10 0-4C6-10 22-2 0 12Z','#ca4234')
  c.restore()
}
function sideCaption(art:Art,preferences:PosterOptions) {
  return preferences.nickname&&art.nickname?art.nickname+' 的冬枝':'冬日来信'
}
function QR(c:Ctx,art:Art,x:number,y:number) {
  // Integer module edges and at least four empty modules on every side.
  const {size,data}=art.qr,unit=Math.floor(294/(size+8))
  const left=Math.round(x-size*unit/2),top=Math.round(y-size*unit/2)
  c.fillStyle='#ffffff'
  c.beginPath()
  c.roundRect(x-151,y-151,302,302,16)
  c.fill()
  c.fillStyle='#051c23'
  for(let row=0;row<size;row++)for(let col=0;col<size;col++) {
    if(data[row*size+col])c.fillRect(left+col*unit,top+row*unit,unit,unit)
  }
}
function footer(c:Ctx,art:Art,options:PosterOptions) {
  const dark=options.template==='aurora'
  const right=options.template==='stamp'||options.template==='print'
  const x=right?94:424
  const color=dark?ivory:options.template==='print'?'#183636':spruce
  const count=options.ornaments&&art.count
    ?art.count+' 封祝福'+(art.pages>1?'    ·    第 '+art.page+' / '+art.pages+' 页':'')
    :'W I N T E R    P O S T'
  const cap=art.accepting
    ?(art.local?'本地预览 · 仅本机可访问':'无需登录，可以匿名写下祝福')
    :(art.local?'暂不收信 · 仅本机可访问':'树主暂时停止接收新祝福')
  text(c,count,x,1657,633,31,dark?'#ffd993':right?red:'#966327',sans,600,'left')
  text(c,art.accepting?'扫码挂一封冬日来信':'扫码看看这棵冬枝',x,1740,650,64,color,serif,700,'left')
  text(c,cap,x,1826,630,38,dark?'#addad2':'#485f5d',sans,400,'left')
  QR(c,art,right?955:226,1740)
}
function growingTree(c:Ctx,art:Art,options:PosterOptions,top:number,w:number) {
  const factor=w/560
  if(art.foreground) {
    // Foreground ornaments sit behind the evergreen so they never cover a letter.
    c.drawImage(art.foreground,(1200-w*1.15)/2,top,w*1.15,650*factor)
  }
  c.save()
  c.translate(600,top+611*factor)
  c.scale(factor*art.scale,factor*art.scale)
  c.translate(-280,-611)
  c.drawImage(art.tree,0,0,560,650)
  if(options.ornaments)for(const {x,y,sprite} of art.sprites) {
    c.save()
    c.translate(x,y)
    rules(c,'M0 -44V-25','#ffd990',1.6)
    c.shadowColor='rgba(0,20,30,.48)'
    c.shadowBlur=4;c.shadowOffsetY=4
    c.drawImage(sprite,-34,-34,68,68)
    c.restore()
  }
  c.restore()
}

// A harbor at dusk with a hand-strung garland and a cream envelope flap.
function harbor(c:Ctx,art:Art,opt:PosterOptions,bg:HTMLImageElement) {
  rectangle(c,0,0,width,height,'#122742')
  c.drawImage(bg,0,0,bg.height*1200/1630,bg.height,0,0,1200,1630)
  rectangle(c,0,0,1200,480,gradient(c,0,480,'#0c1c36b3','#142e5000'))
  snow(c,8,1550,246)
  for(const side of [1,-1]) {
    c.save()
    if(side<0){c.translate(1200,0);c.scale(-1,1)}
    rules(c,'M-4 15Q135 125 315 97','#eab7688c',3)
    for(let i=0;i<8;i++) {
      const t=.04+i*.122
      const x=-4*(1-t)**2+270*(1-t)*t+315*t*t
      const y=15*(1-t)**2+250*(1-t)*t+97*t*t
      const h=i%3===1?34:12
      rules(c,'M'+x+' '+y+'v'+h,'#b6976b',2)
      c.save()
      c.shadowBlur=18
      c.shadowColor='#ffc760'
      if(h>20)star(c,x,y+h,16,gold)
      else disk(c,x,y+h,5,ivory)
      c.restore()
    }
    c.restore()
  }
  brand(c,447,80,ivory,gold)
  text(c,sideCaption(art,opt),600,170,1030,42,gold,serif,600)
  title(c,opt.title,600,283,1046,116,ivory)
  text(c,art.time,600,396,1060,36,'#fff1c8',sans,500)
  c.save()
  c.setLineDash([5,11])
  rules(c,'M1042 452Q942 530 935 484C925 449 995 514 859 540','#ffdf9bcd',2)
  c.restore()
  envelope(c,1051,441,-.46,.88)
  growingTree(c,art,opt,430,978)
  shape(c,'M0 1549Q276 1589 595 1553Q864 1523 1200 1552V1920H0Z','#fff8e9')
  rules(c,'M0 1571Q276 1611 595 1575Q864 1545 1200 1574','#d2a564',1.8)
  footer(c,art,opt)
}
// A winter seal with hand-set arced lettering and a cancelled postmark.
function seal(c:Ctx,x:number,y:number) {
  c.save()
  c.translate(x,y)
  c.rotate(.19)
  c.strokeStyle=red
  for(const r of [90,83,53])ring(c,0,0,r,red,r===90?4:2)
  const letters='EVERPINE'
  for(let i=0;i<letters.length;i++){
    c.save()
    c.rotate((i-3.5)*.294)
    text(c,letters[i],0,-66,21,19,red,roman,700)
    c.restore()
  }
  text(c,'冬　枝',0,65,70,19,red,serif,700)
  for(const dir of [1,-1]){
    star(c,68*dir,6,8,red)
    disk(c,55*dir,39,3,red)
  }
  rules(c,'M-32-19H32V21H-32Z M-31-18L0 6L31-18 M-31 20L-8 0 M31 20L8 0',red,3)
  disk(c,0,5,8,red)
  c.restore()
  for(let i=0;i<4;i++) {
    const start=x-200,top=y+82+i*11
    rules(c,'M'+start+' '+top+'q34 -21 78 -7t82 -2t74 -3',red+'99',2)
  }
}
// Three-colour airmail trim and a scalloped, warm paper stamp.
function stamp(c:Ctx,art:Art,opt:PosterOptions,bg:HTMLImageElement) {
  paper(c,'#fff1d3')
  for(const y of [0,1898])for(let i=-1;i<=12;i++) {
    const x=102*i
    shape(c,'M'+x+' '+y+'h55l-20 22h-55Z',i%2?red:spruce)
  }
  rules(c,'M0 33H1200M0 1887H1200','#b3845b',2)
  brand(c,113,110,spruce,red)
  seal(c,1014,175)
  title(c,opt.title,86,229,704,91,red,'left')
  text(c,sideCaption(art,opt),88,340,1000,44,spruce,serif,700,'left')
  text(c,art.time,88,407,1020,34,'#77553a',sans,500,'left')
  const x=74,y=456,w=1052,h=1076
  c.save()
  c.shadowColor='#8c4e2338';c.shadowBlur=17;c.shadowOffsetY=7
  rectangle(c,x,y,w,h,'#fffcf3')
  c.restore()
  c.save()
  c.beginPath()
  c.rect(x+37,y+37,w-74,h-74)
  c.clip()
  c.drawImage(bg,0,0,bg.height*(w-74)/(h-74),bg.height,x+37,y+37,w-74,h-74)
  rectangle(c,x+37,y+37,w-74,h-74,'#75272620')
  snow(c,488,1496,198)
  growingTree(c,art,opt,504,851)
  c.restore()
  rules(c,'M105 487H1095V1501H105ZM119 501H1081V1487H119Z','#c88c591f',3)
  for(let i=0;i<25;i++) {
    const px=x+(i+.5)*w/25, py=y+(i+.5)*h/25
    disk(c,px,y,10,'#f2e0bd')
    disk(c,px,y+h,10,'#f2e0bd')
    disk(c,x,py,10,'#f2e0bd')
    disk(c,x+w,py,10,'#f2e0bd')
  }
  c.save()
  c.setLineDash([11,13])
  rules(c,'M88 1571H1112','#a27053',2)
  c.restore()
  footer(c,art,opt)
}
// A brass orrery framing a moonlit northern sky.
function aurora(c:Ctx,art:Art,opt:PosterOptions,bg:HTMLImageElement) {
  rectangle(c,0,0,width,height,'#04262e')
  const crop=bg.height*1200/1680
  c.drawImage(bg,bg.width-crop,0,crop,bg.height,0,0,1200,1680)
  rectangle(c,0,0,1200,586,gradient(c,0,586,'#06202fdd','#0b3946ad'))
  rectangle(c,0,586,1200,470,gradient(c,586,1056,'#0b3946ad','#0b394600'))
  rectangle(c,0,1342,width,338,gradient(c,1342,1680,'#04262e00','#04262e'))
  snow(c,30,1490,233)
  rules(c,'M47 106V1462Q47 1531 117 1531H1083Q1153 1531 1153 1462V106','#e2d3a280',2)
  rules(c,'M74 847A526 470 0 0 1 1126 847','#ffebb678',2)
  star(c,47,85,19,gold);star(c,1153,85,19,gold)
  // A waxing crescent on the same celestial arc as the star chart.
  c.save()
  c.translate(240,601)
  c.rotate(-.35)
  c.shadowBlur=33;c.shadowColor='#fff4bd66'
  shape(c,'M27-65A72 72 0 1 0 61 44A67 67 0 0 1 27-65','#fff0af')
  star(c,37,-7,21,ivory)
  c.restore()
  const constellation=[[804,489],[891,584],[989,547],[997,639],[1095,704]]
  rules(c,'M'+constellation.map(([x,y])=>x+' '+y).join('L'),'#fffac772',2)
  for(const [x,y] of constellation)star(c,x,y,12,ivory)
  for(const y of [90,99])rules(c,'M92 '+y+'H362M838 '+y+'H1108','#f3d9a599',2)
  brand(c,449,94,ivory,gold)
  text(c,sideCaption(art,opt),600,181,1020,41,'#abf5dc',serif,600)
  title(c,opt.title,600,288,1030,106,ivory,'center',false)
  text(c,art.time,600,397,1032,36,ivory,sans,500)
  growingTree(c,art,opt,448,921)
  footer(c,art,opt)
}
// A restrained two-ink winter landscape with a low, vermilion sun.
function print(c:Ctx,art:Art,opt:PosterOptions) {
  paper(c,'#f0f0e7')
  const black='#103b39',sealRed='#b64632'
  brand(c,109,97,black,black)
  text(c,'W I N T E R   /   P R I N T',1110,98,430,25,black,roman,500,'right')
  rules(c,'M86 162H1114',black,2)
  title(c,opt.title,83,277,883,101,black,'left',false)
  rectangle(c,1025,204,78,142,sealRed)
  rules(c,'M1032 211H1096V339H1032Z','#fff6dd',2)
  text(c,'冬',1064,246,54,48,ivory,serif,700)
  text(c,'枝',1064,305,54,48,ivory,serif,700)
  text(c,sideCaption(art,opt),88,392,1018,42,sealRed,serif,600,'left')
  text(c,art.time,88,451,1000,33,black,sans,400,'left')
  c.save()
  c.beginPath()
  c.rect(86,505,1028,1001)
  c.clip()
  disk(c,851,781,217,'#da6043')
  for(let i=0;i<36;i++) {
    const d=i*22
    rules(c,'M49 '+(906+d)+'Q198 '+(695+d)+' 336 '+(802+d)+'T622 '+(737+d),'#79704944',1.8)
  }
  shape(c,'M62 1190L144 1105L187 1129L347 960L392 994L456 915L527 986L642 1056L883 908L951 925L1037 843L1176 910V1492H62Z','#b4cbc0')
  shape(c,'M42 1327L196 1190L285 1196L469 1136L660 1217L728 1186L779 1180L918 1065L1144 984V1497H42Z','#66908b')
  shape(c,'M55 1425Q254 1302 468 1331T1158 1238V1507H55Z','#335c55')
  shape(c,'M55 1432Q279 1364 518 1417Q805 1451 1154 1362V1546H55Z','#edf0e6')
  for(let i=0;i<5;i++) {
    const x=192+(i*89)%154,y=601+(i*31)%115
    rules(c,'M'+x+' '+y+'q18 -4 30 11q7 -19 24 -23',black,3)
  }
  growingTree(c,art,opt,515,854)
  c.restore()
  rules(c,'M86 1544H1114M86 1551H1114',black,1.5)
  footer(c,art,opt)
}

async function png(canvas:HTMLCanvasElement) {
  const blob=await new Promise<Blob>((resolve,reject)=>{
    canvas.toBlob(data=>data?resolve(data):reject(new Error('PNG encoding failed')),'image/png')
  })
  return new Promise<string>((resolve,reject)=>{
    const reader=new FileReader()
    reader.onload=()=>resolve(String(reader.result))
    reader.onerror=()=>reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

// Bounded render cache shared between ShareSheet pre-warming and PosterStudio so the
// same high-res 1200x1920 PNG is never rendered twice for unchanged tree/link/options.
const renderedCache = new Map<string, string>()

function posterStateKey(tree: Tree, link: string, page: number, scale: number, local: boolean): string {
  const sig = onPage(tree.wishes, page).map(w => `${w.slot}:${w.ornament}`).join(',')
  return [
    tree.id, link, page, scale.toFixed(4), local ? 1 : 0,
    tree.style, tree.lights, tree.topper ?? 'n', tree.foreground,
    tree.nickname ?? '', tree.opensAt ?? '', tree.accepting ? 1 : 0,
    tree.wishes.filter(w => w.slot !== null).length, sig,
  ].join('|')
}

// Keep the illustration cache local to the open studio. Only visible sprite IDs,
const preparedCache = new Map<string, Promise<(options: PosterOptions, mini?: boolean) => Promise<string>>>()

// never letter contents, sender names or recovery credentials, enter the renderer.
export async function preparePoster(tree:Tree,link:string,page:number,scale:number,local:boolean) {
  if(link!==shareLink(tree,await fingerprint(tree.publicKey)))throw new Error('分享链接已变化，请返回邀请页面重试。')
  const ids=pageIds(tree.wishes)
  const selected=ids.includes(page)?page:ids[0]
  const stateKey = posterStateKey(tree, link, selected, scale, local)
  const existing = preparedCache.get(stateKey)
  if (existing) return existing
  const task = (async () => {
  const sprites=new Map<number,Promise<HTMLImageElement>>()
  const foreground=foregroundArt(tree.foreground,1120,1120)
  const [pine,decoration,items]=await Promise.all([
    image(asImage(treeArt(tree.style,tree.lights,false,tree.topper,growthStage(Math.min(1,Math.max(0,(scale-.76)/.24)))))),
    foreground?image(asImage(foreground)):undefined,
    Promise.all(onPage(tree.wishes,selected).map(w=>{
      let sprite=sprites.get(w.ornament)
      if(!sprite){
        sprite=image(asImage(ornament(w.ornament).replace('<svg ','<svg width="160" height="160" ')))
        sprites.set(w.ornament,sprite)
      }
      const at=slots[w.slot!%slots.length]
      return sprite.then(im=>({...at,sprite:im}))
    })),
    document.fonts.load('110px Brush').catch(()=>[])
  ])
  const art:Art={
    tree:pine,foreground:decoration,sprites:items,
    count:tree.wishes.filter(w=>w.slot!==null).length,
    page:ids.indexOf(selected)+1,pages:ids.length,scale,
    nickname:tree.nickname||'匿名朋友',
    time:tree.opensAt?dateText(tree.opensAt)+' 拆信 · '+zone(tree.opensAt):'收到祝福，随时可拆',
    qr:QRCode.create(link,{errorCorrectionLevel:'M'}).modules,local,accepting:tree.accepting!==false
  }
  const backgrounds=new Map<string,Promise<HTMLImageElement>>()
  function backdrop(name:string) {
    let ready=backgrounds.get(name)
    if(!ready) {
      ready=image('/'+name+'.png').catch(e=>{backgrounds.delete(name);throw e})
      backgrounds.set(name,ready)
    }
    return ready
  }
  return async (options:PosterOptions,mini=false)=>{
    const opt={...options,title:options.title.trim()||suggestedTitle(art.accepting)}
    const fullKey = !mini ? `${stateKey}|${opt.template}|${opt.title}|${opt.nickname ? 1 : 0}|${opt.ornaments ? 1 : 0}` : ''
    if (fullKey && renderedCache.has(fullKey)) {
      return renderedCache.get(fullKey)!
    }
    const canvas=document.createElement('canvas')
    const ratio=mini ? .125 : 1
    canvas.width=width*ratio
    canvas.height=height*ratio
    const c=canvas.getContext('2d',{alpha:false})
    if(!c)throw new Error('当前浏览器无法绘制海报')
    try {
      c.scale(ratio,ratio)
      c.imageSmoothingQuality='high'
      switch(opt.template) {
        case 'harbor':harbor(c,art,opt,await backdrop('harbor'));break
        case 'stamp':stamp(c,art,opt,await backdrop('dusk'));break
        case 'aurora':aurora(c,art,opt,await backdrop('aurora'));break
        case 'print':print(c,art,opt);break
      }
      if(mini)return canvas.toDataURL('image/jpeg',.83)
      const dataUrl = await png(canvas)
      if (renderedCache.size >= 6) {
        const first = renderedCache.keys().next().value
        if (first) renderedCache.delete(first)
      }
      renderedCache.set(fullKey, dataUrl)
      return dataUrl
    } finally {
      canvas.width=canvas.height=0
    }
  }
  })()
  if (preparedCache.size >= 4) {
    const oldest = preparedCache.keys().next().value
    if (oldest) preparedCache.delete(oldest)
  }
  preparedCache.set(stateKey, task)
  task.catch(() => preparedCache.delete(stateKey))
  return task
}

// Programmatic default for callers outside the interactive studio.
export async function paint(tree:Tree,link:string,page=0,scale=1) {
  const draw=await preparePoster(tree,link,page,scale,['localhost','127.0.0.1','[::1]'].includes(location.hostname))
  return draw({template:'harbor',title:'',nickname:true,ornaments:true})
}
