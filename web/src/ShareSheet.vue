<script setup lang="ts">
import { useAutoDraft } from './autoDraft'
import { computed, onMounted, ref, watch } from 'vue'
import QRCode from 'qrcode'
import {
  Share2, Image as ImageIcon, Download, Copy, MessageSquareQuote, QrCode,
  MailCheck, MailX, RefreshCw, ExternalLink, LoaderCircle,
} from 'lucide-vue-next'
import { type Tree } from './api'
import { preparePoster } from './poster'
import {
  detectShareCapabilities, defaultInviteCopy, posterFilename, dataUrlToPngFile,
  shareLinkNative, sharePosterNative,
} from './share'

const props = defineProps<{
  tree: Tree
  url: string
  page: number
  scale: number
  local: boolean
  busy: boolean
}>()

const emit = defineEmits<{
  copy: [value: string, label?: string]
  openPoster: []
  toggleReceiving: []
  editAccess: []
  renew: []
  status: [msg: string, isError?: boolean]
}>()

const caps = detectShareCapabilities()
const inviteCopy = ref(defaultInviteCopy(props.tree, props.url))
const {status:draftStatus}=useAutoDraft(()=>'invitation:'+props.tree.id+':'+props.tree.share,
  ()=>({copy:inviteCopy.value}),d=>{inviteCopy.value=d.copy},
  {empty:d=>!d.copy || d.copy===defaultInviteCopy(props.tree,props.url)})
const showQr = ref(false)
const qrDataUrl = ref('')
const cachedPosterUrl = ref('')
const cachedPosterFile = ref<File | null>(null)
const preparingPoster = ref(false)
const posterError = ref('')

const visibilityLabel = computed(() => {
  const v = props.tree.visibility ?? 'public'
  if (v === 'private') return '私密圣诞树。只有树主和已授权的阅读设备可以查看，访客无法进入或寄信。'
  if (v === 'unlisted') return '链接访问。持有下方访问链接的人都能查看和转发。加入小镇后，同镇成员也能拜访；这棵树不会列入共生之树。'
  return '公开圣诞树。持有下方访问链接的人都能查看和转发。有权访问这座小镇的访客也能拜访；加入共生之树需在空间设置中另行开启。'
})

// Pre-render and cache the 1200x1920 PNG poster & File ahead of click so
// navigator.share({ files }) runs synchronously inside the user gesture.
let prepareSeq = 0
async function warmPosterCache() {
  const seq = ++prepareSeq
  preparingPoster.value = true
  posterError.value = ''
  cachedPosterFile.value = null
  cachedPosterUrl.value = ''
  try {
    const draw = await preparePoster(props.tree, props.url, props.page, props.scale, props.local)
    if (seq !== prepareSeq) return
    const dataUrl = await draw({ template: 'harbor', title: '', nickname: false, ornaments: false })
    if (seq !== prepareSeq) return
    cachedPosterUrl.value = dataUrl
    cachedPosterFile.value = dataUrlToPngFile(dataUrl, posterFilename())
  } catch {
    if (seq === prepareSeq) posterError.value = '海报预生成失败，仍可点击「生成海报」重试'
  } finally {
    if (seq === prepareSeq) preparingPoster.value = false
  }
}

async function ensureQr() {
  if (qrDataUrl.value) return
  try {
    const target = props.url
    const result = await QRCode.toDataURL(target, {
      errorCorrectionLevel: 'M',
      margin: 2,
      width: 360,
      color: { dark: '#102840', light: '#fffdf7' },
    })
    if (target === props.url) qrDataUrl.value = result
  } catch {
    emit('status', '二维码生成失败，请直接复制链接', true)
  }
}

