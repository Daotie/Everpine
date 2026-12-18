<script setup lang="ts">
import AndroidLink from './AndroidLink.vue'
import { useAutoDraft, readDraft, eraseDraft } from './autoDraft'
import { confirmAction } from './confirmAction'
import "./map-motion.css"
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import WinterSky from './WinterSky.vue'
import { winterRange } from './winterRange'
import { reduced, lowPower, localOff } from './scene'
import { lighting } from './ceremony'
import { cue } from './audioEngine'
import QRCode from 'qrcode'
import {
  ArrowLeft, Home, Plus, Users, Sparkles, Compass, Share2, LogOut, Check, X,
  Shield, ExternalLink, Download, Copy, Maximize, Minimize,
} from 'lucide-vue-next'
import { request, type Keys } from './api'
import { buildVillage, drawVillage, type Member } from './villageRenderer'
import CeremonyBanner from './CeremonyBanner.vue'
import TownGame from './town/TownGame.vue'
import { useTownFullscreen } from './town/useTownFullscreen'
import StarterStyle from './town/StarterStyle.vue'
import type { HouseType } from './town/home'
const lightweight=ref(new URLSearchParams(location.search).has('lite'))
const gaming=computed(()=>!!detail.value&&!lightweight.value)
const identityVersion=ref(0)

interface VillageSummary {
  slug: string
  name: string
  description: string | null
  theme: string
  backdrop: number
  visibility: 'public' | 'unlisted' | 'approval' | 'private'
  year: number
  memberCount: number
  plotCount?: number
  ceremonyAt: number | null
  inviteCode?: string | null
}

const props = defineProps<{
  initialSlug?: string
  keyring: Array<{ key: Keys; name: string; saved: boolean }>
}>()
const emit = defineEmits<{
  home: []
  visitTree: [path: string]
  navigate: [path: string]
}>()

const villages = ref<VillageSummary[]>([])
const activeSlug = ref(props.initialSlug || '')
const detail = ref<{
  village: VillageSummary
  callerRole: 'creator' | 'admin' | 'member' | 'visitor'
  trees: Member[]
  mySlot?: number|null
  pendingMembers: Array<{ memberId: string; nickname: string; style: number; joinedAt: number }>
} | null>(null)

const busy = ref(false)
const error = ref('')
const notice = ref('')
const selectedTree = ref<Member | null>(null)
const selectedKeyId = ref(props.keyring[0]?.key.tree || '')
const showCreate = ref(false)
const showMembers = ref(false)
const memberStart=ref(0)
const memberPage=ref<Member[]>([])
const memberLoading=ref(false)
let pageRequest=0
watch([detail,showMembers],()=>{
 pageRequest++
 memberLoading.value=false
 memberPage.value=detail.value?.trees||[]
 memberStart.value=0
})
async function loadMembers(offset:number){
 const current=detail.value
 if(!current||memberLoading.value)return
 const id=++pageRequest
 memberLoading.value=true
 try{
  const headers:Record<string,string>={Accept:'application/json'}
  if(selectedKey.value)headers.Authorization='Bearer '+selectedKey.value.token
  if(vInviteInput.value)headers['X-Village-Invite']=vInviteInput.value
  const res=await fetch('/api/villages/'+current.village.slug+'?start='+offset+'&limit=64',{headers,credentials:'omit',cache:'no-store',redirect:'error'})
  if(!res.ok)throw Error()
  const result=await res.json()
  if(id!==pageRequest||current!==detail.value)return
  memberPage.value=result.trees
  memberStart.value=offset
 }catch{if(id===pageRequest)notice.value='暂时无法加载成员，请稍后再试'}
 finally{if(id===pageRequest)memberLoading.value=false}
}
const showInviteQr = ref(false)
const inviteQrData = ref('')
const glowBoost = ref(0)

// Create form
const vName = ref('')
const vDesc = ref('')
const vTheme = ref<'alpine' | 'harbor' | 'aurora' | 'forest' | 'starlight'>('alpine')
const vVis = ref<'public' | 'unlisted' | 'approval' | 'private'>('unlisted')
const vInviteInput = ref('')
const createStyle = ref<HouseType>('hazel')
const joinStyle = ref<HouseType>('hazel')
const joinDialog = ref<HTMLDialogElement>()
const joinError = ref('')
watch([activeSlug, selectedKeyId], () => {
  joinDialog.value?.close()
  joinStyle.value = 'hazel'
})
function resetForm(){
  createStyle.value='hazel'
  vName.value='';vDesc.value='';vVis.value='unlisted';vTheme.value='alpine'
}
watch(selectedKeyId,resetForm,{flush:'sync'})
const villageDraft=useAutoDraft(()=>showCreate.value?'village:create:'+(selectedKeyId.value||'visitor'):'',
  ()=>({name:vName.value,description:vDesc.value,theme:vTheme.value,visibility:vVis.value,style:createStyle.value}),
  d=>{vName.value=d.name;vDesc.value=d.description;vTheme.value=d.theme;vVis.value=d.visibility;createStyle.value=d.style??'hazel'},
  {empty:d=>!d.name&&!d.description&&d.theme==='alpine'&&d.visibility==='unlisted'&&d.style==='hazel'})

type GuestForm={name:string;description:string;theme:typeof vTheme.value;style?:HouseType}
const guestCopy=ref<GuestForm>()
const guestKey='village:create:visitor'
watch([showCreate,selectedKeyId],async ([visible,id],_,cleanup)=>{
  let alive=true
  cleanup(()=>{alive=false})
  guestCopy.value=undefined
  if(!id || !visible)return
  const draft=await readDraft<GuestForm>(guestKey).catch(()=>undefined)
  if(alive) guestCopy.value=draft
},{immediate:true})
async function resumeGuest(){
  const item=guestCopy.value
  if(!item || !selectedKeyId.value)return
  const id=selectedKeyId.value
  if((vName.value||vDesc.value) && !await confirmAction('使用之前的草稿','这会替换正在填写的小镇名称和介绍。继续吗？'))return
  if(id!==selectedKeyId.value)return
  vName.value=item.name
  vDesc.value=item.description
  vTheme.value=item.theme
  createStyle.value=item.style??'hazel'
  vVis.value='unlisted'
  if(await villageDraft.flush()){
    guestCopy.value=undefined
    await eraseDraft(guestKey).catch(()=>{})
  }
}

