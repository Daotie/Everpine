import {onBeforeUnmount,onMounted,ref} from 'vue'

type WebkitDocument=Document & {
 webkitFullscreenEnabled?:boolean
 webkitFullscreenElement?:Element|null
 webkitExitFullscreen?:()=>Promise<void>|void
}
type ScreenRoot=HTMLElement & {webkitRequestFullscreen?:()=>Promise<void>|void}

// Keep the village's sibling dialogs, notices and confirmation overlays in view.
// Only the component that initiated fullscreen can end it.
export function useTownFullscreen(notice:(text:string)=>void){
 const doc=document as WebkitDocument
 const root=doc.documentElement as ScreenRoot
 const current=()=>doc.fullscreenElement??doc.webkitFullscreenElement
 const standard=typeof root.requestFullscreen==='function'
 // A disabled standard API may still expose a vendor alias. Prefer the
 // browser's explicit decision to the mere presence of that alias.
 const supported=ref(standard?doc.fullscreenEnabled!==false:
  !!(root.webkitRequestFullscreen&&doc.webkitExitFullscreen&&doc.webkitFullscreenEnabled!==false))
 const active=ref(false), busy=ref(false)
 let owned=false,disposed=false,cancelled=false,timer=0
 function settle(){
  window.clearTimeout(timer)
  busy.value=false
  active.value=owned&&current()===root
  if(!active.value)owned=false
 }
 function change(){
  if(!owned)return
  settle()
  if((disposed||cancelled)&&active.value)void exit()
 }
 function failed(){
  if(!owned)return
  settle()
  if(!disposed&&!cancelled)notice(active.value?'请用系统返回键或 Esc 退出全屏。':'浏览器未允许全屏。打开自动旋转，横放手机也可以玩。')
 }
 function watchChange(){
  busy.value=true
  window.clearTimeout(timer)
  timer=window.setTimeout(()=>{if(busy.value)failed()},3000)
 }
 async function exit(){
  if(!owned)return
  cancelled=true
  if(current()!==root)return
  watchChange()
  try{
   if(doc.fullscreenElement)await doc.exitFullscreen()
   else await doc.webkitExitFullscreen?.()
   if(current()!==root)settle()
  }catch{cancelled=false;failed()}
 }
 async function toggle(){
  if(disposed||busy.value)return
  if(active.value)return exit()
  if(!supported.value||current())return
  owned=true;cancelled=false
  watchChange()
  try{
   if(standard)await root.requestFullscreen({navigationUI:'hide'})
   else await root.webkitRequestFullscreen?.()
   if(current()===root)change()
  }catch{failed()}
 }
 const events=['fullscreenchange','webkitfullscreenchange']
 const errors=['fullscreenerror','webkitfullscreenerror']
 onMounted(()=>{
  for(const name of events)doc.addEventListener(name,change)
  for(const name of errors)doc.addEventListener(name,failed)
 })
 onBeforeUnmount(()=>{
  disposed=true
  for(const name of events)doc.removeEventListener(name,change)
  for(const name of errors)doc.removeEventListener(name,failed)
  void exit()
  window.clearTimeout(timer)
 })
 return {supported,active,busy,toggle,exit}
}
