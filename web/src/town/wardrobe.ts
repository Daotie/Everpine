// Indices are stored in player profiles and sent to peers. Append new looks only.
const coats=[
 ['莓红','#d23e3c'],['靛蓝','#405fa5'],['蜂蜜','#e68c37'],['松绿','#207265'],
 ['奶茶斗篷','#c48b62'],['极夜礼服','#27335b'],['薄荷羽绒服','#65c5af'],['樱桃牛角扣','#ab2649'],
 ['月白风衣','#e7e2db'],['湖蓝滑雪服','#277fc4'],['杏桃羊羔绒','#f8a288'],['葡萄灯芯绒','#804680'],
 ['红茶格纹','#904136'],['松石大衣','#157b87'],['向日葵雨衣','#ffbe22'],['雪紫披肩','#b394d8'],
 ['可可工装','#754b39'],['蓝莓夹克','#596dbb'],['鼠尾草棉衣','#819753'],['玫瑰舞裙','#e86595']
]
const scarves=[
 ['青松','#18534c'],['蔓越莓','#b53554'],['奶油','#ffebb2'],['丁香','#a973ce'],
 ['冰蓝条纹','#60b5e5'],['绯红蝴蝶结','#dc3434'],['奶咖流苏','#b6845b'],['午夜星星','#293057'],
 ['海盐格纹','#3d829c'],['桃粉绒球','#f69ab3'],['橘子领结','#ef792d'],['松针细条纹','#458458'],
 ['雪白绒领','#fff9ec'],['柠檬方巾','#fcdb42'],['浅滩双结','#53d2b2'],['葡萄流苏','#703481'],
 ['枫糖斜纹','#a74925'],['雾紫绒球','#c3aae4'],['薄荷星星','#288f83'],['金边丝带','#593342']
]
export const swatches={coat:coats.map(c=>c[1]),scarf:scarves.map(c=>c[1])}
export const faceStyles=[
 ['微笑','🙂'],['眯眼笑','😊'],['惊讶','😮'],['眨眼','😉'],
 ['大笑','😄'],['心动','😍'],['星星眼','🤩'],['飞吻','😘'],
 ['吐舌','😛'],['酷酷','😎'],['困倦','😴'],['害羞','😳'],
 ['大哭','😭'],['委屈','🥺'],['生气','😠'],['疑惑','🤨'],
 ['偷笑','😏'],['紧张','😅'],['晕乎乎','😵'],['得意','😌']
].map(([name,icon])=>({name,icon}))
export const choices={
 hair:['发型','绒帽','双丸子','短卷发','麻花辫','高马尾','银色短发','栗色波波头','蓬松双马尾',
  '小熊帽','猫耳帽','雪兔帽','贝雷帽','飞行帽','圣诞帽','鹿角发箍','花环卷发','蝴蝶结','侧编发','高丸子','滑雪镜'],
 coat:['冬衣',...coats.map(c=>c[0])],
 scarf:['围巾',...scarves.map(c=>c[0])],
 face:['表情',...faceStyles.map(c=>c.name)]
}
export type Outfit=Record<keyof typeof choices,number>
export const actions={idle:'结束动作',wave:'招手',dance:'跳舞',sit:'坐长椅',warm:'烤火',snow:'堆雪人',piano:'弹琴',skate:'滑冰'}
export type Activity=keyof typeof actions
export type Pose={x:number;z:number;yaw:number;look:Outfit;action:Activity}
export type Neighbour=Pose&{slot:number;id?:string}
export function outfit(o?:Partial<Outfit>):Outfit{
 const pick=(k:keyof Outfit)=>{
  const v=o?.[k]
  return typeof v==='number'&&Number.isInteger(v)&&v>=0&&v<choices[k].length-1?v:0
 }
 return {hair:pick('hair'),coat:pick('coat'),scarf:pick('scarf'),face:pick('face')}
}
export function sameLook(a:Outfit,b:Outfit){
 return a.hair===b.hair&&a.coat===b.coat&&a.scarf===b.scarf&&a.face===b.face
}
export function savedOutfit(key:string){
 try{return outfit(JSON.parse(localStorage.getItem(key)||'{}'))}catch{return outfit()}
}
export function iceCircuit(lake:{x:number;z:number},seconds:number){
 const t=seconds*1.04
 return {x:lake.x+3.1*Math.sin(t),z:lake.z+2.3*Math.cos(t),yaw:Math.atan2(3.1*Math.cos(t),-2.3*Math.sin(t))}
}
