<script setup lang="ts">
import {computed,nextTick,onBeforeUnmount,onMounted,ref} from 'vue'
import {Check,Wrench,X} from 'lucide-vue-next'
import {equipment} from './bakery'

const props=defineProps<{tools:boolean[],coins:number,selection:number}>()
const emit=defineEmits<{preview:[number],install:[number]}>()
const tool=computed(()=>equipment[props.selection])
const installed=computed(()=>props.tools[props.selection])
const missing=computed(()=>tool.value?tool.value.price-props.coins:0)
const targets=ref<HTMLButtonElement[]>([])
const grip=ref<{x:number,y:number,over:boolean}>()
let pointer:{id:number,x:number,y:number,slot:number}|undefined
let dragged=false

function choose(slot:number){
 reset()
 emit('preview',slot===props.selection?-1:slot)
}
function cancel(){
 const old=props.selection
 reset()
 emit('preview',-1)
 void nextTick(()=>targets.value.find(el=>el.dataset.station===String(old))?.focus({preventScroll:true}))
}
function place(){
 if(!tool.value||installed.value||missing.value>0)return
 emit('install',props.selection)
 void nextTick(()=>targets.value.find(el=>el.dataset.station===String(props.selection))?.focus({preventScroll:true}))
}
function start(e:PointerEvent){
 if(!e.isPrimary||e.button!==0||pointer)return
 dragged=false
 pointer={id:e.pointerId,x:e.clientX,y:e.clientY,slot:props.selection}
 const el=e.currentTarget as HTMLElement
 el.setPointerCapture(e.pointerId)
}
function move(e:PointerEvent){
 const p=pointer
 if(!p||e.pointerId!==p.id)return
 const x=e.clientX,y=e.clientY
 if(!dragged&&Math.hypot(x-p.x,y-p.y)<7)return
 dragged=true
 const target=document.elementFromPoint(x,y)?.closest<HTMLElement>('[data-station]')
 grip.value={x,y,over:target?.dataset.station===String(p.slot)}
}
function end(e:PointerEvent){
 if(pointer?.id!==e.pointerId)return
 move(e)
 const drop=grip.value?.over&&props.selection===pointer.slot
 pointer=undefined
 grip.value=undefined
 if(drop)place()
}
function reset(){
 if(pointer)dragged=true
 pointer=undefined
 grip.value=undefined
}
function activate(e:MouseEvent){
 // A captured pointer can emit a click after a drag ended away from the workbench.
 if(e.detail===0||!dragged)place()
}
onMounted(()=>{
 window.addEventListener('blur',reset)
 window.addEventListener('resize',reset)
 document.addEventListener('visibilitychange',reset)
})
onBeforeUnmount(()=>{
 window.removeEventListener('blur',reset)
 window.removeEventListener('resize',reset)
 document.removeEventListener('visibilitychange',reset)
})
defineExpose({cancel})
</script>
<template>
 <div class="bench" role="group" aria-label="柜台设备升级">
  <button v-for="(item,i) in equipment" :key="i" ref="targets" class="spot"
   :data-station="i" :style="{left:[16,46,84][i]+'%'}" :aria-pressed="selection===i"
   :aria-label="item.name+'，'+(tools[i]?'已安装':'预览升级，'+item.price+' 松果币')"
   :class="{fitted:tools[i],aimed:grip?.over&&selection===i}"
   @click="choose(i)">
   <span>{{item.name}}<small><Check v-if="tools[i]"/>{{tools[i]?'已安装':item.price+' 币'}}</small></span>
   <i aria-hidden="true"/>
  </button>
 </div>
 <div v-if="tool" class="fitting" role="group" aria-label="设备预览">
  <div role="status">
   <strong>{{tool.name}} · {{installed?'已安装':'预览'}}</strong>
   <span>{{selection===1?'烤好后可等 10 秒再取，比原来多 4 秒':tool.help}}</span>
   <span v-if="!installed">{{missing>0?'还差 '+missing+' 松果币':'拖扳手到亮起处，或点安装'}}</span>
  </div>
  <button v-if="!installed&&missing<=0" class="wrench" :aria-label="'安装'+tool.name+'，花费 '+tool.price+' 松果币'"
   @pointerdown="start" @pointermove="move" @pointerup="end" @pointercancel="reset" @lostpointercapture="reset"
   @contextmenu.prevent @dragstart.prevent @click="activate">
   <Wrench/>安装<br>{{tool.price}} 币
  </button>
  <button class="dismiss-tool" :aria-label="installed?'收起设备说明':'取消预览'" @click="cancel"><X/></button>
  <Teleport to="body">
   <Wrench v-if="grip" class="floating-tool" :style="{left:grip.x+'px',top:grip.y+'px'}"/>
  </Teleport>
 </div>
 <p v-else class="instruction"><Wrench/>点柜台上的设备{{tools.every(Boolean)?'查看效果':'预览升级'}}</p>
