<script setup lang="ts">
import {computed,ref,watch,onMounted,onUnmounted,nextTick} from 'vue'
import {Star,Plus,Check,ArrowUp,ArrowDown,X,Shuffle,MapPin,ChevronDown,Footprints,Flame,Croissant,Music,Trees,MountainSnow,Snowflake,Landmark} from 'lucide-vue-next'
import type {Place} from './venues'
import {games,type Game} from './life'
import type {Achievement} from './mastery'
import {places} from './places'
import {stops,entries,journalKey,readJournal,writeJournal,temporary,type Entry} from './journal'

const props=defineProps<{slug:string,slot:number|null,prizes:string[],stamps?:ReadonlySet<Achievement>,canCoop?:boolean}>()
const emit=defineEmits<{go:[place:Place,game?:Game],close:[]}>()
const icons={fire:Flame,bakery:Croissant,music:Music,forest:Trees,ridge:MountainSnow,lake:Snowflake,hall:Landmark}
const modes=['地点','收藏','待收集','路线'] as const
const tab=ref<typeof modes[number]>('地点')
const key=computed(()=>journalKey(props.slug,props.slot))
const journal=ref(readJournal(key.value))
const open=ref<Place>()
const transient=ref(false)
const status=ref('')
function load(){
 journal.value=readJournal(key.value)
 transient.value=temporary(key.value)
}
watch(key,()=>{
 tab.value='地点';open.value=undefined;status.value=''
 load()
},{immediate:true})
function storage(e:StorageEvent){if(e.key===null||e.key===key.value)load()}
onMounted(()=>window.addEventListener('storage',storage))
onUnmounted(()=>window.removeEventListener('storage',storage))
function persist(note:string){
 transient.value=!writeJournal(key.value,journal.value)
 status.value=note
}
function toggle(p:Place,field:'route'|'stars'){
 const list=journal.value[field],i=list.indexOf(p)
 if(i<0)list.push(p)
 else{
  list.splice(i,1)
  if(field==='route')journal.value.done=journal.value.done.filter(s=>s!==p)
 }
 persist(places[p]+(field==='stars'?(i<0?'已收藏':'已取消收藏'):(i<0?'已加入路线':'已移出路线')))
}
function shift(i:number,d:number){
 const route=journal.value.route
 if(!route[i+d])return
 const [p]=route.splice(i,1)
 route.splice(i+d,0,p)
 persist(places[p]+'已移到第 '+(i+d+1)+' 站')
}
const departure=ref<HTMLButtonElement>()
function reset(){
 journal.value.done=[]
 persist('已重新出发，路线顺序不变')
 void nextTick(()=>departure.value?.focus())
}
const next=computed(()=>journal.value.route.find(p=>!journal.value.done.includes(p)))
const earned=(e:Entry)=>props.prizes.includes(e.prize)
const cleared=computed(()=>games.filter(id=>props.stamps?.has(id)).length)
const missing=computed(()=>entries.filter(e=>!earned(e)))
const eligible=computed(()=>entries.filter(e=>e.game||props.canCoop))
const uncollected=computed(()=>eligible.value.filter(e=>!earned(e)))
const coopHint='加入小镇后，在「人物」里选择「小镇成员」，同屏连接成功后就能参加联机活动。'
const shown=computed(()=>stops.map(place=>{
 const all=entries.filter(e=>e.place===place)
 const count=all.filter(earned).length
 const tasks=tab.value==='待收集'?all.filter(e=>!earned(e)):all
 return {place,count,total:all.length,tasks}
}).filter(s=>s.tasks.length&&(tab.value!=='收藏'||journal.value.stars.includes(s.place))))
function play(e:Entry){emit('go',e.place,e.game)}
function surprise(){
 const pool=uncollected.value.length?uncollected.value:eligible.value
 play(pool[Math.floor(Math.random()*pool.length)])
}
</script>

