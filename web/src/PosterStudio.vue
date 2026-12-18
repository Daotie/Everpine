<script setup lang="ts">
import { useAutoDraft } from './autoDraft'
import {computed, onBeforeUnmount, reactive, ref, watch} from 'vue'
import {ArrowLeft, Check, Download, LoaderCircle, Maximize2, Minimize2, RefreshCw, Share2} from 'lucide-vue-next'
import type {Tree} from './api'
import {preparePoster, suggestedTitle, templates, type PosterOptions, type Template} from './poster'
import {detectShareCapabilities, dataUrlToPngFile, posterFilename, sharePosterNative, defaultInviteCopy} from './share'
import './poster.css'

const props=defineProps<{tree:Tree,link:string,page:number,scale:number,local:boolean}>()
defineEmits<{back:[]}>()
const mode=ref<Template>('harbor')
const title=ref('')
const useName=ref(false)
const useOrnaments=ref(false)
const includedName=computed(()=>useName.value ? props.tree.nickname : null)
const {status:draftStatus}=useAutoDraft('poster:'+props.tree.id,()=>({
  mode:mode.value,title:title.value,name:useName.value,ornaments:useOrnaments.value
}),d=>{
  mode.value=d.mode
  title.value=d.title
  useName.value=d.name
  useOrnaments.value=d.ornaments
})
const expanded=ref(false)
const thumbnail=reactive<Partial<Record<Template,string>>>({})
const options=computed<PosterOptions>(()=>({
  template:mode.value,title:title.value,nickname:useName.value,ornaments:useOrnaments.value
}))
const theme=computed(()=>templates.find(t=>t.id===mode.value)!)
const poster=ref(''),posterFile=ref<File|null>(null),error=ref(''),busy=ref(true)
const caps=detectShareCapabilities()

type Draw=Awaited<ReturnType<typeof preparePoster>>
let ready:Promise<Draw>|undefined,thumbsStarted=false
let timer=0,version=0,session=0
let queue=Promise.resolve()

async function buildThumbnails(draw:Draw,id:number) {
  for(const {id:template} of templates) {
    if(id!==session)return
    try {
      const url=await draw({template,title:'',nickname:false,ornaments:false},true)
      if(id===session)thumbnail[template]=url
    } catch { /* The selected template reports its own errors in the preview. */ }
  }
}
async function render(revision:number) {
  try {
    // Freeze the tree's growth at this visit so a ticking clock doesn't re-encode
    // the PNG every second while the owner is composing an invitation.
    ready??=preparePoster(props.tree,props.link,props.page,props.scale,props.local)
    const draw=await ready
    if(revision!==version)return
    const url=await draw(options.value)
    if(revision!==version)return
    poster.value=url
    try{posterFile.value=dataUrlToPngFile(url,posterFilename(includedName.value,theme.value.name))}catch{posterFile.value=null}
    if(!thumbsStarted) {
      thumbsStarted=true
      void buildThumbnails(draw,session)
    }
  } catch(e) {
    if(revision!==version)return
    error.value=e instanceof Error&&e.message.startsWith('分享链接已变化')
      ?e.message:'这张海报暂时没能画好。请重试或换一款。'
    ready=undefined
  } finally {
    if(revision===version)busy.value=false
  }
}
function redraw(delay=0) {
  // Drop both the image and its download target before any async work. An
  // outdated public name, ornament or revoked QR must never win a race.
  clearTimeout(timer)
  const revision=++version
  poster.value=''
  posterFile.value=null
  error.value=''
  busy.value=true
  timer=window.setTimeout(()=>{
    // Bound memory on phones by encoding one full-resolution canvas at a time.
    queue=queue.then(async()=>{if(revision===version)await render(revision)})
  },delay)
}
function refresh() {
  session++
  ready=undefined
  thumbsStarted=false
  for(const t of templates)delete thumbnail[t.id]
  redraw()
}
watch([()=>props.tree,()=>props.link,()=>props.page,()=>props.local],refresh,{immediate:true,flush:'sync'})
watch(options,(next,prev)=>redraw(next.title!==prev.title?260:0),{flush:'sync'})
onBeforeUnmount(()=>{
  clearTimeout(timer)
  session++
  version++
  ready=undefined
})
const isWeChat = caps.isWeChat
const saveTip = ref('')

