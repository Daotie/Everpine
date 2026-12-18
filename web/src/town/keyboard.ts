import {enableAudio} from '../audioEngine'

// Sound only responds to deliberate key presses, on the same effects bus as the village.
const scale=[60,62,64,65,67,69,71,72]
let next=0
export async function playNote(index:number,signal?:AbortSignal){
 const t=performance.now()
 if(t<next||document.hidden||signal?.aborted||!(index in scale))return
 next=t+58
 try{
  const {ctx,buses}=await enableAudio()
  if(document.hidden||signal?.aborted||ctx.state!=='running')return
  const start=ctx.currentTime
  const tone=440*2**((scale[index]-69)/12)
  for(const [multiple,peak] of [[1,.28],[2.001,.092],[3.008,.037],[4.015,.023]]){
   const osc=ctx.createOscillator(),gain=ctx.createGain()
   osc.frequency.value=tone*multiple
   gain.gain.setValueAtTime(0,start)
   gain.gain.linearRampToValueAtTime(peak,start+.009)
   gain.gain.exponentialRampToValueAtTime(.0001,start+2.25/Math.sqrt(multiple))
   osc.connect(gain);gain.connect(buses.effects)
   const silence=()=>{
    gain.disconnect()
    try{osc.stop()}catch{/* Already ended. */}
   }
   signal?.addEventListener('abort',silence,{once:true})
   osc.onended=()=>{signal?.removeEventListener('abort',silence);osc.disconnect();gain.disconnect()}
   osc.start(start);osc.stop(start+2.27)
  }
 }catch{return false}
 return true
}