<template>
 <section class="winter-journal">
  <div class="summary">
   <div><small>本机纪念品</small><b>{{entries.length-missing.length}} / {{entries.length}}</b></div>
   <button @click="surprise"><Shuffle/>{{uncollected.length?'随机去收集':'随机重玩'}}</button>
  </div>
  <progress :max="entries.length" :value="entries.length-missing.length" aria-label="纪念品进度"/>
  <p v-if="stamps" class="t-help achievements">挑战通关 {{cleared}} / {{games.length}} 项<span v-if="stamps.has('bakery')"> · 面包店首日达标</span></p>
  <p v-if="missing.length&&!uncollected.length" class="t-help">只剩联机纪念品了。{{coopHint}}</p>
  <button v-if="next" ref="departure" class="departure" @click="emit('go',next)"><Footprints/>下一站 · {{places[next]}}</button>
  <div class="journal-tabs" role="group" aria-label="手帐分类">
   <button v-for="name in modes" :key="name" :aria-pressed="tab===name" @click="tab=name;open=undefined;status=''">{{name}}</button>
  </div>
  <div :key="tab" class="pages">
   <template v-if="tab==='路线'">
    <p v-if="!journal.route.length" class="t-help">在「地点」点加号，把想去的地方排成一条路线。</p>
    <template v-else>
     <p class="t-help">已抵达 {{journal.done.length}} / {{journal.route.length}} 站 · 点站名出发，抵达后自动打勾。</p>
     <TransitionGroup name="reorder" tag="ol" class="itinerary">
      <li v-for="(place,i) in journal.route" :key="place">
       <button class="stop" @click="emit('go',place)">
        <Check v-if="journal.done.includes(place)" aria-label="已抵达"/><b v-else>{{i+1}}</b>{{places[place]}}
       </button>
       <button :disabled="i===0" :aria-label="'上移'+places[place]" @click="shift(i,-1)"><ArrowUp/></button>
       <button :disabled="i===journal.route.length-1" :aria-label="'下移'+places[place]" @click="shift(i,1)"><ArrowDown/></button>
       <button :aria-label="'移出路线'+places[place]" @click="toggle(place,'route')"><X/></button>
      </li>
     </TransitionGroup>
     <button v-if="!next" @click="reset">再走一遍</button>
    </template>
    <button @click="tab='地点'"><Plus/>挑选地点</button>
   </template>
   <template v-else>
    <p class="t-help" v-if="!shown.length">{{tab==='收藏'?'点地点旁的星星，把喜欢的去处留在这里。':'纪念品都收齐了！去「地点」选一项再玩吧。'}}</p>
    <p v-else class="t-help">点地点查看纪念品，点星星收藏，加号可排入路线。</p>
    <article v-for="s in shown" :key="s.place">
     <div class="line">
      <button class="stop" :aria-expanded="open===s.place" @click="open=open===s.place?undefined:s.place">
       <component :is="icons[s.place]"/>{{places[s.place]}}<small>{{s.count}}/{{s.total}}</small><ChevronDown class="journal-toggle"/>
      </button>
      <button :aria-label="'收藏'+places[s.place]" :aria-pressed="journal.stars.includes(s.place)" @click="toggle(s.place,'stars')"><Star :fill="journal.stars.includes(s.place)?'currentColor':'none'"/></button>
      <button :aria-label="'加入路线'+places[s.place]" :aria-pressed="journal.route.includes(s.place)" @click="toggle(s.place,'route')">
       <Check v-if="journal.route.includes(s.place)"/><Plus v-else/>
      </button>
     </div>
     <div class="details" v-if="open===s.place">
      <button @click="emit('go',s.place)"><MapPin/>前往{{places[s.place]}}</button>
      <p v-if="!canCoop&&(!missing.length||uncollected.length)&&s.tasks.some(e=>!e.game)" class="t-help">{{coopHint}}</p>
      <button v-for="e in s.tasks" :key="e.prize" class="task" :disabled="!e.game&&!canCoop" @click="play(e)">
       <span>{{e.prize}}<small>{{e.title}}{{!e.game?' · 联机':stamps?.has(e.game)?' · 挑战通关':''}}</small></span>
       <strong>{{!e.game&&!canCoop?'需同屏':earned(e)?'再玩一次':e.game?'去收集':'去会合'}}</strong>
      </button>
     </div>
    </article>
   </template>
  </div>
  <p class="t-help" role="status">{{status}}</p>
  <small>{{transient?'本次修改只保留到页面关闭。':'路线和收藏只保存在这台设备上。'}}</small>
  <button @click="emit('close')">合上手帐</button>
 </section>
</template>

<style scoped>
.winter-journal,.pages,.details,.itinerary{display:grid;grid-template-columns:minmax(0,1fr);gap:7px;min-width:0}
.summary,.line,li,.journal-tabs{display:flex;align-items:center;gap:5px}
.summary{justify-content:space-between}
.summary b{font:600 19px/1.4 Georgia,serif;color:var(--gold)}
.achievements span{color:var(--gold)}
progress{width:100%;height:5px;accent-color:var(--gold);border:0;border-radius:20px;overflow:hidden}
progress::-webkit-progress-bar{background:#ffffff24}
progress::-webkit-progress-value{background:linear-gradient(90deg,#97e4db,#ffdf9a);transition:width .34s}
.journal-tabs{gap:0;padding:3px;background:#061b3170;border-radius:28px}
.winter-journal .journal-tabs button{flex:1;background:transparent!important;font-size:13px!important}
.winter-journal :is(li,.journal-tabs,.line) button{padding-inline:3px!important}
.winter-journal button[aria-pressed=true],.winter-journal button.departure{background:#ffd78d22!important;border-color:#ffd78d60!important;color:var(--gold)}
.winter-journal .stop,.winter-journal .task{flex:1;justify-content:flex-start!important;text-align:left;overflow-wrap:anywhere;line-height:1.45!important}
.winter-journal .line .stop,.winter-journal li .stop{padding-left:12px!important;gap:5px!important}
.winter-journal .stop svg,.winter-journal .stop b{color:var(--gold)}
.stop small,.task strong{margin-left:auto}
.task strong{font-size:12px;color:var(--gold)}
.journal-toggle{transition:transform .23s}
[aria-expanded=true] .journal-toggle{transform:rotate(180deg)}
.itinerary{list-style:none;padding:0;margin:0}
.itinerary li{position:relative}
.itinerary .stop b{text-align:center;width:18px}
.details{padding:7px 0 5px 13px;border-left:1px solid #ffdfa350;margin-left:10px}
.winter-journal p:empty{display:none}
@media(max-width:360px){.winter-journal .stop{font-size:13px!important}.winter-journal .line .stop{padding-inline:8px!important}.stop svg.journal-toggle{width:14px}}
@media(prefers-reduced-motion:no-preference){
 .pages,.details{animation:unfold .25s ease-out}
 .reorder-move{transition:transform .23s ease}
 @keyframes unfold{from{transform:translateY(-4px);opacity:.2}}
}
</style>
