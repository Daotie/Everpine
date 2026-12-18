import { confirmAction } from './confirmAction'
import {computed,onBeforeUnmount,reactive,watch} from 'vue'

// Only opaque identifiers may be saved. Presence of this tree's record is the opt-in flag.
export type Marks={read:Set<string>,starred:Set<string>,save:boolean,warning:string}
const storage=(tree:string)=>'everpine.mailbox.v1.'+tree
const blank=():Marks=>({read:new Set(),starred:new Set(),save:false,warning:''})
const safeIds=(ids:unknown)=>new Set<string>(Array.isArray(ids)?ids.filter(id=>typeof id==='string'&&/^[a-f0-9-]{36}$/.test(id)):[])

export function useMailbox(ownerId:()=>string){
  const records=reactive(new Map<string,Marks>())
  const empty=blank()
  function load(id:string){
    const state=blank()
    try{
      const saved=localStorage.getItem(storage(id))
      if(saved){
        const source=JSON.parse(saved)
        state.starred=safeIds(source.starred)
        state.read=safeIds(source.read)
        state.save=true
      }
    }catch{state.warning='本机记录不可用，已读和星标只在当前页面有效。'}
    records.set(id,state)
  }
  watch(ownerId,id=>{if(id&&!records.has(id))load(id)},{immediate:true,flush:'sync'})
  const marks=computed(()=>records.get(ownerId())??empty)
  function sync(e:StorageEvent){
    for(const id of records.keys()){
      if(e.key===storage(id)||e.key===null)load(id)
    }
  }
  window.addEventListener('storage',sync)
  onBeforeUnmount(()=>window.removeEventListener('storage',sync))
  function persist(){
    const id=ownerId(),current=marks.value
    if(!id||!current.save)return
    try{
      localStorage.setItem(storage(id),JSON.stringify({read:[...current.read],starred:[...current.starred]}))
      current.warning=''
    }catch{
      current.save=false
      current.warning='保存失败。新标记只在当前页面有效，旧记录可能仍在本机。'
    }
  }
  function markRead(id:string){
    if(!ownerId()||marks.value.read.has(id))return
    marks.value.read.add(id)
    persist()
  }
  function star(id:string){
    if(!ownerId())return
    const set=marks.value.starred
    if(!set.delete(id))set.add(id)
    persist()
  }
  function forgetMail(id:string){
    records.delete(id)
    try{localStorage.removeItem(storage(id));return true}
    catch{return false}
  }
  function toggleSave(){
    const current=marks.value
    if(current.save){
      try{localStorage.removeItem(storage(ownerId()));current.save=false;current.warning=''}
      catch{current.warning='浏览器阻止了移除，请在浏览器设置中清除本站数据。'}
    }else{
      current.save=true
      persist()
    }
  }
  async function clearMarks(){
    if(!await confirmAction('清空阅读记录', '清空这棵树在本机的已读和星标，并停止保存这些标记？树上的信会保留。'))return
    const id=ownerId()
    const cleared=forgetMail(id)
    const next=blank()
    if(!cleared)next.warning='本机清除失败，请检查浏览器的站点数据设置。'
    records.set(id,next)
  }
  return {marks,markRead,star,toggleSave,clearMarks,forgetMail}
}
