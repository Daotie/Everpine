import {computed,ref,watch} from 'vue'
import {bread,spreads,type Action,type Order} from './bakery'
import type {BakeryView} from './bakeryModels'

export interface CounterState extends BakeryView{
 orders:Order[]
 patience:number
 first:boolean
 earnings:number
 message:string
 role?:'baker'|'server'
}
const index=(item:string)=>Number(item.split('-')[1])
const kind=(item:string)=>item.split('-')[0]
const propAt=(target:EventTarget|null)=>(target as HTMLElement|null)?.closest<HTMLElement>('[data-item]')?.dataset.item||''
type Point={x:number,y:number}
type Grip=Point&{kind:string,index:number,progress:number}
type Finger={id:number,from:string,x:number,y:number,box:DOMRect,previous?:Point}
export function useHands(state:CounterState,act:(action:Action,i?:number,target?:number)=>void,notice:(text:string)=>void){
 const selected=ref(''),over=ref(''),drag=ref<Grip>(),confirm=ref(false)
 let finger:Finger|undefined
 const picked=computed(()=>kind(selected.value))
 const tray=computed(()=>[bread[state.plate],spreads[state.topping],state.drink?'可可':''].filter(Boolean).join(' · ')||'空盘')
 function cancel(){
  finger=undefined
  selected.value=over.value=''
  drag.value=undefined
  confirm.value=false
 }
 // Changing the queue must never hand a meal to the next person in the same position.
 watch(()=>state.orders.map(o=>o.id),(ids,previous)=>{
  const left=previous.filter(id=>!ids.includes(id))
  if(!left.length||state.paused)return
  if(state.role){cancel();return}
  if(picked.value==='plate'||finger?.from==='plate'){
   const aiming=index(over.value)
   if(aiming&&ids.includes(aiming))return
   cancel()
   notice('客人已离开，餐点还在盘里。')
  }
 })
 watch(()=>state.paused,cancel)
 const done=(i:number)=>state.ovens[i]?.elapsed>=state.readyAt
 const burnt=(i:number)=>state.ovens[i]?.elapsed>=state.burnAt
 function accepts(to:string){
  const dest=kind(to)
  switch(picked.value){
   case 'dough':return dest==='oven'&&state.ovens[index(to)]?.recipe===-1
   case 'oven':return burnt(index(selected.value))?to==='bin':to==='plate'&&state.plate<0
   case 'jam':return to==='plate'&&state.plate>=0
   case 'pot':return to==='cup'||to==='plate'
   case 'cup':return state.drink?to==='pot':to==='plate'
   case 'plate':return dest==='guest'||to==='bin'
  }
  return false
 }
 function pickup(from:string,byTap:boolean){
  if(state.role){
   const oven=['dough','oven'].includes(kind(from))
   if(oven&&state.role!=='baker')return notice('面包和烤箱交给掌炉伙伴吧')
   if(!oven&&state.role==='baker'&&from!=='bin')return notice('出炉后，伙伴会接手配餐和递餐')
   if(oven&&state.plate>=0)return notice('这份面包已经出炉，等伙伴递餐')
  }
  const i=index(from)
  switch(kind(from)){
   case 'dough':
    if(!state.ovens.some(o=>o.recipe<0))return notice('烤箱满了，先取出烤好的面包。')
    break
   case 'oven':
    if(state.ovens[i].recipe===-1)return notice('把下方篮里的面包拖进烤箱。')
    if(!done(i))return notice('还没烤好，等炉灯变绿。')
    if(burnt(i)&&byTap)return act('oven',i)
    if(!burnt(i)&&state.plate>=0)return notice('盘里还有面包，先递餐或拖到回收桶。')
    break
   case 'pot':
    if(state.drink)return notice('杯子已满，拖回奶锅可撤下。')
    if(state.brewing)return notice('可可还在煮。')
    if(!state.cups)return act('cocoa')
    break
   case 'cup':
    if(!state.drink&&!state.cups)return notice(state.brewing?'可可还在煮。':'先点一下右侧的奶锅煮可可。')
    break
   case 'jam':
    if(state.plate<0)return notice('先把烤好的面包放在瓷盘上。')
    break
   case 'plate':
    if(state.plate<0)return notice('把烤好的面包拖到这里。')
    break
   case 'guest':return notice('把盘里的餐点拖给这位客人。')
   case 'bin':return notice('把不要的面包拖到这里，可在撤下前取消。')
   default:return
  }
  selected.value=from
 }
 function place(to:string,byTap:boolean){
  const from=selected.value,i=index(from),type=picked.value
  const allowed=accepts(to),progress=drag.value?.progress??0
  cancel()
  if(!allowed){
   if(byTap&&from!==to)return pickup(to,true)
   if(type==='oven'&&burnt(i))return notice('已经烤焦，点炉门清理。')
   if(type==='dough'&&kind(to)==='oven')return notice('这台烤箱已经放了面包。')
   return
  }
  switch(type){
   case 'dough':return act('bake',i,index(to))
   case 'oven':return act('oven',i)
   case 'jam':
    if(!byTap&&progress<1)return notice('按住酱勺，在面包上横划一小段再松手。')
    return act('spread',i)
   case 'pot':case 'cup':return act('cocoa')
   case 'plate':
    if(to==='bin'){confirm.value=true;return}
    return act('serve',index(to))
  }
 }
 function tap(item:string){
  if(state.paused||!item||confirm.value)return
  if(selected.value)place(item,true)
  else pickup(item,true)
 }
 function down(e:PointerEvent){
  if(finger||!e.isPrimary||e.button!==0||state.paused||confirm.value)return
  const from=propAt(e.target)
  if(!from){cancel();return}
  const el=e.currentTarget as HTMLElement
  finger={id:e.pointerId,from,x:e.clientX,y:e.clientY,box:el.getBoundingClientRect()}
  el.setPointerCapture(e.pointerId)
 }
 function move(e:PointerEvent){
  const hand=finger
  if(!hand||hand.id!==e.pointerId)return
  const b=hand.box
  const x=(e.clientX-b.left)/b.width,y=(e.clientY-b.top)/b.height
  if(!drag.value){
   if(Math.hypot(hand.x-e.clientX,hand.y-e.clientY)<6)return
   selected.value=''
   pickup(hand.from,false)
   if(!selected.value){cancel();return}
   const k=picked.value,i=index(hand.from)||0
   drag.value={x,y,progress:0,kind:k==='pot'?'cup':k,index:k==='oven'?state.ovens[i].recipe:i}
  }
  const grip=drag.value
  grip.x=x
  grip.y=y
  const hit=propAt(document.elementFromPoint(e.clientX,e.clientY))
  over.value=accepts(hit)?hit:''
  if(grip.kind==='jam'){
   // Only count motion on the bread. Travel from the jar is not a spreading stroke.
   if(hit==='plate'){
    if(hand.previous)grip.progress=Math.min(1,grip.progress+Math.abs(x-hand.previous.x)/.058)
    hand.previous={x,y}
   }else hand.previous=undefined
  }
 }
 function up(e:PointerEvent){
  if(finger?.id!==e.pointerId)return
  move(e)
  if(!finger)return
  const from=finger.from
  finger=undefined
  if(drag.value)place(propAt(document.elementFromPoint(e.clientX,e.clientY)),false)
  else tap(from)
 }
 function interrupted(e:PointerEvent){if(finger?.id===e.pointerId)cancel()}
 function visual(item:string){
  return {picked:selected.value===item,destination:accepts(item),aiming:over.value===item}
 }
 const hint=computed(()=>{
  switch(picked.value){
   case 'dough':return '放进亮起的烤箱'
   case 'oven':return burnt(index(selected.value))?'拖进回收桶清理':'把面包放进中央的瓷盘'
   case 'jam':return !drag.value?'点盘里的面包抹酱':drag.value.progress>=1?'抹好了，松手即可':'沿面包左右划动，抹开'+spreads[index(selected.value)]
   case 'plate':return '递给客人，或拖进回收桶撤下'
   case 'pot':return '拖到杯子里接可可'
   case 'cup':return state.drink?'拖回奶锅可撤下可可':'把这杯可可放上瓷盘'
  }
  if(state.message)return state.message
  const matching=state.orders.filter(o=>o.recipe===state.plate&&o.topping===state.topping)
  const o=matching.find(o=>o.drink===state.drink)??matching[0]
  if(state.ovens.some((_,i)=>burnt(i)))return '有面包烤焦了，点炉门清理'
  if(state.plate>=0){
   if(!state.orders.some(o=>o.recipe===state.plate))return '还没人点这款面包，可以等下一位或拖到回收桶'
   if(state.topping<0)return '把酱勺拖到面包上，左右划一下'
   if(!o)return '口味没对上，换一罐酱重新抹就好'
   if(o?.drink&&!state.drink)return state.cups?'把煮好的可可拖到盘里':'这位客人还要可可，'+(state.brewing?'等可可煮好':'点奶锅煮一杯')
   if(o&&!o.drink&&state.drink)return '把盘里的可可拖回奶锅'
   return '拖动盘里的餐点，递给对应的客人'
  }
  if(state.ovens.some((_,i)=>done(i)))return '烤好了！把面包拖到盘里'
  if(state.ovens.some(o=>o.recipe>=0))return state.cups||state.brewing||state.drink?'等烤箱亮绿灯，再把面包取出来':'等炉灯变绿。想备一杯可可，可以点奶锅'
  return '把客人想要的面包拖进左边的烤箱'
 })
 return {down,move,up,tap,interrupted,cancel,confirm,drag,selected,over,visual,hint,tray}
}
