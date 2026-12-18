import { reactive, ref } from 'vue'
import { sampleRate, type Cue, type Sound } from './soundPalette'

export const scenes=['冬夜微风','壁炉燃烧','远处钟声','节日铃声','雪地','冬日小镇','安静森林'] as const
export const mix=reactive({master:1,music:.52,ambient:.33,effects:.42})
type Bus=keyof typeof mix
export const muted=reactive({master:false,music:false,ambient:false,effects:false})
export const sceneIndex=ref(0)
export const listening=ref(false), feedback=ref(false), preparing=ref(false)
const key='everpine.mixer.v1'
try {
  const stored=JSON.parse(localStorage.getItem(key)||'{}')
  for(const bus of Object.keys(mix) as Bus[]){
    const v=stored.mix?.[bus]
    if(Number.isFinite(v)&&v>=0&&v<=1)mix[bus]=v
    muted[bus]=stored.muted?.[bus]===true
  }
  if(Number.isInteger(stored.scene)&&scenes[stored.scene])sceneIndex.value=stored.scene
} catch {}
function save(){
  try{localStorage.setItem(key,JSON.stringify({mix,muted,scene:sceneIndex.value}))}catch{}
}
let graph:{ctx:AudioContext,buses:Record<Bus,GainNode>,duck:GainNode}|undefined
function volume(bus:Bus){return muted[bus]?0:mix[bus]}
export function adjust(bus:Bus,value?:number){
  if(value===undefined)muted[bus]=!muted[bus]
  else if(Number.isFinite(value)){mix[bus]=Math.min(1,Math.max(0,value));muted[bus]=false}
  if(graph)graph.buses[bus].gain.setTargetAtTime(volume(bus),graph.ctx.currentTime,.016)
  save()
}
function visibility(){
  if(!graph)return
  const ctx=graph.ctx
  if(document.hidden){
    for(const src of active.keys())src.stop()
    void ctx.suspend().catch(()=>{})
  }else void ctx.resume().catch(()=>{})
}
export async function enableAudio(){
  if(!graph){
    const ctx=new AudioContext()
    const buses={master:ctx.createGain(),music:ctx.createGain(),ambient:ctx.createGain(),effects:ctx.createGain()}
    const peak=ctx.createDynamicsCompressor()
    peak.threshold.value=-6;peak.knee.value=5;peak.ratio.value=12
    peak.attack.value=.003;peak.release.value=.25
    peak.connect(ctx.destination)
    // Lower just the accompaniment during chimes without touching user volume.
    const duck=ctx.createGain()
    duck.connect(buses.master)
    for(const b of Object.keys(buses) as Bus[]){
      buses[b].gain.value=volume(b)
      buses[b].connect(b==='master'?peak:b==='effects'?buses.master:duck)
    }
    graph={ctx,buses,duck}
    document.addEventListener('visibilitychange',visibility)
  }
  const current=graph
  if(!document.hidden)await current.ctx.resume()
  return current
}

