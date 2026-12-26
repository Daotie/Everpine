<script setup lang="ts">
import {computed,onMounted,onBeforeUnmount,ref,watch} from 'vue'
import {DirectionalLight,HemisphereLight,Scene,WebGLRenderer} from 'three'
import {dispose} from './atmosphere'
import {bakeryModels} from './bakeryModels'
import {bread,spreads,pairBonus,type Action} from './bakery'
import {useHands,type CounterState} from './bakeryHands'
import BakeryIcon from './BakeryIcon.vue'

const props=defineProps<CounterState>()
const canvas=ref<HTMLCanvasElement>()
const unavailable=ref(false)
const emit=defineEmits<{act:[action:Action,i?:number,target?:number],notice:[text:string]}>()
const {down,move,up,tap,interrupted,cancel,confirm,drag,selected,over,visual,hint,tray}=useHands(props,
 (action,i,target)=>{
  if(action==='serve')handoff=guestX(props.orders.findIndex(o=>o.id===i))
  emit('act',action,i,target)
 },text=>emit('notice',text))
const station=[...bread,...spreads,'回收桶'].map((label,i)=>({label,id:i<3?'dough-'+i:i<6?'jam-'+(i-3):'bin'}))
const guestX=(i:number)=>50+28*((props.orders[i]?.seat??1)-1)
const next=computed(()=>{
 if(!props.first||selected.value||props.paused||!props.orders.length)return
 const order=props.orders[0]
 if(props.plate<0){
  const slot=props.ovens.findIndex(o=>o.recipe>=0)
  if(slot===-1)return [(order.recipe+.5)*100/7,84,16,props.ovens.length===2?49:56]
  if(props.ovens[slot].elapsed>=props.readyAt&&props.ovens[slot].elapsed<props.burnAt)return [16,props.ovens.length===2?49+14*slot:56,46,58]
 }else if(props.plate!==order.recipe)return
 else if(props.topping!==order.topping)return [(order.topping+3.5)*100/7,84,46,58]
 else if(props.drink===order.drink)return [46,58,guestX(0),25]
})
const reward=ref<{amount:number,x:number}>()
watch(()=>props.earnings,(n,old)=>{
 if(n>old)reward.value={amount:n-old,x:handoff}
})
let handoff=50
function keyboard(e:MouseEvent){
 if(e.detail===0)tap((e.target as Element).closest<HTMLElement>('[data-item]')?.dataset.item||'')
}
function ovenText(i:number){
 const o=props.ovens[i]
 if(o.recipe<0)return '烤箱'
 if(o.elapsed>=props.burnAt)return '烤焦 · 清理'
 if(o.elapsed<props.readyAt)return '烤制 '+Math.ceil(props.readyAt-o.elapsed)+'s'
 return (o.elapsed<props.readyAt+2?'★ ':'')+'取出 '+Math.ceil(props.burnAt-o.elapsed)+'s'
}
let release:(()=>void)|undefined

