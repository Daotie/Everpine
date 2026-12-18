import {watch,onBeforeUnmount, type Ref} from 'vue'

// Nonlinear damped pendulum about the end of each thread. Drive with a
// common breeze and a smaller independent disturbance at each branch.
export function usePendulums(layer:Ref<HTMLElement|undefined>,enabled:()=>boolean){
  let kick=(target:HTMLElement,_x:number)=>{void target}
  const dispose=watch([layer,enabled],([root,on],_,cleanup)=>{
    if(!root||!on)return
    const bodies=new Map<HTMLElement,{a:number,v:number,phase:number,k:number,drag:number}>()
    let frame=0,last=0,t=0
    const attach=()=>{
      const nodes=new Set(root.querySelectorAll<HTMLElement>('.swing'))
      for(const el of bodies.keys())if(!nodes.has(el))bodies.delete(el)
      for(const el of nodes){
        if(bodies.has(el))continue
        const slot=Number(el.dataset.slot)
        const hash=Math.sin((slot+1)*83.19)*.5+.5
        bodies.set(el,{a:0,v:(hash-.5)*.67,phase:slot*1.81,k:19+hash*16,drag:1.32+hash*.58})
      }
    }
    attach()
    const observer=new MutationObserver(attach)
    observer.observe(root,{childList:true,subtree:true})
    kick=(target,x)=>{
      const el=target.querySelector<HTMLElement>('.swing')
      const b=el&&bodies.get(el)
      if(!b)return
      const box=target.getBoundingClientRect()
      const side=x<box.x+box.width/2?-1:1
      b.v=Math.max(-1.3,Math.min(1.3,b.v+side*.89))
    }
    const tick=(ms:number)=>{
      frame=requestAnimationFrame(tick)
      if(last&&ms-last<24)return
      const dt=last?Math.min(.052,(ms-last)/1000):0
      last=ms;t+=dt
      const wind=.51*Math.sin(t*1.5)+.28*Math.sin(t*2.97+1.3)
      for(const [el,b] of bodies){
        const torque=wind+.19*Math.sin(t*3.82+b.phase)+.13*Math.sin(t*1.07+b.phase)
        const steps=Math.max(1,Math.ceil(dt*120)),h=dt/steps
        for(let i=0;i<steps;i++){
          b.v+=h*(torque-b.k*Math.sin(b.a)-b.drag*b.v)
          b.a+=h*b.v
          if(Math.abs(b.a)>.248){b.a=Math.sign(b.a)*.248;b.v*=-.25}
        }
        el.style.transform='rotate('+b.a.toFixed(5)+'rad)'
      }
    }
    const visibility=()=>{
      cancelAnimationFrame(frame);last=0
      if(!document.hidden)frame=requestAnimationFrame(tick)
    }
    document.addEventListener('visibilitychange',visibility)
    visibility()
    cleanup(()=>{
      observer.disconnect()
      cancelAnimationFrame(frame)
      document.removeEventListener('visibilitychange',visibility)
      for(const el of bodies.keys())el.style.removeProperty('transform')
      kick=()=>{}
    })
  },{flush:'post'})
  onBeforeUnmount(dispose)
  return (e:PointerEvent)=>{
    if((e.type==='pointerenter')===(e.pointerType==='mouse'))kick(e.currentTarget as HTMLElement,e.clientX)
  }
}