watch([() => props.url, () => props.tree.accepting, () => props.tree.visibility], ([nextUrl], [previousUrl, previousAccepting]) => {
  // Keep the owner's draft when only the receiving switch changes.
  if (nextUrl !== previousUrl || inviteCopy.value === defaultInviteCopy({ ...props.tree, accepting: previousAccepting }, previousUrl)) {
    inviteCopy.value = defaultInviteCopy(props.tree, nextUrl)
  }
  ++prepareSeq
  preparingPoster.value = false
  qrDataUrl.value = ''
  cachedPosterUrl.value = ''
  cachedPosterFile.value = null
  if (showQr.value) void ensureQr()
  if (caps.canShareFiles && props.tree.visibility !== 'private') void warmPosterCache()
})

onMounted(() => {
  // Pre-warm high-res PNG File ahead of click when OS file sharing is supported,
  // preserving synchronous transient user activation inside navigator.share({ files }).
  if (caps.canShareFiles && props.tree.visibility !== 'private') void warmPosterCache()
})

async function toggleQr() {
  showQr.value = !showQr.value
  if (showQr.value) await ensureQr()
}

async function onSystemShare() {
  const title = '冬枝 Everpine'
  // If browser supports combining poster file + text/link and poster is already cached, offer full share.
  if (caps.canShareCombo && cachedPosterFile.value) {
    const res = await sharePosterNative(cachedPosterFile.value, {
      title,
      text: inviteCopy.value,
      url: props.url,
      allowCombo: true,
    })
    if (res.status === 'shared') { emit('status', '已调起系统分享'); return }
    if (res.status === 'cancelled') return
    // Fall through to link+text native share on file combo rejection.
  }
  const res = await shareLinkNative(title, inviteCopy.value, props.url)
  if (res.status === 'shared') emit('status', '已调起系统分享')
  else if (res.status === 'unsupported' || res.status === 'error') emit('status', res.message, res.status === 'error')
}

async function onSharePosterFile() {
  if (!cachedPosterFile.value) {
    if (preparingPoster.value) {
      emit('status', '高清海报正在准备中，请稍候 1 秒再试')
      return
    }
    emit('openPoster')
    return
  }
  const title = '冬枝邀请海报'
  const res = await sharePosterNative(cachedPosterFile.value, {
    title,
    text: inviteCopy.value,
    url: props.url,
    allowCombo: caps.canShareCombo,
  })
  if (res.status === 'shared') emit('status', '已调起系统分享')
  else if (res.status === 'cancelled') return
  else {
    emit('status', res.message, res.status === 'error')
    emit('openPoster')
  }
}

async function quickSavePoster() {
  if (caps.isWeChat) {
    emit('openPoster')
    return
  }
  if (!cachedPosterUrl.value) {
    await warmPosterCache()
  }
  if (!cachedPosterUrl.value) {
    emit('openPoster')
    return
  }
  const a = document.createElement('a')
  a.download = posterFilename()
  a.href = cachedPosterUrl.value
  a.click()
  emit('status', '已请求下载高清海报。想换模板，可以点「生成海报」。')
}
</script>

