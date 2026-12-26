<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import {
  ArrowLeft, Armchair, BedDouble, BookOpen, Camera, Check, Clock, Disc3, Download, Flame, Flower2,
  Gift, Hammer, House, Image, Lamp, LockKeyhole, Mailbox, Paintbrush, PawPrint, Redo2, RotateCw,
  Send, Sofa, Table2, Trash2, TreePine, Undo2, Users, X, Layers, Footprints, CloudCheck,
  Piano, Coffee, DoorClosed, CircleDashed, Snowflake, Telescope, GalleryVerticalEnd, Grid2X2, LampDesk
} from 'lucide-vue-next'
import { type Home, type Resident, type Item, type Design, type Zone, catalogue, palette, sets, themes, firstSpace, fits, snapshot, roomOf, roomLook, dragSet, layoutSet, zones, dyes, dyeNames, finishes } from './home'
import { npcNames } from './npc'
import { confirmAction } from '../confirmAction'
import { mix, muted } from '../audioEngine'
import { registerRoom } from './guard'
import { useAutoDraft } from '../autoDraft'
import type { PreviousHouse } from './heirloom'
import { choices, outfit, type Outfit } from './wardrobe'
import { seats } from './seats'
import './house-panel.css'

const props = defineProps<{
  initial: Home
  resident: Resident
  mySlot: number | null
  outfit?: Outfit
  previousHouses?: PreviousHouse[]
  loadOldHouse?: (tree:string)=>Promise<Omit<Design,'privacy'>>
  call: (path: string, method?: string, body?: unknown) => Promise<any>
}>()
const emit = defineEmits<{
  render: [data:Home, editing:boolean, chosen:string, fire:boolean]
  exit: []
  visit: []
  notice: [message:string]
  saved: [updated:Home]
  photo: []
  use: [id:string, outfit?:Outfit]
}>()
const home = ref<Home>({...props.initial,...snapshot(props.initial)})
const path = '/homes/' + props.initial.slot
const owner = computed(()=>home.value.mine && props.mySlot===home.value.slot)
const editing = ref(false), chosen = ref(''), fire = ref(true)
const seated=ref<Item>()
function stand(){
  if(!seated.value)return
  seated.value=undefined
  emit('use','')
}
const zone=ref<Zone>('ground'),multi=ref(false),ids=ref<string[]>([])
const visible=computed(()=>home.value.items.filter(i=>roomOf(i)===zone.value))
const selected = computed(()=>visible.value.find(i=>i.id===chosen.value))
const group=computed(()=>visible.value.filter(i=>ids.value.includes(i.id)))
const joined=computed(()=>!!selected.value?.bundle&&group.value.every(i=>i.bundle===selected.value?.bundle))
const look=computed(()=>roomLook(home.value,zone.value))
type Panel = ''|'items'|'palette'|'visits'|'privacy'|'notes'|'photos'|'style'|'transfer'|'zones'|'inherit'
const panel = ref<Panel>('')
const titles = {items:'家具',palette:'配色',visits:'来访记录',privacy:'小屋访问',notes:'留言簿',photos:'照片墙',style:'家具颜色与材质',transfer:'搬到其他空间',zones:'去哪里？',inherit:'沿用旧屋装修'}
const icons:Record<string,typeof Sofa> = {
  fireplace:Flame,record:Disc3,book:BookOpen,photo:Image,mailbox:Mailbox,sofa:Sofa,chair:Armchair,
  bed:BedDouble,table:Table2,lamp:Lamp,plant:Flower2,shelf:Layers,tree:TreePine,gift:Gift,
  desk:Table2,stool:Armchair,clock:Clock,bear:PawPrint,
  piano:Piano,cocoa:Coffee,wardrobe:DoorClosed,ottoman:CircleDashed,fox:PawPrint,sleigh:Snowflake,
  lantern:LampDesk,easel:Image,rug:Grid2X2,screen:GalleryVerticalEnd,telescope:Telescope,bench:Sofa
}
const sections=['全部',...Object.keys(sets)]
const section=ref('全部')
const kinds=computed(()=>sets[section.value]||Object.keys(catalogue))
const activeTheme=computed(()=>Object.keys(themes).find(name=>lookKeys.value.every(k=>themes[name][k]===look.value[k])))
function applyTheme(name:string){
  if(activeTheme.value===name)return
  paint(themes[name])
}
const privacy = {public:'所有来访者',members:'仅小镇居民',private:'仅自己'}
const lookKeys = computed(()=>(zone.value==='ground'?Object.keys(palette):['paper','floor','light']) as (keyof Design['look'])[])
const selectedKey = ref<keyof Design['look']>('paper')
const notice = (text:string)=>emit('notice',text)
const err = (e:unknown)=>e instanceof Error && /[\u4e00-\u9fff]/.test(e.message) ? e.message : '连接中断，请稍后再试'
type Step={design:Design;zone:Zone}
const history = ref<Step[]>([]), future = ref<Step[]>([])
const checkpoint=():Step=>({design:snapshot(home.value),zone:zone.value})
const dirty = ref(false), saving = ref(false), error = ref(''), conflict = ref(false), leaving = ref(false)
const posting = ref(false), note = ref('')
// Stable public addresses only. The invite fragment and owner token never enter the storage key.
const townPath=location.pathname
const {status:noteStatus,clear:clearNote}=useAutoDraft(
  ()=>`guestbook:${townPath}:${props.mySlot}:${props.initial.slot}`,
  ()=>note.value,
  value=>{if(typeof value==='string')note.value=value.slice(0,180)},
  {enabled:()=>props.mySlot!==null,empty:value=>!value.trim()}
)
let disposed = false, timer=0, revision=0, pending:Promise<boolean>|undefined
function marked(){
  return visible.value.map(i=>({...i,selected:ids.value.includes(i.id)}))
}
function draw(){
  if(!disposed)emit('render', {...home.value,items:marked(),look:look.value,activeZone:zone.value},editing.value,chosen.value,fire.value)
}
function select(list:string[],id=list[0]??''){
  ids.value=list
  chosen.value=id
  if(!id)multi.value=false
}
function switchZone(next:Zone){
  if(next!==zone.value)stand()
  zone.value=next
  panel.value=''
  selectedKey.value='paper'
  select([])
  draw()
}
function change(next:Design,id=chosen.value,target=zone.value){
  if(!owner.value || leaving.value || conflict.value)return
  history.value.push(checkpoint())
  if(history.value.length>60)history.value.shift()
  future.value=[]
  zone.value=target
  apply(next,id)
}
function apply(next:Design,id:string){
  Object.assign(home.value,next)
  const item=visible.value.find(i=>i.id===id)
  if(!item)select([])
  else if(!ids.value.includes(id))select(visible.value.filter(i=>i.id===id||item.bundle&&item.bundle===i.bundle).map(i=>i.id),id)
  else chosen.value=id
  revision++
  dirty.value=true
  error.value=''
  clearTimeout(timer)
  timer=window.setTimeout(()=>void flush(),700)
  draw()
}
function restore(redo=false){
  if(!editing.value || leaving.value || conflict.value)return
  const next=(redo?future:history).value.pop()
  if(!next)return
  ;(redo?history:future).value.push(checkpoint())
  panel.value=''
  selectedKey.value='paper'
  zone.value=next.zone
  apply({...next.design,privacy:home.value.privacy},'')
}
// At most one save in flight. Acknowledgements advance only the version, never replace newer local edits.
async function sendChanges(){
  saving.value=true
  error.value=''
  try{
    while(dirty.value && !disposed){
      const submitted=revision
      const result:Home=await props.call(path,'PUT',{...snapshot(home.value),version:home.value.version})
      if(disposed)return false
      home.value.version=result.version
      dirty.value=submitted!==revision
      emit('saved',result)
    }
    return !dirty.value
  }catch(e){
    conflict.value=(e as {status?:number})?.status===409
    error.value=conflict.value?'小屋在另一台设备上有更新':err(e)
    return false
  }finally{saving.value=false}
}
function flush():Promise<boolean>{
  clearTimeout(timer)
  if(conflict.value)return Promise.resolve(false)
  if(!dirty.value)return Promise.resolve(true)
  return pending??=(sendChanges().finally(()=>{pending=undefined}))
}
async function reload(){
  if(leaving.value || saving.value || !await confirmAction('重新载入','放弃本次未保存的装修，载入已保存的小屋？'))return
  leaving.value=true
  try{
    const fresh:Home=await props.call(path)
    home.value=fresh
    history.value=[]
    future.value=[]
    select([])
    panel.value=''
    dirty.value=false
    conflict.value=false
    error.value=''
    emit('saved',fresh)
    draw()
  }catch(e){notice(err(e))}
  finally{leaving.value=false}
}
async function closeTo(target:'exit'|'visit'|'finish'){
  if(leaving.value || posting.value)return
  if(target==='visit' && !props.resident.canVisit)return notice('这棵树暂未开放')
  leaving.value=true
  try{
    if(!await flush() || disposed)return
    stand()
    if(target==='exit')emit('exit')
    else if(target==='visit')emit('visit')
    else{
      panel.value=''
      editing.value=false
      select([])
      draw()
    }
  }finally{leaving.value=false}
}
const exit=()=>closeTo('exit')
function edit(){
  if(!owner.value || leaving.value)return
  stand()
  editing.value=true
  panel.value='items'
  draw()
}
const updatingVisits=ref(false)
async function refreshVisits(){
  if(!owner.value||updatingVisits.value)return
  updatingVisits.value=true
  try{
    const current:Home=await props.call(path)
    if(disposed||!current.mine||current.slot!==home.value.slot)return
    home.value.visits=current.visits
    home.value.npcVisits=current.npcVisits
  }catch{if(!disposed)notice('来访记录暂时无法刷新，请稍后重试')}
  finally{updatingVisits.value=false}
}
function toggle(key:Panel){
  panel.value=panel.value===key?'':key
  if(panel.value==='visits')void refreshVisits()
}
const readingHouse=ref(false)
const canInherit=computed(()=>owner.value&&editing.value&&props.loadOldHouse&&props.previousHouses?.length)
let queryId=0
watch(panel,next=>{if(next!=='inherit'){queryId++;readingHouse.value=false}},{flush:'sync'})
async function inherit(source:PreviousHouse){
  if(!canInherit.value||!props.loadOldHouse||readingHouse.value||leaving.value||conflict.value)return
  const id=++queryId,before=revision
  const valid=()=>!disposed&&id===queryId&&before===revision&&editing.value&&owner.value&&
    !leaving.value&&!conflict.value&&props.previousHouses?.some(c=>c.tree===source.tree)
  readingHouse.value=true
  try{
    const design=await props.loadOldHouse(source.tree)
    if(!valid())return
    const message='沿用「'+source.label+'」的配色和 '+design.items.length+' 件家具，替换当前小屋所有空间的装修。新家的访问权限仍为「'+privacy[home.value.privacy]+'」。旧屋保持原样，本次装修可以撤销。'
    if(!await confirmAction('沿用装修',message)||!valid())return
    selectedKey.value='paper'
    change({...design,privacy:home.value.privacy},'','ground')
    panel.value=''
    notice('已沿用旧屋装修，可点「撤销」恢复原样')
  }catch(e){if(valid())notice(err(e))}
  finally{if(id===queryId)readingHouse.value=false}
}
function place(kind:string){
  if(home.value.items.length>=96)return notice('小屋最多能放 96 件家具')
  if(visible.value.length>=48)return notice('这里最多能放 48 件家具')
  const next=snapshot(home.value)
  const item=firstSpace(kind,next.items,zone.value)
  if(!item)return notice('这里放不下了，先腾出一块空地吧')
  next.items.push(item)
  multi.value=false
  panel.value=''
  change(next,item.id)
}
function move(item:Item){
  if(!editing.value || !owner.value)return
  const next=snapshot(home.value)
  const old=next.items.find(i=>i.id===item.id)
  const shown=marked()
  if(!old || old.kind!==item.kind || roomOf(old)!==zone.value || roomOf(item)!==zone.value || !fits(item,shown)){
    notice('这里放不下，请试试别的位置')
    draw()
    return
  }
  if(old.x===item.x && old.z===item.z && old.r===item.r)return
  const moved=dragSet(item,shown)
  next.items=next.items.map(i=>{
    const to=moved.find(m=>m.id===i.id)
    return to?{...i,x:to.x,z:to.z}:i
  })
  change(next,item.id)
}
function arrange(op:'rotate'|'copy'|'transfer',target=zone.value){
  if(!group.value.length||leaving.value||conflict.value)return
  const next=snapshot(home.value)
  const placed=layoutSet(group.value,next.items,op,target)
  if(!placed)return notice('这里放不下整组家具，请先腾出空间')
  if(op!=='copy')next.items=next.items.filter(i=>!ids.value.includes(i.id))
  next.items.push(...placed)
  panel.value=''
  if(zone.value!==target)selectedKey.value='paper'
  select(placed.map(i=>i.id))
  change(next,placed[0].id,target)
}
function rotate(){arrange('rotate')}
function decorate(changes:Partial<Pick<Item,'finish'|'tint'|'bundle'>>){
  if(!group.value.length)return
  const next=snapshot(home.value)
  for(const item of next.items)if(ids.value.includes(item.id))Object.assign(item,changes)
  change(next)
}
function bundle(){
  decorate({bundle:joined.value?undefined:crypto.randomUUID()})
  multi.value=false
}
function remove(){
  const next=snapshot(home.value)
  next.items=next.items.filter(i=>!ids.value.includes(i.id))
  change(next,'')
}
function paint(value:Design['look']){
  const next=snapshot(home.value)
  const {paper,floor,light}=value
  if(zone.value==='ground')next.look={...value}
  else next.rooms={...next.rooms,[zone.value]:{paper,floor,light}}
  change(next)
}
function tint(i:number){
  const key=selectedKey.value
  if(i!==look.value[key])paint({...look.value,[key]:i})
}
async function access(value:Home['privacy']){
  if(!owner.value||leaving.value||conflict.value||home.value.privacy===value)return
  const previous = home.value.privacy
  if(value==='public' || previous==='private'){
    const audience = value==='public'?'能进入这座小镇的所有访客':'已加入这座小镇的居民'
    if(!await confirmAction('扩大进屋范围',audience+'都能看到室内装修和已有留言，保存后立即生效。要继续吗？'))return
    if(!owner.value||leaving.value||conflict.value||home.value.privacy!==previous)return
  }
  apply({...snapshot(home.value),privacy:value},chosen.value)
  void flush()
}
const moments:Record<string,string>={
  bear:'小熊给了你一个拥抱',fox:'小雪狐蹭了蹭你的手',
  table:'圆桌上多了一杯热可可',cocoa:'喝一口热可可，暖暖手',
  plant:'给盆栽浇了水',telescope:'镜头里，三颗星星排成一列'
}
const wishes=['愿你今夜有个好梦','愿你等的信早日到来','愿你走过的雪地，明天开满花']
let wishIndex=0
function pick(id:string){
  const item=visible.value.find(it=>it.id===id)
  panel.value=''
  if(editing.value){
    if(!item)select([])
    else{
      const batch=visible.value.filter(i=>i.id===id||item.bundle&&i.bundle===item.bundle).map(i=>i.id)
      if(!multi.value)select(batch,id)
      else if(ids.value.includes(id))select(ids.value.filter(i=>!batch.includes(i)))
      else select([...ids.value,...batch],id)
    }
    draw()
    return
  }
  if(!item){stand();return}
  if(seats[item.kind]){
    if(seated.value?.id===id)return stand()
    seated.value=item
    emit('use',id,props.outfit)
    return
  }
  switch(item.kind){
    case 'fireplace':fire.value=!fire.value;draw();break
    case 'desk':case 'shelf':case 'book':panel.value='notes';break
    case 'record':case 'piano':void music();break
    case 'mailbox':case 'tree':void closeTo('visit');break
    case 'easel':emit('photo');break
    case 'photo':panel.value='photos';if(!photos.value.length)emit('photo');break
    case 'clock':notice('现在是 '+new Date().toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'}));break
    case 'wardrobe':{
      const {coat,scarf}=outfit(props.outfit)
      notice('今日穿搭 · '+choices.coat[coat+1]+' / '+choices.scarf[scarf+1])
      break
    }
    case 'screen':case 'lamp':case 'lantern':emit('use',id);break
    case 'gift':emit('use',id);notice('礼物里的卡片写着「'+wishes[wishIndex++%wishes.length]+'」');break
    default:if(moments[item.kind]){emit('use',id);notice(moments[item.kind])}
  }
}
import records from '../tracks.json'
const disc = ref(1)
const playing=ref(false)
async function nextDisc() {
  player?.pause()
  player=undefined
  playing.value=false
  disc.value=(disc.value+1)%records.length
  await music()
}
let player:HTMLAudioElement|undefined
function volume(){
  if(player)player.volume=muted.master||muted.music?0:Math.min(1,mix.master*mix.music*.68)
}
watch(()=>[muted.master,muted.music,mix.master,mix.music],volume)
async function music(){
  if(!player){
    player=new Audio('/'+records[disc.value].id+'.mp3')
    player.loop=true
    volume()
  }
  if(!player.paused){player.pause();playing.value=false;return}
  if(!player.volume)return notice('请先在声音设置里打开音乐')
  try{await player.play();playing.value=true}
  catch{notice('暂时无法播放唱片，请再试一次')}
}
const photos=ref<string[]>([]), photoIndex=ref(0)
function addPhoto(url:string){
  if(disposed || !/^data:image\/(?:jpeg|png|webp);base64,/.test(url))return
  photos.value=[url,...photos.value].slice(0,6)
  photoIndex.value=0
  panel.value='photos'
}
function takePhoto(){emit('photo')}
const format=(at:number)=>new Date(at*1000).toLocaleString('zh-CN',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})
async function post(id?:string){
  if(posting.value || leaving.value || props.mySlot===null || (!id && !note.value.trim()))return
  if(id && !await confirmAction('移除留言','这条留言移除后，来访者将看不到它。'))return
  posting.value=true
  try{
    const result:Home=id?await props.call(path+'/notes/'+id,'DELETE'):await props.call(path+'/notes','POST',{text:note.value.trim()})
    home.value.notes=result.notes
    if(!id){note.value='';await clearNote()}
  }catch(e){notice(err(e))}
  finally{posting.value=false}
}
function keyboard(e:KeyboardEvent){
  if(document.querySelector('dialog[open]') || (e.target as HTMLElement)?.matches('input,textarea,[contenteditable]'))return
  if(e.key==='Escape'){
    if(panel.value)panel.value=''
    else if(seated.value)stand()
    else if(editing.value)void closeTo('finish')
    else void exit()
  }else if(editing.value && (e.ctrlKey||e.metaKey) && e.key.toLowerCase()==='z'){
    e.preventDefault()
    restore(e.shiftKey)
  }else if(editing.value && selected.value && !e.ctrlKey && !e.metaKey){
    if(e.key==='Delete')remove()
    if(e.key.toLowerCase()==='r')rotate()
  }
}
function guard(e:BeforeUnloadEvent){if(dirty.value){e.preventDefault();e.returnValue=''}}
function hide(){if(document.hidden && dirty.value)void flush()}
const releaseGuard=registerRoom(async()=>!posting.value&&await flush())
onMounted(()=>{
  draw()
  window.addEventListener('keydown',keyboard)
  window.addEventListener('beforeunload',guard)
  document.addEventListener('visibilitychange',hide)
})
onBeforeUnmount(()=>{
  stand()
  releaseGuard()
  disposed=true
  clearTimeout(timer)
  player?.pause()
  window.removeEventListener('keydown',keyboard)
  window.removeEventListener('beforeunload',guard)
  document.removeEventListener('visibilitychange',hide)
})
defineExpose({pick,move,addPhoto,exit,flush})
</script>

