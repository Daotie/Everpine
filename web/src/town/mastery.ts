import type {Game} from './life'

export type Achievement=Game|'bakery'
export const masteryKey=(slug:string,slot:number|null)=>'ep.mastery.v1.'+slug+'.'+(slot??'guest')+'.'

// Each stamp is independent. Concurrent wins in different tabs never replace
// each other or the existing souvenir and journal records.
export function readStamps(prefix:string,games:readonly Game[]){
 const earned=new Set<Achievement>()
 try{
  for(const id of [...games,'bakery'] as const){
   if(localStorage.getItem(prefix+id)==='1')earned.add(id)
  }
 }catch{/* Storage may be disabled. Winning still works in memory. */}
 return earned
}

export function saveStamp(prefix:string,id:Achievement){
 try{
  const key=prefix+id
  const current=localStorage.getItem(key)
  if(current!==null)return current==='1'
  localStorage.setItem(key,'1')
  return true
 }catch{return false}
}
