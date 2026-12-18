import {catalogue, fitsSet, snapshot, type Home, type Design} from './home'

export type PreviousHouse = {tree:string;label:string}

// Each read uses only the chosen source credential. The normal destination save
// remains a separate owner-checked request with its own optimistic version.
export async function readPreviousHouse(
  currentSlot:number,
  read:(path:string)=>Promise<any>,
):Promise<Omit<Design,'privacy'>> {
  const {mySlot}=await read('?mine=1&limit=1')
  if(!Number.isSafeInteger(mySlot)||mySlot<0||mySlot===currentSlot)
    throw Error('这棵树在本镇没有另一间小屋。请选一棵已入住的树。')
  const source:Home=await read('/homes/'+mySlot)
  if(source.mine!==true||source.slot!==mySlot)
    throw Error('请先用原来的树主密钥找回旧屋。')
  if(!Array.isArray(source.items)||source.items.length>96||
    source.items.some(it=>!Object.hasOwn(catalogue,it.kind))||!fitsSet(source.items,[]))
    throw Error('旧屋的家具布局暂时无法沿用。请先打开旧屋检查。')
  const {look,rooms,items}=snapshot(source)
  const bundles=new Map<string,string>()
  for(const item of items){
    item.id=crypto.randomUUID()
    if(item.bundle){
      const id=bundles.get(item.bundle)??crypto.randomUUID()
      bundles.set(item.bundle,id)
      item.bundle=id
    }
  }
  // Never transfer the former resident's privacy setting, notes or visits.
  return {look,rooms,items}
}
