<script setup lang="ts">
import { computed, ref, watch, onMounted, onBeforeUnmount } from 'vue'
import { localOff, reduced } from './scene'
import { cue } from './audioEngine'
import { useAutoDraft, eraseDraft } from './autoDraft'
import {
  Star, ArrowLeft, ChevronLeft, ChevronRight, Sun, Moon, CalendarPlus, HeartHandshake,
  Download, Copy, Type, LockKeyhole, MailOpen, LoaderCircle, Flag, Trash2, FastForward, Send,
} from 'lucide-vue-next'
import { authorOf, dateText, type Tree, type Wish, type WishReply } from './api'
import { names, ornament } from './art'
import { faces } from './persona'
import { TreePine, MoonStar, Snowflake, Bell, House } from 'lucide-vue-next'
import { letterLength, visibleLength } from './wishPreview'
import { WRAP_PRESETS } from './wrapping'
import { remaining, zone } from './dates'
import { resolveStationery, STATIONERY_THEMES, type StationeryId } from './stationery'
import { chooseCalendar } from './reminders'
import LetterPaper, { type RenderedAttachment } from './LetterPaper.vue'
import GiftWrap from './GiftWrap.vue'

const props = defineProps<{
  tree: Tree
  wish: Wish
  paper?: StationeryId | string | null
  format?: 'plain' | 'rich'
  attachments?: RenderedAttachment[]
  replies?: Array<{ id: string; content: string; paper: string | null; private: boolean; createdAt: number }>
  hasReplyKey?: boolean
  body: string
  opening: boolean
  locked: boolean
  owner: boolean
  error: string
  demo: boolean
  verified: boolean
  now: number
  index: number
  total: number
  starred: boolean
  busy?: boolean
}>()

const emit = defineEmits<{
  seen: [id: string]
  compose: []
  open: []
  inbox: []
  jump: [delta: number]
  star: []
  download: []
  copyBody: []
  deleteWish: [wish: Wish]
  reportStatus:[id:string,done:(status:string)=>void]
  reportWish: [payload: { wish: Wish; category: string; note: string; includePlaintext: boolean; done:()=>void }]
  sendReply: [payload: { wish: Wish; content: string; paper: StationeryId; encrypted: boolean; done:()=>void }]
}>()

const large = ref(false)
const dim = ref(false)
const reporting = ref(false)
const reportCategory = ref('')
const reportState=ref('')
const reviewLabels:Record<string,string>={open:'待处理',reviewing:'处理中',resolved:'已处理'}
const emitStatus = () => {
  const id=props.wish.id
  emit('reportStatus',id,status=>{if(props.wish.id===id)reportState.value=status})
}
watch(reporting,open=>{
  reportIncludePlaintext.value=false
  if(open && !props.demo && props.owner && !props.tree.deviceAccess)emitStatus()
})
const reportNote = ref('')
const reportIncludePlaintext = ref(false)
const unwrapping = ref(false)
const wrapDone = ref(false)

// Thank-you reply form
const replying = ref(false)
const replyText = ref('')
const replyPaper = ref<StationeryId>('warm-handwritten')
const replyEncrypted = ref(true)
const plainConsent = ref(false)
const draftId = computed(()=>props.owner&&!props.demo&&!props.locked?props.tree.id+':'+props.wish.id:'')
const replyDraft = useAutoDraft(()=>draftId.value?'reply:'+draftId.value:'',
  ()=>({body:replyText.value,paper:replyPaper.value}),
  d=>{replyText.value=d.body; replyPaper.value=d.paper},
  {empty:d=>!d.body})
const reportDraft = useAutoDraft(()=>draftId.value?'report:'+draftId.value:'',
  ()=>({body:reportNote.value,category:reportCategory.value}),
  d=>{reportNote.value=d.body; reportCategory.value=d.category},
  {empty:d=>!d.body&&!d.category})
const reportHint = reportDraft.status, replyHint = replyDraft.status

let timer: number | undefined
function stopUnwrap() {
  window.clearTimeout(timer)
  timer = undefined
  unwrapping.value = false
}
onBeforeUnmount(stopUnwrap)
watch(() => props.wish.id, () => {
  stopUnwrap()
  reporting.value = false
  reportCategory.value = ''
  reportState.value=''
  reportNote.value = ''
  reportIncludePlaintext.value = false
  replying.value = false
  replyText.value = ''
  replyPaper.value = 'warm-handwritten'
  replyEncrypted.value = true
  plainConsent.value = false
  wrapDone.value = false
}, {flush:'sync'})

