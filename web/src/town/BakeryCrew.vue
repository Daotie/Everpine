<script setup lang="ts">
import {computed,onBeforeUnmount,ref,watch} from 'vue'
import {Users,ChefHat,HandPlatter} from 'lucide-vue-next'
import {bread,spreads,type Action} from './bakery'
import type {CrewAction,CrewState} from './presence'
import BakeryStage from './BakeryStage.vue'

const props=defineProps<{state:CrewState,busy:boolean,online:boolean}>()
const emit=defineEmits<{command:[op:CrewAction,i?:number],back:[]}>()
const toast=ref('')
let timer=0
function notice(msg:string){
 toast.value=msg
 clearTimeout(timer)
 timer=window.setTimeout(()=>toast.value='',2100)
}
onBeforeUnmount(()=>clearTimeout(timer))
const done=computed(()=>props.state.served===props.state.goal)
const baker=computed(()=>props.state.role==='baker')
const partner=computed(()=>baker.value?'配餐':'掌炉')
const errors:Record<string,string>={
 role:'这是伙伴负责的工位',recipe:'看看气泡，客人点的是另一种面包',occupied:'先完成手头这份餐点',
 early:'稍等一下，还没准备好',plate:'等面包出炉装盘',flavor:'换一罐酱，重新抹就好',
 drink:'再看看客人有没有点可可',stale:'订单已经更新，请看新配方',waiting:'等另一位伙伴来接班'
}
watch(()=>props.state,(s,last)=>{
 if(s.error)notice(errors[s.error]||'操作未完成，请重试')
 else if(s.missed>last.missed)notice('上一位客人离开了，已换新订单')
 else if(s.number!==last.number)notice(s.served?'顺利送出！来看看下一单':'新一轮开始了')
})
function act(action:Action,i?:number){
 const s=props.state
 if(!props.online||!s.paired||props.busy||done.value)return
 if(action==='serve'&&i!==s.number)return
 if(action==='cocoa')emit('command',s.drink?'undo':s.cups?'pour':'brew')
 else emit('command',action,['bake','spread'].includes(action)?i:undefined)
}
const tip=computed(()=>{
 const s=props.state,o=s.order,oven=s.ovens[0]
 if(!props.online)return '正在重新连接，火候以柜台同步结果为准'
 if(props.busy)return '正在同步柜台…'
 if(toast.value)return toast.value
 if(baker.value){
  if(s.plate>=0)return '已出炉，接下来由配餐伙伴抹酱、递餐'
  if(oven.recipe<0)return '把'+bread[o.recipe]+'拖进左边的烤箱'
  if(oven.elapsed>=s.burnAt)return '烤焦了，点炉门清理后再烤一份'
  return oven.elapsed>=s.readyAt?'炉灯亮了，把面包拖到瓷盘上':'等炉灯变绿，留意取出时间'
 }
 if(o.drink&&!s.drink&&!s.brewing)return s.cups?'把可可拖到盘里':'点右侧奶锅煮一杯可可'
 if(!o.drink&&s.drink)return '这单没有可可，把杯子拖回奶锅'
 if(s.plate<0)return oven.recipe<0?'等掌炉伙伴把面包送进烤箱':'伙伴正在烤面包，出炉后就能抹酱'
 if(o.topping!==s.topping)return '把'+spreads[o.topping]+'拖到面包上，左右抹一下'
 if(o.drink&&!s.drink)return '等可可煮好，再拖到盘里'
 return '把餐点从瓷盘拖给客人'
})
</script>
<template>
 <section class="crew" :class="{running:state.paired&&!done}" :data-role="state.role" :aria-busy="busy">
  <div class="crew-line">
   <strong><component :is="baker?ChefHat:HandPlatter"/>{{baker?'掌炉':'配餐'}}</strong>
   <span>出餐 {{state.served}} / {{state.goal}}</span>
   <span v-if="state.paired&&!done" class="clock">{{Math.ceil(state.order.left)}} 秒</span>
   <button @click="emit('back')">离岗</button>
  </div>
  <div v-if="done||!state.paired" class="interlude" aria-live="polite">
   <Users/>
   <strong>{{done?'三份餐点都送到啦':'等一位'+partner+'伙伴'}}</strong>
   <p v-if="done">共同完成 {{state.served}} 单 · 错过 {{state.missed}} 单</p>
   <p v-else>订单和炉火已暂停。同镇伙伴开启「小镇成员」同屏后，在面包店选择「{{partner}}」就能接班。</p>
   <p v-if="done">{{state.earned?'已获得纪念品「分享面包」':'本轮纪念品由最后一单的出炉和交付者获得。'}}</p>
   <p v-else>{{baker?'你负责选包、烘烤和出炉。':'你负责煮可可、抹酱和递餐。'}}双人柜台不使用单人店铺的金币和升级。</p>
   <button v-if="done&&state.paired" :disabled="busy||state.again||!online" @click="emit('command','again')">{{state.again?'等伙伴确认':'再来一轮'}}</button>
   <p v-else-if="done">伙伴已离岗，返回面包店即可重新组队。</p>
  </div>
  <BakeryStage v-else :role="state.role" :ovens="state.ovens" :orders="[state.order]"
   :ready-at="state.readyAt" :burn-at="state.burnAt" :plate="state.plate" :topping="state.topping"
   :drink="state.drink" :cups="state.cups" :brewing="state.brewing" :patience="state.patience"
   :paused="false" :earnings="0" :first="false" :message="tip" :inert="busy||!online"
   @act="act" @notice="notice"/>
 </section>
</template>
<style scoped>
.crew{display:grid;min-width:0;gap:12px}
.crew.running{height:min(100dvh,840px,calc(166vw + 90px));grid-template-rows:auto minmax(0,1fr);gap:0;background:#173839;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)}
.crew-line,.crew-line strong{display:flex;align-items:center;gap:7px}
.crew-line{justify-content:space-between;font-size:14px;padding:4px 12px;color:#fcf1da;font-variant-numeric:tabular-nums}
.crew-line strong,.interlude strong,.interlude svg{color:#ffdfa3}
.clock{min-width:3em;text-align:right}
.interlude{display:grid;justify-items:center;max-width:380px;text-align:center;margin:8px auto 16px;gap:10px}
.interlude p{font-size:14px;color:#c4dbe9}
@media(max-width:370px){.crew-line{font-size:12px;padding:3px 6px}}
</style>
