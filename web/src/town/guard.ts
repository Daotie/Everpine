type Check=()=>Promise<boolean>
let current:Check|undefined
export function registerRoom(check:Check){
 current=check
 return ()=>{if(current===check)current=undefined}
}
export async function saveBeforeNavigation(){
 return !current||await current()
}