<template>
  <section class="house-panel" aria-label="小屋" @pointerdown.stop @wheel.stop @click.stop>
    <div class="hp-top">
      <button class="hp-glass" :disabled="leaving||posting" @click="exit"><ArrowLeft/>出门</button>
      <button class="hp-title hp-glass" :aria-expanded="panel==='zones'" @click="toggle('zones')"><House/><strong>{{ owner?'我的小屋':(resident.nickname||'邻居')+'的小屋' }}</strong><span>{{zones[zone]}} ▾</span></button>
      <button v-if="owner" class="hp-glass hp-accent" :disabled="leaving" @click="editing?closeTo('finish'):edit()">
        <Check v-if="editing"/><Hammer v-else/>{{ editing?'完成':'装修' }}
      </button>
      <button v-else-if="resident.canVisit" class="hp-glass hp-accent" @click="closeTo('visit')"><TreePine/>看树</button>
    </div>
    <div v-if="error" class="hp-glass hp-error" role="alert">
      <span>{{error}}</span>
      <button v-if="!conflict" @click="flush">重试</button>
      <button @click="reload">重新载入</button>
    </div>
    <div v-else-if="owner&&(editing||saving||dirty)" class="hp-status hp-glass" role="status">
      <CloudCheck/>{{saving?'保存中…':dirty?'等待保存':'已保存'}}
    </div>
    <div class="hp-bottom">
      <Transition name="hp-sheet" mode="out-in">
        <div v-if="panel" :key="panel" class="hp-sheet hp-glass" :class="'hp-'+panel">
          <div class="hp-head">
            <strong>{{titles[panel]}}</strong>
            <small v-if="panel==='items'">{{zones[zone]}} {{visible.length}} / 48 · 全屋 {{home.items.length}} / 96</small>
            <small v-if="panel==='photos'">只保留到离开小屋</small>
            <button aria-label="收起" @click="panel=''"><X/></button>
          </div>
          <template v-if="panel==='zones'||panel==='transfer'">
            <div class="hp-zones">
              <button v-for="(label,key) in zones" :key="key" :aria-pressed="key===zone" :disabled="key===zone&&panel==='transfer'"
                @click="panel==='transfer'?arrange('transfer',key):switchZone(key)">
                <span>{{label}}</span><small>{{home.items.filter(i=>roomOf(i)===key).length}} 件</small>
              </button>
            </div>
          </template>
          <template v-else-if="panel==='style'">
            <div class="hp-swatches">
              <button v-for="(color,i) in dyes" :key="i" :style="{backgroundColor:color}" :aria-label="dyeNames[i]"
                :aria-pressed="group.every(it=>(it.tint||0)===i)" @click="decorate({tint:i})">
                <span v-if="!i">原色</span><Check v-else-if="group.every(it=>(it.tint||0)===i)"/>
              </button>
            </div>
            <div class="hp-options">
              <button v-for="(name,i) in finishes" :key="name" :aria-pressed="group.every(it=>(it.finish||0)===i)" @click="decorate({finish:i})">{{name}}</button>
            </div>
          </template>
          <template v-else-if="panel==='items'">
            <div class="hp-strip hp-tabs" role="group" aria-label="家具分类">
              <button v-for="tab in sections" :key="tab" :aria-pressed="section===tab" @click="section=tab">{{tab}}</button>
            </div>
            <div class="hp-shelf" :key="section">
              <button v-for="kind in kinds" :key="kind" @click="place(kind)">
                <component :is="icons[kind]"/>{{catalogue[kind][0]}}<small>{{catalogue[kind][1]}}×{{catalogue[kind][2]}}</small>
              </button>
            </div>
          </template>
          <template v-else-if="panel==='inherit'">
            <p>选择同镇另一棵已入住的树。只复制家具和配色，房型、权限、来访记录和留言各自保留。</p>
            <div class="hp-strip" role="group" aria-label="选择旧屋">
              <button v-for="source in previousHouses" :key="source.tree" :disabled="readingHouse||leaving||conflict" @click="inherit(source)">
                <House/>{{source.label}}
              </button>
            </div>
            <p v-if="readingHouse" role="status">正在核对旧屋…</p>
            <button @click="panel='palette'"><ArrowLeft/>返回配色</button>
          </template>
          <template v-else-if="panel==='palette'">
            <div class="hp-strip hp-themes" role="group" aria-label="空间风格">
              <button v-for="(look,name) in themes" :key="name" :aria-pressed="activeTheme===name" @click="applyTheme(String(name))">
                <i aria-hidden="true" :style="{background:palette.paper[look.paper+1],borderColor:palette.roof[look.roof+1]}"/>{{name}}
              </button>
            </div>
            <div class="hp-strip hp-tabs" role="group" aria-label="单项配色">
              <button v-for="key in lookKeys" :key="key" :aria-pressed="selectedKey===key" @click="selectedKey=key">{{key==='paper'&&['yard','balcony'].includes(zone)?'围栏':palette[key][0]}}</button>
            </div>
            <div :key="selectedKey" class="hp-swatches">
              <button v-for="(color,i) in palette[selectedKey].slice(1)" :key="color" :style="{backgroundColor:color}"
                :aria-label="palette[selectedKey][0]+(i+1)" :aria-pressed="look[selectedKey]===i" @click="tint(i)">
                <Check v-if="look[selectedKey]===i"/>
              </button>
            </div>
            <p>{{zone==='ground'?'一层配色也会用于小屋外观和还没单独配色的空间。':'仅调整'+zones[zone]+'的配色。'}}</p>
            <button v-if="canInherit" class="hp-accent" @click="panel='inherit'"><House/>沿用旧屋装修</button>
          </template>
          <template v-else-if="panel==='privacy'">
            <p>谁可以进入小屋，查看装修和留言？</p>
            <div class="hp-options">
              <button v-for="(label,key) in privacy" :key="key" :aria-pressed="home.privacy===key" @click="access(key)">
                <Check v-if="home.privacy===key"/>{{label}}
              </button>
            </div>
            <p>小镇访客能看到建筑外观。各层和庭院的家具仅对可进屋的人开放。圣诞树沿用原来的访问设置。</p>
          </template>
          <template v-else-if="panel==='photos'">
            <img v-if="photos.length" class="hp-shot" :src="photos[photoIndex]" alt="小屋留影"/>
            <div class="hp-strip">
              <button class="hp-accent" @click="takePhoto"><Camera/>拍照</button>
              <a v-if="photos.length" :href="photos[photoIndex]" download="冬枝小屋.jpg"><Download/>保存</a>
              <button v-for="(photo,i) in photos" :key="i" :aria-label="'照片 '+(i+1)" :aria-pressed="photoIndex===i" @click="photoIndex=i">
                <img :src="photo" alt=""/>
              </button>
            </div>
          </template>
          <template v-else-if="panel==='visits'">
            <div class="hp-line"><strong>居民来访</strong><button class="hp-glass" :disabled="updatingVisits" @click="refreshVisits">{{updatingVisits?'更新中…':'刷新记录'}}</button></div>
            <p>保留最近进屋的 30 位居民，每人显示最近一次。</p>
            <div class="hp-list">
              <div v-for="v in home.visits" :key="v.slot" class="hp-line"><Footprints/>{{v.nickname}}<time>{{format(v.at)}}</time></div>
              <p v-if="!home.visits.length">还没有邻居来串门。</p>
            </div>
            <div v-if="home.npcVisits" class="hp-footsteps">
              <strong>门前足迹</strong>
              <p>小镇模拟人物只在门口停留，不会进屋。保留近 6 小时内最近 12 次足迹。</p>
              <div class="hp-list">
                <div v-for="visit in home.npcVisits" :key="visit.at" class="hp-line">
                  <PawPrint/>{{npcNames[visit.id]}}<time>{{format(visit.at/1000)}}</time>
                </div>
                <p v-if="!home.npcVisits.length">门前还没有留下足迹。</p>
              </div>
            </div>
          </template>
          <template v-else-if="panel==='notes'">
            <div class="hp-list">
              <article v-for="n in home.notes" :key="n.id">
                <div class="hp-line">
                  <strong>{{ n.nickname }}</strong><time>{{format(n.at)}}</time>
                  <button v-if="owner||mySlot===n.slot" :disabled="posting" aria-label="移除留言" @click="post(n.id)"><Trash2/></button>
                </div>
                <p>{{n.text}}</p>
              </article>
              <p v-if="!home.notes.length">还没有人写下第一句话。</p>
            </div>
            <form v-if="mySlot!==null" @submit.prevent="post()">
              <p>进屋的人都能读到留言，只保留最近 50 条。</p>
              <div class="hp-line">
                <input v-model="note" :disabled="posting" aria-label="留言内容" placeholder="留一句冬日问候…" maxlength="180"/>
                <button class="hp-accent" :disabled="!note.trim()||posting"><Send/>留言</button>
              </div>
              <small v-if="noteStatus" role="status">{{noteStatus}}</small>
            </form>
            <p v-else>加入这座小镇后就能留言。</p>
          </template>
        </div>
        <div v-else-if="seated" key="seated" class="hp-controls hp-glass">
          <span role="status"><Armchair/>坐在{{catalogue[seated.kind][0]}}上</span>
          <button class="hp-accent" @click="stand"><Footprints/>起身</button>
        </div>
        <div v-else-if="editing&&selected" key="chosen" class="hp-controls hp-glass">
          <strong>{{group.length>1?group.length+' 件':catalogue[selected.kind][0]}}</strong>
          <button :aria-pressed="multi" @click="multi=!multi">多选</button>
          <button v-if="group.length>1" @click="bundle">{{joined?'拆组':'组合'}}</button>
          <button @click="rotate"><RotateCw/>旋转</button>
          <button @click="arrange('copy')">复制</button>
          <button @click="toggle('style')">材质</button>
          <button @click="toggle('transfer')">搬到</button>
          <button @click="remove"><Trash2/>收起</button>
          <button aria-label="取消选择" @click="pick('')"><X/></button>
        </div>
      </Transition>
      <div v-if="editing" class="hp-controls hp-glass">
        <button aria-label="撤销" :disabled="!history.length||conflict" @click="restore()"><Undo2/></button>
        <button aria-label="重做" :disabled="!future.length||conflict" @click="restore(true)"><Redo2/></button>
        <button :aria-pressed="panel==='items'" @click="toggle('items')"><Sofa/>家具</button>
        <button :aria-pressed="panel==='palette'" @click="toggle('palette')"><Paintbrush/>配色</button>
        <button aria-label="访问权限" :aria-pressed="panel==='privacy'" @click="toggle('privacy')"><LockKeyhole/></button>
      </div>
      <div v-else class="hp-controls hp-glass">
        <button :aria-pressed="panel==='notes'" @click="toggle('notes')"><BookOpen/>留言簿</button>
        <button v-if="owner" :aria-pressed="panel==='visits'" @click="toggle('visits')"><Users/>来访</button>
        <button v-if="playing" class="hp-music" aria-label="暂停唱片" @click="music"><Disc3/></button>
        <button v-if="playing" class="hp-next" :aria-label="'下一首，正在播放'+records[disc].title" @click="nextDisc">{{ records[disc].title }}  ›</button>
        <button aria-label="照片墙" :aria-pressed="panel==='photos'" @click="toggle('photos')"><Camera/></button>
        <button v-if="owner" aria-label="访问权限" :aria-pressed="panel==='privacy'" @click="toggle('privacy')"><LockKeyhole/></button>
      </div>
    </div>
  </section>
</template>
