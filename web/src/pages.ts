import type {Wish} from './api'
import {slots} from './tree'

// Absolute slot numbers keep pre-pagination wishes at the same coordinates.
export const pageSize=slots.length
export const pageOf=(slot:number)=>Math.floor(slot/pageSize)
export const onPage=(wishes:Wish[],page:number)=>wishes.filter(w=>w.slot!==null&&pageOf(w.slot)===page)
export function pageIds(wishes:Wish[]){
  const ids=new Set<number>()
  for(const w of wishes)if(w.slot!==null)ids.add(pageOf(w.slot))
  return ids.size?[...ids].sort((a,b)=>a-b):[0]
}
export function placement(wishes:Wish[],page:number){
  const used=new Set(wishes.map(w=>w.slot))
  // Stay on the current page if possible, otherwise reuse a free branch or start a fresh page.
  function available(id:number){
    return slots.map((_,i)=>id*pageSize+i).filter(i=>!used.has(i))
  }
  let free=available(page)
  if(!free.length){
    for(let id=0;!free.length;id++)free=available(id)
  }
  return free[Math.floor(Math.random()*free.length)]
}
