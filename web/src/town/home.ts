import type { Member } from '../villageRenderer'
import type { Look } from './models'
export type Resident=Member & {look:Look;favorite:boolean;houseType?:HouseType|null}
export const starterStyles = [
 {id:'hazel',name:'榛果木屋',detail:'木雕阳台，壁炉旁有沙发和小熊'},
 {id:'dawn',name:'金色晨光',detail:'双坡阁楼，钢琴边摆着可可茶车'},
 {id:'harbor',name:'港湾夜色',detail:'观星塔楼，窗边有望远镜和书桌'},
 {id:'berry',name:'莓果花房',detail:'玻璃暖房，画架旁有茶车和圣诞树'},
 {id:'mist',name:'林间薄雾',detail:'松木山舍，窗边长凳和小雪狐相伴'},
] as const
export type HouseType=typeof starterStyles[number]['id']
export const zones={ground:'一层',upper:'二层',attic:'阁楼',cellar:'地下室',balcony:'阳台',yard:'庭院'} as const
export type Zone=keyof typeof zones
export const dyes=['','#b74948','#467a70','#5a709c','#d49c45','#986882','#eee6d0','#504447']
export const dyeNames=['原色','莓红','松绿','湖蓝','琥珀','紫藤','奶白','深栗']
export const finishes=['原材质','磨砂','亮漆','金属']
export type Item={kind:string;id:string;x:number;z:number;r:number;zone?:Zone;tint?:number;finish?:number;bundle?:string;selected?:boolean}
export const roomOf=(item:Item):Zone=>item.zone??'ground'
export type Visit={slot:number;nickname:string;at:number}
type Rooms=Partial<Record<Exclude<Zone,'ground'>,Pick<Look,'paper'|'floor'|'light'>>>
export type Design={privacy:'public'|'members'|'private';look:Look;items:Item[];rooms?:Rooms;activeZone?:Zone}
export const roomLook=(design:Design,zone:Zone):Look=>zone==='ground'?{...design.look}:{...design.look,...design.rooms?.[zone]}
export type Home=Design & {slot:number;version:number;mine:boolean;visits:Visit[];npcVisits?:{id:number;at:number}[];notes:(Visit & {id:string;text:string})[]}
export const catalogue: Record<string,[string,number,number]>={
 fireplace:['砖砌壁炉',2,1],record:['唱片机',1,1],book:['留言簿',1,1],photo:['照片墙',2,1],mailbox:['信箱',1,1],
 sofa:['绒布沙发',3,1],chair:['木椅',1,1],bed:['松木床',2,3],table:['圆桌',2,2],lamp:['落地灯',1,1],plant:['盆栽',1,1],shelf:['书柜',2,1],
 tree:['圣诞树',2,2],gift:['礼物',1,1],desk:['写字桌',2,1],stool:['圆凳',1,1],clock:['座钟',1,1],bear:['小熊',1,1],
 piano:['立式钢琴',2,1],cocoa:['可可茶车',2,1],wardrobe:['双门衣柜',2,1],ottoman:['针织坐墩',1,1],
 fox:['小雪狐',1,1],sleigh:['雪橇',2,1],lantern:['星光提灯',1,1],easel:['雪景画架',1,1],
 rug:['花纹地毯',3,2],screen:['松影屏风',2,1],telescope:['观星镜',1,1],bench:['窗边长凳',2,1]
}
export const sets:Record<string,string[]>={
 '起居':['sofa','chair','bed','table','desk','stool','ottoman','wardrobe','bench','rug','screen','shelf'],
 '灯火':['fireplace','lamp','lantern','clock','cocoa','plant'],
 '节日':['tree','gift','bear','fox','sleigh'],
 '爱好':['record','piano','easel','telescope','book','photo','mailbox']
}
export const palette:Record<keyof Look,[string,...string[]]>={
 wall:['外墙','#a85537','#d29a5a','#58867f','#ab654f','#f3d9ac','#7796ab','#b37988','#647970'],
 roof:['屋顶','#88434a','#386763','#415679','#a36546','#68496b','#265062','#a73843','#425046'],
 door:['门窗','#ab3c35','#397366','#485682','#e8ac56','#764660','#1d7181','#e48456','#6e8244'],
 garden:['庭院','#4e9367','#c7685a','#b48a4a','#7197ab','#f4e3bf','#386488','#be5369','#32716a'],
 paper:['墙纸','#e5bfa2','#769d98','#99a8c9','#c08080','#e5ca86','#3a5879','#a58ca6','#66887b'],
 floor:['地板','#be8055','#8f5446','#d7af80','#836658','#efe0b3','#755044','#b88380','#786858'],
 light:['灯光','#ffc271','#fff2c4','#ff9e7a','#abcfff','#ffe994','#bceee4','#ffc6d0','#ded1ff']
}
export const themes:Record<string,Look>={
 '榛果木屋':{wall:0,roof:0,door:0,garden:0,paper:0,floor:0,light:0},
 '金色晨光':{wall:4,roof:4,door:3,garden:4,paper:4,floor:4,light:4},
 '港湾夜色':{wall:5,roof:5,door:5,garden:5,paper:5,floor:5,light:5},
 '莓果花房':{wall:6,roof:6,door:6,garden:6,paper:6,floor:6,light:6},
 '林间薄雾':{wall:7,roof:7,door:7,garden:7,paper:7,floor:7,light:7}
}
export function size(it:Item){
 const [,a,b]=catalogue[it.kind]
 return it.r%2?[b,a]:[a,b]
}
function clear(it:Item,items:Item[]){
 const [w,d]=size(it)
 const margin=it.zone==='balcony'?2:0
 return it.x>=0&&it.z>=margin&&it.x+w<=10&&it.z+d<=8-margin&&!items.some(o=>{
  if(o.id===it.id||roomOf(it)!==roomOf(o))return false
  const [a,b]=size(o)
  return it.x<o.x+a&&it.x+w>o.x&&it.z<o.z+b&&it.z+d>o.z
 })
}
export function dragSet(it:Item,items:Item[]){
 const old=items.find(i=>i.id===it.id)
 if(!old)return [it]
 return items.filter(i=>i.id===it.id||roomOf(i)===roomOf(old)&&
   (old.selected&&i.selected||old.bundle&&old.bundle===i.bundle))
   .map(i=>i.id===it.id?it:{...i,x:i.x+(it.x-old.x),z:i.z+(it.z-old.z)})
}
export function fitsSet(group:Item[],items:Item[]){
 const ids=new Set(group.map(i=>i.id))
 const outside=items.filter(i=>!ids.has(i.id))
 return group.every(i=>clear(i,outside)&&clear(i,group))
}
export function fits(it:Item,items:Item[]){
 return fitsSet(dragSet(it,items),items)
}
export function layoutSet(group:Item[],items:Item[],op:'rotate'|'copy'|'transfer',target:Zone){
 if(!group.length||items.length+(op==='copy'?group.length:0)>96)return
 const ids=new Set(group.map(i=>i.id))
 const count=items.filter(i=>roomOf(i)===target&&(op==='copy'||!ids.has(i.id))).length
 if(count+group.length>48)return
 const bundles=new Map<string,string>()
 const left=Math.min(...group.map(i=>i.x)),top=Math.min(...group.map(i=>i.z))
 const end=Math.max(...group.map(i=>i.z+size(i)[1]))
 const draft=group.map(i=>{
  const it:Item={...i,zone:target}
  if(op==='rotate'){
   it.x=left+end-i.z-size(i)[1]
   it.z=top+i.x-left
   it.r=(i.r+1)%4
  }else if(op==='copy'){
   it.id=crypto.randomUUID()
   if(i.bundle){
    if(!bundles.has(i.bundle))bundles.set(i.bundle,crypto.randomUUID())
    it.bundle=bundles.get(i.bundle)
   }
  }
  return it
 })
 // Translate the whole footprint together. Rotation stays near its original anchor.
 const offsets=[]
 for(let x=-left;x<10-left;x++)for(let z=-top;z<8-top;z++)offsets.push({x,z,d:x*x+z*z})
 for(const {x,z,d} of offsets.sort((a,b)=>a.d-b.d)){
  if(op==='rotate'&&d>4)break
  const placed=draft.map(i=>({...i,x:i.x+x,z:i.z+z}))
  if(fitsSet(placed,items))return placed
 }
}
export function firstSpace(kind:string,items:Item[],zone:Zone='ground'){
 const it={id:crypto.randomUUID(),kind,x:0,z:0,r:0,zone}
 for(const z of [3,4,2,5,1,6,0,7])for(const x of [4,5,3,6,2,7,1,8,0,9]){
  Object.assign(it,{x,z})
  if(fits(it,items))return it
 }
}
export function snapshot({items,look,privacy,rooms}:Design):Design{
 return {items:items.map(({selected,...i})=>i),look:{...look},privacy,
  rooms:Object.fromEntries(Object.entries(rooms??{}).map(([k,v])=>[k,{...v}]))}
}
export const initialLook=(i:number):Look=>({wall:i%4,door:(i+2)%4,roof:(i+1)%4,garden:i%4,paper:0,floor:0,light:0})
