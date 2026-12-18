<script setup lang="ts">
import {ref,computed,onMounted,onBeforeUnmount,watch,nextTick} from 'vue'
import {book,shuffle,maps,slide,toggleLights,course,gameRandom,growBerries,pluck,type Game} from './life'
import {playNote} from './keyboard'
import ActivityStage from './ActivityStage.vue'
const props=defineProps<{game:Game}>()
const emit=defineEmits<{won:[prize:string],mastered:[],back:[]}>()
const g=props.game,entry=book[g]
const won=ref(false),note=ref(''),step=ref(0),mode=ref(''),start=ref(0),value=ref(0),last=ref(0)
const list=ref<number[]>([]),target=ref<number[]>([]),chosen=ref(-1),open=ref<number[]>([]),tick=ref(0),origin=ref(0)
const symbol=['◆','●','▲','★','♥'],fruit=['松塔','羽毛','橡果','雪花'],dessert=['蛋挞','布丁','松饼','果酱卷'],places=['钟楼','面包店','音乐亭']
const stars=[[10,32],[29,19],[47,34],[63,53],[60,84],[85,78],[90,42]]
const isMap=g==='tracks'||g==='trail'||g==='compass'
const map=ref(isMap?maps[g].split(''):[])
const level=ref(0),limit=ref(0),attempts=ref(0),studying=ref(false)
const stops=ref<number[]>([]),reel=ref(0)
let seed=0,random=gameRandom(0)
const nextSeed=()=>Math.floor(Math.random()*4294967296)
function change(l:number){
 level.value=l;seed=nextSeed();retry()
}
const halfway=computed(()=>level.value>0&&level.value<3)
const starPoints=computed(()=>level.value?target.value.map(i=>stars[i]):stars)
const hiddenStars=computed(()=>level.value*2+1)
const pointsBack=computed(()=>(g==='wreath')!==(level.value===2))
const hue=computed(()=>level.value===1?'初雪':level.value===2?'暮雪':'极光')
const tempo=computed(()=>1500-120*level.value)
const beats=computed(()=>4+level.value*2)
const teaTime=computed(()=>3+level.value)
const berryCount=computed(()=>level.value?6+level.value*2:5)
const chargeTime=computed(()=>g==='toast'?34-3*level.value:17)
const teaCenter=computed(()=>level.value?(Math.floor(last.value/1.5)%2===0?54:64):55)
const dough=['左压','右压','对折']
const recipe=computed(()=>{
 const [a,b,c]=target.value
 return g==='cocoa'?'一共 '+(a+b+c)+' 份，牛奶和可可共 '+(a+b)+' 份，牛奶比可可多 '+(a-b)+' 份。'
  :'两枚镜片刻度之和为 '+(a+b)+'，物镜比目镜高 '+(b-a)+' 格。'
})
const instructions=computed(()=>{
 const l=level.value
 if(!l)return entry[2]
 if(isMap)return (g==='trail'?'滑到边缘或冰块前才停。停在':'走到')+'每一颗星上，再去'+(g==='tracks'?'找狐狸':'终点')+'。最多 '+limit.value+' 步。'
 switch(g){
  case 'berry':return '只能摘红果。每摘一颗，上下左右的果子都会变色。试着摘完这一枝。'
  case 'light':return entry[2]+'最多按 '+limit.value+' 次。'
  case 'bells':return '按 1 到 5 排列。点两只相邻的风铃交换位置，最多换 '+limit.value+' 次。'
  case 'match':return '记好每对宝物的位置。最多可以翻错 '+limit.value+' 对。'
  case 'stars':return studying.value?'记住前 '+hiddenStars.value+' 颗星的位置。盖住数字后，从 1 开始顺次连接。':'按记忆从 1 连到 7。点错会重新显示编号。'
  case 'cocoa':case 'lens':return recipe.value
  case 'beat':return '每趟敲一次，连续击中 '+beats.value+' 拍。留意金色区的位置变化。'
  case 'kettle':return '温度保持在绿区 '+teaTime.value+' 秒。每 1.5 秒绿区上下交替移动，提前加柴。'
  case 'fish':return mode.value==='reeling'?'鱼咬钩了。点收线保持张力，保持在绿区累计 '+(2+l)+' 秒。过松或过紧会脱钩。':'浮标下沉时点收线，再控制鱼线张力。'
  case 'curl':return '冰面阻力每次不同。在蓝区松手，连续投中 '+(l+1)+' 次。'
  case 'wood':return '在金色区松手，连续劈开 3 根。留意木纹的位置与宽度。'
  case 'parcel':return '按邮戳分拣 5 件礼物。'+(l>1?'每送出 '+(5-l)+' 件会更新对照表。':'')+'送错从头再来。'
  case 'tune':return '记住闪亮的琴键，'+(l===1?'照原顺序':'从最后一个音往回')+'弹一遍。'
  case 'dough':return '记住揉面手法，每组动作结束后对折一次。'
  case 'order':return '记住订单，按'+(l===1?'下单顺序':l===2?'取餐码从小到大':'取餐码从大到小')+'装盘。'
  case 'yarn':case 'wreath':return '记住样片，从'+(pointsBack.value?'右往左':'左往右')+'补齐图案。'+(l===3?'星星和爱心要互换。':'')
  default:return entry[2]
 }
})
const seq=g==='yarn'||g==='wreath'||g==='order'||g==='parcel'
const keys=g==='order'?dessert:g==='parcel'?places:symbol
const timing=g==='beat'||g==='toast'||g==='wood'||g==='curl'
const width=computed(()=>g==='beat'?18:g==='curl'?10:24-3*level.value)
const center=computed(()=>g==='beat'?(target.value[step.value]??50):g==='curl'?Math.sqrt((88-origin.value)/100)*100:origin.value)
const hold=g==='wood'||g==='curl'
const paused=ref(false),root=ref<HTMLElement>()
const labels=g==='cocoa'?['牛奶','可可','糖']:['目镜','物镜']
const arrows=['ArrowLeft','ArrowUp','ArrowDown','ArrowRight']
const offsets=[-1,-5,5,1]
const studyText=computed(()=>{
 if(g==='order')return list.value.map(i=>(level.value===1?'':(i+1)+'号 ')+dessert[target.value[level.value===3?2-i:i]])
 if(g==='dough')return target.value.map(n=>dough[n])
 return sample.value.map(n=>keys[level.value===3&&n>2?7-n:n])
})
const sample=computed(()=>pointsBack.value?target.value.slice().reverse():target.value)
const progress=computed(()=>{
 switch(g){
  case 'beat':return step.value+' / '+beats.value+' 拍'
  case 'curl':return level.value?step.value+' / '+(level.value+1)+' 次':''
  case 'stars':return level.value&&!studying.value?'下一颗 · '+(step.value+1):''
  case 'wood':return step.value+' / 3 根'
  case 'toast':return step.value?'第二面':'第一面'
  case 'match':return step.value+' / 4 对'+(level.value?' · 翻错 '+attempts.value+' 对':'')
  case 'berry':return step.value+' / '+berryCount.value+' 颗'
  case 'light':return list.value.filter(Boolean).length+' / 9 盏'+(level.value?' · 剩 '+(limit.value-step.value)+' 次':'')
  case 'bells':return chosen.value<0?(level.value?'还可交换 '+(limit.value-step.value)+' 次':'按 1 到 5 排列'):'已选 '+list.value[chosen.value]+' 号，再点一次取消'
  case 'dough':return level.value?'已完成 '+step.value+' / '+target.value.length:step.value===8?'揉好了，请对折':'已揉 '+step.value+' / 8 次，接着'+(step.value%2?'右压':'左压')
  default:return ''
 }
})
let prev=0,pausedAt=0,held:number|'space'|undefined
let notes=new AbortController()
function silence(){
 notes.abort()
 notes=new AbortController()
}
function sound(i:number){void playNote(i,notes.signal)}
function focusGame(){
 const el=root.value
 if(!el)return
 el.focus({preventScroll:true})
 const sheet=el.closest('.t-sheet')
 if(sheet)sheet.scrollTop=0
}
function retry(){
 if(!level.value)seed=nextSeed()
 random=gameRandom(seed)
 begin();void nextTick(focusGame)
}
function begin(){
 held=undefined;paused.value=false;silence()
 const l=level.value
 attempts.value=0;limit.value=0;reel.value=0;studying.value=false
 target.value=[];list.value=[];stops.value=[]
 step.value=0;mode.value='';won.value=false;note.value='';value.value=0;start.value=0;chosen.value=-1;open.value=[];last.value=0
 origin.value=52+Math.floor(random()*22)
 if(g==='tune')target.value=Array.from({length:5+l},()=>Math.floor(random()*5))
 if(g==='match')list.value=shuffle([0,1,2,3,0,1,2,3],random)
 if(g==='berry')list.value=shuffle([1,1,1,1,1,0,0,0,0,0,0,0],random)
 if(g==='bells'){list.value=shuffle([0,1,2,3,4],random);if(list.value.every((v,i)=>v===i))list.value.reverse()}
 if(g==='light')list.value=shuffle([0,1,2,3,4,5,6,7,8],random).slice(0,3).reduce((a,i)=>toggleLights(a,i),Array<number>(9).fill(1))
 if(g==='cocoa'||g==='lens'){
  list.value=g==='cocoa'?[0,0,0]:[1,8]
  target.value=list.value.map(()=>g==='cocoa'?1+Math.floor(random()*4):3+Math.floor(random()*5))
 }
 if(seq)target.value=Array.from({length:g==='order'?3:5},()=>Math.floor(random()*keys.length))
 if(g==='curl')origin.value=6+Math.round(random()*30)
 if(!l){
  if(isMap)map.value=maps[g].split('')
  return
 }
 if(isMap){
  const route=course(g,l,random)
  map.value=route.tiles;limit.value=route.budget;stops.value=route.stops
 }
 if(g==='berry')list.value=growBerries(l,random)
 if(g==='match')limit.value=7-l
 if(g==='bells'){
  limit.value=list.value.reduce((sum,n,i,a)=>sum+a.slice(i+1).filter(k=>k<n).length,0)+3-l
 }
 if(g==='light'){
  const clicks=shuffle([0,1,2,3,4,5,6,7,8],random).slice(0,3+l)
  limit.value=clicks.length+3-l
  list.value=clicks.reduce((a,i)=>toggleLights(a,i),Array<number>(9).fill(1))
 }
 if(g==='beat')target.value=Array.from({length:beats.value},(_,i)=>i?35+Math.round(random()*30):50)
 if(g==='cocoa'){
  const cocoa=1+Math.floor(random()*Math.min(4,1+l))
  target.value=[cocoa+1+Math.floor(random()*(5-cocoa)),cocoa,Math.floor(random()*5)+1]
 }
 if(g==='lens'){
  const near=2+Math.floor(random()*(l+2))
  target.value=[near,near+1+Math.floor(random()*(10-near))]
 }
 if(g==='dough'){
  target.value=Array.from({length:l+1},()=>[Math.floor(random()*2),Math.floor(random()*2),2]).flat()
 }
 if(g==='stars')target.value=shuffle([0,1,2,3,4,5,6],random)
 if((g==='wreath'||g==='yarn')&&l===3)target.value[Math.floor(random()*5)]=3+Math.floor(random()*2)
 if(g==='order')list.value=l===1?[0,1,2]:shuffle([1,2,0],random)
 if(g==='parcel')list.value=shuffle([0,1,2],random)
 studying.value=seq&&g!=='parcel'||g==='dough'||g==='stars'
}
function win(){
 if(won.value)return
 won.value=true;mode.value='';held=undefined
 if(!halfway.value)emit('won',entry[3])
 if(level.value===3)emit('mastered')
 void nextTick(focusGame)
}
function reset(msg:string){
 if(level.value)random=gameRandom(seed)
 begin();note.value=msg
}
function run(){
 if(won.value||paused.value||document.hidden)return
 start.value=performance.now();prev=start.value;value.value=0;mode.value='running';note.value=''
 if(g==='fish')origin.value=1600+random()*3300
 if(g==='kettle')value.value=45
 if(g==='tune'){silence();step.value=0;chosen.value=-1;tick.value=-1;advance()}
}
function advance(){
 if(paused.value||document.hidden)return
 const now=performance.now(),dt=Math.min(.1,(now-prev)/1000);prev=now
 if(mode.value==='flip'&&now-start.value>800){open.value=[];mode.value=''
  if(level.value&&attempts.value>limit.value)reset('翻错次数超出限制。还是这些位置，再试一次。')
 }
 if(mode.value==='reeling'){
  value.value-=dt*(12+level.value*2+Math.sin((now-start.value)/370)*5)
  if(value.value<5){reset('线松了，重新抛线。');return}
  if(value.value>=34&&value.value<=70)reel.value+=dt
  if(reel.value>=2+level.value)win()
  return
 }
 if(mode.value!=='running'||won.value||document.hidden)return
 const elapsed=now-start.value
 if(g==='tune'){
  const pos=Math.floor(elapsed/640)
  if(pos===target.value.length||pos>target.value.length){mode.value='answer';chosen.value=-1}
  else if(pos!==tick.value){tick.value=pos;chosen.value=target.value[pos];sound(chosen.value)}
  else if(elapsed%640>430)chosen.value=-1
 }else if(g==='kettle'){
  value.value=Math.max(0,value.value-dt*(18+level.value))
  last.value=Math.abs(value.value-teaCenter.value)<=15?last.value+dt:0
  if(last.value>=teaTime.value)win()
 }else if(g==='fish'){
  if(elapsed>origin.value+1300)reset('鱼溜走了。看浮标下沉再收线。')
  else value.value=elapsed>=origin.value?1:0
 }else if(g==='beat'){
  value.value=elapsed%tempo.value/tempo.value*100
  if(elapsed>(step.value+(center.value+width.value/2)/100)*tempo.value)reset('漏掉了一拍，点开始再试。')
 }
 else if(timing){
  value.value=Math.min(100,elapsed/chargeTime.value)
  if(g==='toast'&&value.value>=100)reset('烤焦了，换一颗试试。')
 }
}
function fish(){
 if(mode.value!=='reeling'){mode.value?stop():run();return}
 advance()
 if(mode.value!=='reeling')return
 value.value+=14
 if(value.value>95)reset('线绷断了，重新抛线。')
}
function stop(){
 if(mode.value!=='running'||won.value||paused.value||document.hidden)return
 advance()
 if(mode.value!=='running')return
 if(g==='fish'){
  if(!value.value)reset('提早了，鱼还没咬钩。')
  else if(!level.value)win()
  else{mode.value='reeling';value.value=50}
  return
 }
 if(g==='beat'){
  const beat=Math.floor((performance.now()-start.value)/tempo.value)+1
  if(last.value===beat)return
  last.value=beat
 }
 // The colored band is also the exact scoring interval.
 if(Math.abs(value.value-center.value)>width.value/2){
  const msg=value.value<center.value?'早了一点':'晚了一点'
  if(hold){mode.value='';if(level.value)step.value=0;note.value=msg+'，再试一次。'}
  else reset(msg+'，点开始再试。')
  return
 }
 if(g==='beat')sound([0,2,4,7][step.value%4])
 if(++step.value>=(g==='beat'?beats.value:g==='wood'?3:g==='toast'?2:level.value+1)){win();return}
 if(g==='toast'){origin.value=60+random()*15;run();note.value='翻好啦，烤另一面。'}
 if(g==='wood'){mode.value='';origin.value=46+random()*29}
 if(g==='curl'){mode.value='';origin.value=6+Math.round(random()*30);note.value='命中！下一投的阻力变了。'}
}
function charge(e:PointerEvent){
 if(!e.isPrimary||e.button!==0||held!==undefined)return
 ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
 held=e.pointerId;run()
}
function space(e:KeyboardEvent){
 if(e.repeat||held!==undefined)return
 held='space';run()
}
function release(id:number|'space'){
 if(held!==id)return
 held=undefined;stop()
}
function cancelCharge(){
 if(!hold||mode.value!=='running')return
 held=undefined;mode.value='';value.value=0;note.value='蓄力已取消，按住再试。'
}
function move(e:KeyboardEvent){
 if(!isMap||won.value||e.altKey||e.ctrlKey||e.metaKey)return
 const i=arrows.indexOf(e.key)
 if(i<0)return
 e.preventDefault();e.stopPropagation()
 if(!e.repeat)pick(offsets[i])
}
function mix(){
 const i=list.value.findIndex((v,i)=>v!==target.value[i])
 if(i<0){win();return}
 if(level.value){note.value=labels[i]+(list.value[i]<target.value[i]?'偏低。':'偏高。');return}
 note.value=labels[i]+(list.value[i]<target.value[i]?'还差 ':'多了 ')+Math.abs(target.value[i]-list.value[i])+(g==='cocoa'?' 份':' 格')
}
function pick(i:number){
 if(won.value||paused.value||mode.value==='flip')return
 note.value=''
 const a=list.value
 if(studying.value)return
 if(seq||g==='tune'||(level.value&&g==='dough')){
  if(g==='tune')sound(i)
  const index=g==='tune'&&level.value>=2?target.value.length-1-step.value:step.value
  if(i!==target.value[index]){
   if(level.value&&g!=='parcel'&&g!=='tune'){reset('顺序有误，再看一遍。');return}
   if(g==='parcel'&&level.value){reset('地点不对，请从第一件重新送。');return}
   if(g==='parcel'||g==='tune')step.value=0
   note.value=g==='tune'?(level.value>=2?'从最后一个音重新倒着弹，也可以重听。':'从第一个音重新弹，也可以重听。'):g==='parcel'?'送错地点了，请从第一件重新送。':'顺序不对，再看看标出的下一项。'
   return
  }
  if(++step.value===target.value.length)win()
  else if(g==='parcel'&&level.value>=2&&step.value%(5-level.value)===0){
   list.value.push(list.value.shift()!)
   note.value='邮戳对照表已更新。'
  }
 }else if(g==='dough'){
  if(i!==(step.value===8?2:step.value%2)){note.value='顺序不对。'+progress.value;return}
  if(++step.value===9)win()
 }else if(g==='light'){
  list.value=toggleLights(a,i);step.value++
  if(list.value.every(Boolean))win()
  else if(level.value&&step.value>=limit.value)reset('次数用完了，已恢复原题。')
 }else if(g==='match'){
  if(mode.value==='flip'||open.value.includes(i)||a[i]<0)return
  open.value.push(i)
  if(open.value.length===2){
   const j=open.value[0]
   if(a[j]===a[i]){a[j]=a[i]=-1;open.value=[];if(++step.value===4)win()}
   else {mode.value='flip';attempts.value++;start.value=performance.now()}
  }
 }else if(g==='berry'){
  if(a[i]===0){note.value='这颗是青果，找找红果吧。';return}
  if(a[i]===1){
   if(level.value)list.value=pluck(a,i)
   else a[i]=-1
   if(++step.value===berryCount.value)win()
   else if(level.value&&!list.value.includes(1))reset('只剩青果。换个顺序，从原来的枝头再摘一次。')
  }
 }else if(g==='bells'){
  sound(a[i])
  if(chosen.value<0)chosen.value=i
  else{
   const j=chosen.value
   if(level.value&&Math.abs(i-j)>1){note.value='只能交换相邻的风铃。';return}
   if(i!==j)step.value++
   ;[a[i],a[j]]=[a[j],a[i]];chosen.value=-1
   if(a.every((n,k)=>n===k))win()
   else if(level.value&&step.value>=limit.value)reset('交换次数用完了，试着每次把较大的数字往右移。')
  }
 }else if(g==='stars'){
  if(level.value&&target.value[step.value]!==i){reset('点错了，看看这颗星的位置。');return}
  if(!level.value&&step.value!==i){note.value='从第 '+(step.value+1)+' 颗星接着连。';return}
  note.value='';if(++step.value===7)win()
 }else if(isMap){
  const next=slide(map.value,chosen.value<0?0:chosen.value,i,g==='trail')
  if(next===(chosen.value<0?0:chosen.value)){note.value='这边走不通，换个方向吧。';return}
  chosen.value=next;step.value++
  if(stops.value.includes(next)){
   stops.value=stops.value.filter(k=>k!==next)
   note.value=stops.value.length?'还剩 '+stops.value.length+' 颗星。':'收齐了，前往终点！'
  }
  if(map.value[next]==='⚑'&&!stops.value.length)win()
  else if(level.value&&step.value>=limit.value)reset('步数用完了，试试另一条路线。')
  else if(map.value[next]==='⚑')note.value='还有星星没收集。'
  else if(!level.value&&g==='compass'&&step.value>=8)reset('路标走偏了，再来一次。')
 }
}
function pause(){
 if(hold){cancelCharge();return}
 if(paused.value||!['running','flip','reeling'].includes(mode.value))return
 pausedAt=performance.now();paused.value=true;silence()
}
function resume(){
 if(!paused.value||document.hidden)return
 prev=performance.now()
 start.value+=prev-pausedAt
 paused.value=false
 if(g==='tune'&&chosen.value>=0)sound(chosen.value)
 void nextTick(()=>root.value?.querySelector('button')?.focus())
}
function visibility(){if(document.hidden)pause()}
watch(()=>!paused.value&&(mode.value==='running'||mode.value==='flip'||mode.value==='reeling'),(active,_,cleanup)=>{
 if(!active)return
 const timer=window.setInterval(advance,32)
 cleanup(()=>clearInterval(timer))
})
retry()
onMounted(()=>{
 focusGame()
 document.addEventListener('visibilitychange',visibility)
 window.addEventListener('blur',pause)
})
onBeforeUnmount(()=>{
 notes.abort()
 document.removeEventListener('visibilitychange',visibility)
 window.removeEventListener('blur',pause)
})
</script>
<template>
 <section class="life-game" ref="root" :aria-label="entry[1]" tabindex="-1" @keydown="move" @keydown.esc.stop.prevent="emit('back')">
  <div class="life-title">
   <strong>{{entry[1]}}</strong>
   <span v-if="level">{{hue}} · 第 {{level}} / 3 关</span>
   <button v-else-if="!won && !mode && !step && !paused" @click="change(1)">三关挑战</button>
  </div>
  <ActivityStage :game="g" :step="step" :value="value" :list="list" :target="target" :chosen="chosen" :mode="mode" :won="won" :open="open" :paused="paused"/>
  <div v-if="won" class="life-win" role="status">
   <span>✦</span>
   <template v-if="halfway">第 {{level}} 关完成</template>
   <template v-else>{{level?'三关完成 · ':''}}纪念品「{{entry[3]}}」</template>
   <div class="life-row">
    <button v-if="halfway" @click="change(level+1)">下一关</button>
    <button v-else-if="!level" @click="change(1)">三关挑战</button>
   </div>
  </div>
  <template v-else-if="paused">
   <p role="status">已暂停，进度已保留。</p>
   <button @click="resume">继续</button>
  </template>
  <template v-else>
   <p>{{instructions}}</p>
   <div v-if="studying && g!=='stars'" class="life-sample study">
    <span v-for="(k,i) in studyText" :key="i">{{k}}</span>
   </div>
   <button v-if="studying && g!=='stars'" @click="studying=false;note=''">记好了</button>
   <template v-else-if="timing">
    <div class="life-meter"><i :class="{ice:g==='curl'}" :style="{left:(center-width/2)+'%',width:width+'%'}"/><b :style="{left:value+'%'}"/></div>
    <button v-if="hold" class="charge" @pointerdown.prevent="charge" @pointerup.prevent="release($event.pointerId)"
     @pointercancel="cancelCharge" @lostpointercapture="cancelCharge" @contextmenu.prevent
     @keydown.space.prevent="space" @keyup.space.prevent="release('space')" @keydown.enter.prevent="!$event.repeat&&(mode==='running'?stop():run())"
     @blur="cancelCharge" @click="!$event.detail&&(mode==='running'?stop():run())">{{mode==='running'?'松手出击':'按住蓄力'}}</button>
    <button v-else @click="mode==='running'?stop():run()">{{mode!=='running'?'开始':g==='beat'?'敲击':step?'收起':'翻面'}}</button>
   </template>
   <template v-else-if="g==='kettle'">
    <div class="life-meter"><i :style="{left:teaCenter-15+'%',width:'30%',background:'#76cfa0'}"/><b :style="{left:value+'%'}"/></div>
    <button @click="mode==='running'?value=Math.min(100,value+12):run()">{{mode==='running'?'加柴 · '+last.toFixed(1)+' 秒':'生火'}}</button>
   </template>
   <template v-else-if="g==='fish'">
    <div v-if="mode==='reeling'" class="life-meter"><i style="left:34%;width:36%;background:#76cfa0"/><b :style="{left:value+'%'}"/></div>
    <div v-else class="fishing" :class="{bite:value}"><i/>{{value?'咬钩了！':mode?'静候鱼儿…':'冰面很平静'}}</div>
    <button @click="fish">{{mode==='reeling'?'收线 · '+reel.toFixed(1)+' 秒':mode?'收线':'抛线'}}</button>
   </template>
   <template v-else-if="seq">
    <template v-if="level&&g==='parcel'">
     <div class="postal-key"><span v-for="(n,k) in list" :key="k">{{symbol[k]}} {{places[n]}}</span></div>
     <div class="life-sample">邮戳 {{symbol[list.indexOf(target[step])]}}</div>
    </template>
    <div class="life-sample" v-else-if="g==='parcel'">送往 {{places[target[step]]}}</div>
    <div class="life-sample" v-else-if="!level"><template v-for="(n,j) in sample" :key="j"><span :class="{next:j===(g==='wreath'?sample.length-1-step:step)}">{{keys[n]}}</span>{{' '}}</template></div>
    <div class="life-row"><button v-for="(k,i) in keys" :key="i" @click="pick(i)">{{k}}</button></div>
    <small>已完成 {{step}} / {{target.length}}</small>
   </template>
   <template v-else-if="g==='tune'">
    <button @click="run">{{mode==='running'?'从头听':mode?'重听':'听旋律'}}</button>
    <div class="life-row"><button v-for="n in 5" :key="n" :aria-pressed="chosen===n-1" :disabled="mode!=='answer'" @click="pick(n-1)">{{n}}</button></div>
    <small>{{mode==='answer'?'轮到你了 · '+step+' / '+target.length:'注意亮起的琴键'}}</small>
   </template>
   <template v-else-if="g==='dough'">
    <div class="life-row"><button v-for="(s,i) in dough" :key="s" @click="pick(i)">{{s}}</button></div>
   </template>
   <template v-else-if="g==='cocoa'||g==='lens'">
    <label v-for="(n,i) in list" :key="i" class="life-dial">
     <span>{{labels[i]}} · 当前 {{n}}<span v-if="!level" class="dial-goal"> / 目标 {{target[i]}}</span></span>
     <input type="range" min="0" :max="g==='cocoa'?5:10" v-model.number="list[i]" @input="note=''"/>
    </label>
    <button @click="mix">{{g==='cocoa'?'搅拌':'对焦'}}</button>
   </template>
   <template v-else-if="isMap">
    <div class="life-map"><span v-for="(t,i) in map" :key="i" :class="{checkpoint:stops.includes(i)}">{{(chosen<0?0:chosen)===i?'●':stops.includes(i)?'★':t==='⚑'&&g==='tracks'?'🦊':t==='■'?'▰':g==='tracks'?'⠢':t}}</span></div>
    <div class="life-row"><button v-for="(n,i) in offsets" :key="n" @click="pick(n)">{{['←','↑','↓','→'][i]}}</button></div>
    <small>走了 {{step}} 步 {{level?'· 剩 '+(limit-step)+' 步':'· 可用方向键'}}</small>
   </template>
   <div v-else-if="g==='stars'" class="life-stars">
    <svg viewBox="0 0 100 100" preserveAspectRatio="none"><polyline :points="starPoints.slice(0,step).map(s=>s.join(',')).join(' ')" fill="none" stroke="#ffdf92"/></svg>
    <button v-for="([x,y],i) in starPoints" :key="i" :style="{left:x+'%',top:y+'%'}" :disabled="studying || i<step" :aria-label="level&&!studying&&i>=step&&i<hiddenStars?'位置 '+(target[i]+1):undefined" @click="pick(level?target[i]:i)">{{!level||studying||i<step||i>=hiddenStars?i+1:'✧'}}</button>
   </div>
   <div v-else class="life-grid" :class="g">
    <button v-for="(n,i) in list" :key="i" :disabled="n===-1"
     :aria-label="g==='berry'?(n<0?'已摘下':n?'红果':'青果'):g==='match'?(n<0?'已配对':open.includes(i)?fruit[n]:'翻开第 '+(i+1)+' 片雪'):g==='light'?'第 '+(i+1)+' 盏灯':undefined"
     :aria-pressed="g==='light'?!!n:g==='bells'?chosen===i:undefined" @click="pick(i)">
     {{n===-1?'✓':g==='berry'?n?'🔴':'🟢':g==='light'?n?'✦':'○':g==='match'?open.includes(i)?fruit[n]:'❄':n+1}}
    </button>
   </div>
   <button v-if="studying&&g==='stars'" @click="studying=false;note=''">记好了</button>
   <small v-if="progress">{{progress}}</small>
   <p role="status" v-if="note">{{note}}</p>
  </template>
  <div class="life-row"><button @click="emit('back')">回到活动</button><button v-if="level" @click="change(0)">回练习</button>
   <button v-if="!halfway||!won" @click="won&&level?change(1):retry()">{{won?'再玩一次':level?'重试本关':'重新开始'}}</button></div>
 </section>
