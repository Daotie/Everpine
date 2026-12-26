<script setup lang="ts">
import {computed,nextTick,onBeforeUnmount,onMounted,ref} from 'vue'
import {Pause,Play,Timer,Coins} from 'lucide-vue-next'
import BakeryBench from './BakeryBench.vue'
import BakeryStage from './BakeryStage.vue'
import {act,burnAt,buy,duration,equipment,goal,newShop,pairBonus,pairWindow,patience,readyAt,restore,shopKey,start,tick,type Action} from './bakery'
import {playNote} from './keyboard'

const props=defineProps<{slug:string,slot:number|null}>()
const emit=defineEmits<{mastered:[]}>()
const key=shopKey(props.slug,props.slot)
const shop=ref(newShop()),paused=ref(true),conflict=ref(false),temporary=ref(false)
const root=ref<HTMLElement>()
const f=computed(()=>shop.value.shift)
const bench=ref<InstanceType<typeof BakeryBench>>()
const selection=ref(-1)
// An upgrade is visual only until the player explicitly installs it.
const shownTools=computed(()=>shop.value.tools.map((v,i)=>v||(!f.value&&selection.value===i)))
const idleOvens=computed(()=>Array.from({length:shownTools.value[0]?2:1},()=>({recipe:-1,elapsed:0})))
const burnt=computed(()=>burnAt(shop.value))
const toast=ref('')
let toastTimer=0
function notify(text:string){
 toast.value=text
 clearTimeout(toastTimer)
 toastTimer=window.setTimeout(()=>toast.value='',2050)
}
let persisted:string|null=null,frame=0,last=0,savedAt=0
const voice=new AbortController()
function read(){
 selection.value=-1
 conflict.value=false
 temporary.value=false
 try{
  persisted=localStorage.getItem(key)
  shop.value=persisted===null?newShop():restore(persisted)
  if(shop.value.day>1)emit('mastered')
 }catch{
  // Never replace a save we cannot read, even when storage later becomes available.
  shop.value=newShop()
  temporary.value=true
 }
}
read()
function save(){
 if(temporary.value||conflict.value)return
 try{
  if(localStorage.getItem(key)!==persisted){
   paused.value=true
   conflict.value=true
   return
  }
  const data=JSON.stringify(shop.value)
  if(data!==persisted)localStorage.setItem(key,data)
  persisted=data
  savedAt=performance.now()
 }catch{temporary.value=true}
}
function moveFocus(){
 void nextTick(()=>{
  root.value?.focus({preventScroll:true})
  const sheet=root.value?.closest('.t-sheet')
  if(sheet)sheet.scrollTop=0
 })
}
function advance(now:number){
 if(paused.value||!f.value)return
 const dt=(now-last)/1000
 if(dt<=0)return
 last=now
 if(dt>2){pause();return}
 tick(shop.value,dt)
 if(!f.value){
  paused.value=true
  save()
  if(shop.value.report?.cleared&&!conflict.value)emit('mastered')
  moveFocus()
 }else if(now-savedAt>=2000)save()
}
function run(now:number){
 if(document.hidden)return pause()
 if(now-last>=50)advance(now)
 if(!paused.value)frame=requestAnimationFrame(run)
}
function resume(){
 if(!paused.value||conflict.value||document.hidden)return
 selection.value=-1
 if(!f.value)start(shop.value)
 toast.value=''
 paused.value=false
 last=performance.now()
 save()
 if(!paused.value)frame=requestAnimationFrame(run)
 moveFocus()
}
function pause(){
 if(paused.value)return
 paused.value=true
 cancelAnimationFrame(frame)
 save()
 moveFocus()
}
// After a counter swipe mobile browsers can omit the synthetic click.
// Release outside the button to cancel. Keep click for keyboard and mouse.
function pauseOnTouch(event:TouchEvent){
 const button=event.currentTarget as HTMLElement
 const touch=event.changedTouches[0]
 if(!touch||event.touches.length||event.changedTouches.length!==1)return
 if(event.cancelable)event.preventDefault()
 if(button.contains(document.elementFromPoint(touch.clientX,touch.clientY)))pause()
}
function escape(){
 if(selection.value>=0&&bench.value){bench.value.cancel();return true}
 if(paused.value)return false
 pause()
 return true
}
defineExpose({escape})
function input(action:Action,i=0,target?:number){
 if(paused.value||!f.value)return
 advance(performance.now())
 const current=shop.value.shift
 if(paused.value||!current)return
 const earned=act(shop.value,action,i,target)
 if(earned)void playNote(5,voice.signal)
 if(action==='serve'||action==='return'||action==='oven'&&current.golden)notify(current.tip)
 else toast.value=''
 save()
}
function improve(i:number){
 if(conflict.value||f.value||selection.value!==i||shop.value.tools[i]||shop.value.coins<equipment[i].price)return
 buy(shop.value,i)
 save()
 if(!conflict.value)void playNote(7,voice.signal)
}
function visibility(){if(document.hidden)pause()}
function changed(e:StorageEvent){
 if(!temporary.value&&(e.key===key||e.key===null)&&e.newValue!==persisted){
  conflict.value=true
  pause()
 }
}
onMounted(()=>{
 document.addEventListener('visibilitychange',visibility)
 window.addEventListener('pagehide',pause)
 window.addEventListener('storage',changed)
 moveFocus()
})
onBeforeUnmount(()=>{
 cancelAnimationFrame(frame)
 clearTimeout(toastTimer)
 voice.abort()
 if(!paused.value)save()
 document.removeEventListener('visibilitychange',visibility)
 window.removeEventListener('pagehide',pause)
 window.removeEventListener('storage',changed)
})
</script>
<template>
 <section class="bake" :class="{working:!paused,inspecting:selection>=0}" aria-label="麦香面包店经营" ref="root" tabindex="-1">
  <p class="warning" v-if="temporary" role="status">无法使用本机存档。本次经营只保留到离开面包店。</p>
  <div v-if="conflict" class="ledger">
   <p role="alert">另一页更新了这家店，当前操作已暂停。载入本机记录后可以继续。</p>
   <button @click="read">载入最新记录</button>
  </div>
  <template v-else>
   <div class="shift">
    <strong>第 {{shop.day}} 天</strong>
    <template v-if="f">
     <span :class="{urgent:f.time<12}"><Timer/>{{Math.ceil(f.time)}} 秒</span>
     <span>出餐 {{f.served}} / {{goal(shop)}}</span>
     <span><Coins/>+{{f.earnings}} 币</span>
     <span v-if="f.chain>1" class="chain">{{f.chain}} 连单</span>
     <button v-if="!paused" aria-label="暂停营业" @touchend="pauseOnTouch" @click="pause"><Pause/></button>
    </template>
    <template v-else><span>最高 {{shop.record}} 单</span><strong>{{shop.coins}} 松果币</strong></template>
   </div>
   <div class="worktop">
    <div class="window">
    <BakeryStage :tools="shownTools" :ovens="f?.ovens??idleOvens" :ready-at="readyAt" :burn-at="burnt"
     :orders="f?.orders??[]" :plate="f?.plate??-1" :topping="f?.topping??-1" :drink="!!f?.drink" :cups="f?.cups" :brewing="f?.brewing" :paused="paused"
     :patience="patience(shop)" :earnings="f?.earnings??0" :first="shop.day===1&&!f?.served"
     :message="toast" @act="input" @notice="notify"/>
    </div>
    <BakeryBench v-if="!f" ref="bench" :tools="shop.tools" :coins="shop.coins" :selection="selection" @preview="selection=$event" @install="improve"/>
   </div>
   <div class="menu" v-if="!f||paused">
    <div v-if="shop.report" class="ledger receipt" role="status">
     <strong>第 {{shop.report.day}} 天 · {{shop.report.cleared?'达标，明天继续！':'还差 '+(goal(shop)-shop.report.served)+' 单，收益已保留'}}</strong>
     <span>出餐 {{shop.report.served}} 单 · 最长连单 {{shop.report.best}} · 超时 {{shop.report.lost}} · 烤焦 {{shop.report.burnt}} · 收入 {{shop.report.earnings}} 币</span>
    </div>
    <div class="brief">
     <strong>{{f?'已暂停，烤箱和客人都会等你':'今天的目标'}}</strong>
     <p>{{duration}} 秒内送出 {{goal(shop)}} 单。烤好后 2 秒内取出，送达多赚 2 币。烤焦或客人离开会中断连单。</p>
     <p v-if="shop.day>=2" class="pair-info">同行客人的两份餐在 {{pairWindow}} 秒内先后送达，另得 {{pairBonus}} 币。</p>
     <p>把面包拖进烤箱，烤好拖到盘里。蘸酱在面包上划一下，再把餐点递给客人。点奶锅煮可可，再把杯子拖到盘里。</p>
    </div>
    <button class="primary" @click="resume"><Play/>{{f?'继续营业':shop.report&&!shop.report.cleared?'再试一天':'开始营业'}}</button>
    <p class="fine">也可依次点选物件和目标，或用 Tab 和回车操作。<template v-if="!temporary">进度保存在这台设备上。</template></p>
   </div>
  </template>
 </section>