const hasCustomWrap = computed(() => !!props.wish.wrap)
const showUnwrapStage = computed(() => hasCustomWrap.value && !!props.body && !props.locked && !props.opening && !wrapDone.value && !props.demo)
const resolvedPaper = computed(() => props.paper ?? props.wish.paper ?? null)
const envelopeTheme = computed(() => resolveStationery(resolvedPaper.value, props.wish.ornament))
const envUid = computed(() => props.wish.id.replace(/[^a-zA-Z0-9_-]/g, ''))
const charCount = computed(() => letterLength(props.body, props.format))
const wrapping = computed(() => WRAP_PRESETS.find(w => w.id === props.wish.wrap)?.name)
const shownLength = computed(() => visibleLength(props.wish))
const shownId = computed(() => props.body && !props.opening && !props.locked && !props.error && !showUnwrapStage.value ? props.wish.id : '')
onMounted(() => {
  watch(shownId, id => {
    if (id && props.owner && !props.demo) emit('seen', id)
  }, { immediate: true, flush: 'post' })
})

const reportCategories = [
  { id:'abusive',label:'侮辱或不友好的内容' },
  { id:'privacy',label:'泄露个人信息' },
  { id: 'spam', label: '垃圾广告或刷屏' },
  { id: 'harassment', label: '骚扰或恶意攻击' },
  { id: 'external_link', label: '外部网址或钓鱼链接' },
  { id: 'scam_fraud', label: '诈骗信息' },
  { id: 'explicit_porn', label: '色情内容' },
  { id: 'gambling', label: '赌博推广' },
  { id: 'drugs', label: '推广违禁品' },
  { id: 'other', label: '其他原因' },
] as const

function triggerUnwrap() {
  if (unwrapping.value) return
  if (reduced.value || localOff.motion) return skipUnwrap()
  cue('ribbon')
  unwrapping.value = true
  timer = window.setTimeout(() => {
    cue('unfold')
    skipUnwrap()
  }, 680)
}

function skipUnwrap() {
  stopUnwrap()
  wrapDone.value = true
}

function addCalendarReminder() {
  if (!props.tree.opensAt) return
  chooseCalendar('letter',props.tree.opensAt)
}

function submitReport() {
  const key=draftId.value, note=reportNote.value
  emit('reportWish', {
    wish: props.wish,
    category: reportCategory.value,
    note: reportNote.value.trim(),
    includePlaintext: reportIncludePlaintext.value,
    done:()=>{
      if (key!==draftId.value) { void eraseDraft('report:'+key).catch(()=>{}); return }
      if (reportNote.value!==note) return
      reportNote.value=''; reportCategory.value=''; reportIncludePlaintext.value=false
      reporting.value=false
      void reportDraft.clear()
    },
  })
}

function submitReply() {
  if (!replyText.value.trim() || (!props.hasReplyKey && !plainConsent.value)) return
  const key=draftId.value, text=replyText.value
  emit('sendReply', {
    wish: props.wish,
    content: replyText.value.trim(),
    paper: replyPaper.value,
    encrypted: !!props.hasReplyKey && replyEncrypted.value,
    done:()=>{
      if (key!==draftId.value) { void eraseDraft('reply:'+key).catch(()=>{}); return }
      if (replyText.value!==text) return
      replyText.value=''; replying.value=false
      plainConsent.value=false; replyEncrypted.value=true
      void replyDraft.clear()
    },
  })
}
</script>