onMounted(()=>{
 const el=canvas.value!
 const scene=new Scene()
 let renderer:WebGLRenderer
 const small=navigator.hardwareConcurrency<=4
 try{
  renderer=new WebGLRenderer({canvas:el,antialias:!small,powerPreference:'low-power'})
 }catch{
  unavailable.value=true
  return
 }
 const sun=new DirectionalLight(0xffefd7,2.4),sky=new DirectionalLight(0xbdeaff,1.6)
 sun.position.set(-4,7,5)
 sky.position.set(3,5,-5)
 const model=bakeryModels()
 let camera=model.resize(el.clientWidth/Math.max(1,el.clientHeight))
 scene.add(sun,sky,new HemisphereLight(0xfffaff,0xffccb2,1.7),model.root)
 renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,small?1:1.75))
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 let visible=false,frame=0,last=0,time=0
 function queue(){
  if(!frame&&visible&&!document.hidden&&!unavailable.value)frame=requestAnimationFrame(draw)
 }
 function draw(now:number){
  frame=0
  if(!visible||document.hidden||unavailable.value)return
  const motion=!reduced.matches&&!props.paused
  if(motion&&!drag.value&&last&&now-last<(small?65:32)){queue();return}
  const dt=last?Math.min((now-last)*.001,.1):0
  last=now
  if(motion)time+=dt
  model.update(props,time,motion?dt:0,reduced.matches,drag.value)
  renderer.render(scene,camera)
  if(motion)queue()
 }
 const size=new ResizeObserver(()=>{
  if(!el.clientWidth||!el.clientHeight)return
  cancel()
  camera=model.resize(el.clientWidth/el.clientHeight)
  renderer.setSize(el.clientWidth,el.clientHeight,false)
  queue()
 })
 const seen=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;queue()})
 size.observe(el)
 seen.observe(el)
 // Stay idle when paused. Reduced motion only needs a new frame at a visible change.
 watch(()=>[drag.value?.x,drag.value?.y,props.paused,props.tools?.join(','),props.ovens.length,props.drink,props.plate,props.topping,props.brewing?1:0,props.cups,
  ...props.ovens.flatMap(o=>[o.recipe,o.elapsed>=props.burnAt?'burnt':o.elapsed>=props.readyAt?'ready':'raw']),
  ...props.orders.map(o=>o.id)].join('/'),queue)
 function lost(){cancel();unavailable.value=true}
 el.addEventListener('webglcontextlost',lost)
 reduced.addEventListener('change',queue)
 document.addEventListener('visibilitychange',queue)
 release=()=>{
  cancelAnimationFrame(frame)
  seen.disconnect()
  size.disconnect()
  el.removeEventListener('webglcontextlost',lost)
  reduced.removeEventListener('change',queue)
  document.removeEventListener('visibilitychange',queue)
  dispose(scene)
  renderer.dispose()
  if(!renderer.getContext().isContextLost())renderer.forceContextLoss()
 }
})
onBeforeUnmount(()=>{cancel();release?.()})
</script>
<template>
 <div class="workshop" :class="{preview:paused}" :data-gear="tools?.map(v=>Number(v)).join('')">
  <div class="counter" :class="{flat:unavailable,carrying:!!drag}" @pointerdown="down" @pointermove="move" @pointerup="up"
   @pointercancel="interrupted" @lostpointercapture="interrupted" @click="keyboard" @contextmenu.prevent @dragstart.prevent>
   <canvas v-show="!unavailable" class="bakery-stage" ref="canvas" aria-hidden="true"/>
   <div class="props" :inert="paused||confirm">
    <button v-for="(guest,i) in orders" :key="guest.id" :data-item="'guest-'+guest.id" :data-order="guest.id"
     class="prop ticket" :class="[visual('guest-'+guest.id),{urgent:guest.left<7}]"
     :style="{left:guestX(i)+'%'}"
     :aria-label="'递给第 '+(i+1)+' 位客人，'+bread[guest.recipe]+'、'+spreads[guest.topping]+(guest.drink?'、可可':'')">
     <span class="bubble">
      <span class="icons">
       <BakeryIcon :name="'dough-'+guest.recipe"/><BakeryIcon :name="'jam-'+guest.topping"/><BakeryIcon v-if="guest.drink" name="cup"/>
      </span>
      <span class="request">{{bread[guest.recipe]}} · {{spreads[guest.topping]}}<b v-if="guest.drink"> + 可可</b></span>
      <i><i :style="{transform:'scaleX('+guest.left/patience+')'}"/></i>
      <span class="pair" v-if="guest.pair">{{guest.bonusLeft?'+'+pairBonus+'币 · '+Math.ceil(guest.bonusLeft)+'秒':'同行'}}</span>
      <span class="seconds" v-if="guest.left<7">{{Math.ceil(guest.left)}}s</span>
     </span>
     <BakeryIcon v-if="unavailable" class="standin" :name="'guest-'+(guest.id-1)%3"/>
    </button>
    <button v-for="(stationary,i) in ovens" :key="i" :data-item="'oven-'+i" class="prop oven"
     :class="[visual('oven-'+i),{ready:stationary.elapsed>=readyAt&&stationary.elapsed<burnAt,charred:stationary.elapsed>=burnAt,double:ovens.length===2}]"
     :aria-label="(i+1)+' 号烤箱 '+(bread[stationary.recipe]||'空')+' '+ovenText(i)"
     :style="{top:(ovens.length===2?42+i*14:42)+'%'}">
     <BakeryIcon v-if="unavailable" class="standin" name="oven"/>
     <BakeryIcon v-if="unavailable&&stationary.recipe>=0" class="food" :name="'dough-'+stationary.recipe"/>
     <span class="sign">{{ovenText(i)}}<i v-if="stationary.recipe>=0" :style="{width:Math.min(1,stationary.elapsed/readyAt)*100+'%'}"/></span>
    </button>
    <button data-item="plate" class="prop dish" :class="visual('plate')" :aria-label="'瓷盘，'+tray">
     <template v-if="unavailable">
      <BakeryIcon class="standin" name="plate" :class="{insulated:tools?.[1]}"/>
      <BakeryIcon v-if="plate>=0" class="food" :name="'dough-'+plate"/>
      <BakeryIcon v-if="topping>=0" class="flavor" :name="'jam-'+topping"/>
     </template>
     <span class="tray sign" :class="{empty:plate<0&&!drink}">{{tray}}</span>
     <span class="smear" v-if="drag?.kind==='jam'&&over==='plate'">
      <i :style="{width:drag.progress*100+'%'}"/>
     </span>
    </button>
    <button data-item="cup" class="prop cup" :class="[visual('cup'),{served:drink,pass:drink&&selected&&selected!=='cup'}]" :aria-label="drink?'撤下可可':'接可可'">
     <BakeryIcon v-if="unavailable" class="standin" name="cup"/>
     <span class="sign">{{drink?'':cups?'拖上盘':'杯子'}}</span>
    </button>
    <button data-item="pot" class="prop pot" :class="[visual('pot'),{ready:!!cups&&!drink}]" :aria-label="brewing?'正在煮可可':cups?'装可可':'煮可可'">
     <BakeryIcon v-if="unavailable" class="standin" name="pot"/>
     <BakeryIcon v-if="unavailable&&tools?.[2]" class="twin" name="cup"/>
     <span class="sign">{{brewing?'煮制 '+Math.ceil(brewing)+'s':drink?'放回可可':cups?'可可 ×'+cups:'煮可可'}}</span>
    </button>
    <button v-for="(item,i) in station" :key="item.id" class="prop provision" :data-item="item.id"
     :class="visual(item.id)" :style="{left:i*100/7+'%'}" :aria-label="item.label">
     <BakeryIcon v-if="unavailable" class="standin" :name="item.id"/>
     <span>{{item.label}}</span>
    </button>
   </div>
   <template v-if="!paused">
    <svg v-if="next" class="guide" aria-hidden="true">
     <line :x1="next[0]+'%'" :x2="next[2]+'%'" :y1="next[1]+'%'" :y2="next[3]+'%'"/>
     <circle :cx="next[2]+'%'" :cy="next[3]+'%'" r="8"/>
    </svg>
    <BakeryIcon v-if="unavailable&&drag" class="held" :name="drag.kind==='jam'?'jam-'+drag.index:drag.kind==='cup'?'cup':'dough-'+(drag.kind==='plate'?plate:drag.index)"
     :style="{left:drag.x*100+'%',top:drag.y*100+'%'}"/>
    <span v-if="reward" class="reward" :style="{left:reward.x+'%'}" @animationend="reward=undefined">+{{reward.amount}} 币</span>
    <div v-if="confirm" class="bin-check" role="group" aria-label="撤下面包" @click.stop>
     <strong>撤下{{bread[plate]}}？</strong>
     <button @click="cancel">保留</button>
     <button @click="cancel();emit('act','return')">确认撤下</button>
    </div>
   </template>
  </div>
  <div class="hint" v-if="!paused" role="status">{{hint}}</div>
 </div>
