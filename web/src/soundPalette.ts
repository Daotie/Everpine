// Original stereo synthesis, in a worker where possible. No network samples.
const motifs = {
  select:[659], hang:[523,784], remove:[523,392], bell:[659,988],
  page:[], envelope:[], ribbon:[], gift:[330,392,494,659], wax:[147],
  unfold:[], send:[392,523,784], receive:[784,659,523],
  light:[392,523,659], join:[330,392,523,659], ceremony:[196,294,392,494,587,784]
}
export type Cue = keyof typeof motifs
export type Sound = Cue | number
export const sampleRate = 22050
export function synthesize(id:Sound){
  const weather = typeof id === 'number'
  const seconds = weather ? 24 : id === 'ceremony' ? 6.4 : 1.65
  const frames = Math.round(sampleRate * seconds)
  const left=new Float32Array(frames),right=new Float32Array(frames)
  // Vary the location and resonant overtones. Small reflections keep bells distant.
  function strike(t:number, hz:number, duration:number, level:number, noise=0, attack=.009){
    const pan=.28+Math.random()*.44
    let low=0,last=0
    const start=Math.floor(t*sampleRate)
    const bell=duration>1
    for(let i=0;i<duration*sampleRate;i++){
      const x=i/sampleRate, a=2*Math.PI*hz*x
      let wave:number
      if(noise){
        const white=Math.random()*2-1
        low+=noise*(white-low)
        last+=.028*(low-last)
        wave=low-last*.82
      } else {
        wave=Math.sin(a)+.21*Math.sin(a*2.005)*Math.exp(-x*6)+.072*Math.sin(a*3.94)*Math.exp(-x*11)
        if(bell)wave+=.16*Math.sin(a*1.499)*Math.exp(-x*1.2)+.076*Math.sin(a*2.77)*Math.exp(-x*4)
      }
      const v=level*wave*Math.min(1,x/attack,(duration-x)/.015)*Math.exp(-6*x/duration)
      const j=(start+i)%frames
      left[j]+=v*Math.sqrt(pan);right[j]+=v*Math.sqrt(1-pan)
      if(bell){
        left[(j+1543)%frames]+=v*.11
        right[(j+2379)%frames]+=v*.095
      }
    }
  }
  if(weather) {
    for(const channel of [left,right]){
      let low=0, slow=0
      const alpha=[.025,.042,.014,.022,.09,.035,.012][id]
      for(let i=0;i<frames;i++){
        low+=alpha*(Math.random()*2-1-low)
        slow+=.006*(low-slow)
        const phase=i/frames*Math.PI*2
        channel[i]=(low-slow)*(.49-.22*Math.cos(phase*3)+.09*Math.sin(phase*7))*Math.min(1,i/300,(frames-1-i)/300)
      }
    }
    const rustles=[0,135,0,0,26,0,36][id]
    for(let i=0;i<rustles;i++){
      const at=Math.random()*seconds
      if(id===1)strike(at,0,.045+Math.random()*.12,.16*Math.random(),.63,.002)
      else if(id===4){
        strike(at,0,.41,.13,.26,.038)
        strike(at+.095,0,.18,.09,.52,.025)
      } else strike(at,0,.7,.07,.19,.12)
    }
    if(id===2||id===3||id===5){
      const phrase=id===3?[784,659,587,494,587,659,784]:id===2?[196,294,196]:[392,523,659,523]
      phrase.forEach((f,i)=>strike(2+i*(id===3?.54:3.3),f,id===3?1.5:4,id===5?.08:.155))
    }
  } else {
    // Paper, wax and cloth have separate transients rather than pitched UI pings.
    if(id==='page'||id==='unfold'||id==='envelope'){
      const d=id==='page'?.18:id==='unfold'?.37:.25
      strike(0,0,d,.26,.32,.022)
      strike(d*.43,0,d*1.24,.38,.48,.042)
      strike(d,0,.105,.23,.7,.006)
      if(id==='unfold')strike(.46,0,.23,.25,.32,.038)
    } else if(id==='wax') {
      strike(.005,0,.082,.21,.38,.003)
      strike(.045,0,.16,.12,.17,.008)
    } else if(id==='ribbon'){
      strike(0,0,.55,.32,.22,.11)
      strike(.19,0,.43,.24,.63,.1)
      strike(.4,0,.12,.25,.42,.004)
    }
    const festive=id==='ceremony'
    motifs[id].forEach((hz,i)=>strike(.005+(festive?[0,.65,1.3,1.95,2.6,3.25][i]:i*.112),
      hz,festive?3:id==='wax'?.17:.82,festive?.33-i*.025:.27))
  }
  let peak=.001,energy=0
  for(const channel of [left,right])for(const v of channel){peak=Math.max(peak,Math.abs(v));energy+=v*v}
  const rms=weather?.026:id==='ceremony'?.058:.036
  const gain=Math.min((weather?.37:.48)/peak,rms/Math.sqrt(energy/(2*frames)))
  for(const channel of [left,right])for(let i=0;i<frames;i++)channel[i]*=gain
  return {left,right}
}