function download() {
  if (!poster.value || busy.value) return
  if (isWeChat) {
    expanded.value = true
    saveTip.value = '微信内请长按上方高清海报图片，选择「保存图片」到相册'
    return
  }
  const a = document.createElement('a')
  a.download = posterFilename(includedName.value, theme.value.name)
  a.href = poster.value
  a.click()
  saveTip.value = '如果手机浏览器未自动下载，可直接长按上方海报保存'
}

async function nativeShare() {
  if (!posterFile.value || busy.value) return
  const res = await sharePosterNative(posterFile.value, {
    title: includedName.value ? includedName.value + '的冬枝邀请海报' : '冬枝邀请海报',
    text: defaultInviteCopy(props.tree, props.link),
    url: props.link,
    allowCombo: caps.canShareCombo,
  })
  if (res.status === 'shared') saveTip.value = '已调起系统分享'
  else if (res.status === 'cancelled') return
  else saveTip.value = res.message
}
</script>

<template>
  <section class="poster-studio" :class="{enlarged:expanded}" aria-label="邀请海报">
    <div class="studio-desk" :aria-busy="busy">
      <div class="studio-print">
        <img v-if="poster" :src="poster" class="poster" :alt="theme.name+'邀请海报，长按可保存'">
        <div v-else-if="busy" class="studio-wait" role="status"><LoaderCircle/>正在绘制</div>
        <div v-else class="studio-wait" role="alert">{{error}}
          <button type="button" @click="refresh"><RefreshCw/>重试</button>
        </div>
      </div>
      <button class="studio-scale" type="button" :aria-label="expanded?'缩小预览':'放大查看海报'"
        :aria-pressed="expanded" :title="expanded?'缩小预览':'放大查看海报'" @click="expanded=!expanded">
        <Minimize2 v-if="expanded"/><Maximize2 v-else/>
      </button>
    </div>
    <div class="studio-tools">
      <header v-show="!expanded">
        <small>EVERPINE POST</small>
        <h2>邀请海报</h2><small v-if="draftStatus" class="draft-state" role="status">{{draftStatus}}</small>
      </header>
      <div v-show="!expanded" class="studio-scroll">
        <div role="group" aria-label="海报样式" class="studio-choices">
          <button type="button" v-for="t in templates" :key="t.id" :aria-pressed="mode===t.id" @click="mode=t.id">
            <span class="studio-mini" :class="'sheet-'+t.id">
              <img v-if="thumbnail[t.id]" alt="" :src="thumbnail[t.id]">
              <i v-if="mode===t.id"><Check/></i>
            </span>
            {{ t.name }}
          </button>
        </div>
        <label for="poster-title" class="studio-label">海报标题<span>{{title.length}} / 24</span></label>
        <input id="poster-title" :placeholder="suggestedTitle(tree.accepting)" v-model="title" maxlength="24" autocomplete="off" aria-describedby="title-notice">
        <p id="title-notice">标题会随海报公开，别填写密钥或私密内容。</p>
        <div class="studio-toggles">
          <label><input type="checkbox" v-model="useName">树主昵称</label>
          <label><input type="checkbox" v-model="useOrnaments">当前页挂件和总数</label>
        </div>
        <p>隐藏昵称或挂件只影响海报。扫码后，访客仍可看到树上允许展示的信息。</p>
        <p v-if="local" class="studio-local">本地预览 · 二维码仅在本机可用。</p>
      </div>
      <footer>
        <div class="studio-dimensions">{{ saveTip || (isWeChat ? '微信内请长按上方图片保存高清 PNG' : '1200 × 1920 像素　·　PNG　·　可长按图片保存') }}</div>
        <div v-if="local" class="studio-caution">二维码仅本机可用 · 海报标题会公开</div>
        <div class="actions">
          <button class="minor" type="button" @click="$emit('back')"><ArrowLeft/>返回邀请</button>
          <button v-if="caps.canShareFiles" class="minor" type="button" :disabled="!posterFile||busy" @click="nativeShare"><Share2/>系统分享</button>
          <button class="primary" type="button" :disabled="!poster||busy" @click="download"><Download/>{{ isWeChat ? '放大长按保存' : '保存高清 PNG' }}</button>
        </div>
      </footer>
    </div>
  </section>
</template>
