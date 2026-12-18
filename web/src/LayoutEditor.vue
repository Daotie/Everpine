<script setup lang="ts">
import { useAutoDraft } from './autoDraft'
import {computed, ref, shallowReactive, useId, watch} from 'vue'
import {ArrowLeft, ArrowLeftRight, Check, ChevronLeft, ChevronRight, Move, Plus, RefreshCw, Undo2, X} from 'lucide-vue-next'
import {authorOf, type Tree, type Wish} from './api'
import {names, ornament} from './art'
import {pageIds, pageOf, pageSize} from './pages'
import Pine from './Pine.vue'
import WinterSky from './WinterSky.vue'
import './layout.css'

const props=defineProps<{tree:Tree,page:number,busy:boolean,conflict:boolean}>()
const emit=defineEmits<{
  save:[positions:Record<string,number>,page:number]
  dirty:[changed:boolean]
  back:[]
  reload:[]
}>()

type Placed=Wish & {slot:number}
// Keep the original pages in the draft even if someone moves the last ornament away.
const original=props.tree.wishes.filter((w):w is Placed=>w.slot!==null).map(w=>({...w}))
const pages=pageIds(original)
const bySlot=shallowReactive(new Map(original.map(w=>[w.slot,w])))
const history=shallowReactive<{from:number,to:number}[]>([])
const index=ref(Math.max(0,pages.indexOf(props.page)))
const page=computed(()=>pages[index.value])
const backward=ref(false)
const source=ref<number|null>(null)
const selected=computed(()=>source.value===null?undefined:bySlot.get(source.value))
const changed=computed(()=>original.some(w=>bySlot.get(w.slot)?.id!==w.id))
const frozen=computed(()=>props.busy||props.conflict)
const lastAction=ref('')
const uid=useId()
const map=ref<HTMLElement>()

// The map mirrors the tree. Each row has one more branch than the previous row.
const rows=Array.from({length:pageSize},(_,i)=>{
  const row=Math.floor((Math.sqrt(8*i+1)-1)/2)
  return {row,col:i-row*(row+1)/2}
})
const branches=computed(()=>rows.map(({row,col},i)=>{
  const slot=page.value*pageSize+i
  return {slot,wish:bySlot.get(slot),row,col}
}))
const shown=computed(()=>branches.value.flatMap(cell=>cell.wish?[cell.wish]:[]))
const focusIndex=ref(Math.max(0,branches.value.findIndex(cell=>cell.wish)))
const selectedText=computed(()=>{
  const item=selected.value
  if(!item)return ''
  const origin=pages.length>1?'第 '+(pages.indexOf(pageOf(item.slot))+1)+' 页 · ':''
  return origin+names[item.ornament]+' · '+authorOf(item)
})
watch(changed,value=>emit('dirty',value),{immediate:true})
watch(()=>props.conflict,conflict=>{if(conflict)source.value=null})

function turn(delta:number){
  if(props.busy||pages.length<2)return
  backward.value=delta<0
  index.value=(index.value+delta+pages.length)%pages.length
  lastAction.value=''
}
function swap(from:number,to:number) {
  const item=bySlot.get(from)!
  const other=bySlot.get(to)
  if(other)bySlot.set(from,{...other,slot:from})
  else bySlot.delete(from)
  bySlot.set(to,{...item,slot:to})
}
const {status:draftStatus,clear:clearDraft,flush:flushDraft}=useAutoDraft(
  'branches:'+props.tree.id+':'+props.tree.layoutRevision,
  ()=>history.slice(),moves=>{
    for(const {from,to} of moves) {
      if(!bySlot.has(from) || !Number.isInteger(to) || to<0 || !pages.includes(pageOf(to))) break
      swap(from,to)
      history.push({from,to})
    }
  },{empty:moves=>!moves.length}
)
defineExpose({clearDraft,flushDraft})
function choose(slot:number){
  if(frozen.value||pageOf(slot)!==page.value)return
  const other=bySlot.get(slot)
  const current=selected.value
  if(!current){
    if(!other)return
    source.value=slot
    lastAction.value=''
    return
  }
  source.value=null
  if(slot===current.slot)return
  swap(current.slot,slot)
  history.push({from:current.slot,to:slot})
  lastAction.value=other?'已交换两个挂件':names[current.ornament]+'已移到 '+(slot%pageSize+1)+' 号位'
}
function undo(){
  if(frozen.value)return
  const move=history.pop()
  if(!move)return
  source.value=null
  swap(move.to,move.from)
  backward.value=pageOf(move.from)<page.value
  index.value=pages.indexOf(pageOf(move.from))
  lastAction.value='已撤销上一步'
}
function save(){
  if(frozen.value||!changed.value)return
  emit('save',Object.fromEntries(Array.from(bySlot,([slot,w])=>[w.id,slot])),page.value)
}
function shortcuts(e:KeyboardEvent){
  if(e.altKey||e.shiftKey||props.busy)return
  if(e.ctrlKey||e.metaKey){
    if(e.key.toLowerCase()!=='z')return
    e.preventDefault()
    undo()
  }else if(pages.length>1&&(e.key==='PageDown'||e.key==='PageUp')){
    e.preventDefault()
    turn(e.key==='PageDown'?1:-1)
    if((e.target as Element)?.closest('.pine'))focusBranch(focusIndex.value)
  }
}
function focusBranch(i:number){
  focusIndex.value=i
  map.value?.querySelectorAll('button')[i]?.focus()
}
function moveFocus(e:KeyboardEvent,i:number){
  if(e.altKey||e.ctrlKey||e.metaKey)return
  const {row,col}=rows[i]
  let next=i
  switch(e.key){
    case 'ArrowLeft': next=Math.max(0,i-1); break
    case 'ArrowRight': next=Math.min(pageSize-1,i+1); break
    case 'ArrowUp': if(row>0)next=i-row-(col===row?1:0); break
    case 'ArrowDown': if(i+row+1<pageSize)next=i+row+1; break
    case 'Home': next=0; break
    case 'End': next=pageSize-1; break
    default: return
  }
  e.preventDefault()
  focusBranch(next)
}
</script>

