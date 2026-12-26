<script setup lang="ts">
import {onMounted,onBeforeUnmount,ref,shallowRef,watch,computed,nextTick} from 'vue'
import {ArrowLeft,House,Search,Compass,RotateCcw,RotateCw,Plus,Minus,Sparkles,Share2,Volume2,VolumeX,Star,TreePine,Ellipsis,X,Moon,Sun,Clock,Camera,MapPinned,ChevronRight,LogOut,Users,Map as MapIcon,Footprints} from 'lucide-vue-next'
import {request,type Keys} from '../api'
import {readPreviousHouse} from './heirloom'
import {ambience,listening} from '../audioEngine'
import {localOff,reduced} from '../scene'
import type {NpcEncounter} from './npc'
import {judgePianoNote,pianoSong} from './npcSong'
import type {Resident,Home} from './home'
import type {world} from './world'
import type {Snapshot} from './plan'
import {Shirt,Maximize,Minimize,ChevronLeft,Smile} from 'lucide-vue-next'
import EmoteWheel from './EmoteWheel.vue'
import {thumbstick} from './thumbstick'
import {useTownFullscreen} from './useTownFullscreen'
import {TentTree,Flame,Music,Croissant,MountainSnow,Landmark,Snowflake,Trees,BookOpen} from 'lucide-vue-next'
import {defineAsyncComponent} from 'vue'
import type {Place, Station, HitTarget, Site} from './market'
import {places} from './places'
import {recordArrival,entries} from './journal'
import {masteryKey,readStamps,saveStamp,type Achievement} from './mastery'
import {games,book,album,stampKey,coop,type Game} from './life'
import type {CampState,CrewAction,CrewState,CrewRole} from './presence'
const BakeryCrew=defineAsyncComponent(()=>import('./BakeryCrew.vue'))
const BakeryShift=defineAsyncComponent(()=>import('./BakeryShift.vue'))
const bakery=ref<{escape:()=>boolean}>()
const LifeGame=defineAsyncComponent(()=>import('./LifeGame.vue'))
const TownJournal=defineAsyncComponent(()=>import('./TownJournal.vue'))
const TownMusicBox=defineAsyncComponent(()=>import('./TownMusicBox.vue'))
import {actions,choices,swatches,savedOutfit,type Activity} from './wardrobe'
import {playNote} from './keyboard'
import {createPresence,type PresencePeer,type PresenceVisibility} from './presence'
import HousePanel from './HousePanel.vue'
import CeremonyBanner from '../CeremonyBanner.vue'
import './game.css'
const props=defineProps<{
 detail:{village:{name:string;slug:string;memberCount:number;plotCount?:number;inviteCode?:string|null;visibility:string;ceremonyAt:number|null;description?:string|null};callerRole:string;trees:any[];mySlot?:number|null;pendingMembers:any[]}
 identity:Keys|null;invite:string;busy:boolean;boost:number;identities:Array<{key:Keys;name:string;year?:number;paired?:boolean}>
}>()
const emit=defineEmits<{back:[];join:[];leave:[];invite:[];visit:[path:string];notice:[message:string];light:[];lite:[];manage:[];identity:[id:string]}>()
const v=props.detail.village
const me=props.detail.mySlot??props.detail.trees.find(t=>t.mine)?.slot??null
const previousHouses=computed(()=>props.identities.filter(card=>!card.paired&&card.key.tree!==props.identity?.tree)
 .map(card=>({tree:card.key.tree,label:[card.year,card.name,card.key.tree.slice(0,6)].filter(Boolean).join(' · ')})))
