import assert from 'node:assert/strict'

// Independent solvers, shared by the rendered UI and generated-board checks.
export function route(tiles,glide){
 const queue=[[0,tiles.flatMap((t,i)=>t==='★'?[i]:[]),[]]], seen=new Set()
 for (const [pos,stops,path] of queue) {
  if(pos===24&&!stops.length)return path
  const hash=[pos,...stops].join()
  if(seen.has(hash))continue
  seen.add(hash)
  for(const [delta,key] of [[1,'→'],[-1,'←'],[5,'↓'],[-5,'↑']]){
   let i=pos
   while(i+delta>=0&&i+delta<25&&Math.abs((i+delta)%5-i%5)<=1&&tiles[i+delta]!=='▰'){
    i+=delta
    if(!glide||i===24)break
   }
   if(i!==pos)queue.push([i,stops.filter(n=>n!==i),path.concat(key)])
  }
 }
 assert.fail('No route to finish')
}

export function harvest(board,seen=new Set()){
 if(board.every(n=>n<0))return []
 const key=board.join()
 if(seen.has(key))return
 seen.add(key)
 for(let i=0;i<12;i++){
  if(board[i]!==1)continue
  const next=board.slice()
  next[i]=-1
  for(const k of [i-1,i+1,i+4,i-4]){
   if(next[k]>=0&&Math.abs(k%4-i%4)<=1)next[k]=1-next[k]
  }
  const rest=harvest(next,seen)
  if(rest)return [i,...rest]
 }
}
