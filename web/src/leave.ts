import {watch} from 'vue'

// A browser prompt is best effort. Register it only while something unique would be lost.
export function warnOnLeave(active:()=>boolean){
  function prevent(e:BeforeUnloadEvent){
    e.preventDefault()
    e.returnValue=true
  }
  watch(active,(shouldWarn,_,cleanup)=>{
    if(!shouldWarn)return
    window.addEventListener('beforeunload',prevent)
    cleanup(()=>window.removeEventListener('beforeunload',prevent))
  },{immediate:true,flush:'sync'})
}