// Keep native fullscreen ownership separate from the 3D view.
const liteScreen = useTownFullscreen(message=>{notice.value=message})
const fillPage = ref(false)
const expanded = computed(()=>fillPage.value||liteScreen.active.value)
const screenLabel = computed(()=>liteScreen.active.value?'退出全屏':
  expanded.value?'还原地图':liteScreen.supported.value?'全屏查看':'铺满页面')
async function shrinkMap(){
  fillPage.value=false
  if(liteScreen.active.value||liteScreen.busy.value)await liteScreen.exit()
}
async function expandMap(){
  if(liteScreen.busy.value)return
  if(expanded.value)return shrinkMap()
  const source=canvasRef.value
  if(!source)return
  if(liteScreen.supported.value){
    await liteScreen.toggle()
    if(source!==canvasRef.value){
      if(liteScreen.active.value)await liteScreen.exit()
      return
    }
    if(liteScreen.active.value)return
  }
  fillPage.value=true
  if(!liteScreen.busy.value)notice.value='已铺满页面。横放手机，可以看到更宽的街区。'
}
watch(liteScreen.active,active=>{
  if(active)fillPage.value=false
})
function escapeMap(){
  if(selectedTree.value) selectedTree.value=null
  else if(expanded.value) void shrinkMap()
}

// Canvas camera
const canvasRef = ref<HTMLCanvasElement>()
const camX = ref(0)
const camY = ref(0)
const camZoom = ref(1)
const touches = new Map<number, { x:number; y:number }>()
let start = { x:0, y:0 }
let moved = false
let pendingDraw = 0
let requestId = 0
function redraw(){
  if (!pendingDraw) pendingDraw = requestAnimationFrame(() => { pendingDraw = 0; drawScene() })
}
const layout = computed(() => buildVillage(detail.value?.trees || [],detail.value?.village.slug))
const still = computed(() => reduced.value || localOff.motion)
const listMode = ref<'explore'|'mine'>('explore')
const pastedInvite = ref('')
const inviteSlug = ref('')
const themeNames:Record<string,string> = {alpine:'雪山木屋',harbor:'冬日海港',aurora:'极光之夜',forest:'松林秘境',starlight:'星辉广场'}
const roles:Record<string,string> = {creator:'镇长',admin:'管理员',member:'居民',visitor:'访客'}
let glide: {x:number;y:number;z:number} | undefined
let glideAt=0
let timer=0
let noticeTimer=0
watch(notice,msg=>{
  clearTimeout(noticeTimer)
  if(msg)noticeTimer=window.setTimeout(()=>notice.value='',3800)
})
watch(lighting,value=>{if(value && detail.value)triggerLightUp()})
watch(still,redraw)

const selectedKey = computed(() => props.keyring.find(r => r.key.tree === selectedKeyId.value)?.key || props.keyring[0]?.key || null)

const inviteUrl = computed(() => {
  if (!detail.value) return ''
  const v = detail.value.village
  const secret = v.visibility === 'unlisted' || v.visibility === 'private'
  return `${location.origin}/v/${v.slug}` + (secret && v.inviteCode ? `#invite=${v.inviteCode}` : '')
})

const THEME_PALETTES: Record<string, [string, string, string]> = {
  alpine: ['#102036', '#1e3552', '#e9f0f7'],
  harbor: ['#0c1c2c', '#18374a', '#dce8f0'],
  aurora: ['#0a1d28', '#15444d', '#def3ee'],
  forest: ['#0f1f1b', '#1b382f', '#e7efe9'],
  starlight: ['#13142c', '#23244c', '#eae8f5'],
}

async function loadList(mode = listMode.value) {
  const id = ++requestId
  listMode.value = mode
  villages.value = []
  if (mode === 'mine' && !selectedKey.value) {
    error.value = '请先在首页种树或恢复树主密钥'
    busy.value = false
    return
  }
  busy.value = true
  error.value = ''
  try {
    const res = await request<{ villages: VillageSummary[] }>(mode === 'mine' ? 'villages?mine=1' : 'villages', 'GET', undefined, mode === 'mine' ? selectedKey.value || undefined : undefined)
    if(id!==requestId)return
    villages.value = res.villages || []
  } catch (e) {
    if(id===requestId)error.value = e instanceof Error ? e.message : '加载冬日小镇失败'
  } finally {
    if(id===requestId)busy.value = false
  }
}

function followInvite(){
  try {
    const url=new URL(pastedInvite.value.trim(),location.origin)
    const match=/^\/v\/([a-zA-Z0-9_-]{1,32})\/?$/.exec(url.pathname)
    if(url.origin!==location.origin || !match)throw Error()
    pastedInvite.value=''
    const code=new URLSearchParams(url.hash.slice(1)).get('invite') || url.searchParams.get('invite')
    if(code && !/^[a-f0-9]{32}$/.test(code))throw Error()
    inviteSlug.value=match[1]
    vInviteInput.value=code||''
    void openVillage(match[1])
  }catch{error.value='请粘贴本站的小镇邀请链接'}
}

