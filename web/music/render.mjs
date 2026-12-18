// Offline, deterministic additive synthesis. One local stereo master per score.
import {Mp3Encoder} from '@breezystack/lamejs'
import fs from 'node:fs'
import {scores} from './scores.mjs'
const rate=32000, tau=Math.PI*2
const instruments={
  marimba:[.004,.34,.25,[[1,.94,1],[4.01,.26,3.8],[9.96,.07,6],[2,.06,2]]],
  flute:[.088,2.7,.22,[[1,.84,1],[1.003,.16,1.2],[2,.18,1.1],[3,.08,1.6],[4,.028,2.5]]],
  // attack, decay to 1/e, release, [frequency ratio, amplitude, damping]
  box:[.007,.62,.60,[[1,1,1],[2.012,.17,1.7],[3.985,.065,3],[5.32,.03,4]]],
  felt:[.012,1.16,.38,[[1,1,1],[1.002,.24,1],[2.003,.34,1.35],[3.009,.23,2.2],[4.02,.09,2.5],[6.02,.05,5]]],
  nylon:[.005,.82,.22,[[1,.86,1],[2,.48,1.7],[3,.32,2.2],[4,.23,3.7],[6,.08,5],[7,.04,7]]],
  vibes:[.016,.95,.55,[[1,1,1],[3.99,.14,2.6],[9.88,.036,5]]],
  harp:[.009,.8,.42,[[1,1,1],[2,.34,1.7],[3,.12,2.5],[4,.05,3]]],
  viola:[.17,4.8,.29,[[1,.65,1],[1.004,.34,1],[.997,.31,1],[2,.25,1.1],[1.995,.19,1.1],[3,.18,1.2],[3.008,.11,1],[4,.10,1.4],[5,.06,1.5],[6,.05,1.6]]],
  pad:[.35,5,.75,[[1,.6,1],[.996,.44,1],[1.006,.4,1],[2,.13,1.2],[2.01,.12,1.5],[3,.066,1.3]]],
  bass:[.06,1.25,.33,[[1,1,1],[2,.47,1.4],[3,.18,2],[4,.075,2.3]]]
}
let seed=1803
function random(){seed=(1664525*seed+1013904223)>>>0;return seed/2**32}
const sampleBank=new Map()
function voice(type,midi){
 const key=type+midi
 if(sampleBank.has(key))return sampleBank.get(key)
 const [attack,decay,,partials]=instruments[type]
 const freq=440*Math.pow(2,(midi-69)/12)
 const length=Math.ceil(rate*(type==='pad'||type==='viola'?5:3.5))
 const wave=new Float32Array(length)
 const stretch=type==='felt'||type==='nylon'?Math.max(.68,Math.min(1.3,Math.pow(360/freq,.35))):1
 for(const [ratio,amplitude,damping] of partials){
  if(freq*ratio>rate*.44)continue
  const step=tau*freq*ratio/rate
  const reduction=Math.exp(-damping/(decay*stretch*rate))
  const a=2*Math.cos(step)*reduction,b=reduction**2
  let prev=0,cur=Math.sin(step)*amplitude
  for(let i=0;i<length;i++){
   wave[i]+=cur
   const d=a*cur-b*prev
   prev=cur;cur=d
  }
 }
 for(let i=0;i<length;i++){
  const t=i/rate,fade=Math.min(1,t/attack)
  let level=fade*(2-fade)
  if(type==='vibes')level*=.92+.08*Math.cos(t*tau*3.7)
  if(type==='nylon'||type==='felt')wave[i]+=(random()-.5)*.038*Math.max(0,1-t/.019)
  if(type==='viola'||type==='pad')level*=.86+.14*Math.sin(t*3.4)
  wave[i]*=level
 }
 sampleBank.set(key,wave)
 return wave
}
function scoreTrack(s){
 const {meter:m,root,lead}=s
 const step=30/s.bpm
 const degree=i=>root+[0,2,4,5,7,9,11][(i%7+7)%7]+12*Math.floor(i/7)
 const bars=['.'.repeat(m),'.'.repeat(m),...s.a,...s.b,...s.c,...s.end]
 const chords='15'+s.ca+s.cb+s.cc+'51'
 const size=Math.ceil((step*m*bars.length+2.1)*rate)
 const L=new Float32Array(size), R=new Float32Array(size)
 function note(type,pitch,when,steps,vel,pan){
  const start=Math.round((.075+(when+(when%2===1?(s.swing||0):0))*step+.017*(random()-.5))*rate)
  const data=voice(type,pitch)
  const held=steps*step*rate,release=instruments[type][2]*rate
  const end=Math.min(Math.floor(held+release),size-start,data.length)
  const volume=vel*(.93+random()*.12)*Math.min(1.3,Math.pow(2,(65-pitch)/65))
  const left=volume*Math.sqrt((1-pan)*.5),right=volume*Math.sqrt((1+pan)*.5)
  for(let i=0;i<end;i++){
   const e=i<held?1:Math.max(0,1-(i-held)/release)
   const v=data[i]*e*e*Math.min(1,(end-i)/512)
   L[start+i]+=v*left;R[start+i]+=v*right
  }
 }
 bars.forEach((bar,j)=>{
  if(bar.length!==m)throw Error(s.id+' measure '+j+': '+bar)
  const chord=Number(chords[j])-1,t=j*m
  const bridge=j>=10&&j<18, reprise=j>=18&&j<26, ending=j>=26, intro=j<2
  const energy=intro?.65:ending?.6:bridge?.9:reprise?1:.77
  const bass=degree(chord-7)
  const voicing=[0,2,4,7].map(n=>degree(chord+n-7)+(chord<2?12:0))
  // Keep the accompaniment inside a warm middle register.
  const harmony=voicing.map(x=>x<49?x+12:x>68?x-12:x).sort((a,b)=>a-b)
  note('bass',bass>50?bass-12:bass,t,m*.85,.36*energy,-.05)
  if((bridge||reprise||lead==='viola'||lead==='vibes'||lead==='harp')&&!ending)
   harmony.slice(0,3).forEach((key,k)=>note('pad',key,t+.04*k,m*.91,.125*energy,(k-1)*.48))
  if(!ending||j===26){
   const arp=lead==='box'?'harp':lead==='nylon'?'nylon':'felt'
   const shape=lead==='nylon'?[0,2,1,3,0,1,2,3]:m===6?[0,1,2,3,2,1]:[0,2,1,2,3,2,1,2]
   shape.forEach((v,k)=>{
    if(lead==='felt'&&k%2===1&&!bridge)return
    if(lead==='viola'&&k%2===1&&!reprise)return
    if(lead==='box'&&!bridge&&k%2===1)return
    const vel=(k%2?.165:.24)*energy
    note(arp,harmony[v],t+k,2.4,vel,k%2?-.31:.22)
    if(lead==='felt'&&(k===2||k===4))note('felt',harmony[1],t+k+.04,2,.16*energy,-.24)
   })
  }else{
   harmony.forEach((key,k)=>note('felt',key,t+.11*k,m,.19,k*.22-.35))
  }
  if(intro){
   note(lead,degree(j?4:2),t+.5,3,.44,.12)
   note(lead,degree(j?1:4),t+m*.55,2,.34,-.12)
  }
  for(let k=0;k<bar.length;k++){
   const idx='1234567abcdefg'.indexOf(bar[k])
   if(idx<0)continue
   let dur=1
   while(bar[k+dur]==='-')dur++
   const pitch=degree(idx)
   const length=lead==='viola'||lead==='flute'?dur*.92:Math.max(dur,lead==='box'?2.6:1.65)
   const level=(k===0?.7:.59)*(ending?.67:1)*(lead==='vibes'?.9:1)
   note(lead,pitch,t+k,length,level,.075)
   if(reprise&&k%4===0&&pitch>=65)note(lead==='box'?'felt':'box',pitch+(lead==='box'?-12:12),t+k+.06,2,.12,-.37)
  }
 })
 return [L,R]
}