</template>
<style scoped>
.workshop{display:grid;grid-template-rows:minmax(0,1fr) auto;height:100%;user-select:none;-webkit-touch-callout:none}
.counter{position:relative;container-type:size;isolation:isolate;overflow:hidden;touch-action:none;background:#814530;font-family:"Microsoft YaHei",sans-serif}
.preview .counter{touch-action:pan-y}
.preview .props{visibility:hidden}
.preview .flat .props{visibility:visible}
.preview .sign,.preview .provision span{display:none}
.bakery-stage,.counter .props,.counter .guide{position:absolute;inset:0;display:block;width:100%;height:100%;pointer-events:none}
.t-game .counter button.prop{
 position:absolute;display:flex;align-items:center;justify-content:center;cursor:grab;
 border:0;background:transparent!important;box-shadow:none!important;
 min-width:0!important;min-height:0!important;padding:0!important;margin:0;
 transform:none!important;border-radius:20%;transition:none;touch-action:none;
 pointer-events:auto;font:600 clamp(12px,min(1.62cqw,3cqh),17px)/1.2 "Microsoft YaHei",sans-serif;
 -webkit-tap-highlight-color:transparent;overflow:visible;
}
.t-game .counter button.prop>*{pointer-events:none}
.t-game .counter.carrying button.prop{cursor:grabbing}
.t-game .counter .prop:focus-visible{outline:3px solid #fff4bb;outline-offset:-3px}
.prop::before{content:'';position:absolute;inset:7% 3%;pointer-events:none;border-radius:38%;transition:background .12s,box-shadow .12s}
.prop.destination::before{background:#ffde7f20;box-shadow:inset 0 0 0 2px #fff3afcf,0 0 17px #ffcf5f6b}
.prop.picked::before{background:#fff3c532;box-shadow:inset 0 0 0 2px #ffe2a1}
.prop.aiming::before{background:#83ffd42e;box-shadow:inset 0 0 0 3px #8bffdb,0 0 20px #81ffcd99}
@media(hover:hover){
 .counter:not(.carrying) .prop:hover::before{background:#fff4af26;box-shadow:inset 0 0 0 2px #fff4cf92}
}
.ticket{top:0;width:28%;height:41.5%;translate:-50% 0}
.ticket::before{inset:22% 12% 0}
.bubble{position:absolute;top:3%;display:flex;flex-direction:column;align-items:center;background:#fff3d4;color:#492517;
 padding:clamp(3px,.85cqh,8px) clamp(5px,1.1cqw,16px);border-radius:clamp(10px,2.4cqh,20px);
 box-shadow:inset 0 -3px 0 #f1ce99,0 3px 8px #36161068;min-width:51%;max-width:98%;gap:3px}
.bubble::after{content:'';position:absolute;top:99%;left:44%;border:clamp(5px,1.35cqh,11px) solid transparent;border-top-color:#f1ce99}
.bubble .icons{display:flex;justify-content:center;gap:.45cqw}
.bubble .icons svg{width:clamp(18px,min(6cqw,7.3cqh),54px);height:clamp(18px,min(6cqw,7.3cqh),54px)}
.bubble .request{white-space:nowrap;font-size:clamp(11px,min(1.37cqw,2.5cqh),16px)}
.request b{color:#943b24}
.bubble>i{display:block;width:100%;height:clamp(3px,.7cqh,5px);overflow:hidden;background:#d6b995;border-radius:9px;margin-bottom:1px}
.bubble>i i{display:block;height:100%;transform-origin:left;background:#328369;border-radius:9px}
.bubble .pair,.bubble .seconds{position:absolute;right:-5%;top:92%;background:#11604c;color:white;border:1px solid #e8ffd9;border-radius:13px;font-size:clamp(11px,1.25cqw,14px);padding:2px 6px;white-space:nowrap;z-index:2}
.bubble .seconds{right:auto;left:-5%;background:#aa351c}
.urgent .bubble>i i{background:#be3f13}
.aiming .bubble{outline:3px solid #92ffce}
.oven{left:1%;width:29%;height:30%}
.oven.double{height:14%}
.dish{left:30%;top:42%;width:30%;height:30%}
.cup{left:60%;top:45%;width:12%;height:27%}
.t-game .counter .cup.served{left:48.6%;width:11%;top:47%;height:19%;border-radius:40%}
.t-game .counter .cup.pass{pointer-events:none}
.cup.served .sign{display:none}
.pot{left:72%;width:27%;top:40%;height:32%}
.provision{width:calc(100% / 7);height:27.5%;top:72.5%}
.sign,.provision span{position:absolute;white-space:nowrap;color:#fff4dc;bottom:2.6%;font-size:clamp(11px,min(1.55cqw,3.8cqh),16px);text-shadow:0 1px 3px #34150c}
.sign{background:#4b251be6;border:1px solid #efb56f99;border-radius:30px;padding:3px clamp(4px,.9cqw,11px);font-variant-numeric:tabular-nums;overflow:hidden}
.double .sign{bottom:0;left:1%;padding:1px 5px}
.ready .sign{background:#15583e;color:#fff6ce}
.charred .sign{background:#962e20}
.sign i{position:absolute;bottom:0;left:0;height:2px;background:#ffca66}
.tray.empty{visibility:hidden}
.provision span{bottom:3%;padding:2px 0}
.props::before{content:'';position:absolute;inset:auto 0 0;height:6.3%;border-top:1px solid #ffc48075;background:#50291bbd;box-shadow:0 -4px 10px #39160825}
.preview .props::before{display:none}
.smear{position:absolute;top:8%;width:70%;height:10px;background:#60261d;border-radius:12px;border:2px solid #ffe1a3;overflow:hidden}
.smear i{display:block;background:#ffce6c;height:100%}
.counter .guide{filter:drop-shadow(0 1px 2px #5d300f);stroke:#fff1b3;stroke-linecap:round;stroke-width:4;stroke-dasharray:1 12;opacity:.94}
.guide circle{fill:none;stroke-dasharray:none;stroke-width:3}
.hint{display:flex;align-items:center;justify-content:center;padding:3px 6px;min-height:36px;font-size:clamp(12px,1.6vw,16px);text-align:center;line-height:1.28;color:#ffe7b6;background:#123337}
.reward{position:absolute;top:22%;translate:-50% 0;color:#ffe8a4;background:#115742;border:2px solid #fdd988;font-weight:800;padding:.26em .68em;border-radius:20px;animation:tip 1.3s both;font-size:clamp(15px,2.3cqw,28px);pointer-events:none}
.bin-check{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;gap:8px;background:#1a1109bd;color:#ffedc4;flex-wrap:wrap}
.t-game .t-sheet .counter .bin-check button{background:#15583e!important}
.t-game .t-sheet .counter .bin-check button:last-child{background:#93381c!important}
.counter.flat{background:linear-gradient(#2c5060,#87bece 40%,#502d20 40% 42%,#c77d4e 42%,#92522d 71%,#5f3529 71% 73%,#9f5733 73% 93%,#683424 93%)}
.flat .prop .standin{width:82%;height:80%}
.flat .prop .insulated{background:#215c54;border:3px solid #ffc874;border-radius:20%;height:60%}
.flat .pot .twin{position:absolute;width:37%;height:48%;bottom:18%;left:0}
.flat .ticket .standin{position:absolute;bottom:0;height:55%}
.flat .dish .food,.flat .oven .food,.flat .flavor,.flat .held{position:absolute;width:52%;height:52%}
.flat .flavor{width:32%;right:5%}
.flat .held{width:15%;height:20%;translate:-50% -50%;pointer-events:none}
@keyframes tip{0%{opacity:0}15%,75%{opacity:1}100%{opacity:0;transform:translateY(-36px)}}
@media(prefers-reduced-motion:no-preference){
 .guide line{animation:flow .62s infinite linear}
 .bubble{animation:pop .25s ease-out}
 @keyframes flow{to{stroke-dashoffset:-26}}
 @keyframes pop{from{transform:translateY(8px) scale(.8);opacity:.2}}
}
@media(prefers-reduced-motion:reduce){.reward{animation-duration:.78s}.prop::before{transition:none}}
@container (width < 700px){
 .bubble{padding-inline:4px;gap:2px}
 .bubble .request{white-space:nowrap;font-size:clamp(10px,2.77cqw,13px)}
 .bubble .request b{display:none}
 .bubble .icons svg{width:6.5cqw;height:6.5cqw}
 .dish .sign{max-width:126%;white-space:normal;font-size:11px}
 .provision span{font-size:clamp(10px,3.15cqw,13px)}
}
@container (height < 400px){
 .bubble{flex-direction:row;gap:1px;padding:3px 5px 6px}
 .bubble .request{display:none}
 .bubble>i{position:absolute;bottom:1px;left:10%;width:80%}
 .bubble .icons svg{width:clamp(19px,9cqh,32px);height:clamp(19px,9cqh,32px)}
 .sign,.provision span{font-size:11px;padding:1px 4px;bottom:0}
 .double .sign{left:auto;right:0;font-size:10px}
 .ticket .bubble .pair{right:auto;left:78%;top:65%}
}
@media(max-height:450px){.hint{min-height:24px;padding:2px;font-size:12px}}
</style>