async function openVillage(slug: string, push = true) {
  if(!/^[a-zA-Z0-9_-]{1,32}$/.test(slug)){error.value='无效的小镇地址'; return}
  if(inviteSlug.value!==slug){
    vInviteInput.value=''
    inviteSlug.value=slug
  }
  if(push && props.initialSlug!==slug){
    emit('navigate','/v/'+slug+(vInviteInput.value?'#invite='+vInviteInput.value:''))
    return
  }
  const id = ++requestId
  showInviteQr.value = false
  inviteQrData.value = ''
  showMembers.value = false
  if(activeSlug.value!==slug) detail.value = null
  touches.clear()
  activeSlug.value = slug
  busy.value = true
  error.value = ''
  selectedTree.value = null
  try {
    const inv = vInviteInput.value || new URLSearchParams(location.hash.slice(1)).get('invite') || new URLSearchParams(location.search).get('invite') || ''
    if(inv && !/^[a-f0-9]{32}$/.test(inv))throw Error('无效的小镇邀请')
    vInviteInput.value=inv
    // Keep invite secrets out of server access logs. Older query-string links still work.
    if(inv && location.search) history.replaceState(history.state,'','/v/'+slug+'#invite='+inv)
    const headers:Record<string,string>={Accept:'application/json'}
    if(selectedKey.value)headers.Authorization='Bearer '+selectedKey.value.token
    if(inv)headers['X-Village-Invite']=inv
    const response=await fetch('/api/villages/'+slug,{headers,credentials:'omit',cache:'no-store',redirect:'error'})
    const res=await response.json()
    if(!response.ok)throw Error(res.message || '小镇暂时无法访问')
    if (requestId !== id) return
    detail.value = res
    identityVersion.value++
    resetView()
  } catch (e) {
    if (requestId !== id) return
    error.value = e instanceof Error ? e.message : '无法进入该小镇'
    detail.value = null
  } finally {
    if (requestId === id) busy.value = false
  }
}

async function createVillage() {
  if (!selectedKey.value) {
    error.value = '请先在首页种下一棵自己的圣诞树，再用树主身份创建小镇'
    return
  }
  if (!vName.value.trim()) return
  busy.value = true
  error.value = ''
  try {
    const res = await request<any>('villages', 'POST', {
      name: vName.value.trim(),
      description: vDesc.value.trim() || null,
      theme: vTheme.value,
      visibility: vVis.value,
      creatorTreeId: selectedKey.value.tree,
      homeStyle: createStyle.value,
    }, selectedKey.value)
    detail.value = res
    activeSlug.value = res.village.slug
    await villageDraft.clear()
    showCreate.value = false
    resetForm()
    emit('navigate', '/v/' + res.village.slug)
    notice.value = '小镇建好了，你的树就在自家院子里。'
    redraw()
  } catch (e) {
    error.value = e instanceof Error ? e.message : '创建小镇失败'
  } finally {
    busy.value = false
  }
}

function joinVillage() {
  if (busy.value) return
  joinError.value=''
  joinDialog.value?.showModal()
}

async function submitJoin() {
  if(busy.value)return
  const slug=detail.value?.village.slug || activeSlug.value
  if (!/^[a-zA-Z0-9_-]{1,32}$/.test(slug) || !selectedKey.value) {
    joinError.value = '请先种树或恢复自己的树，再来加入小镇。'
    return
  }
  busy.value = true
  error.value = ''
  try {
    const params = new URLSearchParams(location.search)
    const inv = vInviteInput.value.trim() || params.get('invite') || detail.value?.village.inviteCode || ''
    const res = await request<any>('villages/' + slug + '/join', 'POST', {
      treeId: selectedKey.value.tree,
      inviteCode: inv || null,
      homeStyle: joinStyle.value,
    }, selectedKey.value)
    joinDialog.value?.close()
    notice.value = res.status === 'pending' ? '入驻申请已提交，等待小镇管理员审核' : '已加入小镇，去院子里看看你的树吧。'
    await openVillage(slug, false)
    if(res.status==='approved'&&lightweight.value)findMyTree()
  } catch (e) {
    joinError.value = e instanceof Error ? e.message : '加入失败'
  } finally {
    busy.value = false
  }
}

async function leaveVillage() {
  if (!detail.value || !selectedKey.value || !await confirmAction('退出小镇', '退出会清除你在这里的装修、收藏、留言和来访记录。个人树和祝福会保留。确定退出吗？')) return
  busy.value = true
  try {
    await request('villages/' + detail.value.village.slug + '/leave', 'POST', { treeId: selectedKey.value.tree }, selectedKey.value)
    notice.value = '已退出该冬日小镇'
    await openVillage(detail.value.village.slug, false)
  } catch (e) {
    error.value = e instanceof Error ? e.message : '退出失败'
  } finally {
    busy.value = false
  }
}

async function moderate(memberId: string, action: 'approve' | 'reject' | 'remove' | 'promote' | 'demote') {
  if (!detail.value || !selectedKey.value) return
  if(action==='remove'&&!await confirmAction('移出居民','移出会同时清除此人在这里的装修、收藏、留言和来访记录。确定移出吗？'))return
  busy.value = true
  try {
    await request(`villages/${detail.value.village.slug}/members/${memberId}`, 'POST', { action }, selectedKey.value)
    await openVillage(detail.value.village.slug, false)
  } catch (e) {
    error.value = e instanceof Error ? e.message : '操作失败'
  } finally {
    busy.value = false
  }
}

async function openInviteModal() {
  showInviteQr.value = true
  inviteQrData.value = await QRCode.toDataURL(inviteUrl.value, { width: 240, margin: 4 })
}

function copyInvite() {
  if (!navigator.clipboard) { notice.value='请长按邀请链接复制'; return }
  navigator.clipboard.writeText(inviteUrl.value).then(() => { notice.value = '已复制小镇邀请链接' }).catch(() => { notice.value='请长按邀请链接复制' })
}

function locate(tree:Member){
  if(detail.value&&!detail.value.trees.some(t=>t.slot===tree.slot)){
    detail.value.trees=[...detail.value.trees.slice(0,63),tree]
  }
  const pos=layout.value.bySlot.get(tree.slot)
  if(!pos)return
  glide={x:-pos.x,y:42-pos.y-(innerWidth<720?55:0),z:1.55}
  selectedTree.value=tree
  showMembers.value=false
  canvasRef.value?.scrollIntoView({block:'nearest',behavior:still.value?'instant':'smooth'})
  redraw()
}
async function findMyTree(){
  const mine=detail.value?.trees.find(t=>t.mine)
  if(mine)locate(mine)
  else if(detail.value?.mySlot!=null){
    const slot=detail.value.mySlot
    await loadMembers(Math.floor(slot/64)*64)
    const self=memberPage.value.find(t=>t.mine)
    if(self)locate(self)
  }else notice.value='你当前选中的圣诞树还未加入该小镇'
}

