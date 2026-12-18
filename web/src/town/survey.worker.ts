import {createPlan,extendPlan,restorePlan,type Snapshot} from './plan'
import {sites} from './venues'

// Only cache the public terrain seed and geometry. No names, sharing codes or credentials.
function database():Promise<IDBDatabase>{
 return new Promise((resolve,reject)=>{
  const opening=indexedDB.open('everpine-terrain-v1',1)
  opening.onupgradeneeded=()=>opening.result.createObjectStore('plans')
  opening.onerror=opening.onblocked=()=>reject(Error())
  opening.onsuccess=()=>resolve(opening.result)
 })
}
async function build(seed:string,count:number){
 let db:IDBDatabase|undefined
 try{
  db=await Promise.race([database(),new Promise<never>((_,reject)=>setTimeout(reject,800))])
  const cached=await new Promise<Snapshot|undefined>((resolve,reject)=>{
   const lookup=db!.transaction('plans').objectStore('plans').get(seed)
   lookup.onsuccess=()=>resolve(lookup.result)
   lookup.onerror=()=>reject(Error())
  })
  if(cached?.seed===seed&&cached.lots.length<=count&&cached.lots.length>0){
   if(cached.lots.length===count)return {...cached,hit:true}
   return extendPlan(restorePlan(cached),count)
  }
 }catch{/* Private browsing, evicted or outdated cache. Reconstruct from the permanent seed. */}
 finally{db?.close()}
 return createPlan(seed,count)
}
self.onmessage=async({data:{seed,count}})=>{
 try{
  const result=await build(seed,count)
  const {lots,roads}=result
  const snapshot={seed,lots,roads}
  const spots=sites('hit' in result?restorePlan(snapshot,true):result)
  self.postMessage({...snapshot,spots})
  if('hit' in result)return
  try{
   const db=await Promise.race([database(),new Promise<never>((_,reject)=>setTimeout(reject,500))])
   const tx=db.transaction('plans','readwrite'),store=tx.objectStore('plans')
   store.put(snapshot,seed)
   const keys=store.getAllKeys()
   keys.onsuccess=()=>{
    for(const key of keys.result.filter(k=>k!==seed).slice(0,-7))store.delete(key)
   }
   await new Promise<void>(resolve=>{tx.oncomplete=tx.onabort=()=>resolve();setTimeout(resolve,750)})
   db.close()
  }catch{/* Storage is optional. */}
 }catch{self.postMessage({error:true})}
 finally{self.close()}
}
