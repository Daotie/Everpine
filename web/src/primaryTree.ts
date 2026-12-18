// Tree choices stay local. We never submit a list of unrelated anonymous trees.
import {ref} from 'vue'
const store='everpine.primary.v1'
type Choices=Record<string,string>
function read():Choices{
  try {
    const value=JSON.parse(localStorage.getItem(store)||'{}')
    return Object.fromEntries(Object.entries(value).filter(([year,id])=>/^20\d\d$/.test(year)&&typeof id==='string'&&/^[a-f0-9-]{36}$/.test(id))) as Choices
  }catch{return {}}
}
export const primaries=ref<Choices>(read())
export function chooseMain(year:number,id:string){
  const next=read()
  if(id)next[year]=id
  else delete next[year]
  primaries.value=next
  try{localStorage.setItem(store,JSON.stringify(next));return true}
  catch{return false}
}
export function forgetMain(id:string){
  for(const [year,v] of Object.entries(read()))if(v===id)chooseMain(Number(year),'')
}
window.addEventListener('storage',e=>{if(e.key===store||e.key===null)primaries.value=read()})
export function firstTree<T extends {key:{tree:string};year?:number}>(items:T[],year:number,recent:string) {
  function score(c:T){
    if(c.key.tree===primaries.value[year])return 6
    if(c.year===year)return c.key.tree===recent?5:4
    if(c.key.tree===recent)return 3
    if(c.year&&primaries.value[c.year]===c.key.tree)return 2
    return 1
  }
  return [...items].sort((a,b)=>score(b)-score(a))
}