function exportVillagePoster() {
  const c = canvasRef.value
  if (!c || !detail.value) return
  const a = document.createElement('a')
  const out=document.createElement('canvas')
  out.width=Math.round(c.clientWidth*2)
  out.height=Math.round(c.clientHeight*2)
  drawScene(out)
  a.href = out.toDataURL('image/png')
  a.download = `Everpine-冬日小镇-${detail.value.village.name}.png`
  a.click()
  notice.value = '已导出冬日小镇当前画面'
}

// Scene resources stay local to this view. Only the two public illustrations are decoded.
const chalet = new Image()
const solstice = new Image()
let pulseTimer = 0
let pulseStarted = -1
function loadScenery() {
  if (chalet.src) return
  for(const img of [chalet, solstice]){
    img.decoding='async'
    img.onload=redraw
  }
  chalet.src='/chalet.webp'
  solstice.src='/solstice.webp'
}
function resizeMap(){
  touches.clear()
  redraw()
}
watch(canvasRef,(el,_,cleanup) => {
  if(el){
    loadScenery()
    resetView()
    const observer=typeof ResizeObserver==='undefined'?undefined:new ResizeObserver(resizeMap)
    observer?.observe(el)
    cleanup(()=>{
      observer?.disconnect()
      touches.clear()
      if(expanded.value||liteScreen.busy.value)void shrinkMap()
    })
  }
},{flush:'post'})
watch(expanded,resizeMap,{flush:'post'})

function triggerLightUp() {
  cue('light')
  clearTimeout(pulseTimer)
  pulseStarted=performance.now()
  glowBoost.value=1
  redraw()
  pulseTimer=window.setTimeout(()=>{
    pulseStarted=-1
    glowBoost.value=0
    redraw()
  },3600)
}

function drawBackdrop(ctx:CanvasRenderingContext2D,w:number,h:number,theme:string) {
  const [skyTop,skyBot,snow]=THEME_PALETTES[theme] ?? THEME_PALETTES.alpine
  const dx=camX.value*camZoom.value
  const dy=camY.value*camZoom.value
  const grad=ctx.createLinearGradient(0,0,0,h)
  grad.addColorStop(0,skyTop)
  grad.addColorStop(.46,skyBot)
  grad.addColorStop(1,snow)
  ctx.fillStyle=grad
  ctx.fillRect(0,0,w,h)
  if(solstice.naturalWidth) {
    // The mountain pass moves more slowly than the row of cottages.
    const ratio=solstice.naturalWidth/solstice.naturalHeight
    const ih=Math.max(h,w/ratio)*1.12
    const iw=ih*ratio
    const x=Math.min(0,Math.max(w-iw,(w-iw)/2+dx*.11))
    const y=Math.min(0,Math.max(h-ih,(h-ih)/2+dy*.62))
    ctx.drawImage(solstice,x,y,iw,ih)
    const tint=ctx.createLinearGradient(0,0,0,h)
    tint.addColorStop(0,skyTop+'66')
    tint.addColorStop(.52,skyBot+'14')
    tint.addColorStop(1,'#14274955')
    ctx.fillStyle=tint
    ctx.fillRect(0,0,w,h)
  } else winterRange(ctx,w,h,h*.48,dx)
  // Snow plane follows the farthest occupied district, never the screen boundary.
  const horizon=Math.min(h*.49,h/2+(camY.value+layout.value.minY-68)*camZoom.value)
  const ground=ctx.createLinearGradient(0,horizon,0,Math.max(horizon+100,h))
  ground.addColorStop(0,'#87a4cf00')
  ground.addColorStop(.21,'#7898c2')
  ground.addColorStop(.66,'#94afd1')
  ground.addColorStop(1,'#577ba4')
  ctx.fillStyle=ground
  ctx.fillRect(0,horizon,w,h-horizon)
  ctx.fillStyle=skyBot+'20'
  ctx.fillRect(0,0,w,h)
}

function halo(ctx:CanvasRenderingContext2D,x:number,y:number,rx:number,ry:number,color:string) {
  ctx.save()
  ctx.translate(x,y)
  ctx.scale(rx,ry)
  const wash=ctx.createRadialGradient(0,0,0,0,0,1)
  wash.addColorStop(0,color)
  wash.addColorStop(1,'transparent')
  ctx.fillStyle=wash
  ctx.fillRect(-1,-1,2,2)
  ctx.restore()
}

function drawChalet(ctx:CanvasRenderingContext2D, tile:number,x:number,y:number,size:number) {
  if(!chalet.naturalWidth)return
  const sw=chalet.naturalWidth/2
  const sh=chalet.naturalHeight/2
  const sx=(tile%2)*sw, sy=Math.floor(tile/2)*sh
  const boost=glowBoost.value
  halo(ctx,x,y,size*.58,size*.08,'#17345ac2')
  ctx.drawImage(chalet,sx+1,sy+1,sw-2,sh-2,x-size*.5,y-size*.92,size,size)
  ctx.save()
  ctx.globalCompositeOperation='screen'
  ctx.globalAlpha=.24+boost*.72
  halo(ctx,x,y-size*.18,size*.38,size*.31,'#ffb244')
  halo(ctx,x,y+4,size*.41,size*.075,'#ffcb71')
  ctx.restore()
}

