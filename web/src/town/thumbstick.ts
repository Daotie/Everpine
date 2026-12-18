// All distances are CSS pixels. Touch starts at rest even if the user's thumb
// lands near the rim. Overtravel follows the finger to make reversals short.
export function thumbstick(x:number,y:number,diameter:number){
 const reach=Math.min(46,Math.max(32,diameter*.39))
 const dead=Math.min(6,reach*.145)
 let originX=x,originY=y
 return (px:number,py:number)=>{
  const dx=px-originX,dy=py-originY
  const length=Math.hypot(dx,dy)
  if(!Number.isFinite(length)||length<=dead)return {x:0,y:0,dx:0,dy:0}
  const ux=dx/length,uy=dy/length
  if(length>reach){
   originX=px-ux*reach
   originY=py-uy*reach
  }
  const t=Math.min(1,(length-dead)/(reach-dead))
  const speed=t*(.48+.52*t)
  const visual=diameter*.27*t
  return {x:ux*speed,y:uy*speed,dx:ux*visual,dy:uy*visual}
 }
}

// Damp hand jitter without adding drift on release or turning through a stop
// on a quick reversal. The time constant is independent of the frame rate.
export function steerBlend(x:number,y:number,tx:number,ty:number,dt:number){
 if(!(tx||ty)||!(x||y)||tx*x+ty*y<=0)return 1
 return 1-Math.exp(-dt*(tx*tx+ty*ty<x*x+y*y?56:33))
}
