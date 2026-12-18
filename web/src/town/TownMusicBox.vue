<script setup lang="ts">
import {computed,ref,onMounted,onBeforeUnmount,watch,nextTick} from 'vue'
import {Play,Square,Circle,ChevronLeft,ChevronRight,Undo2,Trash2,Save,FolderOpen} from 'lucide-vue-next'
import {playNote} from './keyboard'
import {mix,muted} from '../audioEngine'
import {type Score,copyScore,readScore,scoreKey,symbols,beatNames,noteNames,maxNotes,tunes,stepCount,intervalMs} from './musicBox'

const props=defineProps<{slug:string,slot:number|null}>()
const blank=():Score=>({bpm:96,notes:[]})
const score=ref(blank()),backup=ref<Score>(),selected=ref(-1),playing=ref(-1),recording=ref(false)
const keys=ref<HTMLElement>(),lit=ref(-1),message=ref(''),shelf=ref(1),slots=ref<(Score|undefined)[]>([])
const current=computed(()=>score.value.notes[selected.value])
const draftFailed=ref(false)
const key=(n:number)=>scoreKey(props.slug,props.slot,n)
const library=computed(()=>slots.value[shelf.value-1])
const silent=computed(()=>muted.master||muted.effects||!mix.master||!mix.effects)
const confirm=ref<'save'|'delete'>()
let timer=0,lightTimer=0,last:number|undefined,disposed=false
let voice=new AbortController()
function read(n:number){
 try{return readScore(localStorage.getItem(key(n)))}catch{return undefined}
}
function persist(){
 try{
  if(score.value.notes.length)localStorage.setItem(key(0),JSON.stringify(score.value))
  else localStorage.removeItem(key(0))
  draftFailed.value=false
 }catch{draftFailed.value=true}
}
function stop(){
 clearTimeout(timer);clearTimeout(lightTimer)
 voice.abort();voice=new AbortController()
 lit.value=playing.value=-1;recording.value=false;last=undefined
 confirm.value=undefined
}
watch(()=>[props.slug,props.slot],()=>{
 stop()
 slots.value=[1,2,3].map(read)
 score.value=read(0)??blank()
 selected.value=-1;shelf.value=1;backup.value=undefined;message.value=''
},{immediate:true,flush:'sync'})
watch(score,()=>{confirm.value=undefined;persist()},{deep:true,flush:'sync'})
watch(shelf,()=>{confirm.value=undefined;message.value=''})
function remember(){backup.value=copyScore(score.value);message.value='';confirm.value=undefined}
function load(source:Score,title:string){
 stop();remember();score.value=copyScore(source);selected.value=-1
 message.value=title+'已载入。可撤销这次载入。'
}
function undo(){
 if(!backup.value)return
 stop()
 const other=backup.value
 backup.value=copyScore(score.value);score.value=other;selected.value=-1;message.value='已切换回上一版。'
}
function tone(pitch:number){
 lit.value=pitch;clearTimeout(lightTimer)
 lightTimer=window.setTimeout(()=>lit.value=-1,140)
 const signal=voice.signal
 void playNote(pitch,signal).then(ok=>{
  if(ok===false&&!signal.aborted&&!disposed){stop();message.value='暂时无法播放，请检查设备的声音设置。'}
 })
}
function hit(pitch:number){
 if(disposed||document.hidden||playing.value>=0)return
 tone(pitch)
 if(recording.value){
  const at=performance.now(),notes=score.value.notes
  if(last!==undefined&&notes.length)notes[notes.length-1].steps=stepCount(at-last,score.value.bpm)
  notes.push({pitch,steps:2});last=at
  if(notes.length>=maxNotes){
   recording.value=false;last=undefined;message.value='已录满 32 个音。删掉几个音后可以接着录。'
  }
  show(notes.length-1)
 }else if(current.value&&pitch!==current.value.pitch){
  remember();current.value.pitch=pitch
 }
}
function record(){
 if(recording.value){stop();return}
 if(playing.value>=0||score.value.notes.length>=maxNotes)return
 remember();selected.value=-1;recording.value=true;last=undefined
}
function show(index:number){
 void nextTick(()=>{
  const strip=keys.value,button=strip?.children[index] as HTMLElement|undefined
  if(!strip||!button)return
  const dx=button.offsetLeft-strip.scrollLeft
  if(dx<0||dx+button.offsetWidth>strip.clientWidth)strip.scrollLeft=button.offsetLeft-strip.clientWidth/2+button.offsetWidth/2
 })
}
function listen(){
 if(playing.value>=0){stop();return}
 if(!score.value.notes.length||recording.value)return
 stop();selected.value=-1;message.value=''
 let due=performance.now()
 function tick(i:number){
  if(disposed||document.hidden)return stop()
  const note=score.value.notes[i]
  if(!note){playing.value=-1;return}
  playing.value=i;tone(note.pitch);show(i)
  const now=performance.now()
  due=Math.max(due,now-50)+intervalMs(score.value.bpm)*note.steps
  timer=window.setTimeout(()=>tick(i+1),Math.max(0,due-now))
 }
 tick(0)
}
function select(index:number){
 if(recording.value||playing.value>=0)return
 selected.value=selected.value===index?-1:index
 if(current.value)tone(current.value.pitch)
}
function lengthen(amount:number){
 if(!current.value)return
 remember();current.value.steps=Math.min(8,Math.max(1,current.value.steps+amount))
}
function remove(){
 if(!current.value)return
 remember()
 const notes=score.value.notes.slice()
 notes.splice(selected.value,1);score.value.notes=notes;selected.value=-1
}
function store(type:'save'|'delete'){
 if(type==='save'&&!score.value.notes.length)return
 const n=shelf.value
 if(library.value&&confirm.value!==type){confirm.value=type;return}
 confirm.value=undefined
 try{
  const fresh=read(n)
  if(JSON.stringify(fresh)!==JSON.stringify(library.value)){
   slots.value[n-1]=fresh;message.value='这份曲谱已在别处改动，请重新确认。';return
  }
  if(type==='save'){
   localStorage.setItem(key(n),JSON.stringify(score.value))
   slots.value[n-1]=copyScore(score.value)
   message.value='已保存到本机曲谱 '+n+'。'
  }else{
   localStorage.removeItem(key(n));slots.value[n-1]=undefined;message.value='已移除曲谱 '+n+'。'
  }
 }catch{message.value='未能保存变更，请检查浏览器存储设置。'}
}
function shortcuts(e:KeyboardEvent){
 if(e.altKey||e.ctrlKey||e.metaKey||e.isComposing||e.defaultPrevented||e.repeat||!(e.target instanceof Element)||
  e.target.closest('input,select,textarea,[contenteditable=true]')||!e.target.closest('.t-sheet')||!/^([1-8])$/.test(e.key))return
 e.preventDefault();hit(Number(e.key)-1)
}
function hidden(){if(document.hidden)stop()}
onMounted(()=>{document.addEventListener('keydown',shortcuts);document.addEventListener('visibilitychange',hidden);window.addEventListener('pagehide',stop)})
onBeforeUnmount(()=>{disposed=true;stop();document.removeEventListener('keydown',shortcuts);document.removeEventListener('visibilitychange',hidden);window.removeEventListener('pagehide',stop)})
</script>
<template>
 <section class="mb" aria-label="音乐盒琴谱">
  <div class="mb-row mb-tunes">
   <button v-for="song in tunes" :key="song.title" :disabled="recording" @click="load(song,song.title)">{{song.title}}</button>
  </div>
  <div class="mb-row mb-tools">
   <button :disabled="playing>=0||(!recording&&score.notes.length>=maxNotes)" :aria-pressed="recording" @click="record"><Circle class="mb-rec"/>{{recording?'停录':score.notes.length?'续录':'录谱'}}</button>
   <button :disabled="recording||!score.notes.length" :aria-pressed="playing>=0" @click="listen"><Square v-if="playing>=0"/><Play v-else/>{{playing>=0?'停止':'回放'}}</button>
   <button aria-label="撤销或重做" :disabled="!backup||recording" @click="undo"><Undo2/></button>
   <button aria-label="清空编辑区" :disabled="!score.notes.length||recording" @click="load(blank(),'空白曲谱')"><Trash2/></button>
  </div>
  <div ref="keys" class="mb-strip" role="group" aria-label="已录音符">
   <button v-for="(n,i) in score.notes" :key="i" :aria-label="'第 '+(i+1)+' 个音，'+noteNames[n.pitch]+'，'+beatNames[n.steps-1]"
    :class="{active:i===playing||i===selected}" :aria-pressed="i===selected" :disabled="recording||playing>=0" @click="select(i)">
    {{symbols[n.pitch]}}<i :style="{width:(16+n.steps*9)+'%'}"></i>
   </button>
   <span v-if="!score.notes.length">{{recording?'弹下第一个音开始记谱':'选一首小曲，或点「录谱」弹出自己的旋律'}}</span>
  </div>
  <div v-if="current" class="mb-row mb-edit">
   <button aria-label="缩短半拍" :disabled="current.steps===1" @click="lengthen(-1)"><ChevronLeft/></button>
   <span>{{beatNames[current.steps-1]}}</span>
   <button aria-label="延长半拍" :disabled="current.steps===8" @click="lengthen(1)"><ChevronRight/></button>
   <button @click="remove">删音</button>
   <button @click="selected=-1">完成</button>
  </div>
  <div class="mb-keys" role="group" aria-label="八音琴">
   <button v-for="(name,i) in noteNames" :key="i" :class="{lit:lit===i}" :aria-label="name" :aria-keyshortcuts="String(i+1)"
    :disabled="playing>=0" @pointerdown="e=>{if(e.button===0)hit(i)}" @click="e=>{if(e.detail===0)hit(i)}">
    {{symbols[i]}}<small>{{i===7?'高哆':name}}</small>
   </button>
  </div>
  <p class="mb-hint"><span role="status">{{recording?'正在录谱':playing>=0?'正在回放':'已停止'}}</span><span v-if="recording" aria-hidden="true"> · {{score.notes.length}} / {{maxNotes}} 个音</span><span v-else-if="playing>=0" aria-hidden="true"> · {{playing+1}} / {{score.notes.length}}</span><span v-else>{{current?' · 按琴键替换音高，点左右箭头调整间隔。':' · 按数字键 1–8 弹琴，点选已录音符可修改。'}}</span></p>
  <p v-if="draftFailed" class="mb-hint mb-warning" role="alert">草稿未保存，关闭音乐盒后会丢失本次修改。请检查浏览器存储设置。</p>
  <label class="mb-row mb-tempo">速度<input type="range" min="60" max="160" step="1" v-model.number="score.bpm" aria-label="每分钟拍数" :disabled="recording||playing>=0"><output>{{score.bpm}} 拍/分</output></label>
  <div class="mb-row mb-storage">
   <select aria-label="本机曲谱" v-model.number="shelf"><option v-for="(s,i) in slots" :key="i" :value="i+1">曲谱 {{i+1}} · {{s?s.notes.length+' 音':'空'}}</option></select>
   <button :disabled="recording||!library" @click="library&&load(library,'曲谱 '+shelf)"><FolderOpen/>载入</button>
   <button :disabled="recording||!score.notes.length" @click="store('save')"><Save/>保存</button>
   <button aria-label="删除已存曲谱" :disabled="!library||recording" @click="store('delete')"><Trash2/></button>
  </div>
  <div v-if="confirm" class="mb-row mb-confirm"><span>{{confirm==='save'?'覆盖':'删除'}}曲谱 {{shelf}}？</span><button @click="store(confirm)">确认</button><button @click="confirm=undefined">取消</button></div>
  <p v-if="silent" class="mb-hint">当前音效已静音，可在声音设置中调高音量。</p>
  <p role="status" class="mb-hint">{{message||(draftFailed?'':'本机自动保存草稿。')+'只记音符和节奏，不用麦克风。'}}</p>
 </section>
