<script setup lang="ts">
import {ref,computed,onMounted,onBeforeUnmount} from 'vue'
import {book,shuffle,maps,slide,toggleLights,type Game} from './life'
import {playNote} from './keyboard'
const props=defineProps<{game:Game}>()
const emit=defineEmits<{won:[prize:string],back:[]}>()
const g=props.game,entry=book[g]
const won=ref(false),note=ref(''),step=ref(0),mode=ref(''),start=ref(0),value=ref(0),last=ref(0)
const list=ref<number[]>([]),target=ref<number[]>([]),chosen=ref(-1),open=ref<number[]>([]),tick=ref(0),origin=ref(0)
const symbol=['◆','●','▲','★','♥'],fruit=['松塔','羽毛','橡果','雪花'],dessert=['蛋挞','布丁','松饼','果酱卷'],places=['钟楼','面包店','音乐亭']
const stars=[[8,28],[20,35],[35,28],[49,45],[55,76],[82,69],[90,30]]
const isMap=g==='tracks'||g==='trail'||g==='compass'
const map=isMap?maps[g].split(''):[]
const seq=g==='yarn'||g==='wreath'||g==='order'||g==='parcel'
const keys=g==='order'?dessert:g==='parcel'?places:symbol
const timing=g==='beat'||g==='toast'||g==='wood'||g==='curl'
const width=computed(()=>g==='beat'?18:g==='curl'?10:24)
const center=computed(()=>g==='beat'?50:g==='curl'?Math.sqrt((88-origin.value)/100)*100:origin.value)
let timer=0,prev=0
function begin(){
 step.value=0;mode.value='';won.value=false;note.value='';value.value=0;start.value=0;chosen.value=-1;open.value=[];last.value=0
 origin.value=52+Math.floor(Math.random()*22)
 if(g==='tune')target.value=[0,1,2,3,4].map(()=>Math.floor(Math.random()*5))
 if(g==='match')list.value=shuffle([0,1,2,3,0,1,2,3])
 if(g==='berry')list.value=shuffle([1,1,1,1,1,0,0,0,0,0,0,0])
 if(g==='bells'){list.value=shuffle([0,1,2,3,4]);if(list.value.every((v,i)=>v===i))list.value.reverse()}
 if(g==='light')list.value=shuffle([0,1,2,3,4,5,6,7,8]).slice(0,3).reduce((a,i)=>toggleLights(a,i),Array<number>(9).fill(1))
 if(g==='cocoa'||g==='lens'){
  list.value=g==='cocoa'?[0,0,0]:[1,8]
  target.value=list.value.map(()=>g==='cocoa'?1+Math.floor(Math.random()*4):3+Math.floor(Math.random()*5))
 }
 if(seq)target.value=Array.from({length:g==='order'?3:5},()=>Math.floor(Math.random()*keys.length))
 if(g==='curl')origin.value=6+Math.round(Math.random()*30)
}
function win(){
 if(won.value)return
 won.value=true;mode.value='';emit('won',entry[3])
}
function reset(msg:string){begin();note.value=msg}
function run(){
 start.value=performance.now();prev=start.value;value.value=0;mode.value='running';note.value=''
 if(g==='fish')origin.value=1600+Math.random()*3300
 if(g==='kettle')value.value=45
 if(g==='tune'){step.value=0;chosen.value=-1;tick.value=-1}
}
function advance(){
 const now=performance.now(),dt=Math.min(.1,(now-prev)/1000);prev=now
 if(mode.value==='flip'&&now-start.value>800){open.value=[];mode.value=''}
 if(mode.value!=='running'||won.value||document.hidden)return
 const elapsed=now-start.value
 if(g==='tune'){
  const pos=Math.floor(elapsed/640)
  if(pos===target.value.length||pos>target.value.length){mode.value='answer';chosen.value=-1}
  else if(pos!==tick.value){tick.value=pos;chosen.value=target.value[pos];void playNote(chosen.value)}
  else if(elapsed%640>430)chosen.value=-1
 }else if(g==='kettle'){
  value.value=Math.max(0,value.value-dt*18)
  last.value=value.value>=40&&value.value<=70?last.value+dt:0
  if(last.value>=3)win()
 }else if(g==='fish'){
  if(elapsed>origin.value+1300)reset('鱼溜走了。看浮标下沉再收线。')
  else value.value=elapsed>=origin.value?1:0
 }else if(g==='beat')value.value=elapsed%1500/15
 else if(timing){
  value.value=Math.min(100,elapsed/(g==='toast'?34:17))
  if(g==='toast'&&value.value>=100)reset('烤焦了，换一颗试试。')
 }
}
function stop(){
 if(mode.value!=='running'||won.value)return
 advance()
 if(mode.value!=='running')return
 if(g==='fish'){if(value.value)win();else reset('提早了，鱼还没咬钩。');return}
 if(g==='beat'){
  const beat=Math.floor((performance.now()-start.value)/1500)+1
  if(last.value===beat)return
  if(last.value&&beat!==last.value+1){reset('漏掉了一拍，从头再来吧。');return}
  last.value=beat;void playNote([0,2,4,7][step.value])
 }
 const ok=g==='curl'?Math.abs(value.value**2/100+origin.value-88)<10:Math.abs(value.value-center.value)<=width.value/2
 if(!ok){reset(g==='curl'?'冰壶滑出靶心，再试一投。':'错过了，再来一次吧。');return}
 if(++step.value>=(g==='beat'?4:g==='wood'?3:g==='toast'?2:1)){win();return}
 if(g==='toast'){origin.value=60+Math.random()*15;run();note.value='翻好啦，烤另一面。'}
 if(g==='wood'){mode.value='';origin.value=46+Math.random()*29}
}
function pick(i:number){
 if(won.value)return
 const a=list.value
 if(seq||g==='tune'){
  if(g==='tune')void playNote(i)
  if(i!==target.value[step.value]){reset('顺序有点不对，换一组再试试。');return}
  if(++step.value===target.value.length)win()
 }else if(g==='dough'){
  if(i!==(step.value===8?2:step.value%2)){step.value=0;note.value='面团黏住了。从左边重新揉起。';return}
  if(++step.value===9)win()
 }else if(g==='light'){
  list.value=toggleLights(a,i);step.value++
  if(list.value.every(Boolean))win()
 }else if(g==='match'){
  if(mode.value==='flip'||open.value.includes(i)||a[i]<0)return
  open.value.push(i)
  if(open.value.length===2){
   const j=open.value[0]
   if(a[j]===a[i]){a[j]=a[i]=-1;open.value=[];if(++step.value===4)win()}
   else {mode.value='flip';start.value=performance.now()}
  }
 }else if(g==='berry'){
  if(a[i]===0){reset('青果还没熟，等它变红再摘。');return}
  if(a[i]===1){a[i]=-1;if(++step.value===5)win()}
 }else if(g==='bells'){
  void playNote(a[i])
  if(chosen.value<0)chosen.value=i
  else{
   const j=chosen.value;[a[i],a[j]]=[a[j],a[i]];chosen.value=-1
   if(a.every((n,k)=>n===k))win()
  }
 }else if(g==='stars'){
  if(step.value!==i){note.value='从第 '+(step.value+1)+' 颗星接着连。';return}
  note.value='';if(++step.value===7)win()
 }else if(isMap){
  const next=slide(map,chosen.value<0?0:chosen.value,i,g==='trail')
  if(next===(chosen.value<0?0:chosen.value))return
  chosen.value=next;step.value++
  if(map[next]==='⚑')win()
  else if(g==='compass'&&step.value>=8)reset('路标走偏了，再来一次。')
 }
}
function visibility(){if(document.hidden&&mode.value==='running')reset('已暂停，请重新开始。')}
begin()
onMounted(()=>{timer=window.setInterval(advance,32);document.addEventListener('visibilitychange',visibility)})
onBeforeUnmount(()=>{clearInterval(timer);document.removeEventListener('visibilitychange',visibility)})
</script>
<template>
 <section class="life-game">
  <strong>{{entry[1]}}</strong>
  <div v-if="won" class="life-win" role="status"><span>✦</span>收到了「{{entry[3]}}」</div>
  <template v-else>
   <p>{{entry[2]}}</p>
   <template v-if="timing">
    <div v-if="g==='toast'" class="marshmallow" :style="{'--brown':value+'%'}"><i/></div>
    <div class="life-meter"><i :class="{ice:g==='curl'}" :style="{left:(center-width/2)+'%',width:width+'%'}"/><b :style="{left:value+'%'}"/></div>
    <small v-if="g==='curl'">冰面滑度 +{{origin}} · 蓝色区域为建议力度</small>
    <button v-if="g==='curl'||g==='wood'" @pointerdown.prevent="($event.currentTarget as HTMLElement).setPointerCapture($event.pointerId);run()" @pointerup.prevent="stop" @pointercancel="begin" @keydown.space.prevent="!$event.repeat&&run()" @keyup.space.prevent="stop" @click="!$event.detail&&(mode==='running'?stop():run())">按住蓄力 · {{step}}</button>
    <button v-else @click="mode==='running'?stop():run()">{{mode!=='running'?'开始':g==='beat'?'敲击 · '+step:step?'收起':'翻面'}}</button>
   </template>
   <template v-else-if="g==='kettle'">
    <div class="life-meter"><i style="left:40%;width:30%;background:#76cfa0"/><b :style="{left:value+'%'}"/></div>
    <button @click="mode==='running'?value=Math.min(100,value+12):run()">{{mode==='running'?'加柴 · '+last.toFixed(1)+' 秒':'生火'}}</button>
   </template>
   <template v-else-if="g==='fish'">
    <div class="fishing" :class="{bite:value}"><i/>{{value?'咬钩了！':mode?'静候鱼儿…':'冰面很平静'}}</div>
    <button @click="mode?stop():run()">{{mode?'收线':'抛线'}}</button>
   </template>
   <template v-else-if="seq">
    <div class="life-sample" v-if="g==='parcel'">送往 {{places[target[step]]}} · {{step}} / 5</div>
    <div class="life-sample" v-else>{{(g==='wreath'?target.slice().reverse():target).map(i=>keys[i]).join('　')}}</div>
    <div class="life-row"><button v-for="(k,i) in keys" :key="i" @click="pick(i)">{{k}}</button></div>
    <small>已完成 {{step}} / {{target.length}}</small>
   </template>
   <template v-else-if="g==='tune'">
    <button @click="run">{{mode?'重听':'听旋律'}}</button>
    <div class="life-row"><button v-for="n in 5" :key="n" :aria-pressed="chosen===n-1" :disabled="mode!=='answer'" @click="pick(n-1)">{{n}}</button></div>
    <small>{{mode==='answer'?'轮到你了 · '+step+' / 5':'注意亮起的琴键'}}</small>
   </template>
   <template v-else-if="g==='dough'">
    <div class="dough" :style="{transform:'scaleX('+(1+step*.055)+') rotate('+(step%2?7:-7)+'deg)'}"></div>
    <div class="life-row"><button v-for="(s,i) in ['左压','右压','对折']" :key="s" @click="pick(i)">{{s}}</button></div>
    <small>揉面 {{step}} / 8</small>
   </template>
   <template v-else-if="g==='cocoa'||g==='lens'">
    <label v-for="(n,i) in list" :key="i">{{(g==='cocoa'?['牛奶','可可','糖']:['目镜','物镜'])[i]}} · {{n}} / {{target[i]}}
     <input type="range" min="0" :max="g==='cocoa'?5:10" v-model.number="list[i]"/>
    </label>
    <button @click="list.every((v,i)=>v===target[i])?win():note='再调一点就好了。'">{{g==='cocoa'?'搅拌':'对焦'}}</button>
   </template>
   <template v-else-if="isMap">
    <div class="life-map"><span v-for="(t,i) in map" :key="i">{{(chosen<0?0:chosen)===i?'●':t==='⚑'&&g==='tracks'?'🦊':t==='■'?'▰':g==='tracks'?'⠢':t}}</span></div>
    <div class="life-row"><button v-for="(n,i) in [-1,-5,5,1]" :key="n" @click="pick(n)">{{['←','↑','↓','→'][i]}}</button></div>
    <small>走了 {{step}} 步</small>
   </template>
   <div v-else-if="g==='stars'" class="life-stars">
    <svg viewBox="0 0 100 100" preserveAspectRatio="none"><polyline :points="stars.slice(0,step).map(s=>s.join(',')).join(' ')" fill="none" stroke="#ffdf92"/></svg>
    <button v-for="([x,y],i) in stars" :key="i" :style="{left:x+'%',top:y+'%'}" :disabled="i<step" @click="pick(i)">{{i+1}}</button>
   </div>
   <div v-else class="life-grid" :class="g">
    <button v-for="(n,i) in list" :key="i" :disabled="n===-1" :aria-pressed="g==='light'?!!n:chosen===i" @click="pick(i)">
     {{n===-1?'✓':g==='berry'?n?'🔴':'🟢':g==='light'?n?'✦':'○':g==='match'?open.includes(i)?fruit[n]:'❄':n+1}}
    </button>
   </div>
   <p role="status" v-if="note">{{note}}</p>
  </template>
  <div class="life-row"><button @click="emit('back')">回到活动</button><button @click="begin">{{won?'再玩一次':'重新开始'}}</button></div>
 </section>