<template>
  <section class="simple received reader" :class="{ unsealed: body && !locked && !opening && !showUnwrapStage, dim }">
    <header>
      <small>{{ demo ? '示例树 · 冬日来信' : 'WINTER LETTER' }}</small>
      <div class="letter-meta">
        <span v-if="!demo">{{ wish.private ? '私密信（端到端加密）' : '公开信' }} · </span>{{ names[wish.ornament] }}
        <span v-if="body && !locked && !opening"> · {{ envelopeTheme.name }}</span>
        <span v-if="body && !locked && !opening && charCount >= 500"> · {{ charCount.toLocaleString('en-US') }} 字</span>
        <span v-if="owner && total > 1"> · 第 {{ index + 1 }} / {{ total }} 封</span>
      </div>
    </header>

    <div v-if="showUnwrapStage" class="letter sealed unwrap-stage">
      <small class="wrap-caption">来自 {{ authorOf(wish) }} 的冬日礼物</small>
      <GiftWrap
        :wrap-id="wish.wrap"
        :custom="(wish.wrapCustom as any)"
        :unwrapping="unwrapping"
      />
      <div class="unwrap-btns">
        <button type="button" class="primary" :disabled="unwrapping" @click="triggerUnwrap"><MailOpen />拆开礼物包装</button>
        <button type="button" class="minor" @click="skipUnwrap"><FastForward />跳过动画</button>
      </div>
    </div>

    <template v-else-if="body && !locked && !opening">
      <LetterPaper
        :key="wish.id + '-' + (resolvedPaper ?? 'auto')"
        :ornament-id="wish.ornament"
        :paper="resolvedPaper"
        :author="authorOf(wish)"
        :body="body"
        :format="format"
        :attachments="attachments"
        :large="large"
        :dim="dim"
      />
      <div class="reader-actions" role="group" aria-label="阅读设置">
        <button type="button" :aria-pressed="large" aria-label="大字阅读" @click="large = !large"><Type />大字</button>
        <button type="button" :aria-pressed="dim" aria-label="柔光阅读" @click="dim = !dim"><component :is="dim ? Sun : Moon" />柔光</button>
        <button type="button" aria-label="复制正文" @click="emit('copyBody')"><Copy />复制</button>
        <button type="button" aria-label="导出当前信件" @click="emit('download')"><Download />导出</button>
        <button v-if="owner" type="button" :aria-pressed="starred" :aria-label="starred ? '取消星标' : '标为星标'" @click="emit('star')"><Star />星标</button>
        <template v-if="owner && !demo && !tree.deviceAccess">
          <button type="button" :aria-expanded="replying" aria-label="发送感谢回信" @click="replying = !replying"><HeartHandshake />回信</button>
          <button type="button" :aria-expanded="reporting" aria-label="举报这封祝福" @click="reporting = !reporting"><Flag />举报</button>
          <button type="button" class="danger-action" :disabled="busy" aria-label="删除这封祝福" @click="emit('deleteWish', wish)"><Trash2 />删除</button>
        </template>
      </div>

      <div v-if="replies?.length" class="replies-list">
        <h4>已寄出的感谢回信</h4>
        <article v-for="rep in replies" :key="rep.id" class="reply-card">
          <p>{{ rep.content }}</p>
          <small>{{ rep.private ? '端到端加密回信 · 需回信密钥解密' : '感谢回信' }} · {{ new Date(rep.createdAt * 1000).toLocaleString('zh-CN', { hour12: false }) }}</small>
        </article>
      </div>

      <form v-if="owner && !demo && replying" class="report-box reply-box" @submit.prevent="submitReply">
        <div class="field-title">写一封感谢回信给 {{ authorOf(wish) }}</div>
        <div class="quick-thanks">
          <button type="button" class="minor" @click="replyText = '收到你的祝福啦，真的很开心，祝你冬天温暖顺遂！'">简短致谢</button>
          <button type="button" class="minor" @click="replyText = '谢谢你在冬枝上留下的这封信，我会好好珍藏这份心意。'">珍藏心意</button>
        </div>
        <label>回信内容
          <textarea v-model="replyText" rows="3" maxlength="10000" placeholder="写下你的感谢回信…" required />
        </label>
        <label>信纸样式
          <select v-model="replyPaper">
            <option v-for="t in STATIONERY_THEMES" :key="t.id" :value="t.id">{{ t.name }}</option>
          </select>
        </label>
        <label v-if="hasReplyKey" class="check">
          <input type="checkbox" v-model="replyEncrypted">
          <span>加密回信，寄信人需要保存的回信密钥才能阅读</span>
        </label>
        <label v-else class="check"><input type="checkbox" v-model="plainConsent" required>
          <span>这封信没有回信公钥，我同意以明文发送并保存回信。</span>
        </label>
        <p class="hint" v-if="hasReplyKey && !replyEncrypted">回信将以明文保存在服务器上。</p>
        <p v-if="replyHint" class="hint" role="status">{{ replyHint }}</p>
        <div class="actions">
          <button type="button" class="minor" @click="replying = false">取消</button>
          <button class="primary" :disabled="busy || !replyText.trim() || (!hasReplyKey && !plainConsent)"><Send />发送感谢回信</button>
        </div>
      </form>

      <form v-if="owner && !demo && reporting" class="report-box" @submit.prevent="submitReport">
        <div class="field-title">举报这封祝福</div>
        <p v-if="reportState" role="status">{{reviewLabels[reportState]?'上次举报 · '+reviewLabels[reportState]:'暂时无法查询处理进度'}}</p>
        <p v-if="reportHint" class="hint" role="status">{{ reportHint }}</p>
        <label>举报类别
          <select v-model="reportCategory" required>
            <option value="" disabled>请选择原因</option>
            <option v-for="c in reportCategories" :key="c.id" :value="c.id">{{ c.label }}</option>
          </select>
        </label>
        <label>补充说明 <span>选填</span>
          <input v-model="reportNote" maxlength="500" placeholder="可简述原因，便于后续处理" autocomplete="off">
        </label>
        <label class="check">
          <input type="checkbox" v-model="reportIncludePlaintext">
          <span>{{ wish.private ? '我自愿附带这封私密信的明文作为举证（默认不上传明文）' : '同时附带这封公开信的正文内容' }}</span>
        </label>
        <p class="hint" v-if="wish.private">只有勾选上方选项，站主才能在这次举报中看到你附上的原文。补充说明会一同提交，请勿填写密钥。</p>
        <div class="actions">
          <button type="button" class="minor" @click="reporting = false">取消</button>
          <button class="primary" :disabled="busy || !reportCategory">提交举报</button>
        </div>
      </form>
    </template>

    <div v-else class="letter sealed" :class="['envelope-' + envelopeTheme.id, { 'sealed-dark': envelopeTheme.dark }]">
      <GiftWrap v-if="hasCustomWrap" :wrap-id="wish.wrap" :custom="(wish.wrapCustom as any)" compact />
      <div v-else class="envelope" aria-hidden="true">
        <svg viewBox="0 0 212 140">
          <defs>
            <linearGradient :id="'env-paper-' + envUid" x1="0" y1="0" x2="1" y2="1">
              <stop :stop-color="envelopeTheme.envelopeBody[0]" />
              <stop offset="1" :stop-color="envelopeTheme.envelopeBody[1]" />
            </linearGradient>
            <linearGradient :id="'env-top-' + envUid" x1="0" x2="0" y1="0" y2="1">
              <stop :stop-color="envelopeTheme.envelopeFlap[0]" />
              <stop offset="1" :stop-color="envelopeTheme.envelopeFlap[1]" />
            </linearGradient>
          </defs>
          <rect x="7" y="14" width="198" height="111" rx="6" :fill="'url(#env-paper-' + envUid + ')'" :stroke="envelopeTheme.envelopeStroke" />
          <path d="M9 121L83 62Q106 42 129 62L203 121" :fill="envelopeTheme.envelopeBody[1]" :stroke="envelopeTheme.envelopeStroke" opacity=".9" />
          <path d="M8 19L91 80Q106 89 121 80L204 19" :stroke="envelopeTheme.envelopeStroke" stroke-width="5" opacity=".42" :fill="envelopeTheme.envelopeLining" />
          <path d="M8 18L93 77Q106 85 119 77L204 18Q204 14 199 14H13Q9 14 8 18Z" :fill="'url(#env-top-' + envUid + ')'" :stroke="envelopeTheme.envelopeStroke" />
          <path d="M21 20L94 70Q106 78 118 70L191 20" :stroke="envelopeTheme.envelopeStroke" stroke-dasharray="3 4" fill="none" opacity=".75" />
          <circle cx="106" cy="76" r="24" :fill="envelopeTheme.sealInner" />
          <circle cx="106" cy="74" r="23" :fill="envelopeTheme.sealOuter" :stroke="envelopeTheme.sealAccent" stroke-width="1.8" />
          <circle cx="106" cy="74" r="18" :fill="envelopeTheme.sealInner" :stroke="envelopeTheme.sealAccent" stroke-opacity=".7" />
        </svg>
        <i v-html="ornament(wish.ornament)" />
      </div>
      <h3 class="sealed-author"><component v-if="wish.author && wish.face != null" :is="[TreePine,MoonStar,Snowflake,Bell,House,Star][wish.face]" :aria-label="faces[wish.face]+'头像'"/>来自 <bdi>{{ authorOf(wish) }}</bdi></h3>
      <div v-if="!demo && (owner || !wish.private) && !opening" class="sealed-preview" aria-label="信封信息">
        <div><i v-if="hasCustomWrap" v-html="ornament(wish.ornament)" aria-hidden="true"/><strong>{{ locked ? '已密封' : '可拆封' }} · {{ shownLength }}</strong></div>
        <span>{{ wish.private && !wish.paper ? '信纸已加密' : envelopeTheme.name + '信纸' }} · {{ wrapping ? wrapping + '包装' : '信封' }}</span>
        <span v-if="wish.receivedAt">寄于 {{ dateText(wish.receivedAt) }}（{{ zone(wish.receivedAt) }}）</span>
        <span v-if="wish.attachmentCount">图片 {{ wish.attachmentKinds?.image ?? 0 }} · 语音 {{ wish.attachmentKinds?.audio ?? 0 }} · 手写 {{ wish.attachmentKinds?.handwriting ?? 0 }}<template v-if="wish.attachmentKinds?.custom_ornament"> · 自制挂件 {{ wish.attachmentKinds.custom_ornament }}</template></span>
        <span v-if="wish.private && wish.visibleChars != null">字数由寄信人的设备计算</span>
      </div>
      <template v-if="locked && tree.opensAt">
        <small>距离拆信还有</small>
        <time class="until" role="timer">{{ remaining(tree.opensAt, now) }}</time>
        <p class="unlock-date"><span><LockKeyhole /> {{ dateText(tree.opensAt) }}</span> <span>（{{ zone(tree.opensAt) }}）才能拆开</span></p>
        <button type="button" class="minor ics-btn" @click="addCalendarReminder"><CalendarPlus />添加日历提醒</button>
      </template>
      <p v-else-if="!demo && wish.private && !owner"><LockKeyhole /> 这是端到端加密的私密信，树主和已授权的阅读设备可以拆开。</p>
      <p v-else-if="opening" role="status"><LoaderCircle class="loading-disc" /> 正在拆信…</p>
      <template v-else>
        <p v-if="error" role="alert">{{ error }}</p>
        <button class="primary" @click="emit('open')"><MailOpen />{{ error ? '重新拆信' : '拆开祝福' }}</button>
      </template>
    </div>
    <footer v-if="owner" class="reader-footer">
      <button v-if="total > 1" aria-label="上一封" :disabled="index <= 0 || opening" @click="emit('jump', -1)"><ChevronLeft />上一封</button>
      <button class="minor" @click="emit('inbox')"><ArrowLeft />回到信箱</button>
      <button v-if="total > 1" aria-label="下一封" :disabled="index < 0 || index >= total - 1 || opening" @click="emit('jump', 1)">下一封<ChevronRight /></button>
    </footer>
    <button v-else class="primary block" :disabled="!demo && (!verified || !tree.accepting)" @click="emit('compose')">{{ demo ? '我也试挂一个' : tree.accepting ? '我也挂个祝福' : '树主已暂停收信' }}</button>
  </section>