</template>
<style scoped>
.mb{display:grid;grid-template-columns:minmax(0,1fr);gap:8px;color:#ffefcf;min-width:0}
.mb-row{display:flex;align-items:center;gap:6px;min-width:0}
.mb .mb-row button{min-width:42px;padding:0 7px;gap:4px;font-size:13px}
.mb-tunes button,.mb-tools button:nth-child(-n+2),.mb-edit span,.mb-confirm span{flex:1;text-align:center}
.mb-row .mb-rec{width:12px;height:12px;fill:#ff9589;color:#ffb5a2}
.mb-row button[aria-pressed=true],.mb-strip button.active{background:#ffcf8030!important;border-color:#ffc97977!important;color:var(--gold);opacity:1}
.mb-strip{scrollbar-width:none;display:flex;position:relative;align-items:center;gap:5px;background:#061b2b99;min-height:62px;border-radius:17px;padding:7px;overflow-x:auto;touch-action:pan-x pan-y}
.mb-strip::-webkit-scrollbar{display:none}
.mb-strip span{font-size:12px;color:#cedee6;text-align:center;width:100%}
.mb .mb-strip button{display:flex;flex-direction:column;gap:3px;min-width:42px;border-radius:12px;padding:0;animation:mb-rise .18s ease-out}
.mb-strip i{height:3px;background:#9bd7d1;border-radius:8px}
.mb-keys{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:4px}
.mb .mb-keys button{min-width:0;min-height:74px;padding:0 1px;display:flex;flex-direction:column;border-radius:9px 9px 18px 18px;color:#1c394b;font-weight:600;background:linear-gradient(#fff7df,#f0d8ad)!important;box-shadow:inset 0 -4px 0 #af8c61!important;touch-action:manipulation;transition:transform .1s}
.mb-keys button small{letter-spacing:normal;color:#344d55;font-size:11px}
.mb .mb-keys button.lit{opacity:1;transform:translateY(3px);background:#ffd182!important;box-shadow:inset 0 -2px 0 #ae7748,0 0 12px #ffc87e44!important}
.mb-hint{font-size:12px;color:#c5d6e5}
.mb .mb-warning{color:#ffb5a2}
.mb-tempo{font-size:13px}
.mb-tempo input{padding:0;min-height:30px;accent-color:#ffc979;touch-action:pan-y}
.mb-tempo output{min-width:72px;text-align:right}
.mb .mb-storage select{flex:1;min-width:0;font-size:12px;padding-inline:6px}
.mb .mb-storage button{padding-inline:6px}
.mb-edit,.mb-confirm{animation:mb-rise .18s ease-out;font-size:12px}
@keyframes mb-rise{from{transform:translateY(4px);opacity:.2}}
@media(max-width:370px){.mb .mb-storage button:not(:last-child) svg{display:none}.mb-row{gap:4px}.mb .mb-edit button{padding:0 4px;min-width:39px}}
@media(max-height:490px){.mb{gap:5px}.mb .mb-keys button{min-height:55px}.mb-strip{min-height:50px;padding:4px}}
@media(prefers-reduced-motion:reduce){.mb *{animation:none!important;transition:none!important}}
</style>
