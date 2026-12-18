import type {WishDraft} from './drafts'

// Drafts are JSON values. Keep order within arrays and ignore object key order.
function canonical(value:unknown):string{
  return JSON.stringify(value,(_,v)=>v && typeof v==='object' && !Array.isArray(v)
    ?Object.fromEntries(Object.keys(v).sort().map(key=>[key,v[key]])):v)
}
export const sameDraft=(a:unknown,b:unknown)=>canonical(a)===canonical(b)

async function contentKey(d:WishDraft){
  if(!d||typeof d.id!=='string'||!d.id||typeof d.text!=='string'||typeof d.treeShare!=='string')
    throw Error('草稿格式不完整。')
  const json=canonical({...d,id:undefined,updatedAt:undefined})
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(json))
  return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')
}
export async function combineDrafts(local:WishDraft[],remote:WishDraft[]){
  const combined=new Map<string,WishDraft>()
  const ids=new Map<string,string>()
  const contents=new Set<string>()
  const additions:WishDraft[]=[]
  let copies=0
  for(const d of local){
    const key=await contentKey(d)
    ids.set(d.id,key)
    contents.add(key)
    combined.set(d.id,d)
  }
  for(const incoming of remote){
    const key=await contentKey(incoming)
    const conflict=ids.has(incoming.id)
    if((conflict||incoming.id.startsWith('draft-sync-'))&&contents.has(key))continue
    let d=incoming
    if(conflict){
      // The exact same variant re-imported in the opposite direction must not
      // create a fresh copy. A user may also have edited a previous copy.
      const base='draft-sync-'+key
      let id=base,n=0
      while(ids.has(id))id=base+'-'+(++n)
      d={...incoming,id}
      copies++
    }
    ids.set(d.id,key)
    contents.add(key)
    additions.push(d)
    combined.set(d.id,d)
  }
  return {drafts:[...combined.values()],additions,copies}
}