</template>

<style scoped>
.sealed-author{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:6px;overflow-wrap:anywhere}
.sealed-author .lucide{width:24px;height:24px}
.sealed-preview{display:grid;justify-items:center;gap:3px;margin:0 auto 13px;padding-block:9px;max-width:380px;color:inherit;border-block:1px solid #aa915447;font-size:12px;line-height:1.55;animation:open-note .36s ease-out}
.sealed-preview div{display:flex;align-items:center;gap:8px;font-size:15px}
.sealed-preview i{width:30px;display:block;margin:0}.sealed-preview i :deep(svg){display:block;width:100%;height:auto}
@media(prefers-reduced-motion:reduce){.sealed-preview{animation:none}}
.reader .letter.unwrap-stage {
  gap: 14px; padding: 24px 16px; overflow: hidden;
  background: radial-gradient(ellipse at 50% 46%, #fffef6 8%, transparent 68%),
    radial-gradient(#b7894240 .75px, transparent 1px) 0 0 / 12px 12px, #f6ebd4;
  box-shadow: inset 0 0 0 5px #fff8ea, inset 0 0 0 6px #b1854252;
}
.reader .wrap-caption { margin: 0 0 16px; overflow-wrap: anywhere; font-family:var(--serif); }
.reader .unwrap-stage .gift-wrap { margin-bottom: 20px; }
.unwrap-btns { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; }
.ics-btn { margin-top: 8px; display: inline-flex; align-items: center; gap: 6px; font-size: 13px; }
.ics-btn svg { width: 15px; height: 15px; }
.replies-list { margin-top: 14px; padding: 12px; border-radius: 10px; background: rgba(255,250,242,.72); border: 1px solid rgba(139,105,70,.2); }
.replies-list h4 { margin: 0 0 8px; font-size: 13px; color: #3a2d22; }
.reply-card { padding: 8px 10px; border-radius: 8px; background: #fff; border: 1px solid rgba(100,80,60,.16); margin-bottom: 6px; }
.reply-card p { margin: 0 0 4px; font-size: 13px; color: #2b211a; white-space: pre-wrap; }
.reply-card small { font-size: 11px; color: #7a6857; }
.quick-thanks { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 6px; }
.quick-thanks button { font-size: 12px; padding: 4px 9px; }
</style>
