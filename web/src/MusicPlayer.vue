<script setup lang="ts">
import {computed,ref,onBeforeUnmount,onMounted} from 'vue'
import {Play,Pause,SkipBack,SkipForward,Repeat,Repeat1,Volume2,VolumeX,X,LoaderCircle} from 'lucide-vue-next'
import { enableAudio, preparing, mix, muted, adjust, listening, feedback, ambience, effects, scenes, sceneIndex } from './audioEngine'
import tracks from './tracks.json'
import {ornament} from './art'

defineProps<{recommendation:string|null}>()
const emit=defineEmits<{close:[],playing:[value:boolean]}>()
const index=ref(0),playing=ref(false),loading=ref(false),loop=ref(false)
const position=ref(0),error=ref('')
const song=computed(()=>tracks[index.value])
const duration=ref<number>(tracks[0].seconds)
const time=(value:number)=>Math.floor(value/60)+':'+String(Math.floor(value%60)).padStart(2,'0')
let ctx:AudioContext|undefined,master:GainNode|undefined
let source:AudioBufferSourceNode|undefined,fade:GainNode|undefined
const buffers=new Map<string, AudioBuffer>()
const buses=['master','ambient','effects'] as const
const labels={master:'主音量',ambient:'环境音',effects:'交互音效'}
async function activate(operation:Promise<void>){
  error.value=''
  try{await operation}catch{error.value='声音暂时无法启用，请重试'}
}
let decoded:AudioBuffer|undefined
let started=0,generation=0,timer=0,resumeAfterHidden=false
let fetchController:AbortController|undefined
function setPlaying(v:boolean){
  playing.value=v;emit('playing',v)
  if(v&&!timer)timer=window.setInterval(update,250)
  if(!v){clearInterval(timer);timer=0}
}
function update(){
  if(source&&ctx&&!loading.value){
    const elapsed=Math.max(0,ctx.currentTime-started)
    position.value=source.loop?elapsed%duration.value:Math.min(duration.value,elapsed)
  }
}
function fadeOut(seconds=.065){
  if(!ctx||!source||!fade)return
  const now=ctx.currentTime
  source.onended=null
  const current=fade.gain.value
  fade.gain.cancelScheduledValues(now)
  fade.gain.setValueAtTime(current,now)
  fade.gain.linearRampToValueAtTime(0,now+seconds)
  source.stop(now+seconds+.01);source=undefined;fade=undefined
}
function pause(){
  generation++
  fetchController?.abort()
  update();fadeOut()
  setPlaying(false);loading.value=false
}
function begin(crossfade=false){
  if(!ctx||!master||!decoded)return
  fadeOut(crossfade?.85:.06)
  const node=ctx.createBufferSource()
  const envelope=ctx.createGain()
  node.buffer=decoded
  node.loop=loop.value
  envelope.gain.value=0
  const at=ctx.currentTime+.05
  envelope.gain.setValueAtTime(0,at)
  envelope.gain.linearRampToValueAtTime(1,at+(crossfade?.78:.09))
  node.connect(envelope).connect(master)
  node.onended=()=>{
    if(node!==source)return
    source=undefined
    if(loop.value){position.value=0;begin()}
    else change(1,true)
  }
  if(position.value>=decoded.duration-.02)position.value=0
  started=at-position.value;source=node;fade=envelope
  node.start(at,position.value);setPlaying(true)
}
function setRepeat(){
  update()
  loop.value=!loop.value
  if(source&&ctx){
    source.loop=loop.value
    if(!loading.value)started=ctx.currentTime-position.value
  }
}
async function play(){
  if(document.hidden)return
  const id=++generation
  error.value='';loading.value=true
  try{
    const engine=await enableAudio()
    ctx=engine.ctx;master=engine.buses.music
    if(id!==generation)return
    if(!decoded){
      fetchController=new AbortController()
      const response=await fetch('/'+song.value.id+'.mp3',{signal:fetchController.signal})
      if(!response.ok)throw new Error()
      const bytes=await response.arrayBuffer()
      if(id!==generation)return
      const buffer=await ctx.decodeAudioData(bytes)
      if(id!==generation)return
      buffers.set(song.value.id,buffer)
      if(buffers.size>2)buffers.delete([...buffers.keys()][0])
      decoded=buffer;duration.value=buffer.duration
    }
    begin(!!source)
  }catch{
    if(id===generation){fadeOut();error.value='音乐暂时无法播放，点播放重试';setPlaying(false)}
  }finally{if(id===generation)loading.value=false}
}
function change(delta:number,autoplay=true){
  generation++
  fetchController?.abort()
  if(source){source.onended=null;source.loop=false}
  if(!autoplay)pause()
  index.value=(index.value+delta+tracks.length)%tracks.length
  decoded=buffers.get(song.value.id);duration.value=decoded?.duration??song.value.seconds;position.value=0
  if(autoplay)void play()
}
function seek(e:Event){
  position.value=Number((e.target as HTMLInputElement).value)
  if(playing.value)begin()
}
function visibility(){
  if(document.hidden){resumeAfterHidden=playing.value||loading.value;pause()}
  else if(resumeAfterHidden){resumeAfterHidden=false;void play()}
}
onMounted(()=>{
  document.addEventListener('visibilitychange',visibility)
})
onBeforeUnmount(()=>{
  clearInterval(timer);document.removeEventListener('visibilitychange',visibility)
  pause();buffers.clear()
  // The effects bus is shared with the other pages. Stop only the sound
  // layers that become inaccessible when these controls are removed.
  void ambience(false)
})
</script>
<template>
  <section class="mini-panel radio" aria-label="冬枝音乐播放器" @keydown.stop.esc="emit('close')" @keydown.left.stop @keydown.right.stop>
    <header><h3>冬枝电台</h3><button aria-label="收起播放器" @click="emit('close')"><X/></button></header>
    <div class="now-song" :key="song.id">
      <div class="record" :class="{turning:playing}"><i v-html="ornament(song.icon)"/></div>
      <div><strong>{{song.title}}</strong><sub>{{song.tone}}</sub></div>
      <button class="repeat" :aria-pressed="loop" :title="loop?'单曲循环':'列表循环'" @click="setRepeat"><Repeat1 v-if="loop"/><Repeat v-else/></button>
    </div>
    <input :disabled="loading" class="bar progress" type="range" min="0" :max="duration" :value="position" :aria-valuetext="time(position)" :style="{'--fill':position/duration*100+'%'}" aria-label="播放进度" step=".1" @input="seek">
    <div class="times"><span>{{time(position)}}</span><span>{{time(Math.round(duration))}}</span></div>
    <div class="transport">
      <button title="上一首" @click="change(-1)"><SkipBack/></button>
      <button class="play" :aria-label="loading?'停止加载':playing?'暂停':'播放'" @click="playing||loading?pause():play()">
        <LoaderCircle v-if="loading" class="loading-disc"/><Pause v-else-if="playing"/><Play v-else/>
      </button>
      <button title="下一首" @click="change(1)"><SkipForward/></button>
    </div>
    <div v-if="error" class="player-error" role="status">{{error}}</div>
    <div class="playlist">
      <button v-for="(item,i) in tracks" :key="item.id" :aria-pressed="i===index" @click="change(i-index)">
        <span v-if="i===index&&playing" class="equalizer"><i/><i/><i/><i/></span><em v-else>0{{i+1}}</em>
        {{item.title}}<small v-if="item.id===recommendation" class="recommended">树主推荐</small><span>{{time(item.seconds)}}</span>
      </button>
    </div>
    <div class="volume">
      <button :title="muted.music?'恢复音量':'静音'" @click="adjust('music')"><VolumeX v-if="muted.music"/><Volume2 v-else/></button>
      <input class="bar" aria-label="音乐音量" type="range" min="0" max="1" step=".01" :value="mix.music" :style="{'--fill':mix.music*100+'%'}" @input="adjust('music',Number(($event.target as HTMLInputElement).value))">
      <span>{{muted.music?'静音':Math.round(mix.music*100)+'%'}}</span>
    </div>
    <details class="mixer">
      <summary>冬日声景 · 音量与音效</summary>
      <div class="mix-row">
        <select aria-label="选择环境音" :value="sceneIndex" @change="activate(ambience(true,Number(($event.target as HTMLSelectElement).value)))">
          <option v-for="(name,i) of scenes" :key="name" :value="i">{{name}}</option>
        </select>
        <button :aria-pressed="listening" @click="activate(ambience(!(preparing||listening)))">{{preparing?'取消加载':listening?'停止':'开启'}}环境音</button>
        <button :aria-pressed="feedback" @click="activate(effects(!feedback))">{{feedback?'关闭':'开启'}}音效</button>
      </div>
      <div v-for="bus of buses" :key="bus" class="volume">
        <button :aria-label="(muted[bus]?'恢复':'静音')+(bus==='master'?'全部声音':labels[bus])" @click="adjust(bus)"><VolumeX v-if="muted[bus]"/><Volume2 v-else/></button>
        <b>{{labels[bus]}}</b>
        <input class="bar" type="range" :aria-label="labels[bus]" min="0" max="1" step=".01" :value="mix[bus]" :style="{'--fill':mix[bus]*100+'%'}" @input="adjust(bus,Number(($event.target as HTMLInputElement).value))">
        <span>{{muted[bus]?'静音':Math.round(mix[bus]*100)+'%'}}</span>
      </div>
    </details>
  </section>
</template>
<style scoped>
.mixer{margin-top:14px;padding-top:12px;border-top:1px solid #19444425;font-size:12px}
.mixer summary{cursor:pointer;font-weight:600}
.mix-row{display:flex;gap:5px;flex-wrap:wrap;margin-top:12px}
.mix-row>*{padding:7px;border-radius:10px;border:none;background:#e6eee8;color:#21433b;font-size:12px}
.mix-row button[aria-pressed=true]{background:#1c534b;color:#fff}
.volume b{white-space:nowrap}
.volume input{min-width:0;flex:1}
.mix-row>*{min-height:36px;border-radius:7px}.mixer summary{min-height:32px}.mixer .volume button{min-width:36px;min-height:36px}
</style>