// A score is bounded to 32 strikes. Each interval is in eighth notes.
export type Note={pitch:number,steps:number}
export type Score={bpm:number,notes:Note[]}
export const maxNotes=32
export const noteNames=['哆','来','咪','发','嗦','拉','西','高音哆']
export const symbols=['1','2','3','4','5','6','7','1̇']
export const beatNames=['半拍','一拍','一拍半','两拍','两拍半','三拍','三拍半','四拍']
export const intervalMs=(bpm:number)=>30000/bpm
export const stepCount=(ms:number,bpm:number)=>Math.max(1,Math.min(8,Math.round(ms/intervalMs(bpm))))
function tune(title:string,bpm:number,pattern:number[][]){
 return {title,bpm,notes:pattern.map(([pitch,steps])=>({pitch:pitch-1,steps}))}
}
export const tunes=[
 tune('小鹿踏雪',104,[[3,1],[5,1],[6,2],[5,1],[3,1],[2,2],[1,1],[3,1],[5,2],[2,4],
                  [3,1],[5,1],[6,2],[8,1],[7,1],[5,2],[4,1],[2,1],[3,2],[1,4]]),
 tune('窗边的星光',78,[[5,3],[3,1],[2,2],[4,2],[6,2],[5,2],[3,3],[1,1],[3,2],[2,6],
                  [5,3],[3,1],[5,2],[6,2],[8,2],[7,2],[6,3],[5,1],[2,2],[1,6]])
]
export function copyScore(s:Score):Score{
 return {bpm:s.bpm,notes:s.notes.map(({pitch,steps})=>({pitch,steps}))}
}
export function readScore(raw:string|null):Score|undefined{
 if(!raw||raw.length>2048)return
 try{
  const s=JSON.parse(raw)
  if(!Number.isInteger(s?.bpm)||s.bpm<60||s.bpm>160||!Array.isArray(s.notes)||!s.notes.length||s.notes.length>maxNotes)return
  if(!s.notes.every((n:Note)=>Number.isInteger(n?.pitch)&&n.pitch>=0&&n.pitch<8&&Number.isInteger(n.steps)&&n.steps>=1&&n.steps<=8))return
  return copyScore(s)
 }catch{return}
}
export function scoreKey(slug:string,slot:number|null,number:number){
 return 'ep.musicbox.v1.'+encodeURIComponent(slug)+'.'+(slot??'guest')+'.'+number
}