async function loadOldHouse(tree:string){
 const current=props.identity
 const source=props.identities.find(card=>card.key.tree===tree&&!card.paired)?.key
 if(!source||!current||source.tree===current.tree||me===null||!inside.value?.mine||inside.value.slot!==me)
   throw Error('请在自己的小屋中选择另一棵树。')
 const result=await readPreviousHouse(me,path=>request('villages/'+encodeURIComponent(v.slug)+path,'GET',undefined,source))
 if(disposed||current!==props.identity||!props.identities.some(c=>c.key===source&&!c.paired))
   throw Error('树主身份已更改，请重新选择。')
 return result
}
const hint=ref(''),selected=ref<Resident>(),inside=ref<Home>(),pending=ref(false),loading=ref(true)
const board=ref<'find'|'more'|'hall'|'actor'|'life'|'journal'|'musicBox'|'bakery'|'crew'|'street'|'encounter'|'visitor'|''>(''),term=ref(''),favoriteOnly=ref(false),found=ref<Resident[]>(props.detail.trees)
const outfitKey='ep.outfit.'+v.slug+'.'+(me??'guest')
const costume=ref(savedOutfit(outfitKey)),activity=ref<Activity>('idle')
const placesIcon={fire:Flame,music:Music,bakery:Croissant,lake:Snowflake,forest:Trees,ridge:MountainSnow,hall:Landmark}
const souvenirKey=stampKey(v.slug,me)
const prizes=ref(Array.from(new Set(album(souvenirKey))))
const stampPrefix=masteryKey(v.slug,me)
const stamps=ref(readStamps(stampPrefix,games))
const unsavedStamps=ref(new Set<Achievement>())
function master(id:Achievement){
 if(stamps.value.has(id)&&!unsavedStamps.value.has(id))return
 stamps.value.add(id)
 if(saveStamp(stampPrefix,id))unsavedStamps.value.delete(id)
 else unsavedStamps.value.add(id)
}
function syncStamps(event:StorageEvent){
 if(event.key===null||event.key.startsWith(stampPrefix)){
  const stored=readStamps(stampPrefix,games)
  for(const id of unsavedStamps.value){
   if(stored.has(id))unsavedStamps.value.delete(id)
   else stored.add(id)
  }
  stamps.value=stored
 }
}
onMounted(()=>window.addEventListener('storage',syncStamps))
onBeforeUnmount(()=>window.removeEventListener('storage',syncStamps))
const venue=ref<Place>(),game=ref<Game>(),group=ref<Station>(),camp=ref<CampState>(),awaiting=ref(false)
const station=computed(()=>venue.value&&venue.value in coop?venue.value as Station:undefined)
const seated=computed(()=>group.value&&camp.value?.activity===group.value&&camp.value.seat>=0?camp.value:undefined)
function collect(prize:string){
 if(prizes.value.includes(prize))return
 prizes.value=Array.from(new Set([...prizes.value,...album(souvenirKey),prize]))
 try{localStorage.setItem(souvenirKey,JSON.stringify(prizes.value))}catch{notice('这次纪念品只在当前页面保留')}
}
function leaveGroup(){
 if(!group.value)return
 const g=group.value
 group.value=undefined;awaiting.value=false;camp.value=undefined
 if(!disposed&&!document.hidden&&visibility.value==='village')presence?.camp('leave',g)
}
function endGroup(){
 leaveGroup();renderer?.cancelWalk()
}
function campUpdate(state:CampState){
 if(!group.value||disposed)return
 if(state.error){
  awaiting.value=false
  notice(({full:'座位已满，等一位伙伴离开再试',private:'请先选择小镇成员同屏',distance:'走近活动地点再参加',turn:'轮到另一位伙伴了',offline:'连接中断，请稍后重新参加',seat:'座位已释放，请重新加入'})[state.error])
  if(state.error!=='turn'&&state.seat<0){endGroup();return}
 }
 if(!state.error&&state.seat<0&&awaiting.value){endGroup();return}
 if(state.activity!==group.value)return
 const before=seated.value
 if(state.seat<0){if(before)endGroup();return}
 awaiting.value=false;camp.value=state
 if(!before||before.seat!==state.seat)renderer?.seat(state.activity,state.seat)
 if(state.actionSeq&&before&&state.actionSeq!==before.actionSeq){
  renderer?.flash(state.activity)
  if(listening.value&&state.activity==='music')void playNote([0,2,4,5,4,7][(state.actionSeq-1)%6])
 }
 if(state.celebrating&&!before?.celebrating){
  if(before&&before.heat<state.goal)collect(coop[state.activity][2])
  renderer?.light()
 }
}
const shift=shallowRef<CrewState>()
const waiting=ref(false)
const requested=ref<CrewRole>()
function joinCrew(role:CrewRole){
 if(!connected.value||!presence||visibility.value!=='village'||waiting.value)return
 if(!presence.crew(role)){notice('连接还没准备好，请稍后重试');return}
 requested.value=role
 waiting.value=true
 board.value='crew'
}
function command(op:CrewAction,i?:number){
 if(waiting.value||!shift.value||!connected.value)return
 if(presence?.crew(op,shift.value.number,i))waiting.value=true
 else notice('同步中，请稍后重试')
}
function crewUpdate(s:CrewState|null,error?:string){
 if(board.value!=='crew'||disposed)return
 waiting.value=false
 if(!s){
  const messages:Record<string,string>={taken:'这个岗位已经有人了，可以选另一个岗位',distance:'请先走到麦香面包店再入岗',private:'请先开启小镇成员同屏',offline:'连接中断，已离岗。回到面包店可以重新加入'}
  notice(messages[error||'']||'岗位已释放，请重新选择')
  backToLife()
  return
 }
 shift.value=s
 if(s.earned)collect(coop.bakery[2])
}
watch(board,(next,last)=>{
 if(last==='crew'&&next!=='crew'){
  if(!disposed)presence?.crew('leave')
  shift.value=undefined
  waiting.value=false
 }
},{flush:'sync'})
function joinGroup(kind:Station){
 if(!presence||!connected.value||visibility.value!=='village')return
 board.value='';renderer?.cancelWalk();group.value=kind;awaiting.value=true;presence.camp('join',kind)
}
function openLife(place?:Place){
 if(transition.value||pending.value||inside.value)return
 if(group.value)endGroup()
 if(!place&&!board.value)renderer?.cancelWalk()
 selected.value=undefined;game.value=undefined;venue.value=place;board.value='life'
}
function arrive(place:Place,task?:Game){
 if(disposed||inside.value||transition.value||pending.value)return
 recordArrival(v.slug,me,place)
 openLife(place)
 if(task&&book[task][0]===place)game.value=task
}
function travel(place:Place,task?:Game){
 if(!renderer||inside.value||pending.value||transition.value)return
 board.value='';selected.value=undefined;moveId++
 renderer.travel(place,()=>{
  if(!board.value)arrive(place,task)
 })
}
function explore(target:HitTarget){
 selected.value=undefined;moveId++
 renderer?.destination(target,()=>{
  if(board.value)return
  switch(target.kind){
   case 'bench':return
   case 'lamp':renderer?.light();openLife('hall');game.value='light';return
   case 'fir':case 'shrub':case 'rock':
    openLife('forest');game.value=target.kind==='shrub'?'berry':target.kind==='fir'?'wood':'match';return
   default:arrive(target.kind)
  }
 })
}
watch(board,(b)=>{if(b&&group.value&&!seated.value)endGroup()})
function cancelJoin(){if(awaiting.value)endGroup()}
onMounted(()=>document.addEventListener('visibilitychange',cancelJoin))
onBeforeUnmount(()=>document.removeEventListener('visibilitychange',cancelJoin))
const wheelOpen=ref(false),wheel=ref<InstanceType<typeof EmoteWheel>>()
let wheelOpener:HTMLElement|undefined,heldTab=false,tabMoved=false
let sweep:{id:number;x:number;y:number;drag:boolean}|undefined
let lastPointer={x:0,y:0}
let suppressClick=false
function stepLook(key:keyof typeof choices,delta:number){
 const length=choices[key].length-1
 changeLook(key,(costume.value[key]+delta+length)%length)
}
function openWheel(){
 if(wheelOpen.value||!renderer||board.value||inside.value||transition.value||pending.value||props.busy||document.querySelector('.v-modal,dialog[open],.members-panel'))return
 wheelOpener=document.activeElement instanceof HTMLElement&&document.activeElement.closest('.t-game')?document.activeElement:canvas.value
 release()
 renderer.pauseInput()
 wheelOpen.value=true
}
function closeWheel(){
 heldTab=tabMoved=false;sweep=undefined
 if(!wheelOpen.value)return
 wheelOpen.value=false
 const target=wheelOpener
 wheelOpener=undefined
 void nextTick(()=>{
  if(!disposed&&!board.value&&!wheelOpen.value&&!document.querySelector('dialog[open],.v-modal,.members-panel'))
   (target?.isConnected?target:canvas.value)?.focus({preventScroll:true})
 })
}
function chooseFace(index:number){
 if(!wheelOpen.value||!Number.isInteger(index)||index<0||index>=choices.face.length-1)return
 changeLook('face',index)
 closeWheel()
}
function shortcut(e:KeyboardEvent){
 // A submitted order or an expired ticket can remove the focused button.
 if(board.value&&e.target===document.body&&!e.defaultPrevented&&!e.isComposing&&!document.querySelector('dialog[open],.v-modal,.members-panel')){
  if(e.key==='Escape'){e.preventDefault();dismiss()}
  else if(e.key==='Tab')tabInBoard(e)
  return
 }
 if(e.key!=='Tab'||e.defaultPrevented||e.altKey||e.shiftKey||e.metaKey||e.ctrlKey||e.isComposing||e.repeat||wheelOpen.value)return
 if(e.target instanceof Element&&e.target.closest('input,textarea,select,button,a,[contenteditable=true],[role=dialog]'))return
 openWheel()
 if(wheelOpen.value){e.preventDefault();heldTab=true;tabMoved=false}
}
function tabAim(e:PointerEvent){
 if(!heldTab||!wheelOpen.value||e.pointerType!=='mouse')return
 tabMoved=true;lastPointer={x:e.clientX,y:e.clientY}
 wheel.value?.track(lastPointer.x,lastPointer.y)
}
function tabEnd(e:KeyboardEvent){
 if(e.key!=='Tab'||!heldTab)return
 heldTab=false
 if(tabMoved)wheel.value?.finish(lastPointer.x,lastPointer.y)
}
function startSweep(e:PointerEvent){
 if(e.button!==0||sweep||wheelOpen.value)return
 suppressClick=false
 const trigger=e.currentTarget as HTMLElement
 try{trigger.setPointerCapture(e.pointerId)}catch{return}
 sweep={id:e.pointerId,x:e.clientX,y:e.clientY,drag:false}
}
function sweepAim(e:PointerEvent){
 if(!sweep||sweep.id!==e.pointerId)return
 const dx=e.clientX-sweep.x,dy=e.clientY-sweep.y
 if(!sweep.drag){
  if(Math.hypot(dx,dy)<10)return
  sweep.drag=true;suppressClick=true
  openWheel()
 }
 lastPointer={x:innerWidth/2+dx*1.6,y:innerHeight/2+dy*1.6}
 void nextTick(()=>{if(sweep?.drag)wheel.value?.track(lastPointer.x,lastPointer.y)})
}
function sweepEnd(e:PointerEvent){
 if(!sweep||sweep.id!==e.pointerId)return
 const {drag,x,y}=sweep
 sweep=undefined
 if(!drag)return
 if(e.type!=='pointerup'){closeWheel();return}
 void nextTick(()=>wheel.value?.finish(innerWidth/2+(e.clientX-x)*1.6,innerHeight/2+(e.clientY-y)*1.6))
}
function tapWheel(e:MouseEvent){
 if(!suppressClick||e.detail===0)openWheel()
 suppressClick=false
}
function interruptWheel(){if(wheelOpen.value||sweep)closeWheel()}
onMounted(()=>{
 window.addEventListener('keydown',shortcut)
 window.addEventListener('keyup',tabEnd)
 window.addEventListener('pointermove',tabAim,true)
 window.addEventListener('blur',interruptWheel)
 window.addEventListener('resize',interruptWheel)
 document.addEventListener('visibilitychange',interruptWheel)
})
onBeforeUnmount(()=>{
 window.removeEventListener('keydown',shortcut)
 window.removeEventListener('keyup',tabEnd)
 window.removeEventListener('pointermove',tabAim,true)
 window.removeEventListener('blur',interruptWheel)
 window.removeEventListener('resize',interruptWheel)
 document.removeEventListener('visibilitychange',interruptWheel)
})
const encounters=shallowRef<NpcEncounter[]>([])
const encounter=shallowRef<NpcEncounter>()
type PianoPhase='approaching'|'ready'|'playing'|'input'|'done'
const pianoPhase=ref<PianoPhase>()
const pianoNotes=ref<number[]>([]),pianoProgress=ref(0),pianoLight=ref(-1),pianoStatus=ref('')
const pianoKeys=['哆','来','咪','发','嗦','拉','西','高音哆']
let pianoRun=0,pianoTimer=0,pianoWaitResolve:(()=>void)|undefined,pianoPlayback:AbortController|undefined
function stopPianoLine(){
 pianoRun++
 pianoPlayback?.abort();pianoPlayback=undefined
 if(pianoTimer){clearTimeout(pianoTimer);pianoTimer=0;pianoWaitResolve?.();pianoWaitResolve=undefined}
 pianoLight.value=-1
}
function resetPiano(){
 stopPianoLine();pianoPhase.value=undefined;pianoNotes.value=[];pianoProgress.value=0;pianoStatus.value=''
}
function waitPiano(ms:number){
 return new Promise<void>(resolve=>{
  pianoWaitResolve=resolve
  pianoTimer=window.setTimeout(()=>{pianoTimer=0;pianoWaitResolve=undefined;resolve()},ms)
 })
}
async function playPianoLine(notes:readonly number[],reply=false){
 stopPianoLine()
 const run=pianoRun,controller=new AbortController()
 const partner=encounter.value?.name??'这位居民'
 pianoPlayback=controller;pianoPhase.value='playing'
 pianoStatus.value=reply?`${partner}接住了这段旋律，听听回奏。`:`听${partner}弹完三声，琴键会依次亮起。`
 if(reply)await waitPiano(100)
 for(const note of notes){
  if(run!==pianoRun||controller.signal.aborted)return
  pianoLight.value=note
  await playNote(note,controller.signal)
  await waitPiano(520)
 }
 if(run!==pianoRun||controller.signal.aborted)return
 pianoLight.value=-1;pianoPlayback=undefined
 pianoPhase.value=reply?'done':'input'
 pianoStatus.value=reply?'合奏完成！可以回到小镇继续逛。':'轮到你了。按 1–8 或点琴键，按顺序回奏三声。'
}
function replayPiano(){
 if(!['ready','input'].includes(pianoPhase.value??''))return
 pianoProgress.value=0
 void playPianoLine(pianoNotes.value)
}
function playPianoKey(note:number){
 if(pianoPhase.value!=='input'||note<0||note>7)return
 void playNote(note)
 const result=judgePianoNote(pianoNotes.value,pianoProgress.value,note)
 if(result==='retry'){
  pianoProgress.value=0;pianoStatus.value='这一声没合上。可以重听，再从第一声试一次。';return
 }
 pianoProgress.value++
 if(result==='complete'){
  void playPianoLine(pianoNotes.value.map(n=>(n+4)%8),true)
  return
 }
 pianoStatus.value=`接上了 ${pianoProgress.value} / ${pianoNotes.value.length} 声，继续回奏。`
}
function pianoKeydown(event:KeyboardEvent){
 if(pianoPhase.value!=='input'||event.altKey||event.ctrlKey||event.metaKey||event.repeat)return
 const match=/^[1-8]$/.exec(event.key)
 if(!match)return
 event.preventDefault();event.stopPropagation();playPianoKey(Number(match[0])-1)
}
watch(board,(next,last)=>{
 if(last==='encounter'&&next!=='encounter'&&pianoPhase.value!=='approaching')resetPiano()
})
watch(encounters,rows=>{
 const who=encounter.value
 if(board.value!=='encounter'||!who||who.action!=='piano'||!pianoPhase.value||pianoPhase.value==='approaching')return
 const row=rows.find(n=>n.id===who.id),pose=renderer?.sample()
 if(!row||row.action!=='piano'||row.event!==who.event||!pose||Math.hypot(row.x-pose.x,row.z-pose.z)>5.5){
  resetPiano();board.value='';notice('小镇的旋律已经散了。下次遇见时，可以再和这位居民合奏。')
 }
})
const walkingWith=shallowRef<PresencePeer>()
const nameTags=new Map<string,HTMLElement>()
function nameTag(id:string,element:unknown){
 if(element instanceof HTMLElement)nameTags.set(id,element)
 else nameTags.delete(id)
}
const visitorId=ref('')
const visitor=computed(()=>online.value.find(peer=>peer.id===visitorId.value))
const connectionText=computed(()=>!connected.value?'正在连接同屏…':online.value.length
 ?'附近有 '+online.value.length+' 位居民开启了同屏'
 :'附近还没看到其他居民。可以约在钟楼广场会合，双方都要选择彼此可见的范围。')
