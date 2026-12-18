import type {Place} from './market'
export const book={
 toast:['fire','烤棉花糖','两面都在金色区间翻面，别让糖烤焦。','焦糖雪团'],
 kettle:['fire','煮香料茶','让温度保持在绿区 3 秒。点加柴升温，停下会慢慢降温。','肉桂热茶'],
 yarn:['fire','编织围巾','按照样片补齐下一排的颜色。','格纹围巾'],
 dough:['bakery','揉面团','交替按压左右两侧，揉到 8 次，再对折。','发酵面团'],
 order:['bakery','甜点柜台','看清三份订单，按客人的顺序装盘。','点心盒'],
 cocoa:['bakery','调热可可','调到配方要求的份量，再搅拌。','热可可'],
 tune:['music','回声练耳','记下闪亮的琴键，按原顺序弹一遍。','初雪乐谱'],
 beat:['music','冬日节拍','圆点经过金色拍线时敲击，连续击中 4 拍。','铃鼓'],
 bells:['music','校准风铃','从低到高排列风铃。先点选一只，再与另一只交换。','铜风铃'],
 berry:['forest','采冬青果','只摘红色的成熟果子，留住青果。','冬青果篮'],
 tracks:['forest','雪地寻踪','从入口出发，沿相连的脚印找到小狐狸。','狐狸足印'],
 match:['forest','松林配对','每次翻开两片雪，找出四对相同的林中宝物。','松果挂件'],
 wood:['forest','劈柴','按住蓄力，指针进入木纹中心时松手，劈开三根木头。','一捆干柴'],
 fish:['lake','冰钓','放下鱼线，浮标沉下去时尽快收线。','银鳞小鱼'],
 curl:['lake','冰壶投掷','蓄力后松手，让冰壶停在蓝色靶心。注意冰面阻力。','蓝冰壶'],
 trail:['lake','冰面滑行','滑到障碍才停下，绕开冰块到达红旗。','冰晶奖章'],
 stars:['ridge','连星成图','按数字顺序连起星星，描出北斗七星。','星图'],
 compass:['ridge','雪山定向','按路标移动，在 8 步内到达帐篷。','登山徽章'],
 lens:['ridge','调焦观星','调节两枚镜片，使星光重合。','星光底片'],
 light:['hall','点亮钟楼','点亮全部九扇窗。每次会同时切换上下左右的灯。','窗花'],
 parcel:['hall','礼物分拣','把礼物送往标签上的建筑，连续送对 5 件。','邮戳'],
 wreath:['hall','松枝花环','按镜面对称的顺序，补齐花环的右半边。','冬青花环']
} as const satisfies Record<string,readonly [Place,string,string,string]>
export type Game=keyof typeof book
export const games=Object.keys(book) as Game[]
export const coop={fire:['围炉添柴','添一根柴','不灭的篝火'],bakery:['合烤节日面包','接力揉面','分享面包'],music:['冬夜合奏','接下一拍','星夜合奏曲']} as const
export function toggleLights(lamps:number[],i:number){
 return lamps.map((v,j)=>Math.abs(i%3-j%3)+Math.abs(Math.floor(i/3)-Math.floor(j/3))<=1?1-v:v)
}
export function shuffle<T>(list:T[]){
 const a=list.slice()
 for(let n=a.length-1;n>0;n--){const j=Math.floor(Math.random()*(n+1));[a[n],a[j]]=[a[j],a[n]]}
 return a
}
export function slide(board:string[],from:number,offset:number,glide:boolean){
 let next=from
 do{
  const k=next+offset
  if(k<0||k>=board.length||Math.abs(k%5-next%5)>1||board[k]==='■')break
  next=k
 }while(glide&&board[next]!=='⚑')
 return next
}
export const maps={
 tracks:'··■■■'+'■···■'+'··■··'+'·■■■·'+'··■·⚑',
 trail:'·····'+'··■■·'+'■····'+'···■·'+'···■⚑',
 compass:'··■··'+'■···■'+'··■··'+'·■···'+'···■⚑'
}
export function stampKey(slug:string,slot:number|null){return 'ep.souvenirs.'+slug+'.'+(slot??'guest')}
export function album(key:string){
 try{return (JSON.parse(localStorage.getItem(key)||'[]') as unknown[]).filter((n):n is string=>typeof n==='string'&&n.length<25).slice(0,40)}
 catch{return []}
}