</template>
<style scoped>
.bench{position:absolute;inset:0 0 auto;height:var(--counter-height);pointer-events:none;user-select:none;container-type:size}
.t-game .t-sheet .bench button.spot{
 position:absolute;top:11%;height:62%;width:29%;translate:-50% 0;align-items:center;justify-content:flex-start;flex-direction:column;
 gap:0;min-width:0!important;padding:0!important;background:transparent!important;pointer-events:auto;
 box-shadow:none!important;border-radius:12px;transition:none;touch-action:pan-y;
}
.t-game .bench .spot span{
 position:relative;display:grid;place-items:center;gap:2px;max-width:100%;padding:5px clamp(4px,1.3cqw,14px);
 border:1px solid #edc27a;background:#523226;color:#ffefcf;border-radius:8px;
 font:600 clamp(11px,3.8cqw,14px)/1.2 "Microsoft YaHei",sans-serif;box-shadow:0 3px 0 #38281b;
}
.spot small{display:flex;align-items:center;gap:2px;color:#ffdb88;font:500 clamp(11px,3cqw,13px)/1.1 "Microsoft YaHei",sans-serif}
.spot small svg{width:12px;height:12px}
.spot span:after{content:'';position:absolute;top:100%;border:6px solid transparent;border-top-color:#edc27a;left:calc(50% - 6px)}
.t-game .bench .spot.fitted span{background:#154c44;border-color:#94e1c4}
.spot.fitted small{color:#bcf7da}
.spot i{position:absolute;inset:47% 0 0;border-radius:16px}
.t-game .bench .spot[aria-pressed=true] span{background:#ffe5a7;color:#412616}
.t-game .bench .spot[aria-pressed=true] small{color:#573013}
.spot[aria-pressed=true] i,.spot:focus-visible i,.spot:hover i{box-shadow:inset 0 0 0 2px #ffe7a4,0 0 12px #ffd97b96}
.spot[aria-pressed=true].aimed i{background:#67f8bf40;box-shadow:inset 0 0 0 3px #8ffcd5}
.t-game .bench .spot:focus-visible{outline:2px dashed #fff8cc;outline-offset:1px}
.fitting,.instruction{display:flex;align-items:center;gap:7px;line-height:1.45;font-size:13px;color:#ffe7bd}
.instruction{justify-content:center}
.instruction svg{width:16px;height:16px}
.fitting>div{flex:1;display:grid;font-size:12px;color:#d4e5e9}
.fitting strong{font-size:14px;color:#ffdfa3}
.t-game .fitting button{min-width:44px;min-height:44px;padding:4px;line-height:1.3}
.t-game .fitting button.wrench{font-weight:600;touch-action:none;user-select:none;cursor:grab;color:#382214;background:#ffe0a2!important;border-radius:10px;padding:6px 10px}
.floating-tool{position:fixed;z-index:2147483647;width:46px;height:46px;color:#fff4cf;filter:drop-shadow(1px 2px 2px #301605);translate:-40% -60%;pointer-events:none}
@media(prefers-reduced-motion:no-preference){
 .spot[aria-pressed=true].fitted i{animation:fit .5s ease-out}
 @keyframes fit{from{transform:scale(.8);background:#8ffcd5bb}to{transform:scale(1);background:transparent}}
}
@container (height<200px){
 .t-game .t-sheet .bench button.spot{top:5%;height:68%}
 .t-game .bench .spot span{font-size:11px;padding:3px 2px;white-space:nowrap}
}
</style>