const streetOffline=ref(false)
let lastTarget:{x:number,z:number}|undefined
let streetTimer=0,refreshing=false
function stopWalk(){
 if(!walkingWith.value)return
 walkingWith.value=undefined
 lastTarget=undefined
 renderer?.cancelWalk()
}
function updateCompanion(rows:PresencePeer[]){
 const companion=walkingWith.value
 if(!companion)return
 const target=rows.find(p=>p.id===companion.id)
 const me=renderer?.sample()
 if(!target||!me){
  stopWalk()
  if(!document.hidden)notice('伙伴已离开附近或暂停同屏，已停止同行')
  return
 }
 walkingWith.value=target
 if(lastTarget&&Math.hypot(me.x-target.x,me.z-target.z)<2.6)return
 if(lastTarget&&Math.hypot(lastTarget.x-target.x,lastTarget.z-target.z)<1)return
 lastTarget=target
 if(!renderer?.meet(target)){
  stopWalk()
  notice('暂时找不到能走到伙伴身边的路')
 }
}
function accompany(peer:PresencePeer){
 if(!connected.value||!online.value.some(p=>p.id===peer.id))return
 if(group.value)endGroup()
 selected.value=undefined
 board.value=''
 walkingWith.value=peer
 updateCompanion(online.value)
 canvas.value?.focus({preventScroll:true})
}
function rendezvous(){
 if(!renderer||inside.value||transition.value||pending.value)return
 if(group.value)endGroup()
 stopWalk()
 board.value=''
 selected.value=undefined
 const request=++moveId
 renderer.travel('hall',()=>{
  if(disposed||request!==moveId||inside.value||board.value)return
  recordArrival(v.slug,me,'hall')
  notice('已到钟楼广场')
 })
 canvas.value?.focus({preventScroll:true})
}
function streetInput(e:KeyboardEvent){
 if(!walkingWith.value||e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return
 if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright','escape','m'].includes(e.key.toLowerCase()))stopWalk()
}
watch([board,inside,wheelOpen,()=>props.busy],([b,room,wheel,busy])=>{
 if(b||room||wheel||busy)stopWalk()
},{flush:'sync'})
function meetNpc(npc:NpcEncounter){
 if(pending.value||inside.value||transition.value||props.busy)return
 if(group.value)endGroup()
 stopWalk()
 renderer?.cancelWalk()
 selected.value=undefined
 encounter.value=npc
 board.value='encounter'
}
const activityPrompt=computed(()=>({
 snow:'雪人还差最后一步，要一起堆完吗？',dance:'舞会正热闹，要加入一起跳舞吗？',
 piano:'先走近听完三声旋律，再按顺序回奏。',wave:'对方正在向你挥手，要回应一下吗？',
 sit:'长椅空着，坐下歇一会儿。',skate:'冰面正适合滑行，去试试吧。',warm:'篝火旁正暖和，过去歇一歇吧。',idle:'要向路过的居民打声招呼吗？',
}[encounter.value?.action??'idle']))
const activityAction=computed(()=>({
 snow:'一起堆雪人',dance:'加入舞会',piano:'走近听旋律',wave:'挥手回应',
 sit:'坐一会儿',skate:'开始滑冰',warm:'去烤火',idle:'挥手问候',
}[encounter.value?.action??'idle']))
function startPiano(who:NpcEncounter,now:NpcEncounter){
 if(!renderer)return
 const request=++moveId
 pianoPhase.value='approaching';pianoStatus.value=''
 board.value=''
 const started=renderer.meet(now,()=>{
  if(disposed||request!==moveId||board.value||inside.value)return
  const latest=encounters.value.find(n=>n.id===who.id),pose=renderer?.sample()
  if(!latest||latest.action!=='piano'||latest.event!==who.event||!pose||Math.hypot(latest.x-pose.x,latest.z-pose.z)>5.5){
   resetPiano();notice(`${who.name}已经走远或换了活动，下次再一起听旋律吧`);return
  }
  encounter.value=latest;pianoNotes.value=pianoSong(latest.id);pianoProgress.value=0
  pianoPhase.value='ready';pianoStatus.value='准备好后点「听旋律」。'
  board.value='encounter'
 })
 if(!started){resetPiano();notice('这里有点挤，等一会儿再靠近吧')}
}
function respond(){
 const who=encounter.value
 if(!who||!renderer)return
 const now=encounters.value.find(n=>n.id===who.id)
 if(!now){notice('已经走远了，下次再打招呼吧');return}
 if(now.event!==who.event){encounter.value=now;notice('刚换了活动，看看现在能一起做什么');return}
 if(who.action==='piano'){startPiano(who,now);return}
 const a=who.action==='snow'?'snow':who.action==='dance'?'dance':'wave'
 board.value=''
 const request=++moveId
 if(!renderer.meet(now,()=>{
  if(disposed||request!==moveId||board.value||inside.value)return
  const latest=encounters.value.find(n=>n.id===now.id)
  const pose=renderer?.sample()
  if(!latest||!pose||Math.hypot(latest.x-pose.x,latest.z-pose.z)>5||now.event!==latest.event){
   notice('活动地点变了，可以在「沿街见闻」里看看');return
  }
  perform(a)
 }))notice('这里有点挤，等一会儿再来吧')
}
async function refreshStreet(){
 if(refreshing||disposed||document.hidden||!renderer)return
 refreshing=true
 clearTimeout(streetTimer)
 try{
  const data=await call('/street','GET',undefined,AbortSignal.timeout(12000))
  if(disposed)return
  if(!Number.isFinite(data?.now)||!Array.isArray(data.visits))throw Error()
  renderer.street(data)
  streetOffline.value=false
 }catch{streetOffline.value=true}
 finally{
  refreshing=false
  if(!disposed&&!document.hidden)streetTimer=window.setTimeout(refreshStreet,streetOffline.value?30000:90000)
 }
}
function streetVisibility(){
 if(document.hidden){stopWalk();clearTimeout(streetTimer)}
 else void refreshStreet()
}
onMounted(()=>{
 window.addEventListener('keydown',streetInput,true)
 document.addEventListener('visibilitychange',streetVisibility)
})
onBeforeUnmount(()=>{
 clearTimeout(streetTimer)
 window.removeEventListener('keydown',streetInput,true)
 document.removeEventListener('visibilitychange',streetVisibility)
})
const visibility=ref<PresenceVisibility>('hidden'),online=shallowRef<PresencePeer[]>([])
const audience={hidden:'隐身',friends:'仅好友',village:'小镇成员'}
const connected=ref(false)
let presence:ReturnType<typeof createPresence>|undefined
function shareWith(mode:PresenceVisibility){
 if(!presence||mode===visibility.value)return
 if(group.value)endGroup()
 connected.value=false
 visibility.value=mode
 presence.setVisibility(mode)
}
function perform(a:Activity){
 if(!renderer||transition.value||pending.value||inside.value)return
 moveId++;board.value='';selected.value=undefined
 renderer.stage(a)
 canvas.value?.focus({preventScroll:true})
}
function changeLook(key:keyof typeof choices,index:number){
 costume.value[key]=index
 renderer?.dress(costume.value)
 try{localStorage.setItem(outfitKey,JSON.stringify(costume.value))}catch{notice('这次装扮仅在当前页面生效')}
}
async function play(index:number){
 if(await playNote(index)===false)notice('暂时无法播放琴声，请检查浏览器的声音权限')
}
const night=ref<'auto'|'day'|'night'>('auto')
const nested=computed(()=>board.value==='journal'||board.value==='musicBox'||board.value==='bakery'||board.value==='crew')
const onGame=computed(()=>board.value==='life'&&!!game.value)
function returnToVenue(){
 const last=game.value
 game.value=undefined
 void nextTick(()=>{
  if(!sheet.value)return
  const target=sheet.value.querySelector<HTMLButtonElement>('[data-game="'+last+'"]')
  target?.focus({preventScroll:true})
  target?.scrollIntoView({block:'nearest'})
 })
}
function closeBoard(){
 if(board.value==='bakery'&&bakery.value?.escape())return
 if(onGame.value){returnToVenue();return}
 board.value=''
}
function backToLife(){
 const from=board.value
 board.value='life'
 void nextTick(()=>sheet.value?.querySelector<HTMLButtonElement>(from==='crew'?'[data-duty="'+requested.value+'"]':'[data-opens="'+from+'"]')?.focus())
}
function dismiss(){
 if(board.value==='bakery'&&bakery.value?.escape())return
 if(nested.value)backToLife()
 else if(board.value==='life'&&venue.value&&!game.value)openLife()
 else closeBoard()
}
watch([game,venue],()=>{
 if(sheet.value&&board.value==='life')sheet.value.scrollTop=0
},{flush:'post'})
const canvas=ref<HTMLCanvasElement>(),map=ref<HTMLCanvasElement>(),panel=ref<InstanceType<typeof HousePanel>>()
let renderer:ReturnType<typeof world>|undefined,worker:Worker|undefined,disposed=false,toastTimer=0,searchTimer=0,requestId=0
let visualTimer=0,moveId=0,residentRequest=0
const pages=new Map<number,Promise<Resident[]>>([[0,Promise.resolve(props.detail.trees)]])
const count=v.plotCount??Math.max(v.memberCount,...props.detail.trees.map(t=>t.slot+1))
const active=new Map<number,Resident>(props.detail.trees.map(t=>[t.slot,t]))
const transition=ref(false),overview=ref(false)
const sheet=ref<HTMLElement>()
let opener:HTMLElement|undefined
watch(board,(next,last)=>{
 if(next&&!last){
  renderer?.pauseInput()
  const active=document.activeElement
  opener=active instanceof HTMLElement&&active.closest('.t-game')?active:canvas.value
 }
 if(next==='actor'||last==='actor')renderer?.previewOutfit(next==='actor')
},{flush:'sync'})
watch(board,next=>{
 if(!next){
  const target=opener?.isConnected?opener:canvas.value
  opener=undefined
  if(!disposed&&document.activeElement===document.body)target?.focus({preventScroll:true})
  return
 }
 const root=sheet.value
 if(!root)return
 root.scrollTop=0
 const target=root.querySelector<HTMLElement>(next==='find'?'input':'header button')??root
 target.focus({preventScroll:true})
},{flush:'post'})
function tabInBoard(e:KeyboardEvent){
 const root=sheet.value
 if(!root)return
 const items=Array.from(root.querySelectorAll<HTMLElement>('button:enabled,input:enabled,select:enabled,a[href],[tabindex="0"]'))
  .filter(el=>el.getClientRects().length)
 const index=items.indexOf(document.activeElement as HTMLElement)
 if(index===-1||(e.shiftKey?index===0:index===items.length-1)){
  e.preventDefault()
  const target=(e.shiftKey?items.at(-1):items[0])??root
  target.focus()
 }
}
const near=ref(-1),walking=ref(-1),stick=ref<HTMLButtonElement>(),steering=ref(false)
const {supported:hasFullscreen,active:fullscreen,busy:screenBusy,toggle:toggleFullscreen}=useTownFullscreen(notice)
let finger:number|undefined
let sampleStick:ReturnType<typeof thumbstick>|undefined
function steer(e:PointerEvent){
 const pad=stick.value
 if(!pad||awaiting.value||inside.value||transition.value||pending.value||board.value||wheelOpen.value||props.busy||!renderer)return
 if(e.type==='pointerdown'&&finger===undefined){
  stopWalk()
  if(e.button!==0)return
  const rect=pad.getBoundingClientRect()
  const touch=e.pointerType!=='mouse'
  try{pad.setPointerCapture(e.pointerId)}catch{return}
  finger=e.pointerId
  sampleStick=thumbstick(touch?e.clientX:rect.left+rect.width/2,touch?e.clientY:rect.top+rect.height/2,rect.width)
  steering.value=true
 }
 if(e.pointerId!==finger||!sampleStick)return
 const move=sampleStick(e.clientX,e.clientY)
 pad.style.setProperty('--dx',move.dx+'px');pad.style.setProperty('--dz',move.dy+'px')
 renderer.joystick(move.x,move.y)
}
function release(e?:PointerEvent){
 if(finger===undefined||e&&e.pointerId!==finger)return
 const id=finger,pad=stick.value
 finger=undefined;sampleStick=undefined;steering.value=false
 renderer?.joystick(0,0)
 if(pad?.hasPointerCapture(id))pad.releasePointerCapture(id)
 pad?.style.removeProperty('--dx');pad?.style.removeProperty('--dz')
}
watch([board,transition,pending,inside,fullscreen,()=>props.busy],()=>release(),{flush:'sync'})
const cancelSteer=()=>release()
onMounted(()=>{
 for(const name of ['resize','blur','orientationchange','pagehide'])window.addEventListener(name,cancelSteer)
 document.addEventListener('visibilitychange',cancelSteer)
})
onBeforeUnmount(()=>{
 cancelSteer()
 for(const name of ['resize','blur','orientationchange','pagehide'])window.removeEventListener(name,cancelSteer)
 document.removeEventListener('visibilitychange',cancelSteer)
})
function nearby(slot:number){
 near.value=slot
 if(walkingWith.value||overview.value||walking.value>=0||slot<0||inside.value||board.value)return
 const t=active.get(slot)
 if(t&&selected.value?.slot!==slot){moveId++;selected.value=t}
}
function interact(){
 const t=selected.value?.slot===near.value?selected.value:active.get(near.value)
 if(t&&t.slot===near.value){selected.value=t;void enter(t)}
}
function closeSelection(){
 moveId++;selected.value=undefined;renderer?.cancelWalk()
}
const canInvite=computed(()=>!!v.inviteCode||['public','approval'].includes(v.visibility))
function notice(msg:string){
 hint.value=msg;clearTimeout(toastTimer);toastTimer=window.setTimeout(()=>hint.value='',3500)
}
async function call(path:string,method='GET',body?:unknown,signal?:AbortSignal){
 const headers:Record<string,string>={Accept:'application/json','Content-Type':'application/json'}
 if(props.identity)headers.Authorization='Bearer '+props.identity.token
 if(props.invite)headers['X-Village-Invite']=props.invite
 const res=await fetch('/api/villages/'+v.slug+path,{method,headers,signal,credentials:'omit',cache:'no-store',redirect:'error',body:body==null?undefined:JSON.stringify(body)})
 const data=await res.json()
 if(!res.ok)throw Object.assign(Error(data.message||'暂时无法访问，请稍后再试'),{status:res.status})
 return data
}
async function residents(slots:number[]){
 const request=++residentRequest
 const keys=[...new Set(slots.map(i=>Math.floor(i/64)*64))]
 const list=await Promise.all(keys.map(start=>{
  if(!pages.has(start)){
   pages.set(start,call('?start='+start+'&limit=64').then(r=>r.trees).catch(e=>{pages.delete(start);throw e}))
  }
  return pages.get(start)!
 }))
 const rows=list.flat()
 if(request!==residentRequest||disposed)return []
 active.clear();for(const t of rows)active.set(t.slot,t)
 for(const i of pages.keys())if(pages.size>8&&!keys.includes(i))pages.delete(i)
 return rows
}
const more=ref(false),finding=ref(false)
async function search(next=false){
 const id=++requestId
 finding.value=true
 const start=next?(found.value.at(-1)?.slot??-1)+1:0
 try{
  const args=new URLSearchParams({limit:'32',start:String(start)})
  if(term.value.trim())args.set('q',term.value.trim())
  if(favoriteOnly.value)args.set('favorites','1')
  let rows:Resident[]=[]
  for(let offset=start;offset<count;offset+=32){
   args.set('start',String(offset))
   const data=await call('?'+args)
   if(requestId!==id||disposed)return
   rows=data.trees
   if(rows.length||args.has('q')||favoriteOnly.value)break
  }
  if(id!==requestId)return
  found.value=next?[...found.value,...rows]:rows
  more.value=rows.length>0&&(rows.at(-1)?.slot??0)+1<count&&(!(term.value||favoriteOnly.value)||rows.length===32)
 }catch(e){if(id===requestId)notice((e as Error).message)}finally{if(id===requestId)finding.value=false}
}
watch([term,favoriteOnly,board],()=>{
 requestId++;clearTimeout(searchTimer)
 if(board.value==='find')searchTimer=window.setTimeout(()=>search(),180)
})
function focus(t:Resident){
 stopWalk()
 if(group.value)endGroup()
 if(transition.value||pending.value)return
 moveId++;board.value='';renderer?.approach(t.slot);selected.value=t
 void nextTick(()=>canvas.value?.focus({preventScroll:true}))
}
function viewChanged(active:boolean){
 if(active)stopWalk()
 release()
 overview.value=active
 selected.value=undefined
}
function toggleView(){
 stopWalk()
 if(transition.value||pending.value||inside.value||board.value)return
 renderer?.changeView()
 canvas.value?.focus({preventScroll:true})
}
function reset(){
 stopWalk()
 if(transition.value||pending.value)return
 moveId++;selected.value=undefined;renderer?.reset()
}
async function locate(i:number){
 try{
  const t=active.get(i)||(await call('?start='+i+'&limit=1')).trees.find((o:Resident)=>o.slot===i)
  if(t)focus(t);else notice('这块宅地还没有住户')
 }catch(e){notice((e as Error).message)}
}
function visit(t:Resident){
 if(t.canVisit&&t.share)cross(()=>emit('visit','/t/'+t.share+'#'+(t.fingerprint||'')))
 else notice('这棵树暂未开放访问')
}
function cross(change:()=>void){
 if(transition.value)return
 renderer?.cancelWalk()
 if(reduced.value||localOff.motion){change();return}
 transition.value=true
 visualTimer=window.setTimeout(()=>{
  if(disposed)return
  change()
  visualTimer=window.setTimeout(()=>transition.value=false,80)
 },310)
}
async function enter(t:Resident){
 if(pending.value||inside.value||transition.value||!renderer?.atDoor(t.slot)||board.value)return
 const id=++moveId
 pending.value=true
 try{
  const [data]=await Promise.all([call('/homes/'+t.slot+(me!==null&&!t.mine?'/visit':''),me!==null&&!t.mine?'POST':'GET'),import('./models').then(m=>m.preloadModels())])
  if(disposed||id!==moveId||!renderer?.atDoor(t.slot))return
  cross(()=>{inside.value=data;board.value=''})
 }catch(e){notice((e as Error).message)}finally{pending.value=false}
}
function out(){
 const home=inside.value
 if(!home)return
 cross(()=>{renderer?.leave(home.slot);inside.value=undefined})
}
async function favorite(t:Resident){
 try{t.favorite=(await call('/homes/'+t.slot+'/favorite','PUT',{favorite:!t.favorite})).favorite
 const obj=active.get(t.slot);if(obj)obj.favorite=t.favorite
 notice(t.favorite?'已收藏这座小屋':'已取消收藏')}catch(e){notice((e as Error).message)}
}
function update(o:Home){
 if(selected.value)selected.value.look=o.look
 const r=active.get(o.slot);if(r)r.look=o.look
 pages.clear()
}
function photograph(){
 const url=renderer?.photo()
 if(!url)return
 if(inside.value){panel.value?.addPhoto(url);return}
 const a=document.createElement('a');a.download=v.name+'·冬枝.jpg';a.href=url;a.click()
}
function cycle(){
 night.value=night.value==='auto'?'night':night.value==='night'?'day':'auto'
 renderer?.setTime(night.value)
 notice(({auto:'跟随北京时间',night:'冬夜',day:'白昼'})[night.value])
}
function light(){emit('light');board.value='';renderer?.light()}
function pick({kind,slot,item,target,peerId}:{kind:string;slot?:number;item?:string;target?:HitTarget;peerId?:string}){
 if(transition.value||pending.value)return
 stopWalk()
 if(inside.value){panel.value?.pick(item||'');return}
 if(board.value){board.value='';return}
 if(group.value)endGroup()
 if(peerId){
  if(!connected.value||!online.value.some(p=>p.id===peerId)){notice('这位居民已离开附近');return}
  renderer?.cancelWalk()
  selected.value=undefined
  visitorId.value=peerId
  board.value='visitor'
  return
 }
 if(target){explore(target);return}
 if(kind==='civic'){reset();board.value='hall';return}
 const t=slot!=null?active.get(slot):null
 if(!t){closeSelection();return}
 if(kind==='tree'||kind==='mailbox')visit(t)
 else if(overview.value)selected.value=t
 else focus(t)
}
function fail(){
 if(disposed)return
 emit('notice','当前设备未能打开三维小镇，已切换轻量地图')
 emit('lite')
}
async function setup(){
 try{
  if(canvas.value)canvas.value.dataset.begin=String(performance.now())
  const snapshot=new Promise<Snapshot & {spots:Site[]}>((resolve,reject)=>{
   worker=new Worker(new URL('./survey.worker.ts',import.meta.url),{type:'module'})
   worker.onmessage=e=>e.data.error?reject(Error()):resolve(e.data)
   worker.onerror=()=>reject(Error())
   worker.postMessage({seed:v.slug,count})
  })
  const [{world},{restorePlan},plan]=await Promise.all([import('./world'),import('./plan'),snapshot])
  // The worker closes itself once the optional terrain cache has committed.
  if(disposed)return
  renderer=world(canvas.value!,map.value!,restorePlan(plan,true),{pick,getResidents:residents,fail,notice,move:it=>panel.value?.move(it),
   nameTags,onStreet:list=>encounters.value=list,onNpc:meetNpc,
   interact,onDepart:leaveGroup,near:nearby,walking:slot=>walking.value=slot,overview:viewChanged,look:costume.value,onAction:a=>activity.value=a,
   resting:()=>onGame.value||board.value==='bakery'||board.value==='crew',
   controls:()=>!awaiting.value&&!board.value&&!wheelOpen.value&&!transition.value&&!inside.value&&!pending.value&&!props.busy&&!document.querySelector('.v-modal,dialog[open],.members-panel')},plan.spots)
  if(me!==null&&props.identity)presence=createPresence({
   sites:renderer.siteCodes,slug:v.slug,owner:props.identity,camp:campUpdate,crew:crewUpdate,sample:()=>inside.value?null:renderer?.sample()??null,
   update:(rows,live)=>{connected.value=live;online.value=rows;renderer?.showPeers(rows);updateCompanion(rows)},
   status:message=>{
    connected.value=false
    if(group.value)endGroup()
    if(message.includes('重新确认'))visibility.value='hidden'
    notice(message)
   }
  })
  loading.value=false
  void refreshStreet()
  const to=new URLSearchParams(location.hash.slice(1)).get('plot')
  if(to&&/^\d{1,6}$/.test(to)&&+to<count)void locate(+to)
 }catch(e){if(import.meta.env.DEV)console.warn(e);fail()}
}
watch(()=>props.boost,on=>{if(on)renderer?.light()})
async function sharePlot(){
 if(!selected.value)return
 const url=new URL('/v/'+v.slug,location.origin)
 const params=new URLSearchParams({plot:String(selected.value.slot)})
 url.hash=params.toString()
 try{await navigator.clipboard.writeText(url.href);notice(['private','unlisted'].includes(v.visibility)?'已复制小屋地址，仅供小镇成员使用':'已复制小屋地址')}catch{notice('暂时无法复制，请允许浏览器使用剪贴板')}
}
onMounted(setup)
onBeforeUnmount(()=>{disposed=true;resetPiano();worker?.terminate();presence?.dispose();renderer?.dispose();clearTimeout(toastTimer);clearTimeout(visualTimer);clearTimeout(searchTimer)})
</script>
<template>
 <main class="t-game" :class="{entering:transition,indoors:inside,overview,wardrobe:board==='actor',steering}" aria-label="冬日小镇">
  <div class="t-game-play" :inert="!!board||wheelOpen">
  <canvas ref="canvas" class="t-world v-canvas" tabindex="0" :aria-label="inside?'小屋内部':overview?'鸟瞰地图，拖动或按方向键移动视角，按 M 回到人物。':'人物视角，WASD 或摇杆行走，点房屋走到门口，按 E 或点进屋。按 M 查看鸟瞰地图。'" />
  <div class="t-names" v-show="!inside&&!board&&!overview&&!group&&!pending&&!wheelOpen">
   <button v-for="peer in online" :key="peer.id" :ref="el=>nameTag(peer.id,el)"
    class="t-name-tag" :aria-label="'附近居民 '+peer.name+' · '+(peer.slot+1)+' 号'"
    @click="pick({kind:'peer',peerId:peer.id})">
    <Users/><span>{{peer.name==='小镇居民'?(peer.slot+1)+' 号居民':peer.name}}</span>
   </button>
  </div>
  <div class="t-threshold" aria-hidden="true"></div>
  <div v-if="loading" class="t-wait"><TreePine/> 正在铺好雪地小径…</div>
  <div v-if="!inside" class="t-top">
   <button aria-label="全部小镇" @click="emit('back')"><ArrowLeft/></button>
   <button class="t-name" @click="board='hall'"><span><strong role="heading" aria-level="1">{{v.name}}</strong><small>冬日小镇 · {{v.memberCount}} 户</small></span><ChevronRight/></button>
   <div class="t-fill"/>
   <button v-if="hasFullscreen" class="t-fullscreen" :aria-label="fullscreen?'退出全屏':'全屏游玩'" :title="fullscreen?'退出全屏':'全屏游玩'" :disabled="screenBusy" @click="toggleFullscreen"><Minimize v-if="fullscreen"/><Maximize v-else/></button>
   <button :aria-label="listening?'关闭环境音':'开启环境音'" @click="ambience(!listening)"><Volume2 v-if="listening"/><VolumeX v-else/></button>
   <button aria-label="切换昼夜" @click="cycle"><Clock v-if="night==='auto'"/><Sun v-else-if="night==='day'"/><Moon v-else/></button>
   <button aria-label="更多操作" @click="board='more'"><Ellipsis/></button>
  </div>
  <canvas v-show="!inside" ref="map" width="270" height="270" class="t-mini" aria-label="小地图，点按位置切换到鸟瞰视角"/>
  <button v-if="!inside&&!loading" class="t-switch" @click="toggleView" :disabled="pending||transition" aria-keyshortcuts="M" :aria-label="overview?'返回人物视角':'展开鸟瞰地图'">
    <component :is="overview?Footprints:MapIcon"/>{{overview?'跟随':'鸟瞰'}}<kbd aria-hidden="true">M</kbd>
  </button>
  <button v-if="!inside&&!loading&&!board" ref="stick" class="t-stick" @contextmenu.prevent :aria-label="overview?'拖动摇杆移动地图':'拖动摇杆行走'" :title="overview?'拖动地图，也可以用方向键':'拖动行走，也可以用 WASD'"
    @pointerdown.prevent="steer" @pointermove="steer" @lostpointercapture="release" @pointerup="release" @pointercancel="release"
    @click="canvas?.focus({preventScroll:true})"><span aria-hidden="true"></span><small>{{overview?'平移':'行走'}}</small></button>
  <div class="t-walk-tip" v-if="!loading&&!inside&&!selected&&!board&&!group&&!walkingWith&&activity==='idle'">{{overview?'拖动或按方向键平移 · M 回到人物':'WASD 行走 · 点小屋自动寻路'}}</div>
  <section class="t-coop t-companion-walk" v-if="walkingWith&&!inside&&!board" aria-label="结伴散步">
   <div><strong>与{{walkingWith.name||'小镇居民'}}同行</strong><small>自己移动也会停止同行</small></div>
   <button @click="stopWalk">停止同行</button>
  </section>
  <section class="t-coop" v-if="group&&!inside&&!board" aria-label="联机活动">
   <div aria-live="polite">
    <strong>{{coop[group][0]}}</strong>
    <template v-if="seated">
     <small v-if="!connected">正在重新连接…</small>
     <small v-else>{{seated.players}} / 6 人 · {{seated.heat}} / {{seated.goal}} {{seated.bonus?'· 接力 +1':''}}</small>
     <progress :value="seated.heat" :max="seated.goal" :aria-label="coop[group][0]+'进度'"></progress>
     <small v-if="seated.celebrating">{{prizes.includes(coop[group][2])?'已收藏 · '+coop[group][2]:'本轮完成'}}</small>
     <small v-else-if="seated.waitingForPartner">等另一位伙伴接力</small>
     <small v-else-if="seated.cooldown>0">冷却中</small>
    </template>
    <small v-else>{{connected?'正在找座位…':'正在重新连接…'}}</small>
   </div>
   <button v-if="seated" class="t-primary" :disabled="!connected||awaiting||seated.celebrating||seated.cooldown>0||seated.waitingForPartner" @click="presence?.camp('feed',group)">{{seated.celebrating?'完成啦！':seated.waitingForPartner?'等伙伴接力':seated.cooldown>0?'稍等一下':coop[group][1]}}</button>
   <button aria-label="退出活动" @click="endGroup"><X/></button>
  </section>
  <div v-if="!group&&activity!=='idle'&&!inside&&!board&&!selected" class="t-playing-action">
   <button @click="perform('idle')"><X/>结束{{actions[activity]}}</button>
   <div v-if="activity==='piano'" class="t-piano" role="group" aria-label="钢琴">
    <button v-for="(key,i) in ['哆','来','咪','发','嗦','拉','西','高音哆']" :key="key" @click="play(i)" :aria-label="key">{{i===7?'1̇':i+1}}</button>
   </div>
  </div>
  <div v-if="!inside" class="t-controls">
    <button aria-label="放大" @click="renderer?.zoom(.8)"><Plus/></button><button aria-label="缩小" @click="renderer?.zoom(1.25)"><Minus/></button>
    <button aria-label="向左旋转" @click="renderer?.rotate(-Math.PI/4)"><RotateCcw/></button><button aria-label="向右旋转" @click="renderer?.rotate(Math.PI/4)"><RotateCw/></button>
    <button aria-label="鸟瞰广场" title="鸟瞰广场，人物留在原地" @click="reset"><Compass/></button>
  </div>
  <nav v-if="!inside" class="t-dock" aria-label="探索小镇">
   <button @click="board='actor'" aria-label="人物与同屏" :disabled="loading||pending" :class="{'t-sharing':visibility!=='hidden'}"><Shirt/>{{visibility==='hidden'?'人物':'同屏'}}</button>
   <button @click="board='find'"><Search/>找朋友</button>
   <button class="t-primary" v-if="me!==null" @click="locate(me)"><House/>回家</button>
   <button class="t-primary" v-else :disabled="busy" @click="emit('join')"><Plus/>加入小镇</button>
   <button v-if="canInvite" @click="emit('invite')"><Share2/>邀请</button>
   <button v-else @click="light"><Sparkles/>点亮</button>
  </nav>
  <Transition name="t-rise">
   <aside v-if="!inside&&selected&&!board" class="t-focus" :key="selected.slot">
    <div><b>{{selected.mine?'我的小屋':(selected.nickname||'匿名朋友')+'的小屋'}}</b><small>{{selected.slot+1}} 号 · {{selected.wishCount}} 封祝福</small></div>
    <button v-if="me!==null&&!selected.mine" aria-label="收藏宅地" :aria-pressed="selected.favorite" @click="favorite(selected)"><Star :fill="selected.favorite?'currentColor':'none'"/></button>
    <button v-if="canInvite||me!==null" aria-label="复制宅地链接" @click="sharePlot"><Share2/></button>
    <button aria-label="关闭住宅菜单" @click="closeSelection" :disabled="pending"><X/></button>
    <footer aria-live="polite">
    <button v-if="walking===selected.slot" class="t-walking" @click="renderer?.cancelWalk()" title="点击停止行走"><MapPinned/>停止行走</button>
    <button v-else-if="overview||near!==selected.slot" class="t-primary" @click="focus(selected)"><MapPinned/>走到门口</button>
    <button v-else class="t-primary" @click="enter(selected)" :disabled="pending||transition" aria-keyshortcuts="E"><House/>{{pending?'正在开门…':selected.mine?'进屋装修':'进屋看看'}}<kbd aria-hidden="true">E</kbd></button>
    <button v-if="selected.canVisit" @click="visit(selected)"><TreePine/>拜访这棵树</button></footer>
   </aside>
  </Transition>
  </div>
  <button v-if="!inside&&!loading&&!board" class="t-life" aria-label="小镇生活" title="小镇生活" @click="openLife()"><TentTree/><span>生活</span></button>
  <button v-if="!inside&&!loading&&!board" class="t-emote" :aria-expanded="wheelOpen" aria-haspopup="dialog" aria-keyshortcuts="Tab" aria-label="表情轮盘" title="表情轮盘 · Tab"
    :tabindex="wheelOpen?-1:0" :disabled="pending||transition" @contextmenu.prevent
    @pointerdown="startSweep" @pointermove="sweepAim" @pointerup="sweepEnd" @pointercancel="sweepEnd" @lostpointercapture="sweepEnd" @click="tapWheel">
    <Smile/><kbd aria-hidden="true">Tab</kbd>
  </button>
  <EmoteWheel v-if="wheelOpen" ref="wheel" :face="costume.face" @choose="chooseFace" @close="closeWheel"/>
  <div v-if="board&&!inside" class="t-scrim" @click.self="onGame?null:closeBoard()" @keydown.esc.stop.prevent="dismiss" @keydown.tab="tabInBoard">
  <aside ref="sheet" class="t-sheet" :class="{'t-bakery':board==='bakery'||board==='crew','t-activity':onGame}" tabindex="-1" role="dialog" aria-modal="true" aria-labelledby="town-dialog-title" @keydown.capture="pianoKeydown">
    <header>
     <button v-if="board==='encounter'" aria-label="返回沿街见闻" @click="board='street'"><ChevronLeft/></button>
     <button v-if="nested" :aria-label="'返回'+(venue?places[venue]:'小镇生活')" @click="backToLife"><ChevronLeft/></button>
     <h2 id="town-dialog-title">{{board==='visitor'?'附近的居民':board==='street'?'沿街见闻':board==='encounter'?encounter?.name:board==='crew'?'双人柜台':board==='bakery'?'麦香面包店':board==='journal'?'冬日手帐':board==='musicBox'?'冬日音乐盒':board==='life'?(venue?places[venue]:'小镇生活'):board==='find'?'找朋友':board==='hall'?'钟楼广场':board==='actor'?'人物与同屏':'小镇菜单'}}</h2>
     <button :aria-label="onGame?'返回活动列表':'关闭'" @click="closeBoard"><X/></button>
    </header>
    <BakeryShift v-if="board==='bakery'" ref="bakery" :slug="v.slug" :slot="me" @mastered="master('bakery')"/>
    <template v-else-if="board==='crew'">
     <BakeryCrew v-if="shift" :state="shift" :busy="waiting" :online="connected" @command="command" @back="backToLife"/>
     <p v-else role="status">正在确认{{requested==='baker'?'掌炉':'配餐'}}岗位…</p>
    </template>
    <TownJournal v-else-if="board==='journal'" :slug="v.slug" :slot="me" :prizes="prizes" :stamps="stamps" :can-coop="!!identity&&me!==null&&visibility==='village'&&connected" @go="travel" @close="backToLife"/>
    <TownMusicBox v-else-if="board==='musicBox'" :slug="v.slug" :slot="me"/>
    <template v-else-if="board==='street'">
     <p class="t-help">点一位居民，查看正在进行的活动。蓝色名牌和小地图上的蓝点代表附近开启同屏的居民。</p>
     <p v-if="streetOffline" class="t-help" role="status">暂时连不上小镇时钟，串门行程稍后重试。</p>
     <button v-for="npc in encounters" :key="npc.id" class="t-row resident t-local" @click="meetNpc(npc)">
      <Footprints/><span>{{npc.name}}</span><small>{{npc.event}}</small><ChevronRight/>
     </button>
     <p v-if="!encounters.length" class="t-help">附近暂时没有 NPC，到钟楼广场附近看看吧。</p>
     <button @click="rendezvous"><Landmark/>走到钟楼广场</button>
     <template v-if="me!==null&&identity">
      <strong>联机散步</strong>
      <p class="t-help">{{visibility==='hidden'?'你正在隐身。选择同屏范围后，就可以和附近的居民同行。':connectionText}}</p>
      <button v-for="peer in online" :key="peer.id" class="t-row resident t-companion" @click="accompany(peer)">
       <Users/><span>{{peer.slot+1}} 号 · {{peer.name||'小镇居民'}}</span><small>一起走</small><ChevronRight/>
      </button>
      <button @click="board='actor'">人物与同屏</button>
     </template>
     <button v-else @click="board='';emit('join')">加入小镇后联机散步</button>
    </template>
    <template v-else-if="board==='visitor'">
     <template v-if="visitor">
      <strong class="t-peer-name">{{visitor.name||'小镇居民'}} · {{visitor.slot+1}} 号</strong>
      <p class="t-help">{{visitor.action==='idle'?'正在附近闲逛':'正在'+actions[visitor.action]}}。选「一起走」会跟着对方走，自己移动就能停下。去小屋只走到门口。</p>
      <button class="t-primary" @click="accompany(visitor)"><Footprints/>一起走</button>
      <div class="t-commands">
       <button @click="perform('wave')">挥手问好</button>
       <button @click="board='';locate(visitor.slot)">去小屋</button>
      </div>
     </template>
     <p v-else role="status">这位居民已离开附近或暂停了同屏。</p>
     <button @click="board='street'">沿街见闻</button>
    </template>
    <template v-else-if="board==='encounter'&&encounter">
     <p class="t-encounter-event">{{encounter.event}}</p>
     <p class="t-help">{{activityPrompt}}</p>
     <template v-if="encounter.action==='piano'">
      <p class="t-help" v-if="pianoPhase==='ready'||pianoPhase==='input'">点琴键或按数字 1–8 回奏；记不清时可以重听。</p>
      <button v-if="pianoPhase==null" class="t-primary" @click="respond">{{activityAction}}</button>
      <button v-if="pianoPhase==='ready'||pianoPhase==='input'" class="t-primary" @click="replayPiano">{{pianoPhase==='ready'?'听旋律':'重听旋律'}}</button>
      <div v-if="pianoPhase==='ready'||pianoPhase==='playing'||pianoPhase==='input'||pianoPhase==='done'" class="t-piano t-piano-encounter" role="group" aria-label="街头旋律琴键" aria-keyshortcuts="1 2 3 4 5 6 7 8">
       <button v-for="(key,i) in pianoKeys" :key="key" type="button" :data-piano-note="i" :class="{'is-playing':pianoLight===i}" :aria-pressed="pianoLight===i" :aria-label="key" :disabled="pianoPhase!=='input'" @click="playPianoKey(i)">{{i===7?'1̇':i+1}}</button>
      </div>
      <p class="t-piano-status" role="status" aria-live="polite">{{pianoStatus}}</p>
      <button v-if="pianoPhase==='done'" class="t-primary block" @click="board=''">返回小镇</button>
     </template>
     <div v-else class="t-commands">
      <button @click="board='street'">先逛逛</button>
      <button @click="respond" class="t-primary">{{activityAction}}</button>
     </div>
    </template>
    <template v-else-if="board==='life'">
     <LifeGame v-if="game" :key="game" :game="game" @won="collect" @mastered="game&&master(game)" @back="returnToVenue"/>
     <template v-else-if="venue">
      <button v-if="venue==='music'" @click="board='musicBox'" data-opens="musicBox"><Music/>冬日音乐盒</button>
      <button v-if="venue==='bakery'" class="t-row resident t-shop" data-opens="bakery" @click="board='bakery'">
       <Croissant/><span>经营面包店<small>{{stamps.has('bakery')?'首日达标 · 继续经营':'接单、烘焙、出餐，升级设备'}}</small></span><ChevronRight/>
      </button>
      <section v-if="station" class="t-party">
       <template v-if="station==='bakery'">
        <strong><Users/>双人柜台</strong>
        <p>一人烤面包，一人煮可可、抹酱并递餐。完成 3 单后，最后一单的出炉和交付者可收下「分享面包」纪念品。</p>
        <div v-if="me!==null&&identity&&visibility==='village'" class="t-commands">
         <button :disabled="!connected" data-duty="baker" @click="joinCrew('baker')">掌炉</button>
         <button :disabled="!connected" data-duty="server" @click="joinCrew('server')">配餐</button>
        </div>
       </template>
       <strong><Users/>{{coop[station][0]}} · 1 至 6 人</strong>
       <p>凑齐 6 点完成一轮。多人轮流接力，4 秒内换人可多得一点。</p>
       <button v-if="!identity||me===null" @click="board='';emit('join')">先加入小镇</button>
       <template v-else-if="visibility!=='village'">
        <p>附近的小镇成员可以看到你的游戏位置、装扮、动作、宅地编号和公开昵称，也能跟着你走。退出活动后仍会同屏，可在「同屏」里隐身。</p>
        <button @click="shareWith('village')">开启小镇成员同屏</button>
       </template>
       <button v-else :disabled="!connected" @click="joinGroup(station)">{{connected?'参加'+coop[station][0]:'正在连接…'}}</button>
      </section>
      <button v-if="venue==='lake'" @click="perform('skate')">穿上冰鞋，自由滑冰</button>
      <strong v-if="venue==='bakery'" class="t-help">烘焙练习 · 可单独收集纪念品</strong>
      <button v-for="k in games.filter(k=>book[k][0]===venue)" :key="k" :data-game="k" class="t-row resident" @click="game=k">
       <span>{{book[k][1]}}</span><small v-if="stamps.has(k)" class="t-stamp">挑战通关</small><small v-else-if="prizes.includes(book[k][3])">已收藏</small><ChevronRight/>
      </button>
      <div class="t-commands">
       <button @click="openLife()">其他地点</button>
       <button @click="board='journal'" data-opens="journal"><BookOpen/>冬日手帐</button>
      </div>
     </template>
     <template v-else>
      <div class="t-commands">
       <button :disabled="loading" @click="board='journal'" data-opens="journal"><BookOpen/>冬日手帐</button>
       <button @click="board='musicBox'" data-opens="musicBox"><Music/>冬日音乐盒</button>
      </div>
      <button class="t-row resident" @click="board='street'"><Footprints/><span>沿街见闻</span><small>联机散步 · 居民活动</small><ChevronRight/></button>
      <p class="t-help">在手帐里规划路线，或选一处直接出发。也可以点场景中的店铺、篝火和路牌。</p>
      <button v-for="(label,k) in places" :key="k" class="t-row resident" @click="travel(k)">
       <component :is="placesIcon[k]"/><span>{{label}}</span><small>{{k==='bakery'?'经营 · ':''}}{{k in coop?'可联机 · ':''}}{{games.filter(g=>book[g][0]===k).length+(k==='bakery'?2:0)+(k in coop?1:0)}} 项</small><ChevronRight/>
      </button>
      <p class="t-help">本机纪念品 · {{prizes.length}} / {{entries.length}}</p>
      <p v-if="prizes.length">{{prizes.join(' · ')}}</p>
     </template>
    </template>
    <template v-else-if="board==='find'">
     <button @click="board='street'"><Footprints/>沿街见闻 · 联机散步</button>
     <div class="t-row"><input type="search" v-model="term" placeholder="搜索居民昵称" maxlength="48"/><button v-if="me!==null" :aria-pressed="favoriteOnly" @click="favoriteOnly=!favoriteOnly"><Star/>收藏</button></div>
     <p v-if="finding">正在找朋友…</p>
     <p v-else-if="!found.length">还没找到符合条件的小屋。</p>
     <button v-for="t in found" :key="t.slot" class="t-row resident" @click="focus(t)"><MapPinned/><span>{{t.nickname||'匿名朋友'}}{{t.mine?'（我）':''}}</span><small>{{t.slot+1}} 号</small><ChevronRight/></button>
     <button v-if="more" :disabled="finding" @click="search(true)">更多居民</button>
    </template>
    <template v-else-if="board==='actor'">
     <div class="t-picker" v-for="(opts,key) in choices" :key="key" role="group" :aria-label="opts[0]"
       @keydown.left.prevent="stepLook(key,-1)" @keydown.right.prevent="stepLook(key,1)">
      <span>{{opts[0]}}</span>
      <button :aria-label="'上一个'+opts[0]" @click="stepLook(key,-1)"><ChevronLeft/></button>
      <div class="t-choice" aria-live="polite" aria-atomic="true">
       <strong :key="costume[key]"><i v-if="key==='coat'||key==='scarf'" :style="{background:swatches[key][costume[key]]}"/>{{opts[costume[key]+1]}}</strong>
       <span aria-hidden="true">{{costume[key]+1}} / {{opts.length-1}}</span>
      </div>
      <button :aria-label="'下一个'+opts[0]" @click="stepLook(key,1)"><ChevronRight/></button>
     </div>
     <div class="t-acts" role="group" aria-label="场景动作">
      <button v-for="(label,key) in actions" :key="key" :disabled="key==='idle'&&activity==='idle'" :aria-pressed="activity===key&&key!=='idle'" @click="perform(key)">{{label}}</button>
     </div>
     <p class="t-help">装扮保存在这台设备上。选「烤火」会前往林间营地。坐长椅或滑冰后，结束动作就能回到原地。</p>
     <template v-if="me!==null&&identity">
      <div class="t-audience" role="group" aria-label="谁能看到我">
       <button v-for="(label,key) in audience" :key="key" :aria-pressed="visibility===key" @click="shareWith(key)">{{label}}</button>
      </div>
      <p class="t-help">每次进镇默认隐身。所选范围内的附近居民能看到你的游戏位置、装扮、动作、宅地编号和公开昵称，也能点「一起走」跟随你。好友须互相收藏。选「隐身」可退出同屏。进屋或切到后台会暂停，回来后恢复。离线约 10 秒后从同屏消失。</p>
      <p v-if="visibility!=='hidden'" class="t-help" role="status">{{connectionText}}</p>
      <button v-if="visibility!=='hidden'" @click="rendezvous"><Landmark/>走到钟楼广场</button>
      <div class="t-peer" v-for="peer in online" :key="peer.id">
       <span>{{peer.slot+1}} 号 · {{peer.name||'小镇居民'}}<small>{{peer.action==='idle'?'在小镇':actions[peer.action]}}</small></span>
       <button class="t-companion" @click="accompany(peer)">一起走</button>
       <button @click="board='';locate(peer.slot)">去小屋</button>
      </div>
     </template>
     <p v-else class="t-help">加入小镇后，可以和好友一起在这里散步。</p>
    </template>
    <template v-else>
     <p>{{v.description||'顺着松林间的小路，去朋友家坐坐。'}}</p>
     <label v-if="identities.length>1" class="t-row">我的树
      <select aria-label="选择我的树身份" :value="identity?.tree" @change="emit('identity',($event.target as HTMLSelectElement).value)">
       <option v-for="r in identities" :key="r.key.tree" :value="r.key.tree">{{r.name}}</option>
      </select>
     </label>
     <CeremonyBanner v-if="v.ceremonyAt" :target-at="v.ceremonyAt" :title="v.name+' · 节日仪式'" compact @illuminate="light"/>
     <button v-if="board==='hall'" :disabled="loading" @click="rendezvous"><Landmark/>走到钟楼广场</button>
     <button :disabled="loading" @click="openLife()"><TentTree/>小镇生活</button>
     <div class="t-commands">
      <button @click="light"><Sparkles/>集体点亮</button>
      <button @click="photograph();board=''"><Camera/>保存风景</button>
      <button @click="board='';emit('manage')"><Users/>{{['admin','creator'].includes(detail.callerRole)?'成员管理':'小镇居民'}} {{detail.pendingMembers.length||''}}</button>
      <button @click="emit('lite')"><MapPinned/>轻量地图</button>
      <button v-if="['admin','member'].includes(detail.callerRole)" @click="board='';emit('leave')"><LogOut/>退出小镇</button>
     </div>
     <p class="t-help">按住摇杆，轻推慢走，推远快走，松手停下。也可用 WASD。点小屋走到门口，再按 E 或点进屋。点庭院里的树送祝福。</p>
     <p class="t-help t-turn-tip">打开手机的自动旋转，横放就能横屏玩。{{hasFullscreen?'点顶部四角图标切换全屏。':'当前浏览器可直接横屏游玩。'}}</p>
     <p class="t-help">按 M 或点「鸟瞰」展开地图，拖动或用方向键平移，双指缩放或旋转。再按 M 或点「跟随」回到人物。</p>
     <p class="t-help">按 Tab 或点笑脸打开表情轮盘。也可以从笑脸向想选的方向滑动，松手切换表情。</p>
    </template>
    <p v-if="unsavedStamps.size&&(board==='journal'||board==='life'||board==='bakery')" role="status" class="t-help">部分成就无法保存，离开小镇后会丢失。</p>
   </aside>
  </div>
  <HousePanel v-if="inside&&selected" ref="panel" :outfit="costume" @use="(id,look)=>renderer?.useFurniture(id,look)" :initial="inside" :resident="selected" :my-slot="me" :call="call"
   :previous-houses="previousHouses" :load-old-house="loadOldHouse"
   @render="(data,edit,id,fire)=>renderer?.inside(data,edit,id,fire)" @exit="out" @visit="visit(selected!)" @notice="notice" @saved="update" @photo="photograph"/>
  <button v-if="inside&&fullscreen" class="t-exit-screen" aria-label="退出全屏" :disabled="screenBusy" @click="toggleFullscreen"><Minimize/></button>
  <div v-if="hint" role="status" class="t-toast" @click="hint=''">{{hint}}</div>
 </main>
</template>
<style scoped>
.t-game .t-sheet{scrollbar-width:none;overscroll-behavior:contain}
.t-game .t-sheet::-webkit-scrollbar{display:none}
.t-game .t-sheet.t-bakery{width:min(720px,96vw);max-height:calc(100dvh - var(--edge-top) - var(--edge-bottom));background:#0d283e}
.t-game .t-sheet.t-bakery:has(.crew.running){width:min(1220px,100vw,calc((100dvh - 60px)*2.08));max-height:100dvh;padding:0;gap:0;overflow:hidden;border:0}
.t-sheet:has(.crew.running)>header{display:none}
.t-game .t-sheet.t-activity{width:min(456px,96vw);max-height:calc(100dvh - var(--edge-top) - var(--edge-bottom));background:#0d283ef5}
.t-game .t-sheet .t-shop{padding-block:12px;background:#ffda911c!important;border-color:#ffda9160!important;color:var(--gold)}
.t-piano-status{text-align:center;min-height:1.5em}
.t-game .t-piano-encounter button.is-playing{background:#ffd47c!important;color:#352b24;box-shadow:0 0 0 2px #fff1c8,0 0 18px #ffd47c80}
.t-shop small{margin-top:5px;letter-spacing:normal}
.t-shop svg:first-child{width:26px;height:26px}
.t-game .t-sheet .t-row small{letter-spacing:0}
.t-game .t-sheet .t-stamp{color:var(--gold)}
@media(max-height:760px),(max-width:500px){
 .t-game .t-sheet.t-bakery,.t-game .t-sheet.t-activity{padding:9px 12px;gap:6px;border-radius:20px}
 .t-bakery h2{font-size:18px}
}
@media(max-height:600px){
 .t-activity :deep(.life-game){gap:6px}
 .t-activity :deep(.activity-stage){height:92px}
}
.t-game .t-life{position:absolute;top:calc(var(--view-top) + 100px);left:var(--view-left);color:var(--gold);padding-inline:11px}
.t-peer{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:4px;align-items:center}
.t-names{position:absolute;inset:0;pointer-events:none}
.t-game .t-names .t-name-tag{position:absolute;top:0;left:0;visibility:hidden;pointer-events:auto;font-size:12px;font-weight:600;min-height:32px;max-width:106px;gap:4px;padding:3px 9px;color:#e3fbff;background:#123d4df5;border:1px solid #85e7f2;backdrop-filter:none}
.t-name-tag span{text-overflow:ellipsis;overflow:hidden;white-space:nowrap}
.t-game .t-name-tag svg{width:14px;height:14px;color:#8ceafa}
.t-peer-name{overflow-wrap:anywhere}
.t-encounter-event{margin:2px 0 0;color:var(--gold);font-size:13px;font-weight:600}
.t-peer span small{display:block;color:#c4dbe9;font-size:12px;margin-top:3px}
.t-peer span,.t-companion-walk strong{text-overflow:ellipsis;overflow:hidden;white-space:nowrap;font-size:13px}
.t-companion-walk strong{max-width:min(47vw,260px)}
.t-game .t-sheet .t-peer button{font-size:13px;padding:0 8px}
.t-game .t-sheet .t-companion{color:var(--gold)}
.t-party{display:grid;gap:7px;background:#ffe4ae0d;padding:14px;border:var(--rim);border-radius:24px}
.t-party strong{color:var(--gold);display:flex;gap:6px;align-items:center}
.t-party p{font-size:13px;color:#c9dae6}
.t-coop{display:flex;align-items:center;justify-content:center;gap:6px;position:absolute;bottom:calc(var(--edge-bottom) + 80px);left:50%;translate:-50%;background:var(--hud);border:var(--rim);border-radius:26px;padding:8px 10px 8px 16px;white-space:nowrap;animation:town-show .3s ease-out}
.t-coop div{display:grid;gap:4px}.t-coop progress{width:128px;height:7px;accent-color:var(--gold)}
.t-coop small{color:#c4dbe9}
@media(max-width:760px),(pointer:coarse){.t-game .t-life span{display:none}.t-game .t-life{padding:0!important}}
@media(max-width:540px){.t-coop{bottom:calc(var(--pad-bottom,96px) + var(--pad,112px) + 6px);font-size:13px}}
@media(max-height:460px) and (orientation:landscape){.t-game .t-life{top:calc(var(--view-top) + 50px);left:calc(var(--view-left) + 48px)}.t-coop{bottom:calc(var(--edge-bottom) + 62px);font-size:12px;left:var(--bottom-center,50%)}}
@media(max-height:315px){.t-game .t-life{top:calc(var(--view-top) + 2px);left:calc(var(--view-left) + 138px)}}
.t-game .t-emote{
 -webkit-tap-highlight-color:transparent;position:absolute;top:calc(var(--view-top) + 50px);left:var(--view-left);touch-action:none;
 -webkit-touch-callout:none;user-select:none;min-width:44px!important;min-height:44px!important;padding:0 12px!important;
}
.t-emote svg{color:var(--gold);width:21px;height:21px}
.t-emote kbd{font:600 11px/1.3 system-ui;border:1px solid #fff4;padding:2px 4px;border-radius:5px}
@media(pointer:coarse),(max-width:760px){.t-emote kbd{display:none}.t-game .t-emote{padding:0!important}}
@media(max-height:315px){.t-game .t-emote{left:calc(var(--view-left) + 90px);top:var(--view-top)}}
.t-picker{display:grid;grid-template-columns:3em 44px 1fr 44px;align-items:center;padding:2px 4px 2px 12px;background:#d1efff0b;border:1px solid #fff1;border-radius:26px;gap:4px}
.t-picker>span{font-size:13px;color:#cad8e5}
.t-game .t-picker button{min-width:44px!important;min-height:44px!important;padding:0!important;color:var(--gold)}
.t-picker button:active{transform:scale(.88)!important}
.t-choice{min-width:0;display:grid;place-items:center;gap:5px}
.t-choice strong{display:flex;align-items:center;gap:6px;white-space:nowrap;font-weight:600;line-height:1.35;animation:choice-in .19s ease-out}
.t-choice strong i{box-sizing:border-box;width:12px;height:12px;border:1px solid #fff8;border-radius:50%}
.t-choice>span{font-size:11px;color:#c5d8e8;line-height:1;font-variant-numeric:tabular-nums}
.t-choice span i{width:4px;height:4px;border-radius:4px;background:#cbe1ec47;transition:width .18s,background .18s}
.t-choice span i.chosen{width:12px;background:var(--gold)}
@keyframes choice-in{from{transform:translateY(4px);opacity:.2}}
@media(max-height:560px) and (orientation:landscape){.t-picker{font-size:13px;gap:2px;padding:0 1px 0 9px}}
.t-game .t-top button.t-name{min-width:0!important;overflow:hidden}
.t-game .t-top button:not(.t-name){padding-inline:0;flex-shrink:0}
.t-game .t-exit-screen{position:absolute;z-index:9;left:max(12px,env(safe-area-inset-left));top:calc(max(14px,env(safe-area-inset-top)) + 48px);padding:0!important}
.t-game .t-stick{-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent;overscroll-behavior:none}
.t-game.steering .t-stick span{transition:none;box-shadow:0 0 16px #f4c77899,0 4px 10px #08162688}
.t-game.steering .t-stick small{visibility:hidden}
@media(pointer:fine) and (min-width:950px){.t-turn-tip{display:none}}
</style>
