// The clock only advances while the player is at the counter. All amounts are local game points.
export const bread=['黄油圆包','可颂','黑麦包']
export const spreads=['草莓酱','蜂蜜','奶油']
export const equipment=[
 {name:'第二台烤箱',price:48,help:'同时烤两份面包'},
 {name:'保温烤盘',price:36,help:'出炉后多留 4 秒再烤焦'},
 {name:'双杯奶锅',price:42,help:'一次煮两杯可可'}
]
export const duration=75
export const readyAt=4
export const burnAt=(s:Shop)=>readyAt+(s.tools[1]?10:6)
export const goal=(s:Shop)=>Math.min(9,2+s.day)
export const patience=(s:Shop)=>Math.max(20,40-2*s.day)
export const schedule=(s:Shop)=>Math.max(5,11-s.day)
export type Order={id:number,recipe:number,topping:number,drink:boolean,left:number,seat?:number,pair?:number,bonusLeft?:number}
type Oven={recipe:number,elapsed:number}
type Shift={
 time:number,served:number,lost:number,burnt:number,earnings:number,chain:number,best:number,
 serial:number,arrival:number,orders:Order[],ovens:Oven[],plate:number,topping:number,drink:boolean,
 cups:number,brewing:number,tip:string,golden?:boolean
}
export type Shop={day:number,coins:number,record:number,tools:boolean[],shift:Shift|null,report:null|{
 served:number,earnings:number,lost:number,burnt:number,best:number,day:number,cleared:boolean
}}
export const newShop=():Shop=>({day:1,coins:0,record:0,tools:[false,false,false],shift:null,report:null})
const empty=():Oven=>({recipe:-1,elapsed:0})
const pick=(n:number)=>Math.floor(Math.random()*n)
export const pairWindow=7
export const pairBonus=8
// Keep a guest in the same place for the whole order, including across reloads.
function vacant(orders:Order[]){
 return [1,0,2].find(seat=>!orders.some(o=>o.seat===seat))
}
function arrive(s:Shop,joining?:number){
 const f=s.shift!
 const id=++f.serial
 const first=s.day===1&&id===1
 const recipe=first?0:pick(s.day===1?2:3)
 const topping=first?0:pick(3)
 const drink=!first&&(id===2||Math.random()<(s.day>=3?.6:.35))
 const order:Order={id,recipe,topping,drink,left:patience(s),seat:vacant(f.orders)}
 // Parties arrive together only at an empty counter. The third slot stays open for walk-ins.
 const pair=s.day>=2&&!f.orders.length&&id%4===1
 if(pair||joining)order.pair=joining??id
 f.orders.push(order)
 f.arrival=schedule(s)
 if(pair)arrive(s,id)
}
export function start(s:Shop){
 if(s.shift)return
 s.report=null
 s.shift={time:duration,served:0,lost:0,burnt:0,earnings:0,chain:0,best:0,serial:0,arrival:0,
  orders:[],ovens:s.tools[0]?[empty(),empty()]:[empty()],plate:-1,topping:-1,drink:false,
  cups:0,brewing:0,tip:'把黄油圆包拖进左边的烤箱。'}
 arrive(s)
}
export function buy(s:Shop,index:number){
 const item=equipment[index]
 if(!item||s.shift||s.tools[index]||s.coins<item.price)return
 s.coins-=item.price
 s.tools[index]=true
}
function settle(s:Shop){
 const f=s.shift!
 const {served,earnings,lost,burnt,best}=f
 const cleared=served>=goal(s)
 s.report={day:s.day,served,lost,burnt,best,earnings,cleared}
 s.coins+=earnings
 if(cleared)s.day++
 s.record=Math.max(s.record,served)
 s.shift=null
}
export function tick(s:Shop,dt:number){
 const f=s.shift
 if(!f||!Number.isFinite(dt)||dt<=0)return
 f.time=Math.max(0,f.time-dt)
 if(!f.time){settle(s);return}
 for(const oven of f.ovens){
  if(oven.recipe<0||oven.elapsed>=burnAt(s))continue
  const wasRaw=oven.elapsed<readyAt
  oven.elapsed=Math.min(burnAt(s),oven.elapsed+dt)
  if(oven.elapsed>=burnAt(s)){
   f.burnt++
   f.chain=0
   f.tip='烤焦了。点烤箱清理，再烤一份。'
  }else if(wasRaw&&oven.elapsed>=readyAt)f.tip=bread[oven.recipe]+'烤好了，拖到瓷盘上。'
 }
 if(f.brewing>0){
  f.brewing=Math.max(0,f.brewing-dt)
  if(!f.brewing)f.cups=s.tools[2]?2:1
 }
 for(const o of f.orders){
  o.left-=dt
  if(o.bonusLeft!==undefined){
   o.bonusLeft-=dt
   if(o.bonusLeft<=0){delete o.bonusLeft;delete o.pair}
  }
 }
 const expired=f.orders.filter(o=>o.left<=0)
 if(expired.length){
  f.lost+=expired.length
  f.orders=f.orders.filter(o=>o.left>0)
  for(const order of f.orders){
   if(order.pair&&expired.some(e=>e.pair===order.pair))delete order.pair
  }
  f.chain=0
  f.tip='客人已离开。盘里的面包可留给下一位。'
 }
 f.arrival-=dt
 if(!f.orders.length||f.orders.length<3&&f.arrival<=0)arrive(s)
}
export type Action='bake'|'oven'|'spread'|'cocoa'|'serve'|'return'
export function act(s:Shop,kind:Action,i=0,target?:number){
 const f=s.shift
 if(!f)return
 switch(kind){
  case 'bake':{
   const slot=target===undefined?f.ovens.find(o=>o.recipe<0):f.ovens[target]
   if(!slot||slot.recipe>=0||!bread[i])return
   slot.recipe=i
   f.tip='烤 4 秒，亮绿灯时取出。可以同时煮可可。'
   break
  }
  case 'oven':{
   const o=f.ovens[i]
   if(!o||o.recipe<0||o.elapsed<readyAt)return
   if(o.elapsed>=burnAt(s))f.tip='烤箱清理好了。'
   else if(f.plate!==-1){f.tip='盘里已有面包，请先递给客人或撤下。';return}
   else{
    f.plate=o.recipe
    f.golden=o.elapsed<readyAt+2
    f.tip=f.golden?'火候正好，送出这份面包多得 2 币。':'把酱拖到面包上，划一下抹开。'
   }
   f.ovens[i]=empty()
   break
  }
  case 'spread':
   if(f.plate<0||!spreads[i])return
   f.topping=i
   f.tip='酱抹好了。换口味可以再抹一次。'
   break
  case 'cocoa':
   if(f.brewing)return
   if(f.drink){f.drink=false;f.cups++;f.tip='可可已放回奶锅。'}
   else if(f.cups){f.cups--;f.drink=true;f.tip='可可已上盘。拖回奶锅可撤下。'}
   else {f.brewing=3;f.tip='煮好后，把杯子拖到盘里。'}
   break
  case 'return':
   if(f.plate<0)return
   f.plate=f.topping=-1
   f.golden=false
   f.tip='面包已撤下。'
   break
  case 'serve':{
   const index=f.orders.findIndex(o=>o.id===i)
   const o=f.orders[index]
   if(!o)return
   if(o.recipe!==f.plate||o.topping!==f.topping||o.drink!==f.drink){
    f.tip=o.recipe!==f.plate?'需要'+bread[o.recipe]+'，请检查餐盘。':o.topping!==f.topping?'这份需要'+spreads[o.topping]+'。':o.drink?'还差一杯可可。':'这位客人不需要可可，请放回奶锅。'
    return
   }
   const speed=o.left>patience(s)*.6?3:0
   f.chain++
   f.best=Math.max(f.best,f.chain)
   const partner=o.pair?f.orders.find(other=>other!==o&&other.pair===o.pair):undefined
   if(partner)partner.bonusLeft=pairWindow
   const bonus=o.bonusLeft?pairBonus:0
   const income=10+Number(o.drink)*5+speed+Math.min(5,f.chain-1)+bonus+(f.golden?2:0)
   f.golden=false
   f.earnings+=income
   f.served++
   f.orders.splice(index,1)
   f.plate=f.topping=-1
   f.drink=false
   f.tip='交付成功，获得 '+income+' 枚松果币。'+(partner?'再送同行一单可加奖。':bonus?'含同行加奖 '+bonus+' 币。':speed?'含快速出餐奖励。':'')
   if(!f.orders.length)arrive(s)
   return income
  }
 }
}
// Keep saved games isolated from outfits, collectibles, account keys and other villages.
export const shopKey=(slug:string,slot:number|null)=>'ep.bakery.v1.'+slug+'.'+(slot??'guest')
export function restore(raw:string):Shop{
 const s:Shop=JSON.parse(raw)
 const count=(n:number)=>Number.isSafeInteger(n)&&n>=0
 const valid=(n:number)=>count(n)&&n<3
 const range=(n:number,max:number)=>Number.isFinite(n)&&n>=0&&n<=max
 if(!s||![s.day,s.coins,s.record].every(count)||s.day<1||!Array.isArray(s.tools)||s.tools.length!==3||!s.tools.every(v=>typeof v==='boolean'))throw Error()
 const f=s.shift
 if(f!==null&&(!f||(f.golden!==undefined&&typeof f.golden!=='boolean')||!range(f.time,duration)||!f.time||!range(f.brewing,3)||!Number.isFinite(f.arrival)||f.arrival>schedule(s)||
   ![f.serial,f.served,f.lost,f.burnt,f.best,f.chain,f.earnings,f.cups].every(count)||f.cups>2||
   ![f.plate,f.topping].every(n=>n===-1||valid(n))||typeof f.drink!=='boolean'||typeof f.tip!=='string'||
   !Array.isArray(f.ovens)||f.ovens.length!==(s.tools[0]?2:1)||f.ovens.some(o=>!(o.recipe===-1||valid(o.recipe))||!range(o.elapsed,burnAt(s)))||
   !Array.isArray(f.orders)||f.orders.length<1||f.orders.length>3||new Set(f.orders.map(o=>o.id)).size!==f.orders.length||
   f.orders.some(o=>!count(o.id)||!o.id||o.id>f.serial||
    (o.pair!==undefined&&(!count(o.pair)||!o.pair||o.pair>o.id||o.id>o.pair+1))||
    (o.bonusLeft!==undefined&&(!o.pair||!range(o.bonusLeft,pairWindow)))||
    !valid(o.recipe)||!valid(o.topping)||typeof o.drink!=='boolean'||!range(o.left,patience(s)))))throw Error()
 if(f){
  const occupied=f.orders.filter(o=>o.seat!==undefined)
  if(occupied.some(o=>!valid(o.seat!))||new Set(occupied.map(o=>o.seat)).size!==occupied.length)throw Error()
  for(const order of f.orders)order.seat??=vacant(f.orders)
 }
 const r=s.report
 if(r!==null&&(!r||f||![r.day,r.served,r.earnings,r.lost,r.burnt,r.best].every(count)||typeof r.cleared!=='boolean'))throw Error()
 return s
}