type PCM = {left:Float32Array;right:Float32Array}
type Job = { resolve:(p:PCM)=>void; reject:(reason:Error)=>void }
const jobs=new Map<Sound,Job>()
const pending=new Map<Sound,Promise<AudioBuffer>>()
const cache=new Map<Sound,AudioBuffer>()
let worker:Worker|undefined
function stopWorker(){
  worker?.terminate()
  worker=undefined
  for(const job of jobs.values())job.reject(Error('音效生成已暂停'))
  jobs.clear()
}
async function render(ctx:AudioContext,id:Sound){
  const hit=cache.get(id)
  if(hit)return hit
  const inFlight=pending.get(id)
  if(inFlight)return inFlight
  const task=(async()=>{
    if(!worker){
      worker=new Worker(new URL('./soundWorker.ts',import.meta.url),{type:'module'})
      worker.onmessage=({data}:MessageEvent<PCM & {id:Sound}>)=>{
        jobs.get(data.id)?.resolve(data)
        jobs.delete(data.id)
      }
      worker.onerror=stopWorker
      worker.onmessageerror=stopWorker
    }
    const {left,right}=await new Promise<PCM>((resolve,reject)=>{
      jobs.set(id,{resolve,reject})
      worker!.postMessage(id)
    })
    if(ctx!==graph?.ctx)throw Error('音频会话已切换')
    const buf=ctx.createBuffer(2,left.length,sampleRate)
    buf.getChannelData(0).set(left);buf.getChannelData(1).set(right)
    cache.set(id,buf)
    // Two 24 s loops at most. Keep short UI samples warm for the session.
    const loops=[...cache.keys()].filter(k=>typeof k==='number')
    if(loops.length>2)cache.delete(loops[0])
    return buf
  })()
  pending.set(id,task)
  try{return await task}finally{pending.delete(id)}
}
let bed:{node:AudioBufferSourceNode,fade:GainNode}|undefined
let serial=0
function fadeBed(at:number,seconds:number){
  if(!bed)return
  const {node,fade}=bed
  bed=undefined
  fade.gain.cancelScheduledValues(at)
  fade.gain.setTargetAtTime(0,at,seconds/5)
  node.stop(at+seconds)
}
export async function ambience(on:boolean,index=sceneIndex.value){
  if(!Number.isInteger(index)||!scenes[index])return
  const token=++serial
  preparing.value=on
  try{
    if(!on){
      if(graph)fadeBed(graph.ctx.currentTime,.28)
      listening.value=false
      return
    }
    const {ctx,buses}=await enableAudio()
    if(token!==serial)return
    const buffer=await render(ctx,index)
    if(token!==serial)return
    const node=ctx.createBufferSource(),fade=ctx.createGain()
    node.buffer=buffer;node.loop=true
    const t=ctx.currentTime
    fadeBed(t,1.6)
    fade.gain.value=0;fade.gain.setTargetAtTime(1,t,.34)
    node.connect(fade).connect(buses.ambient)
    node.start();bed={node,fade}
    listening.value=true;sceneIndex.value=index;save()
  } finally {if(token===serial)preparing.value=false}
}
const active=new Map<AudioBufferSourceNode,Cue>()
let chimeSeq=0, feedbackSeq=0
function release(){
  if(!graph)return
  graph.duck.gain.setTargetAtTime(1,graph.ctx.currentTime,.36)
}
export function stopChime(){
  chimeSeq++
  for(const [src,id] of active)if(id==='ceremony')src.stop()
  release()
}
export function prepareChime(){
  if(graph)void render(graph.ctx,'ceremony').catch(()=>{})
}
export function cue(name:Cue,ceremonyOptIn=false){
  const festive=name==='ceremony'
  if((festive?!ceremonyOptIn:!feedback.value)||!graph||!volume('effects')||!volume('master')||document.hidden)return
  if(festive)stopChime()
  const {ctx,buses,duck}=graph
  const token=festive?chimeSeq:feedbackSeq
  const start=performance.now()
  if(ctx.state!=='running')return
  void render(ctx,name).then(buffer=>{
    if(ctx!==graph?.ctx||ctx.state!=='running'||document.hidden||!volume('effects')||!volume('master'))return
    if(token!==(festive?chimeSeq:feedbackSeq)||performance.now()-start>(festive?700:200))return
    if(active.size>=4){
      const first=[...active].find(([,id])=>id!=='ceremony')?.[0]
      if(first){first.stop();active.delete(first)}
    }
    const src=ctx.createBufferSource()
    src.buffer=buffer
    src.connect(buses.effects)
    src.onended=()=>{
      active.delete(src)
      if(festive&&token===chimeSeq)release()
    }
    src.start()
    active.set(src,name)
    if(festive)duck.gain.setTargetAtTime(.32,ctx.currentTime,.13)
  }).catch(()=>{ /* Never block an action if the output device or worker fails. */ })
}
export async function effects(on:boolean){
  const token=++feedbackSeq
  if(on){
    const {ctx}=await enableAudio()
    await render(ctx,'hang')
    if(token!==feedbackSeq)return
  }
  feedback.value=on
  if(on)cue('hang')
  else for(const [src,id] of active)if(id!=='ceremony')src.stop()
}
export function disposeAudio(){
  serial++;chimeSeq++;feedbackSeq++
  document.removeEventListener('visibilitychange',visibility)
  stopWorker()
  void graph?.ctx.close().catch(()=>{})
  graph=bed=undefined
  active.clear();cache.clear();pending.clear()
  listening.value=feedback.value=preparing.value=false
}
// Only dispose the shared mixer when the document leaves. SPA pages need its
// opted-in interaction bus, even after the music controls have unmounted.
window.addEventListener('pagehide',event=>{if(!event.persisted)disposeAudio()})