function streetLight(ctx:CanvasRenderingContext2D,x:number,y:number) {
  const boost=glowBoost.value
  ctx.save()
  ctx.translate(x,y)
  halo(ctx,0,0,37,8,'#ffe3abbd')
  ctx.fillStyle='#29384c'
  ctx.fillRect(-1.5,-43,3,43)
  ctx.fillRect(-3,-11,6,11)
  ctx.fillRect(-5,-3,10,3)
  ctx.fillStyle='#473a39'
  ctx.beginPath()
  ctx.moveTo(-4,-41);ctx.lineTo(-7,-56);ctx.lineTo(0,-63);ctx.lineTo(7,-56);ctx.lineTo(4,-41);ctx.fill()
  ctx.fillStyle='#fff1b6'
  ctx.fillRect(-4,-55,8,11)
  ctx.strokeStyle='#d6e6f7'
  ctx.lineWidth=2
  ctx.beginPath();ctx.moveTo(-7,-56);ctx.lineTo(0,-63);ctx.lineTo(7,-56);ctx.stroke()
  ctx.globalCompositeOperation='screen'
  halo(ctx,0,-50,28+boost*22,28+boost*22,'#ffb448e0')
  halo(ctx,0,-50,10,11,'#ffde90')
  ctx.restore()
}

function drawScene(output?:HTMLCanvasElement) {
  const c = output || canvasRef.value
  if (!c || !detail.value) return
  const dpr = output ? 2 : Math.min(2, window.devicePixelRatio || 1)
  const w = canvasRef.value?.clientWidth || 800
  const h = canvasRef.value?.clientHeight || 480
  if (c.width !== Math.floor(w * dpr) || c.height !== Math.floor(h * dpr)) {
    c.width = w * dpr
    c.height = h * dpr
  }
  const ctx = c.getContext('2d')!
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

  const town=layout.value
  if (glide && !output) {
    const ease=still.value ? 1 : 1-Math.exp(-Math.max(8,Math.min(50,performance.now()-glideAt))/110)
    glideAt=performance.now()
    camX.value+=(glide.x-camX.value)*ease
    camY.value+=(glide.y-camY.value)*ease
    camZoom.value+=(glide.z-camZoom.value)*ease
    if(Math.abs(glide.x-camX.value)+Math.abs(glide.y-camY.value)+100*Math.abs(glide.z-camZoom.value)<.25) glide=undefined
    else redraw()
  }
  const z=camZoom.value
  camX.value=Math.min(-town.minX,Math.max(-town.maxX,camX.value))
  camY.value=Math.min(-town.minY,Math.max(-town.maxY,camY.value))
  const time=performance.now()
  if(pulseStarted>=0 && !still.value){
    const p=Math.min(1,(time-pulseStarted)/3600)
    glowBoost.value=Math.min(1,p*6,(1-p)*4)
    if(p<1 && !output)redraw()
  }
  drawBackdrop(ctx,w,h,detail.value.village.theme)
  ctx.save()
  ctx.translate(w/2+camX.value*z,h/2+camY.value*z)
  ctx.scale(z,z)
  drawVillage(ctx,town,{x:camX.value,y:camY.value,z,w,h,time,active:selectedTree.value?.slot,wave:glowBoost.value,
    night:THEME_PALETTES[detail.value.village.theme]?.[1] || '#1e3552',still:still.value || lowPower.value},
    {building:drawChalet,lamp:streetLight,halo,redraw})
  ctx.restore()
  if(!still.value && !localOff.snow){
    ctx.fillStyle='#fffcf2ab'
    for(let i=0;i<42;i++){
      const drift=Math.sin(time*.00085+i*2.7)*11
      const x=(i*93+time*.009+drift+w)%w
      const y=(i*127+time*.018*(1+i%3*.45))%h
      ctx.beginPath()
      ctx.arc(x,y,.8+i%4*.4,0,Math.PI*2)
      ctx.fill()
    }
  }
}

function toggleMap(lite:boolean){
  lightweight.value=lite
  const url=new URL(location.href)
  if(lite)url.searchParams.set('lite','1')
  else url.searchParams.delete('lite')
  history.replaceState(history.state,'',url)
}
function stepZoom(factor:number) {
  const z = Math.max(.38, Math.min(3, (glide?.z ?? camZoom.value) * factor))
  glide = { x:camX.value, y:camY.value, z }
  redraw()
}
function zoomBy(scale:number, x=0, y=0) {
  glide=undefined
  const prev=camZoom.value
  camZoom.value=Math.max(.38,Math.min(3,prev*scale))
  camX.value+=x*(1/camZoom.value-1/prev)
  camY.value+=y*(1/camZoom.value-1/prev)
  redraw()
}
function onWheel(e: WheelEvent) {
  const rect=canvasRef.value!.getBoundingClientRect()
  zoomBy(Math.exp(-e.deltaY*.0015),e.clientX-rect.left-rect.width/2,e.clientY-rect.top-rect.height/2)
}
function onDown(e: PointerEvent) {
  glide=undefined
  canvasRef.value!.setPointerCapture(e.pointerId)
  start={x:e.clientX,y:e.clientY}
  touches.set(e.pointerId,start)
  moved=touches.size>1
}
function onMove(e: PointerEvent) {
  const prev=touches.get(e.pointerId)
  if(!prev)return
  touches.set(e.pointerId,{x:e.clientX,y:e.clientY})
  if(touches.size===2){
    const other=[...touches.entries()].find(([id])=>id!==e.pointerId)![1]
    const dist=Math.hypot(prev.x-other.x,prev.y-other.y)
    const rect=canvasRef.value!.getBoundingClientRect()
    if(dist>2)zoomBy(Math.hypot(e.clientX-other.x,e.clientY-other.y)/dist,other.x-rect.left-rect.width/2,other.y-rect.top-rect.height/2)
  }else if(touches.size===1){
    if(Math.hypot(e.clientX-start.x,e.clientY-start.y)>6)moved=true
    camX.value+=(e.clientX-prev.x)/camZoom.value
    camY.value+=(e.clientY-prev.y)/camZoom.value
    redraw()
  }
}
function onUp(e: PointerEvent) {
  if(!touches.delete(e.pointerId)||moved||e.type!=='pointerup')return
  const rect=canvasRef.value!.getBoundingClientRect()
  const x=(e.clientX-rect.left-rect.width/2)/camZoom.value-camX.value
  const y=(e.clientY-rect.top-rect.height/2)/camZoom.value-camY.value
  const hit=Array.from(layout.value.bySlot.values()).filter(p=>Math.abs(p.x-x)<39 && p.y-y<88 && p.y-y>=-3).sort((a,b)=>b.y-a.y)[0]
  if(hit)locate(hit.tree)
  else if(Math.abs(x)<48 && y>-200 && y<-65)triggerLightUp()
  else selectedTree.value=null
}
function resetView(){
  glide=undefined
  camX.value=camY.value=0
  const w=canvasRef.value?.clientWidth ?? 860
  const h=canvasRef.value?.clientHeight ?? 510
  camZoom.value=Math.min(1.24,Math.max(.74,w/520),Math.max(.46,h/440))
  selectedTree.value=null
  redraw()
}
watch(selectedKeyId,()=>{
  if(!activeSlug.value){ if(listMode.value==='mine')void loadList('mine'); return }
  detail.value=null
  void openVillage(activeSlug.value,false)
})
watch(() => props.initialSlug, s => {
  if (s) {if(s!==detail.value?.village.slug)void openVillage(s, false)}
  else {
    requestId++
    showInviteQr.value=false
    inviteSlug.value = ''
    vInviteInput.value = ''
    activeSlug.value = ''
    detail.value = null
    void loadList()
  }
})