function master([L,R]){
 // A small wooden room: damped, unequal stereo delays and cross-feed.
 for(const [s,d] of [[L,R],[R,L]]){
  const dry=s.slice()
  for(const delay of [.046,.071,.097,.141]){
   const lag=Math.round((delay+(s===R?.006:0))*rate)
   let lp=0
   const ring=new Float32Array(lag)
   for(let i=0;i<s.length;i++){
    const n=i%lag
    lp+=.42*(ring[n]-lp)
    s[i]+=.096*lp
    ring[n]=dry[i]+d[i]*.17+lp*.61
   }
  }
 }
 let power=0
 for(let i=0;i<L.length;i++)power+=L[i]**2+R[i]**2
 const gain=.111/Math.sqrt(power/(L.length*2))
 let peak=0,sq=0
 const channels=[L,R].map(buf=>{
  const out=new Int16Array(buf.length)
  for(let i=0;i<out.length;i++){
   const fade=Math.min(1,(out.length-i)/rate)
   const x=.89*Math.tanh(buf[i]*gain/.89)*fade
   peak=Math.max(peak,Math.abs(x));sq+=x*x
   out[i]=Math.round(32767*x)
  }
  return out
 })
 console.log('Peak',peak.toFixed(3),'RMS',Math.sqrt(sq/(L.length*2)).toFixed(3))
 if(!(peak>.18&&peak<.95))throw Error('Invalid master')
 const encoder=new Mp3Encoder(2,rate,128)
 const data=[]
 for(let i=0;i<L.length;i+=1152){
  const bytes=encoder.encodeBuffer(channels[0].subarray(i,i+1152),channels[1].subarray(i,i+1152))
  if(bytes.length)data.push(Buffer.from(bytes))
 }
 data.push(Buffer.from(encoder.flush()))
 return Buffer.concat(data)
}
const tracks=[]
for(const s of scores){
 console.log('Scoring',s.title)
 seed=1803
 sampleBank.clear()
 const audio=scoreTrack(s)
 const mp3=master(audio)
 fs.writeFileSync('public/'+s.id+'.mp3',mp3)
 tracks.push({id:s.id,title:s.title,tone:s.tone,icon:s.icon,seconds:Math.round(audio[0].length/rate)})
}
fs.writeFileSync('src/tracks.json',JSON.stringify(tracks,null,2)+'\n')