<template>
  <div class="simple share-sheet">
    <h2>{{ tree.visibility === 'private' ? '分享设置' : tree.accepting ? '邀请朋友来挂祝福' : '分享这棵冬枝' }}</h2>
    <p v-if="local && tree.visibility !== 'private'" class="notice">本地预览 · 链接和二维码仅本机可用，其他设备暂时无法访问。</p>
    <p class="hint">{{ visibilityLabel }} <button type="button" class="link" :disabled="busy" @click="emit('editAccess')">调整访问权限</button></p>
    <p v-if="tree.visibility === 'private'" class="notice">分享链接已停用。重新允许访客访问后，原链接会恢复使用。若不希望旧链接生效，可先在下方重置。</p>
    <template v-else>
    <p class="hint">请用下方链接或二维码分享。浏览器地址是树主管理页，访客无法用它看树。</p>
    <div v-if="caps.canShare" class="native-share-row">
      <button type="button" class="primary block" :disabled="busy" @click="onSystemShare">
        <Share2 />系统分享
      </button>
      <button
        v-if="caps.canShareFiles"
        type="button"
        class="minor block"
        :disabled="busy || preparingPoster"
        @click="onSharePosterFile"
      >
        <LoaderCircle v-if="preparingPoster" class="loading-disc" /><ImageIcon v-else />
        {{ preparingPoster ? '正在准备高清海报…' : '系统分享高清海报' }}
      </button>
    </div>

    <div v-if="caps.isWeChat" class="wechat-tip">
      <strong>微信内分享提示</strong>
      <p>可点右上角 <b>···</b> 直接转发给微信好友或朋友圈；若需调起系统分享或直接下载高清原图，请选择「在浏览器打开」，或点击下方「生成海报」后长按保存图片。</p>
    </div>

    <label>访问链接
      <input :value="url" readonly @focus="($event.target as HTMLInputElement).select()">
    </label>

    <label>邀请文案 <span>可自定义 · 请勿填写密钥或私密内容</span>
      <textarea v-model="inviteCopy" rows="3" maxlength="260" spellcheck="false"></textarea><small role="status" v-if="draftStatus">{{draftStatus}}</small>
    </label>

    <div class="share-grid">
      <button type="button" class="primary" @click="emit('copy', url, '已复制访问链接')"><Copy />复制链接</button>
      <button type="button" class="minor" @click="emit('copy', inviteCopy, '已复制邀请文案')"><MessageSquareQuote />复制邀请文案</button>
      <button type="button" class="minor" :disabled="busy" @click="emit('openPoster')"><ImageIcon />{{ busy ? '生成中…' : '生成海报' }}</button>
      <button type="button" class="minor" :disabled="busy || preparingPoster" @click="quickSavePoster"><Download />{{ preparingPoster ? '准备中…' : '保存海报' }}</button>
      <button type="button" class="minor share-grid-wide" :aria-expanded="showQr" @click="toggleQr"><QrCode />{{ showQr ? '收起分享二维码' : '查看分享二维码' }}</button>
    </div>

    <p class="hint">快速保存和分享的海报不附昵称、挂件或数量。想加入这些内容，请选「生成海报」。打开链接后，访客仍能看到树上的公开资料。</p>
    <p v-if="posterError" class="hint">{{ posterError }}</p>

    <div v-if="showQr" class="qr-drawer">
      <img v-if="qrDataUrl" :src="qrDataUrl" alt="冬枝分享二维码，可扫码或长按保存" />
      <p class="hint">二维码只含分享链接与公钥指纹，不含树主密钥或私密正文。手机端可长按保存。</p>
    </div>

    <p class="hint">
      链接末尾是公钥指纹，请完整分享。分享链接不含树主私钥、恢复卡或私密祝福。
      <span v-if="!caps.canShare && !caps.isWeChat"><ExternalLink class="inline-icon" /> 当前浏览器未开放系统分享面板，可使用上方复制、海报与二维码方式。</span>
    </p>

    </template>

    <div class="receipt-state">
      <component :is="tree.accepting ? MailCheck : MailX" />
      <div>
        <b>{{ !tree.accepting ? '已暂停收信' : tree.visibility === 'private' ? '仅树主可挂祝福' : '正在接收祝福' }}</b>
        <p v-if="tree.visibility === 'private'">此开关不改变私密权限。重新开放后，访客须在收信开启时才能寄信。</p>
        <p v-else>{{ tree.accepting ? '暂停后仍可查看已有祝福。' : '恢复后，能访问这棵树的朋友可以挂祝福。' }}</p>
      </div>
      <button class="link" @click="emit('toggleReceiving')" :disabled="busy">{{ tree.accepting ? '暂停收信' : '恢复收信' }}</button>
    </div>
    <button class="link" :disabled="busy" @click="emit('renew')"><RefreshCw />重置访问链接</button>
  </div>
</template>
