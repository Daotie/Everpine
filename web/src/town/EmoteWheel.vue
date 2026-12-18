<script setup lang="ts">
import {onMounted,ref,computed} from 'vue'
import {faceStyles} from './wardrobe'

const props=defineProps<{face:number}>()
const emit=defineEmits<{choose:[index:number],close:[]}>()
const page=ref(Math.floor(props.face/4))
const faces=computed(()=>faceStyles.slice(page.value*4,page.value*4+4).map(f=>f.name))
function cycle(d:number){
 if(pointer!==undefined||done)return
 page.value=(page.value+d+5)%5
 hot.value=page.value===Math.floor(props.face/4)?props.face%4:0
 pane.value?.focus({preventScroll:true})
}
const pane=ref<HTMLElement>(),ring=ref<HTMLElement>()
const hot=ref(props.face%4)
let pointer:number|undefined,done=false

// The sectors start at twelve o'clock and run clockwise. Use CSS coordinates
// for both captured drags and mouse movement forwarded by the launch button.
function track(x:number,y:number){
 const box=ring.value?.getBoundingClientRect()
 if(!box||!box.width||done)return
 const dx=x-box.left-box.width/2,dy=y-box.top-box.height/2
 const r=Math.hypot(dx,dy)*2/box.width
 if(r<.34){hot.value=-1;return}
 const angle=Math.atan2(dx,-dy)
 if(hot.value>=0&&pointer!==undefined){
  const delta=angle-hot.value*Math.PI/2
  if(Math.abs(Math.atan2(Math.sin(delta),Math.cos(delta)))<.84)return
 }
 hot.value=(Math.round(angle*2/Math.PI)+4)%4
}
function choose(index:number){
 if(done)return
 done=true
 if(index<0)emit('close')
 else emit('choose',page.value*4+index)
}
function finish(x:number,y:number){
 track(x,y)
 choose(hot.value)
}
defineExpose({track,finish})
function down(e:PointerEvent){
 if(e.button!==0||pointer!==undefined||done)return
 const box=ring.value!.getBoundingClientRect()
 if(Math.hypot(e.clientX-box.left-box.width/2,e.clientY-box.top-box.height/2)>box.width/2){
  choose(-1)
  return
 }
 try{pane.value!.setPointerCapture(e.pointerId)}catch{return}
 pointer=e.pointerId
 track(e.clientX,e.clientY)
}
function move(e:PointerEvent){
 if(pointer===e.pointerId||pointer===undefined&&e.pointerType==='mouse'&&!e.buttons)track(e.clientX,e.clientY)
}
function up(e:PointerEvent){
 if(e.pointerId!==pointer)return
 pointer=undefined
 finish(e.clientX,e.clientY)
}
function cancel(e:PointerEvent){
 if(e.pointerId===pointer)choose(-1)
}
function key(e:KeyboardEvent){
 if(e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return
 const i=['ArrowUp','ArrowRight','ArrowDown','ArrowLeft'].indexOf(e.key)
 if(e.key==='PageUp'||e.key==='PageDown')cycle(e.key==='PageUp'?-1:1)
 else if(i>=0)hot.value=i
 else if(e.key==='Escape'||e.key==='Tab'){if(!e.repeat)choose(-1)}
 else if(e.key==='Enter'||e.key===' ')choose(hot.value)
 else return
 e.preventDefault()
}
onMounted(()=>pane.value?.focus({preventScroll:true}))
</script>

<template>
 <div ref="pane" class="emote-wheel" role="dialog" aria-modal="true" aria-label="表情轮盘" tabindex="-1"
  @contextmenu.prevent @keydown.stop="key" @pointerdown.prevent.stop="down" @pointermove.stop="move"
  @pointerup.stop="up" @pointercancel="cancel" @lostpointercapture="cancel">
  <div ref="ring" class="ew-ring">
   <svg class="ew-dial" viewBox="0 0 300 300" aria-hidden="true">
    <circle cx="150" cy="150" r="148" fill="#102c42" fill-opacity=".72"/>
    <circle cx="150" cy="150" r="145" stroke="#ffe0a2" stroke-opacity=".46" fill="none" stroke-dasharray="1 6.59"/>
    <g v-for="(label,i) in faces" :key="label" :transform="'rotate('+i*90+' 150 150)'">
     <path class="ew-petal" :class="{hot:hot===i}" d="M56 52 A136 136 0 0 1 244 52 L185 111 A52 52 0 0 0 115 111 Z"/>
     <path v-if="face===page*4+i" d="M129 11 Q150 8 171 11" fill="none" stroke="#ffdc90" stroke-width="4" stroke-linecap="round"/>
     <path d="M49 49 l6 1 -1 5 -6 -1 Z" fill="#fff3cd"/>
    </g>
   </svg>
   <button v-for="(label,i) in faces" :key="label" class="ew-option" type="button" tabindex="-1"
    :class="['at-'+i,{hot:hot===i}]" :aria-label="label" :aria-pressed="face===page*4+i" @click.stop="choose(i)">
    <span v-if="page" class="ew-icon" aria-hidden="true">{{faceStyles[page*4+i].icon}}</span>
    <svg v-else viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke="#503729" stroke-linecap="round" stroke-width="2.6">
     <circle cx="24" cy="24" r="21" fill="#edaa5b" stroke="#ffe4ae" stroke-width="1.5"/>
     <circle cx="24" cy="22.5" r="19.3" stroke="none" fill="#ffda91"/>
     <path d="M13 13 Q17 9 23 9" stroke="#fff1cd" stroke-width="3"/>
     <path d="M10 28h4m20 0h4" stroke="#ed8e69" stroke-width="4"/>
     <path v-if="i===1" d="M12 24Q16 16 20 24M28 24Q32 16 36 24"/>
     <path v-else-if="i===3" d="M16 20v4M35 19l-6 3 6 2"/>
     <path v-else d="M16 20v4M32 20v4"/>
     <ellipse v-if="i===2" cx="24" cy="32" rx="3" ry="4" fill="#51362b" stroke-width="1.5"/>
     <path v-else-if="i===1" d="M17 29Q24 31 31 29Q24 42 17 29Z" fill="#a65140" stroke-width="1.5"/>
     <path v-else d="M18 30Q24 36 30 30"/>
    </svg>
    <span>{{label}}</span>
   </button>
   <button class="ew-hub" aria-label="取消选择" type="button" tabindex="-1" @click.stop="choose(-1)">
    <b aria-live="polite">{{hot<0?'取消':faces[hot]}}</b>
    <span>{{hot<0?'松手关闭':hot+page*4===face?'当前表情':'确认切换'}}</span>
   </button>
  </div>
  <nav class="ew-pages" aria-label="表情分页" @pointerdown.stop @pointermove.stop>
   <button tabindex="-1" aria-label="上一组表情" @click="cycle(-1)">‹</button><span aria-live="polite">{{page+1}} / 5</span><button tabindex="-1" aria-label="下一组表情" @click="cycle(1)">›</button>
  </nav>
  <p class="ew-help"><span>方向键选择 · PgUp / PgDn 翻页 · Enter 确认</span><span>点选表情，或滑动后松手</span></p>
 </div>
</template>

<style scoped>
.emote-wheel{
 position:absolute;inset:0;z-index:42;display:grid;place-items:center;outline:none;
 --size:min(350px,88vw,80vh);--size:min(350px,88vw,80dvh);
 background:radial-gradient(circle,#11283a35,#06192d96);color:#fff3d3;
 touch-action:none;overscroll-behavior:contain;user-select:none;-webkit-touch-callout:none;
 -webkit-tap-highlight-color:transparent
}
.ew-pages{position:absolute;top:calc(50% - var(--size)/2 - 54px);display:flex;align-items:center;gap:14px;padding:2px;background:#10293dd9;border-radius:26px;font-size:13px}
.ew-pages button{padding:0!important;min-width:44px!important;height:44px;font-size:26px}
.ew-icon{font-size:clamp(26px,calc(var(--size)*.12),44px);line-height:1.15}
.ew-option.hot .ew-icon{transform:scale(1.13)}
@media(max-height:565px) and (orientation:landscape){.ew-pages{top:50%;left:calc(50% + var(--size)/2 + 5px);translate:0 -50%;flex-direction:column}}
@media(max-height:565px) and (orientation:portrait){.emote-wheel{--size:min(70dvh,85vw)}}
.ew-ring{position:relative;width:var(--size);height:var(--size);border-radius:50%;box-shadow:0 12px 40px #03142666;backdrop-filter:blur(10px)}
.emote-wheel svg.ew-dial{position:absolute;inset:0;width:100%;height:100%;stroke-width:1}
.ew-petal{fill:#254761;fill-opacity:.82;stroke:#dbeefe47;stroke-linejoin:round;transition:fill .1s,stroke .1s}
.ew-petal.hot{fill:#905e35;stroke:#ffdd97;stroke-width:2}
.emote-wheel .ew-ring button{
 position:absolute;translate:-50% -50%;width:30%;height:30%;min-width:0;min-height:0;
 padding:0;gap:3px;flex-direction:column;box-shadow:none;background:none;backdrop-filter:none;
 border:none;color:#f0f5ff;font-size:clamp(12px,calc(var(--size)*.044),15px);line-height:1.25
}
.at-0{left:50%;top:19%}.at-1{left:81%;top:50%}.at-2{left:50%;top:81%}.at-3{left:19%;top:50%}
.emote-wheel .ew-option svg{
 height:51%;width:51%;stroke-width:2.6;transition:transform .13s ease-out;
 filter:drop-shadow(0 3px 2px #0e23365e)
}
.emote-wheel .ew-option.hot svg{transform:translateY(-3%) scale(1.13)}
.emote-wheel .ew-option.hot span{font-weight:600;color:#fff4d5}
.emote-wheel .ew-ring button.ew-hub{
 width:32%;height:32%;left:50%;top:50%;background:#10283ee6;border:1px solid #ffe6b35c;
 border-radius:50%;box-shadow:inset 0 2px 6px #ffffff13;color:#ffe1a0
}
.ew-hub span{font-size:11px;color:#c3d6e5}
.ew-help{position:absolute;top:calc(50% + var(--size)/2 + 11px);margin:0;padding:7px 15px;border-radius:22px;background:#10293dd9;font-size:12px}
.ew-help span+span{display:none}
@media(pointer:coarse){.ew-help span:first-child{display:none}.ew-help span+span{display:inline}}
@media(max-height:460px){.ew-help{display:none}}
@media(prefers-reduced-motion:no-preference){
 .emote-wheel{animation:wheel-appear .16s ease-out}
 .ew-dial{animation:wheel-turn .21s cubic-bezier(.15,.83,.3,1)}
 .ew-option svg{animation:wheel-appear .16s ease-out}
}
@keyframes wheel-appear{from{opacity:0}}
@keyframes wheel-turn{from{transform:scale(.88) rotate(-8deg)}}
</style>