<template>
  <section class="split layout-editor" aria-label="调整挂件" :aria-busy="busy" @keydown="shortcuts">
    <div class="live" :inert="frozen">
      <WinterSky :scene="tree.scene" :foreground="tree.foreground" mini/>
      <Pine :class="{backward}" :style-id="tree.style" :lights="tree.lights" :topper="tree.topper"
        :page="page" :wishes="shown" :active-wish-id="selected?.id??''" :choose="!!selected"
        @open="choose($event.slot!)" @place="choose"/>
    </div>
    <div class="paper">
      <header>
        <small v-if="draftStatus" role="status" class="draft-state">{{draftStatus}}</small>
        <small>TREE LAYOUT</small>
        <div class="layout-heading">
          <h2>调整挂件</h2>
          <div v-if="pages.length>1" class="layout-pager" role="group" aria-label="挂件翻页">
            <button type="button" aria-label="上一页挂件" @click="turn(-1)" :disabled="busy"><ChevronLeft/></button>
            <span aria-live="polite">{{index+1}} / {{pages.length}}</span>
            <button type="button" aria-label="下一页挂件" @click="turn(1)" :disabled="busy"><ChevronRight/></button>
          </div>
          <span v-else class="layout-count">{{shown.length}} 个挂件</span>
        </div>
      </header>
      <div v-if="conflict" class="layout-note layout-alert" role="alert">
        <RefreshCw/>
        <div><strong>树上的挂件变了，本次调整未保存</strong>重新载入后，当前草稿会被替换。</div>
      </div>
      <div v-else class="layout-note" role="status" aria-atomic="true">
        <template v-if="selected">
          <i aria-hidden="true" v-html="ornament(selected.ornament)"/>
          <div><strong :title="selectedText">{{selectedText}}</strong>点空枝移动，点其他挂件交换。</div>
          <button type="button" @click="source=null" aria-label="取消选择" title="取消选择" :disabled="busy"><X/></button>
        </template>
        <template v-else>
          <ArrowLeftRight v-if="lastAction"/><Move v-else/>
          <div>
            <strong>{{lastAction||'在树上或下方选一个挂件'}}</strong>
            {{lastAction?(changed?'保存布局后，朋友就能看见新位置。':'已恢复原来的布局。'):pages.length>1?'选中后可以翻页，移动或交换位置。':'再点空枝移动，或点另一个挂件交换。'}}
          </div>
        </template>
      </div>
      <div class="scroll layout-scroll">
        <div ref="map" class="branch-map" role="group" aria-label="按枝位选择挂件" :aria-describedby="uid+'-guide'">
          <button v-for="(cell,i) in branches" :key="i" type="button" class="branch-cell"
            :data-slot="cell.slot" :data-wish-id="cell.wish?.id"
            :aria-label="'位置 '+(i+1)" :aria-describedby="uid+'-'+i"
            :aria-pressed="source===cell.slot" :aria-disabled="frozen||(!selected&&!cell.wish)"
            :style="{gridRow:cell.row+1,gridColumn:(6-cell.row+cell.col*2)+' / span 2'}"
            :title="cell.wish?authorOf(cell.wish)+' · '+names[cell.wish.ornament]:'空枝 '+(i+1)"
            :tabindex="focusIndex===i?0:-1" @focus="focusIndex=i" @keydown="moveFocus($event,i)" @click="choose(cell.slot)">
            <span class="branch-index" aria-hidden="true">{{i+1}}</span>
            <i v-if="cell.wish" :data-ornament="cell.wish.ornament" v-html="ornament(cell.wish.ornament)" aria-hidden="true"/>
            <Plus v-else aria-hidden="true"/>
            <span class="sr-only" :id="uid+'-'+i">{{cell.wish?authorOf(cell.wish)+'的'+names[cell.wish.ornament]:'空枝'}}</span>
          </button>
        </div>
        <p class="hint layout-guide" :id="uid+'-guide'">方向键选位置，回车确认<span v-if="pages.length>1">，Page Up 和 Page Down 翻页</span>。</p>
      </div>
      <footer class="actions">
        <button class="minor" type="button" @click="emit('back')" :disabled="busy"><ArrowLeft/>返回装扮</button>
        <button class="minor" v-if="!conflict" type="button" @click="undo" :disabled="busy||!history.length"><Undo2/>撤销</button>
        <button class="primary" v-if="conflict" type="button" @click="emit('reload')" :disabled="busy"><RefreshCw/>重新载入布局</button>
        <button class="primary" v-else type="button" @click="save" :disabled="busy||!changed"><Check/>{{busy?'保存中…':'保存布局'}}</button>
      </footer>
    </div>
  </section>
</template>
