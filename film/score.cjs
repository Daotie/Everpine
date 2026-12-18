// Everpine • 檐下微光 / original 36 s cue. Run with node film/score.cjs.
// 80 bpm, 12 bars. All instruments, room and foley synthesized at render time.
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const sr=48000, len=36*sr, beat=.75, tau=Math.PI*2
const a=new Float64Array(len), b=new Float64Array(len)
let seed=0x61365e94
const rn=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
const noise=()=>rn()*2-1, hz=k=>440*2**((k-69)/12), n=t=>Math.round(t*sr)
const clip=u=>Math.min(1,Math.max(0,u)), ease=u=>clip(u)**2*(3-2*clip(u))
function add(i,x,p) {
  a[i]+=x*(1-p); b[i]+=x*(1+p)
}
function keys(sec,key,vol,duration=2.1,pan=0,glass=false){
  const f=hz(key), start=n(sec), end=Math.min(len,start+n(duration+1.6))
  const partials=glass ? [[1,1,1.05],[2.001,.22,.52],[2.763,.137,.37],[5.41,.054,.21],[8.93,.031,.13]] :
    [[1,.93,1.88],[2,.45,1.35],[3,.205,1.1],[4,.104,.75],[5,.072,.46],[6,.04,.35],[7,.026,.29],[9,.014,.21]]
  for(let [m,amp,decay] of partials){
    let f0=m*f*(glass?1:Math.sqrt(1+.000059*m*m))
    if(f0>11600)continue
    amp*=Math.min(1,2600/f0)
    decay*=Math.min(1.32,(390/f)**.24)
    const w=tau*f0/sr, k=Math.exp(-1/(sr*decay)), release=Math.exp(-1/(sr*.205))
    const attack=(glass?.0022:.005)*sr/Math.sqrt(m), damper=n(duration), unison=w*(1+.00091*noise()+.00065)
    let g=amp*vol, h=rn()*.52
    const r=pan+noise()*.058
    for(let i=start,j=0;i<end;i++,j++){
      const v=g*ease(j/attack)*(.61*Math.sin(j*w+h)+.39*Math.sin(j*unison+h*.6))
      add(i,v,r)
      g*=j<damper?k:k*release
    }
  }
  if(!glass)air(sec,.058,vol*.073,pan,700,3900)
}
// Individual bow strokes. The bass section stays centered.
function bow(sec,key,duration,vol,pan) {
  const start=n(sec), stop=Math.min(len,start+n(duration)), pitch=hz(key), off=rn()*tau
  for(let v=-1;v<=1;v++){
    const w=tau*pitch*(1+v*.003+noise()*.00072)/sr, vv=vol*[.334,.405,.326][v+1]
    let phase=rn()*tau
    const vibr=tau*(4.4+.9*rn()), drift=tau*(.32+.25*rn())
    const pos=pan+v*(key<46?.085:.26)
    for(let i=start;i<stop;i++){
      const t=(i-start)/sr, env=ease(t/(key<46?.37:.69))*ease((duration-t)/.87)
      phase+=w*(1+.0017*Math.sin(t*vibr+off)*ease(t/.5)+.00125*Math.sin(t*drift+off))
      const y=Math.sin(phase), z=Math.cos(phase), y2=2*y*z, y3=2*z*y2-y, y4=2*z*y3-y2, y5=2*z*y4-y3
      add(i,vv*env*(1+.08*Math.sin(t*drift+off))*(y+.393*y2+.168*y3+.078*y4+.051*y5),pos)
    }
  }
}
function air(sec,duration,vol,pan,lo,hi,wind=false){
  const end=Math.min(len,n(sec+duration)), start=n(sec)
  let l=0,h=0,o=0
  for(let i=start;i<end;i++){
    const u=(i-start)/(end-start), k=wind?.2+.8*Math.sin(Math.PI*u):1
    l+=(noise()-l)*(1-Math.exp(-tau*hi*k/sr))
    h+=(l-h)*(1-Math.exp(-tau*lo*k/sr))
    o+=(l-h-o)*.6
    add(i,o*vol*ease(u/(wind?.62:.16))*ease((1-u)/(wind?.38:.63)),pan*(wind?2*u-1:1))
  }
}
// Written voicings: bass, open fifth or third, inner voices and high extension.
const chords=[
 [38,45,54,61,64],[37,45,52,59,64],[35,42,50,57,61],[31,43,50,57,59],
 [40,47,55,62,66],[42,49,57,61,64],[31,43,50,59,66],[33,45,52,59,62],
 [35,42,50,57,61],[31,43,50,57,59],[33,45,52,57,62],[38,45,54,61,64]
]
for(let bar=0;bar<12;bar++){
  const c=chords[bar], sec=bar*3
  const intensity=[.44,.56,.64,.65,.85,.85,.76,.96,1.16,1.26,.94,.71][bar]
  c.forEach((key,j)=>{
    bow(sec+.035+rn()*.12,key,bar===11?2.54:3.71,intensity*[.203,.109,.126,.107,.079][j],[0,.12,-.27,.28,-.15][j])
  })
  keys(sec+.045,c[0]+12,.175*intensity,2.77,-.105)
  if(bar===11) {
    for(const [j,key] of [50,57,62,66,76,81].entries()) keys(sec+.047+j*.033,key,[.11,.1,.132,.157,.108,.073][j],2.08,(j-2.5)*.11)
    break
  }
  let pattern=bar<2?[0,2,4,3]:bar<6?[0,1,2,4,3,2]:bar<8?[0,2,3,4,3,2,3,4]:[0,1,2,3,4,2,3,4]
  if(bar===10)pattern=[0,2,3,4]
  pattern.forEach((j,i)=>{
    const t=sec+.074+(bar<2?i*.75:i*.375)+noise()*.009, pitch=c[j]+(j<2?12:0)
    if(i===0)return
    keys(t,pitch,.115*(.45+.61*intensity)*(1+noise()*.13),Math.min(1.47,sec+3.12-t),-.28+j*.094)
  })
}
// The rising fifth and the little two-note answer return in the final logo.
const melody=[
 [[.48,69,.81],[1.49,76,1],[2.77,74,.86],[3.49,78,.75]],
 [[.5,73,.98],[1.52,71,.75],[2.05,69,.78]],
 [[.03,66,.81],[1.01,73,.92],[1.76,74,.82],[2.48,78,1],[3.5,76,.62]],
 [[.06,74,.99],[1.47,71,.76],[2.47,69,.68]],
 [[.02,71,.91],[.78,74,.8],[1.52,78,1.01],[2.52,81,.94],[3.56,79,.78]],
 [[.08,78,.93],[1.52,76,.79],[2.3,73,.68],[2.94,69,.75]],
 [[.06,71,.89],[1.05,74,.72],[1.51,78,.96],[2.53,83,1]],
 [[.03,81,.82],[.8,76,.71],[1.49,74,.85],[2.52,73,.82],[3.49,76,.81]],
 [[.07,78,1.06],[.77,81,.88],[1.49,85,1.01],[2.75,83,.92],[3.49,81,.79]],
 [[.03,79,.91],[1,78,.85],[1.57,74,.73],[2.51,71,.79],[3.52,74,.71]],
 [[.05,69,.9],[1.07,76,.94],[2.01,73,.81],[2.99,76,.61]],
 [[.03,74,.98]]
]
for(const [bar,notes] of melody.entries())for(const [i,[at,key,vel]] of notes.entries()){
  const t=bar*3+at*beat, dur=i+1<notes.length?(notes[i+1][0]-at)*beat+.51:1.9
  keys(t,key,.247*vel,dur,.07)
  if(i===0||vel>.9||bar===0)keys(t+.016,key+12,.054*vel,dur+.28,-.19,true)
}
for(const [s,k,v] of [[.105,90,.059],[.215,97,.031],[5.82,88,.03],[11.74,86,.034],[12.25,90,.049],[13.17,95,.039],[15.42,93,.027],[18.06,83,.055],[18.42,86,.047],[18.82,90,.06],[19.17,95,.053],[20.7,93,.032],[21.4,88,.025],[22.75,85,.024],[23.58,88,.036],[23.77,93,.035],[24.05,90,.049],[25.16,97,.037],[26.06,95,.04],[27.06,91,.034],[27.75,90,.023],[28.17,86,.019],[30.08,81,.058],[30.83,88,.068],[31.54,85,.052],[33.08,86,.064],[33.27,93,.032]])keys(s,k,v,1.64,.55*noise(),true)
// Lift, page turns, wax stamp, the suspended ornament, and cold air at the cut.
for(const [s,d,v] of [[0,2.18,.044],[4.67,1.74,.07],[11.02,1.59,.082],[16.19,2.3,.07],[22.04,2.72,.103],[28.66,1.88,.081],[31.81,1.85,.043]])air(s,d,v,.63,120,1250,true)
for(const s of [6.43,8.92,9.52,10.36]){
  air(s,.23,.022,.28,780,3400)
  air(s+.085,.049,.015,-.22,2300,6400)
}
air(10.73,.11,.08,0,100,1150)
for(let i=0;i<n(.32);i++){
  let t=i/sr
  add(n(10.73)+i,.112*Math.sin(tau*(89*t+.96*(1-Math.exp(-t*47))))*ease(t/.003)*Math.exp(-t*23),0)
}
// Small wooden hall, early reflections and an eight-line damped reflection matrix.
const lines=[1811,1999,2131,2381,2683,2939,3191,3491].map(s=>new Float64Array(s))
const curs=new Uint32Array(8), fb=new Float64Array(8), damping=lines.map(r=>.001**(r.length/(2.42*sr)))
const x=new Float64Array(len),y=new Float64Array(len)
for(let i=0;i<len;i++){
  let sum=0
  for(let q=0;q<8;q++){
    fb[q]+=(lines[q][curs[q]]-fb[q])*.42
    sum+=fb[q]
  }
  for(let q=0;q<8;q++){
    lines[q][curs[q]]=(sum*.25-fb[q])*damping[q]+(q%2?a[i]:b[i])*(q%3?.4:-.4)
    if(++curs[q]===lines[q].length)curs[q]=0
  }
  x[i]=a[i]+.127*(b[i-1021]||0)+.095*(a[i-3651]||0)+.276*(fb[0]-fb[2]+fb[4]+fb[6])
  y[i]=b[i]+.12*(a[i-1353]||0)+.091*(b[i-3927]||0)+.276*(fb[1]+fb[3]-fb[5]+fb[7])
}
// Linked gentle leveling, high pass, master release, and triangular PCM dither.
let square=0,peak=0,env=0,xdc=0,ydc=0
for(let i=0;i<len;i++){
  xdc+=.003*(x[i]-xdc); ydc+=.003*(y[i]-ydc)
  x[i]-=xdc; y[i]-=ydc
  let cur=(x[i]**2+y[i]**2)/2
  env+=(cur-env)*(cur>env?.00057:.000053)
  let g=ease(i/n(.07))*ease((len-i)/n(1.76))*(.041/Math.max(.041,env))**.25
  x[i]*=g; y[i]*=g
  square+=x[i]**2+y[i]**2
  peak=Math.max(peak,Math.abs(x[i]),Math.abs(y[i]))
}
const gain=Math.min(.99/peak,.155/Math.sqrt(square/(2*len)))
const out=Buffer.alloc(44+len*4)
out.write('RIFF'); out.writeUInt32LE(out.length-8,4); out.write('WAVEfmt ',8)
out.writeUInt32LE(16,16); out.writeUInt16LE(1,20); out.writeUInt16LE(2,22)
out.writeUInt32LE(sr,24); out.writeUInt32LE(sr*4,28); out.writeUInt16LE(4,32)
out.writeUInt16LE(16,34); out.write('data',36); out.writeUInt32LE(len*4,40)
const db=r=>(20*Math.log10(r)).toFixed(2)
let rms=0,pk=0,per=Array(6).fill(0),lr=0
for(let i=0;i<len;i++){
  for(const [q,src] of [x,y].entries()){
    const v=.96*Math.tanh(gain*src[i]/.96)
    out.writeInt16LE(Math.round(v*32767+rn()-rn()),44+4*i+2*q)
    pk=Math.max(pk,Math.abs(v)); rms+=v*v; per[Math.floor(i/(6*sr))]+=v*v
  }
  lr+=Math.tanh(gain*x[i]/.96)*Math.tanh(gain*y[i]/.96)*.96**2
}
if(pk>.94||!Number.isFinite(rms)||per.some(p=>p<=0))throw Error('Master level check failed')
fs.writeFileSync(path.join(__dirname,'score.wav'),out)
console.log({frames:len,sampleRate:sr,seconds:len/sr,peak_dBFS:db(pk),rms_dBFS:db(Math.sqrt(rms/(2*len))),stereoCorrelation:(2*lr/rms).toFixed(3),sceneRMS:per.map(p=>db(Math.sqrt(p/(12*sr))))})
