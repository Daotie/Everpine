<script setup lang="ts">
import {ref,nextTick,useId} from 'vue'
import {ChevronDown,Sparkles,TreePine} from 'lucide-vue-next'
import {topperIcon,topperNames,foregroundIcon,foregroundNames} from './forests'
import {asImage} from './tree'

const topper=defineModel<number|null>('topper',{required:true})
const foreground=defineModel<number>('foreground',{required:true})
const opened=ref(false)
const details=ref<HTMLElement>()
const id=useId()
const crowns=topperNames.map((name,index)=>({name,src:asImage(topperIcon(index))}))
const backgrounds=foregroundNames.map((name,index)=>({name,src:asImage(foregroundIcon(index))}))

async function toggle(){
  opened.value=!opened.value
  if(!opened.value)return
  await nextTick()
  // Only move the editor's scroll area. The tree stays in view above it.
  const box=details.value,scroller=box?.closest('.scroll')
  if(!box||!scroller)return
  const bounds=box.getBoundingClientRect(),view=scroller.getBoundingClientRect()
  const offset=Math.min(bounds.top-view.top-4,bounds.bottom-view.bottom+4)
  if(offset>0)scroller.scrollTop+=offset
}
</script>

<template>
  <section ref="details" class="scene-details">
    <button class="scene-disclosure" type="button" :aria-expanded="opened" :aria-controls="id" aria-label="树顶与远景" @click="toggle">
      <Sparkles/><strong>树顶与远景</strong>
      <span>{{topper===null?'随树种':topperNames[topper]}} · {{foregroundNames[foreground]}}</span>
      <ChevronDown class="caret"/>
    </button>
    <div v-show="opened" :id="id" class="scene-panel">
      <div class="scene-tag">树顶装饰</div>
      <div class="crown-grid" role="group" aria-label="树顶装饰">
        <button type="button" :aria-pressed="topper===null" @click="topper=null">
          <i><TreePine/></i>随树种
        </button>
        <button type="button" v-for="(piece,index) in crowns" :key="piece.name" :aria-pressed="topper===index" @click="topper=index">
          <i><img :src="piece.src" alt="" draggable="false"></i>{{piece.name}}
        </button>
      </div>
      <div class="scene-tag">远景点缀</div>
      <div class="horizon-grid" role="group" aria-label="远景点缀">
        <button type="button" v-for="(piece,index) in backgrounds" :key="piece.name" :aria-pressed="foreground===index" @click="foreground=index">
          <i><img :src="piece.src" alt="" draggable="false"></i>{{piece.name}}
        </button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.scene-details{container-type:inline-size;color:var(--ink);margin-top:4px}
.scene-disclosure{width:100%;min-height:36px;gap:6px;color:var(--pine);font-size:14px;text-align:left}
.scene-disclosure svg.lucide{width:16px;height:16px}
.scene-disclosure span{margin-left:auto;font-size:12px;color:#566963;max-width:55%;text-overflow:ellipsis;white-space:nowrap;overflow:hidden}
.caret{transition:rotate .2s}
[aria-expanded=true] .caret{rotate:180deg}
.scene-panel{border-top:1px solid var(--line);animation:reveal-lines .23s ease-out;padding-bottom:3px}
.scene-tag{font-size:13px;font-weight:600;margin:12px 0 7px}
.crown-grid,.horizon-grid{display:grid;gap:6px}
.crown-grid{grid-template-columns:repeat(3,minmax(0,1fr))}
.horizon-grid{grid-template-columns:repeat(4,minmax(0,1fr))}
.scene-panel button{background:#fffef9;border:1px solid #dbded7;border-radius:10px;gap:8px;color:#304953;padding:5px;font-size:13px;line-height:1.4;white-space:nowrap;text-align:left}
.crown-grid button{justify-content:flex-start;padding-left:clamp(5px,3cqw,16px)}
.horizon-grid button{flex-direction:column;gap:4px;padding:6px}
.scene-panel i{display:grid;grid-template:100% / 100%;place-items:center;flex:none;width:34px;height:34px;border-radius:50%;background:#173550;color:#ffe29c}
.scene-panel img{display:block;min-width:0;min-height:0;width:100%;height:100%;object-fit:contain}
.horizon-grid i{width:100%;height:36px;border-radius:6px;overflow:hidden}
.horizon-grid img{height:36px}
.scene-panel button[aria-pressed=true]{color:var(--pine);font-weight:600;border-color:var(--pine);box-shadow:inset 0 0 0 1px var(--pine);background:#e6f1eb}
@media(hover:hover){
  .scene-disclosure:hover strong{text-decoration:underline}
  .scene-panel button:hover{background:#e4ede5}
}
@container(max-width:375px){
  .scene-disclosure{font-size:13px}
  .scene-disclosure span{font-size:11px}
  .crown-grid,.horizon-grid{gap:5px}
  .crown-grid i{width:30px;height:30px}
  .scene-panel button{min-height:43px;font-size:12px;padding:4px;gap:5px}
  .crown-grid button{justify-content:center}
}
@container(max-width:306px){
  .crown-grid button{gap:3px;font-size:11.5px}
  .crown-grid i{height:28px;width:28px}
}
@container(max-width:277px){
  .crown-grid button{flex-direction:column}
  .scene-panel button{font-size:11px}
}
</style>