</template>
<style scoped>
.life-game{display:grid;grid-template-columns:minmax(0,1fr);gap:10px;text-align:center;align-items:center;color:#fff4db}
.life-title{display:flex;align-items:center;justify-content:space-between;gap:6px;min-height:44px}
.life-title span,.postal-key{color:#c4dbe9;font-size:13px}
.life-title button,.life-win button{color:var(--gold);font-size:14px}
.life-game small{white-space:normal;letter-spacing:normal;font-family:inherit}
.life-game .study{display:flex;flex-wrap:wrap;justify-content:center;gap:4px}
.life-game .study span,.postal-key span{display:inline-block;padding:6px 7px;background:#ffdd9912;border-radius:10px}
.postal-key{display:flex;justify-content:space-evenly;gap:4px}
.life-map .checkpoint{color:#ffe292;background:#ddb75321;border-radius:50%}
.life-title strong,.life-win{color:var(--gold);font-size:19px}
.life-win{padding:25px 0;animation:town-show .4s}.life-win span{display:block;font-size:52px}
.life-game p,.life-game small{color:#c4dbe9;font-size:13px}
.life-row,.life-grid{display:flex;gap:6px;justify-content:center;flex-wrap:wrap}
.life-grid{display:grid;grid-template-columns:repeat(4,1fr)}.life-grid.light{grid-template-columns:repeat(3,1fr)}
.life-game button{touch-action:manipulation;min-height:44px!important}
.life-game button.charge{touch-action:none;-webkit-touch-callout:none}
.life-game button[aria-pressed=true]{background:#ffdf9a!important;color:#16364c!important;opacity:1;transition:none}
.life-game>.life-row:not(:last-child) button,.life-game .life-grid button{min-width:44px;padding-inline:5px}
.life-grid.bells{grid-template-columns:repeat(5,minmax(0,1fr))}
.life-game>.life-row:last-child button{padding-inline:9px!important;font-size:13px!important}
.life-game>.life-row:last-child{border-top:1px solid #fff2;padding-top:8px}
.life-game button:disabled{cursor:default}
.life-sample span{display:inline-block;padding:0 4px;line-height:1.75}
.life-sample .next{color:white;box-shadow:inset 0 -2px var(--gold)}
.life-game p[role=status]{color:var(--gold)}
@media(prefers-reduced-motion:reduce){.life-game .life-win{animation:none}}
.life-sample{color:var(--gold);font-size:17px}
.life-meter{margin:18px 4px;position:relative;height:16px;background:#bcddef38;border-radius:20px}
.life-meter>*{position:absolute;height:100%;border-radius:20px;top:0;background:#e3ad52}
.life-meter i.ice{background:#75cfff}.life-meter b{height:28px;width:6px;background:#fff;top:-6px;translate:-50%}
.life-map{display:grid;grid-template-columns:repeat(5,34px);line-height:30px;justify-content:center;background:#7cc1cf22;border-radius:22px}
.life-stars{position:relative;height:210px;background:#06183577;border-radius:20px}
.life-game .life-stars svg{width:100%;height:100%}.life-stars button{position:absolute;translate:-50% -50%;padding:0!important}
.life-game input[type=range]{display:block;width:100%;accent-color:var(--gold);padding:0}
.life-game .life-dial span{color:#fff4db}
.life-game .life-dial .dial-goal{color:#c4dbe9;display:inline-block;white-space:nowrap}
@media(max-height:760px){
 .life-game .life-dial{display:grid;grid-template-columns:min(10em,48%) minmax(0,1fr);align-items:center;text-align:left;gap:8px;margin:0;font-size:13px;line-height:1.45}
 .life-game .life-dial input{min-height:44px;margin:0}
 .life-stars{height:clamp(170px,calc(100dvh - 398px),210px)}
}
.fishing.bite{color:var(--gold)}
</style>