onMounted(() => {
  if (props.initialSlug) void openVillage(props.initialSlug, false)
  else void loadList()
  window.addEventListener('resize', resizeMap)
  timer=window.setInterval(()=>{
    if(!document.hidden && canvasRef.value && !still.value && !lowPower.value)redraw()
  },40)
})
watch(selectedTree,redraw)
onBeforeUnmount(() => { chalet.onload=solstice.onload=null;clearTimeout(pulseTimer);requestId++;cancelAnimationFrame(pendingDraw);clearInterval(timer);clearTimeout(noticeTimer);window.removeEventListener('resize', resizeMap) })
</script>

<template>
  <div class="village-shell" :class="{'t-playing':gaming,'v-map-expanded':expanded&&!gaming}">
    <div v-if="!detail" aria-hidden="true" class="v-sky"><WinterSky :scene="3" mini :snow="!still && !localOff.snow && !lowPower"/></div>
    <header v-if="!gaming" class="v-nav" :inert="expanded">
      <div class="v-nav-l">
        <button type="button" class="v-btn" @click="activeSlug ? (detail = null, activeSlug = '', emit('navigate', '/village')) : emit('home')">
          <ArrowLeft />{{ activeSlug ? '全部小镇' : '返回冬枝' }}
        </button>
        <div class="v-brand"><Home /><span>冬日小镇</span></div>
      </div>
      <div class="v-nav-r">
        <select v-if="keyring.length" v-model="selectedKeyId" aria-label="选择我的树身份" class="v-select">
          <option v-for="r in keyring" :key="r.key.tree" :value="r.key.tree">{{ r.name }}</option>
        </select>
        <button v-if="!detail && !showCreate" type="button" class="v-btn primary-v" @click="showCreate=true;error=''"><Plus />创建专属小镇</button>
      </div>
    </header>

    <p v-if="error" class="v-banner err" role="alert">{{ error }}</p>
    <p v-if="notice" class="v-banner ok" role="status">{{ notice }}</p>
    <dialog ref="joinDialog" class="v-settle" aria-labelledby="settle-title" @cancel="busy && $event.preventDefault()">
      <form class="v-form" @submit.prevent="submitJoin">
        <h2 class="v-h1" id="settle-title">在小镇安个家</h2>
        <template v-if="selectedKey">
          <p class="v-sub">{{ keyring.find(r=>r.key.tree===selectedKey?.tree)?.name || '我的树' }}会种在院子里。入住后，家具和配色都可以调整。</p>
          <p class="v-sub">公开树可由所有进镇的人拜访。选「链接访问」时，同镇居民也能取得树链接。私密树不能申请入住。小屋可在装修时另设访问范围。</p>
          <StarterStyle v-model="joinStyle"/>
        </template>
        <p v-else class="v-sub">先种一棵自己的树，或用恢复卡找回它。再打开邀请链接，就能选小屋了。</p>
        <p v-if="joinError" role="alert" class="v-join-error">{{joinError}}</p>
        <div class="v-actions">
          <button type="button" class="v-btn" @click="joinDialog?.close()" :disabled="busy">取消</button>
          <button v-if="selectedKey" class="v-btn primary-v" :disabled="busy">{{ detail?.village.visibility==='approval' ? '提交入镇申请' : '确认入住' }}</button>
          <button v-else type="button" class="v-btn primary-v" @click="emit('navigate','/#plant')">去种树</button>
        </div>
      </form>
    </dialog>

    <!-- Directory + Create -->
    <main v-if="!detail" class="v-dir">
      <AndroidLink v-if="!showCreate&&!activeSlug" suggest/>
      <p v-if="busy" role="status">正在加载小镇…</p>
      <section v-if="!busy && activeSlug && error && vInviteInput" class="v-actions">
        <p>加入这个私密小镇后，就能查看成员。</p>
        <button type="button" class="v-btn primary-v" @click="joinVillage">用当前树加入</button>
      </section>
      <section v-if="showCreate" class="v-card create-card">
        <div class="v-scene" :data-scene="vTheme">
          <div class="v-vista" :key="vTheme" aria-hidden="true"></div>
          <h1 class="v-h1">创建冬日小镇</h1>
          <p class="v-sub">邀请朋友带上自己的树，做你的邻居。</p>
        </div>
        <form class="v-form" @submit.prevent="createVillage">
          <button v-if="guestCopy" type="button" class="v-btn" @click="resumeGuest">继续种树前的小镇草稿</button>
          <div class="v-two">
            <label>小镇名称<input v-model="vName" maxlength="48" autocomplete="off" required></label>
            <label>访问权限
              <select v-model="vVis">
                <option value="public">公开小镇（广场可见）</option>
                <option value="unlisted">仅邀请链接可见</option>
                <option value="approval">审核加入</option>
                <option value="private">私密成员空间</option>
              </select>
            </label>
          </div>
          <p class="v-access"><Shield/>{{ ({unlisted:'小镇不在广场展示。拿到邀请链接的人都能查看，树主可凭邀请加入。',public:'所有人都能从广场进镇，树主可直接加入。',private:'仅成员可查看小镇。新居民需要通过邀请链接加入。',approval:'小镇不在广场展示。拿到地址的人可以查看，入住须经镇长或管理员批准。'})[vVis] }}</p>
          <p class="v-sub">创建后，公开树可由进镇的人拜访，选「链接访问」的树会向同镇居民提供链接。小屋有单独的访问设置。</p>
          <label>小镇介绍<textarea v-model="vDesc" maxlength="200" rows="2" placeholder="写一句欢迎语（选填）"></textarea></label>
          <fieldset class="v-themes"><legend>场景主题</legend>
            <label v-for="(label,id) in themeNames" :key="id" :data-scene="id">
              <input type="radio" name="theme" :value="id" v-model="vTheme">
              <span><i></i>{{label}}<Check v-if="id===vTheme"/></span>
            </label>
          </fieldset>
          <StarterStyle v-model="createStyle"/>
          <div class="v-actions">
            <small role="status">{{ villageDraft.status.value || '草稿自动保存在这台设备上' }}</small>
            <button type="button" class="v-btn" @click="showCreate=false;error=''">收起</button>
            <button v-if="selectedKey" class="v-btn primary-v" :disabled="busy || !vName.trim()">创建并落户第一棵树</button>
            <button type="button" v-else class="v-btn primary-v" @click="emit('navigate','/#plant')">先种一棵树</button>
          </div>
        </form>
      </section>

      <section v-if="!showCreate" :key="listMode" class="v-hero">
        <h1 class="v-h1">{{ listMode==='mine' ? '我的小镇' : '探索公开的冬日小镇' }}</h1>
        <p class="v-sub">{{ listMode==='mine' ? '当前树已加入的小镇' : '找到朋友的树，平安夜一起点灯。' }}</p>
      </section>
      <div v-if="!showCreate" class="v-list-bar">
        <div class="v-actions ep-segments" role="group" aria-label="小镇目录">
          <button type="button" class="v-btn" :aria-pressed="listMode==='mine'" @click="loadList('mine')">我的小镇</button>
          <button type="button" class="v-btn" :aria-pressed="listMode==='explore'" @click="loadList('explore')">探索</button>
        </div>
        <form class="v-invite" @submit.prevent="followInvite">
          <input v-model="pastedInvite" aria-label="小镇邀请链接" placeholder="粘贴朋友的邀请链接" autocomplete="off">
          <button class="v-btn" :disabled="!pastedInvite.trim()">打开邀请</button>
        </form>
      </div>
      <div v-if="villages.length && !showCreate" class="v-grid">
        <article v-for="(v, index) in villages" :style="{ '--map-order': Math.min(index, 6) }" :key="v.slug" class="v-card" :data-theme="v.theme" @click="openVillage(v.slug)">
          <div class="v-card-head">
            <span class="v-chip">{{ themeNames[v.theme] }}</span>
            <span class="v-count"><Users /> {{ v.memberCount }} 棵树</span>
          </div>
          <h2>{{ v.name }}</h2>
          <p>{{ v.description || v.year+' 年' }}</p>
          <button type="button" class="v-btn primary-v sm">进入小镇</button>
        </article>
      </div>
      <div v-else-if="!busy && !error && !showCreate" class="v-empty">
        <p>{{ listMode==='mine' ? '这棵树还没有加入小镇。' : '暂时没有公开的小镇。' }} 可以创建小镇，或粘贴邀请链接加入。</p>
      </div>
    </main>

    <!-- Active Village Interactive Canvas -->
    <div v-else>
      <TownGame v-if="gaming" :key="detail.village.slug+'-'+identityVersion" :detail="detail" :identity="selectedKey" :invite="vInviteInput" :busy="busy" :boost="glowBoost"
        @back="detail=null;activeSlug='';emit('navigate','/village')" @join="joinVillage" @leave="leaveVillage" @notice="notice=$event" @invite="openInviteModal" @light="triggerLightUp"
        :identities="keyring" @identity="selectedKeyId=$event" @visit="emit('visitTree',$event)" @lite="toggleMap(true)" @manage="showMembers=true" />
      <main v-else class="v-stage">
      <div class="v-stage-head" :inert="expanded">
        <div>
          <h1 class="v-h1">{{ detail.village.name }}</h1>
          <p class="v-sub">{{ detail.village.description || '大家一起种下的冬日森林' }} · 共 {{ detail.village.memberCount }} 棵树 · 你的身份：{{ ({creator:'镇长',admin:'管理员',member:'居民',visitor:'访客'})[detail.callerRole] }}</p>
        </div>
        <CeremonyBanner :target-at="detail.village.ceremonyAt" :title="detail.village.name + ' · 节日仪式'" compact @illuminate="triggerLightUp" />
      </div>

      <div class="v-toolbar" :inert="expanded">
        <button type="button" class="v-btn" @click="toggleMap(false)">进入三维小镇</button>
        <button v-if="detail.callerRole === 'visitor'" type="button" class="v-btn primary-v" :disabled="busy" @click="joinVillage"><Plus />种入我的圣诞树</button>
        <button v-if="detail.callerRole === 'member' || detail.callerRole === 'admin'" type="button" class="v-btn" :disabled="busy" @click="leaveVillage"><LogOut />退出小镇</button>
        <button type="button" class="v-btn" @click="findMyTree"><Compass />查找我的树</button>
        <button type="button" class="v-btn" @click="triggerLightUp"><Sparkles />集体点亮</button>
        <button type="button" class="v-btn" v-if="detail.village.inviteCode || ['public','approval'].includes(detail.village.visibility)" @click="openInviteModal"><Share2 />邀请链接与二维码</button>
        <button type="button" class="v-btn" @click="exportVillagePoster"><Download />导出当前画面</button>
        <button type="button" class="v-btn" @click="showMembers = !showMembers"><Users />成员列表 ({{ detail.village.memberCount }})</button>
      </div>

      <div class="v-canvas-wrap" @keydown.esc.stop="escapeMap">
        <span class="v-plaza-label">✦　钟楼广场　·　{{ detail.village.year }}</span>
        <canvas
          ref="canvasRef"
          class="v-canvas" tabindex="0"
          @keydown.left.prevent="camX+=60;redraw()" @keydown.right.prevent="camX-=60;redraw()"
          @keydown.down.prevent="camY-=60;redraw()" @keydown.up.prevent="camY+=60;redraw()"
          @keydown.home.prevent="resetView"
          aria-label="小镇广场，拖动平移，双指缩放，点选树木"
          @wheel.prevent="onWheel"
          @pointerdown="onDown"
          @pointermove="onMove"
          @pointerup="onUp"
          @pointercancel="onUp"
          @lostpointercapture="onUp"
        />
        <button type="button" class="v-btn v-map-size" :disabled="liteScreen.busy.value" @click="expandMap">
          <Minimize v-if="expanded"/><Maximize v-else/>{{screenLabel}}
        </button>
        <div class="v-zoom">
          <button type="button" aria-label="放大广场" @click="stepZoom(1.25)">＋</button>
          <button type="button" aria-label="缩小广场" @click="stepZoom(.8)">−</button>
          <button type="button" aria-label="返回广场中心" @click="resetView"><Compass /></button>
        </div>
        <Transition name="map-panel">
          <div v-if="selectedTree" :key="selectedTree.slot" class="v-tree-pop">
            <h3>{{ selectedTree.nickname || '匿名朋友' }}的树</h3>
            <p>{{ selectedTree.greeting || '冬日平安，欢迎来挂一封祝福。' }}</p>
            <small>挂有 {{ selectedTree.wishCount }} 封祝福 · {{ roles[selectedTree.role] }}</small>
            <div class="v-actions">
              <button v-if="selectedTree.canVisit && selectedTree.share" type="button" class="v-btn primary-v sm" @click="emit('visitTree', `/t/${selectedTree.share}#${selectedTree.fingerprint || ''}`)">
                <ExternalLink />拜访这棵树
              </button>
              <button type="button" class="v-btn sm" @click="selectedTree = null">关闭</button>
            </div>
          </div>
        </Transition>
      </div>

      </main>
      <Transition name="map-panel">
        <section v-if="showMembers" class="v-card members-panel" :inert="expanded">
          <button type="button" class="v-btn" @click="showMembers=false">关闭</button>
          <div v-if="detail.pendingMembers.length" class="pending-box">
            <h3><Shield /> 待审核申请（{{ detail.pendingMembers.length }}）</h3>
            <div v-for="pm in detail.pendingMembers" :key="pm.memberId" class="m-row">
              <span>{{ pm.nickname }}</span>
              <div class="v-actions">
                <button type="button" class="v-btn primary-v sm" @click="moderate(pm.memberId, 'approve')"><Check />通过</button>
                <button type="button" class="v-btn sm" @click="moderate(pm.memberId, 'reject')"><X />拒绝</button>
              </div>
            </div>
          </div>
          <h3>小镇居民（{{ detail.village.memberCount }}）</h3>
          <div class="v-actions" v-if="(detail.village.plotCount||0)>64">
            <button type="button" class="v-btn sm" :disabled="memberLoading||!memberStart" @click="loadMembers(memberStart-64)">上一页</button>
            <span>{{ memberStart/64+1 }} / {{ Math.ceil((detail.village.plotCount||1)/64) }}</span>
            <button type="button" class="v-btn sm" :disabled="memberLoading||memberStart+64>=(detail.village.plotCount||0)" @click="loadMembers(memberStart+64)">下一页</button>
          </div>
          <p v-if="!memberPage.length&&!memberLoading">这一片街区还没有居民。</p>
          <div class="m-list">
            <div v-for="t in memberPage" :key="t.slot + '-' + (t.share || t.nickname)" class="m-row">
              <span><b>{{ t.nickname || '匿名朋友' }}</b> · {{ roles[t.role] }} · {{ t.wishCount }} 封祝福</span>
              <div class="v-actions">
                <button v-if="!gaming" type="button" class="v-btn sm" @click="locate(t)">定位</button>
                <button v-if="t.canVisit && t.share" type="button" class="v-btn sm" @click="emit('visitTree', `/t/${t.share}#${t.fingerprint || ''}`)">访问</button>
                <template v-if="(detail.callerRole === 'creator' || detail.callerRole === 'admin') && t.memberId && t.role !== 'creator'">
                  <button v-if="detail.callerRole === 'creator' && t.role === 'member'" type="button" class="v-btn sm" @click="moderate(t.memberId, 'promote')">设为管理员</button>
                  <button v-if="detail.callerRole==='creator' && t.role==='admin'" type="button" class="v-btn sm" @click="moderate(t.memberId,'demote')">撤销管理员</button>
                  <button v-if="t.role!=='admin' || detail.callerRole==='creator'" type="button" class="v-btn sm" @click="moderate(t.memberId, 'remove')">移出</button>
                </template>
              </div>
            </div>
          </div>
        </section>
      </Transition>

      <Transition name="map-panel">
        <div v-if="showInviteQr" class="v-modal" role="dialog" aria-modal="true" aria-label="小镇邀请" @keydown.esc="showInviteQr=false" @click.self="showInviteQr = false">
          <div class="v-card qr-card">
            <h3>邀请好友加入「{{ detail.village.name }}」</h3>
            <img v-if="inviteQrData" :src="inviteQrData" alt="小镇邀请二维码" class="qr-img">
            <input :value="inviteUrl" readonly class="qr-input">
            <div class="v-actions">
              <button type="button" class="v-btn primary-v" @click="copyInvite"><Copy />复制邀请链接</button>
              <button type="button" class="v-btn" @click="showInviteQr = false">关闭</button>
            </div>
          </div>
        </div>
      </Transition>
    </div>
  </div>
</template>

<style scoped src="./village.css"></style>