</template>
<style>
/* The station occupies the sheet during a shift. Pause restores the town navigation. */
.t-game .t-sheet.t-bakery:has(.working){
 width:min(1220px,100vw,calc((100dvh - 60px) * 2.08));max-height:100dvh;
 padding:0;gap:0;overflow:hidden;border:0;border-radius:20px;
}
.t-game .t-sheet.t-bakery:has(.working)>header{display:none}
.t-game .t-scrim:has(.working){background:#102527f2}
@media(max-width:700px),(max-height:540px){
 .t-game .t-sheet.t-bakery:has(.working){border-radius:0}
}
</style>
<style scoped>
.bake{--wheat:#ffdfa3;display:grid;grid-template-columns:minmax(0,1fr);gap:10px;min-width:0;outline:none;color:#fcf1da;font-size:14px}
.shift,.shift span{display:flex;align-items:center;gap:6px;min-width:0}
.shift{min-height:32px;justify-content:space-between;font-variant-numeric:tabular-nums;white-space:nowrap;gap:4px}
.shift strong,.brief strong,.ledger strong,.shift svg{color:var(--wheat)}
.worktop{position:relative;display:grid;min-width:0;min-height:0;gap:7px;--counter-height:clamp(180px,35dvh,350px)}
.window{border-radius:16px;overflow:hidden;background:#594038;height:var(--counter-height)}
.menu,.brief,.ledger{display:grid;gap:8px}
.brief p,.fine,.receipt span{color:#d2e0e9;font-size:13px;line-height:1.55}
.bake .fine{text-align:center;font-size:12px}
.t-game .t-sheet .bake .menu button{min-width:0!important;min-height:44px;padding:5px 9px;gap:5px;line-height:1.35;font-size:14px;border-radius:13px}
.t-game .t-sheet .bake .shift button{width:44px;border-radius:50%;height:42px}
.t-game .t-sheet .bake .menu .primary{background:var(--wheat)!important;color:#3e281b;font-weight:650;border-radius:28px;min-height:48px;font-size:16px}
.bake .brief .pair-info,.shift .chain{color:#a1e5d1}
.bake span.urgent,.warning{color:#ffb6a0}
.bake.working{gap:0;height:min(100dvh,840px,calc(167vw + 84px));grid-template-rows:auto minmax(0,1fr);padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);background:#173839}
.working:has(.warning){grid-template-rows:auto auto minmax(0,1fr)}
.working .warning{font-size:12px;text-align:center}
.working .window{height:auto;min-height:0;border-radius:0}
.working .shift{padding:3px 1.5% 3px 3%;font-size:clamp(13px,1.6vw,18px);font-weight:600;background:#123337}
@media(max-width:540px),(max-height:730px){
 .bake,.menu,.brief{gap:5px}
 .bake,.t-game .t-sheet .bake .menu button{font-size:12px}
 .t-game .t-sheet .bake .menu button{padding-inline:4px!important;gap:3px}
}
@media(max-width:450px){.working .shift .chain,.working .shift svg:not(button svg){display:none}}
@media(max-height:680px) and (orientation:landscape){
 .bake:not(.working){grid-template-columns:minmax(0,4fr) minmax(0,5fr);column-gap:12px;align-items:start}
 .bake:not(.working) .menu{grid-column:2;grid-row:1/span 2}
 .bake:not(.working) .worktop{--counter-height:clamp(156px,50dvh,285px)}
 .bake.inspecting .worktop{display:contents}
 .bake.inspecting .window{position:relative;grid-area:2/1;height:clamp(156px,50dvh,285px)}
 .bake.inspecting .menu{grid-area:3/1/4/-1}
 .bake.inspecting :deep(.bench){position:relative;grid-area:2/1;height:clamp(156px,50dvh,285px)}
 .bake.inspecting :deep(.fitting){grid-area:1/2/3/3;align-self:center;gap:8px;flex-wrap:wrap}
 .bake.inspecting :deep(.fitting>div){min-width:100%;gap:3px}
 .warning{grid-column:1/-1}
 .bake.inspecting:has(.warning) .warning{grid-row:4}
}
@media(max-height:450px){
 .working .shift{padding-block:0;font-size:13px}
 .t-game .t-sheet .working .shift button{height:36px;min-height:36px}
}
</style>