</template>
<style scoped>
.life-game{display:grid;gap:14px;text-align:center;align-items:center;color:#fff4db}
.life-game>strong,.life-win{color:var(--gold);font-size:19px}
.life-win{padding:25px 0;animation:town-show .4s}.life-win span{display:block;font-size:52px}
.life-game p,.life-game small{color:#c4dbe9;font-size:13px}
.life-row,.life-grid{display:flex;gap:6px;justify-content:center;flex-wrap:wrap}
.life-grid{display:grid;grid-template-columns:repeat(4,1fr)}.life-grid.light{grid-template-columns:repeat(3,1fr)}
.life-game button{touch-action:manipulation;min-height:44px!important}
.life-game button[aria-pressed=true]{background:#e8bc70!important;color:#16364c}
.life-sample{color:var(--gold);font-size:17px}
.life-meter{margin:18px 4px;position:relative;height:16px;background:#bcddef38;border-radius:20px}
.life-meter>*{position:absolute;height:100%;border-radius:20px;top:0;background:#e3ad52}
.life-meter i.ice{background:#75cfff}.life-meter b{height:28px;width:6px;background:#fff;top:-6px;translate:-50%}
.marshmallow{height:68px;display:grid;place-items:center}
.marshmallow i,.dough{border-radius:15px;width:56px;height:53px;background:color-mix(in srgb,#fff9e4,#813515 var(--brown));transform:rotate(-25deg);box-shadow:inset -6px -9px 10px #54251042}
.marshmallow i:after{content:'';position:absolute;top:25px;left:-42px;width:42px;height:5px;background:#bc764d}
.dough{margin:auto;border-radius:50%;width:102px;background:#ffd7a3;transition:transform .19s}
.life-map{display:grid;grid-template-columns:repeat(5,34px);line-height:30px;justify-content:center;background:#7cc1cf22;border-radius:22px}
.life-stars{position:relative;height:195px;background:#06183577;border-radius:20px}
.life-stars svg{width:100%;height:100%}.life-stars button{position:absolute;translate:-50% -50%;padding:0!important}
.life-game input[type=range]{display:block;width:100%;accent-color:var(--gold);padding:0}
.fishing{display:flex;align-items:center;justify-content:center;gap:12px;background:linear-gradient(transparent 50%,#6ca8c652 50%);padding:30px 0;border-radius:24px}
.fishing i{height:30px;width:13px;border-radius:9px;background:linear-gradient(#ef7554 50%,white 50%);transition:transform .19s}
.fishing.bite i{transform:translateY(17px)}.fishing.bite{color:var(--gold)}
</style>
