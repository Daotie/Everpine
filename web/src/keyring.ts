import {ref,onBeforeUnmount} from 'vue'
import type {Keys} from './api'
import {keyText,parseKey} from './keys'

const storage='everpine.cards.v1'
type Card={key:Keys,name:string,saved:boolean,year?:number,paired?:boolean}
function readCards():Card[]{
  const source=JSON.parse(localStorage.getItem(storage)??'[]')
  if(!Array.isArray(source))throw new Error('无法读取恢复卡')
  // Don't overwrite a damaged record on the next save.
  return source.map(c=>{
    if(c?.saved!==true||typeof c.name!=='string'||!c.key)throw new Error('恢复卡格式异常')
    return {name:c.name,key:parseKey(keyText(c.key)),saved:true,year:Number.isInteger(c.year)?c.year:undefined,paired:c.paired===true}
  })
}

export function useKeyring(onRemoved:(tree:string)=>void,warn:()=>void){
  const keyring=ref<Card[]>([])
  function reconcile(saved:Card[],except=''){
    const local=keyring.value.filter(c=>!c.saved)
    const removed=keyring.value.filter(c=>c.saved&&c.key.tree!==except&&!saved.some(k=>keyText(k.key)===keyText(c.key)))
    // A tab with a deliberately temporary credential keeps it until it is closed.
    keyring.value=[...local,...saved.filter(c=>!local.some(k=>k.key.tree===c.key.tree))]
    for(const card of removed)onRemoved(card.key.tree)
  }
  function syncKeys(){
    try{reconcile(readCards())}catch{warn()}
  }
  function sync(e:StorageEvent){
    if((e.key===null||e.key===storage)&&e.storageArea===localStorage)syncKeys()
  }
  window.addEventListener('storage',sync)
  onBeforeUnmount(()=>window.removeEventListener('storage',sync))

  // Read + edit only one tree inside an origin-wide lock. Never write the tab's stale list.
  async function write(id:string,action:'save'|'rename'|'remove',card?:Card){
    const commit=()=>{
      const saved=readCards()
      const prior=saved.find(c=>c.key.tree===id)
      if(action==='remove' && prior && (!card || keyText(prior.key)!==keyText(card.key))){
        // A temporary credential may shadow a different saved card for the same tree.
        keyring.value=keyring.value.filter(c=>!card||keyText(c.key)!==keyText(card.key))
        reconcile(saved,id)
        return true
      }
      if(action==='rename'&&(!prior||!card||keyText(prior.key)!==keyText(card.key))){
        reconcile(saved)
        return false
      }
      const next=saved.filter(r=>r.key.tree!==id)
      if(action!=='remove'&&card)next.unshift({...card,saved:true})
      if(action!=='remove'||prior)localStorage.setItem(storage,JSON.stringify(next))
      keyring.value=keyring.value.filter(r=>r.key.tree!==id)
      reconcile(next,id)
      return true
    }
    try{
      if(navigator.locks)return await navigator.locks.request(storage,commit)
      return commit()
    }catch{return false}
  }
  async function rememberKey(key:Keys,name:string,save=false,year?:number,paired?:boolean){
    const prior=keyring.value.find(c=>c.key.tree===key.tree)
    const card={key,name,saved:false,year:year??prior?.year,paired:paired??prior?.paired}
    // A temporary import must never silently replace the credential saved by a different session.
    if(prior?.saved && !save && keyText(prior.key)!==keyText(key)){
      keyring.value=[card,...keyring.value.filter(c=>c.key.tree!==key.tree)]
      return true
    }
    if(!prior?.saved)keyring.value=[card,...keyring.value.filter(c=>c.key.tree!==key.tree)]
    if(!save&&!prior?.saved)return true
    return write(key.tree,save?'save':'rename',card)
  }
  async function removeKey(key:Keys,keepHere=false){
    const card=keyring.value.find(c=>keyText(c.key)===keyText(key))
    if(!card)return true
    // A different tab may have saved a copy since this temporary card was opened.
    const removed=await write(key.tree,'remove',card)
    if(!removed&&(keepHere||card.saved))return false
    keyring.value=keyring.value.filter(c=>keyText(c.key)!==keyText(key))
    if(keepHere && !keyring.value.some(c=>c.key.tree===key.tree))keyring.value.unshift({...card,saved:false})
    return removed?true:null
  }
  return {keyring,syncKeys,rememberKey,removeKey}
}
