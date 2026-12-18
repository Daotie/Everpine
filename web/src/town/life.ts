import type {Place} from './market'
export const book={
 toast:['fire','烤棉花糖','指针进入金色区时翻面，第二次进入时收起。','焦糖雪团'],
 kettle:['fire','煮香料茶','让温度保持在绿区 3 秒。点加柴升温，停下会慢慢降温。','肉桂热茶'],
 yarn:['fire','编织围巾','从左往右，按样片上的图案织一排。','格纹围巾'],
 dough:['bakery','揉面团','交替按压左右两侧，揉到 8 次，再对折。','发酵面团'],
 order:['bakery','甜点柜台','看清三份订单，按客人的顺序装盘。','点心盒'],
 cocoa:['bakery','调热可可','拖动滑块，让每种原料的份数与配方一致，再搅拌。','热可可'],
 tune:['music','回声练耳','记下闪亮的琴键，按原顺序弹一遍。','初雪乐谱'],
 beat:['music','冬日节拍','每趟指针进入金色区时敲一次，连续击中 4 拍。','铃鼓'],
 bells:['music','校准风铃','从低到高排列风铃。先点选一只，再与另一只交换。','铜风铃'],
 berry:['forest','采冬青果','摘下 5 颗红果，留下青果。','冬青果篮'],
 tracks:['forest','雪地寻踪','从入口出发，沿相连的脚印找到小狐狸。','狐狸足印'],
 match:['forest','松林配对','每次翻开两片雪，找出四对相同的林中宝物。','松果挂件'],
 wood:['forest','劈柴','按住蓄力，指针进入金色区时松手，劈开 3 根木头。','一捆干柴'],
 fish:['lake','冰钓','放下鱼线，浮标沉下去时尽快收线。','银鳞小鱼'],
 curl:['lake','冰壶投掷','按住蓄力，指针进入蓝色区时松手，让冰壶停在靶心。','蓝冰壶'],
 trail:['lake','冰面滑行','每次滑到冰块或边缘才停下。滑过旗子就算到达。','冰晶奖章'],
 stars:['ridge','连星成图','按数字顺序连起星星，描出北斗七星。','星图'],
 compass:['ridge','雪山定向','避开岩石，在 8 步内走到旗子处。','登山徽章'],
 lens:['ridge','调焦观星','拖动滑块，让两枚镜片都调到目标刻度，再对焦。','星光底片'],
 light:['hall','点亮钟楼','点亮全部九扇窗。每次会切换选中的灯和上下左右相邻的灯。','窗花'],
 parcel:['hall','礼物分拣','把礼物送往标签上的建筑，连续送对 5 件。','邮戳'],
 wreath:['hall','松枝花环','从右往左读图案，按这个顺序补齐花环。','冬青花环']
} as const satisfies Record<string,readonly [Place,string,string,string]>
export type Game=keyof typeof book
export const games=Object.keys(book) as Game[]
export const coop={fire:['围炉添柴','添一根柴','不灭的篝火'],bakery:['合烤节日面包','接力揉面','分享面包'],music:['冬夜合奏','接下一拍','星夜合奏曲']} as const
export function toggleLights(lamps:number[],i:number){
 return lamps.map((v,j)=>Math.abs(i%3-j%3)+Math.abs(Math.floor(i/3)-Math.floor(j/3))<=1?1-v:v)
}
export function shuffle<T>(list:T[],random=Math.random){
 const a=list.slice()
 for(let n=a.length-1;n>0;n--){const j=Math.floor(random()*(n+1));[a[n],a[j]]=[a[j],a[n]]}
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

// Challenges use a separate seed per attempt so "retry this round" keeps its
// puzzle, including track layout, even after input consumed random numbers.
export function gameRandom(seed:number){
 return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
}

export function pluck(berries:number[],i:number){
 return berries.map((v,j)=>j===i?-1:
  v>=0&&Math.abs(i%4-j%4)+Math.abs(Math.floor(i/4)-Math.floor(j/4))===1?1-v:v)
}
export function growBerries(level:number,random:()=>number){
 // Reverse a legal picking sequence. Every board has at least one full harvest.
 const order=shuffle(Array.from({length:12},(_,i)=>i),random).slice(0,6+level*2)
 let fruit=Array<number>(12).fill(-1)
 for(const i of order){
  fruit=pluck(fruit,i)
  fruit[i]=1
 }
 return fruit
}

type Course={tiles:string[],stops:number[],budget:number}
function countMoves(tiles:string[],stops:number[],glide:boolean){
 const complete=(1<<stops.length)-1
 const seen=new Set<number>([0])
 const queue=[[0,0,0]]
 for(const [from,mask,d] of queue){
  for(const delta of [-5,1,5,-1]){
   const next=slide(tiles,from,delta,glide)
   const bit=stops.indexOf(next)
   const visited=bit<0?mask:mask|(1<<bit)
   if(tiles[next]==='⚑'&&visited===complete)return d+1
   const key=next*8+visited
   if(!seen.has(key)){seen.add(key);queue.push([next,visited,d+1])}
  }
 }
 return 0
}

export function course(game:keyof typeof maps,level:number,random:()=>number):Course{
 const glide=game==='trail'
 // Bounded search, including the stop-on-ice rule. The fixed fallback is also solvable.
 for(let trial=0;trial<40;trial++){
  const tiles=Array.from({length:25},(_,i)=>i===24?'⚑':i&&random()<.23?'■':'·')
  const choices=tiles.map((_,i)=>i).filter(i=>i>0&&i!==24&&tiles[i]!=='■'
    &&(!glide||[-1,1,-5,5].some(d=>slide(tiles,i,d,true)===i)))
  const stops=shuffle(choices,random).slice(0,level)
  if(stops.length!==level)continue
  const best=countMoves(tiles,stops,glide)
  if(best>=(glide?4:8)+level)return {tiles,stops,budget:best+3-level}
 }
 const tiles=maps[game].split(''),stops=(glide?[21,6,12]:[11,15,21]).slice(0,level)
 return {tiles,stops,budget:countMoves(tiles,stops,glide)+3-level}
}
