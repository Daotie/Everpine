<script setup lang="ts">
import { confirmAction } from './confirmAction'
import { persona, faces } from './persona'
import { visibleLength, previewFields, type CountMode } from './wishPreview'
import { ref, computed, nextTick, watch, onBeforeUnmount } from 'vue'
import { warnOnLeave } from './leave'
import {
  ArrowLeft, ArrowRight, Shuffle, LockKeyhole, Globe2, Send, Search, X, Maximize2,
  Check, Copy, Paperclip, Gift, FileText, Bold, Italic, Heading1, Quote, List, ListOrdered,
  AlignCenter, Minus, Save, Trash2, EyeOff,
} from 'lucide-vue-next'
import Pine from './Pine.vue'
import WinterSky from './WinterSky.vue'
import LetterPaper from './LetterPaper.vue'
import GiftWrap from './GiftWrap.vue'
import MediaAttach, { type StagedAttachment } from './MediaAttach.vue'
import { groups, names, ornament } from './art'
import { placement, pageOf, pageIds, pageSize } from './pages'
import { type Tree, dateText, serverNow } from './api'
import { opening } from './dates'
import { STATIONERY_THEMES, type StationeryId } from './stationery'
import {
  WRAP_PRESETS, CONTAINER_LABELS, RIBBON_LABELS, ANIMATION_LABELS,
  type WrapId, type WrapCustom, type WrapContainer, type WrapRibbon, type UnwrapAnimation,
} from './wrapping'
import { checkContent } from './contentFilter'
import { listDrafts, saveDraft, deleteDraft, type WishDraft } from './drafts'

export interface ComposeExtras {
  countMode: CountMode
  face: number | null
  wrap: WrapId | null
  wrapCustom: WrapCustom | null
  format: 'plain' | 'rich'
  revealMode: 'immediate' | 'anonymous' | 'on_open' | 'scheduled'
  revealAt: number | null
  attachments: StagedAttachment[]
}

const p = defineProps<{ tree: Tree; busy: boolean; demo: boolean; page: number; expired: boolean }>()
const emit = defineEmits<{
  hang: [
    slot: number,
    ornament: number,
    author: string | null,
    content: string,
    secret: boolean,
    paper: StationeryId,
    encryptPaper: boolean,
    extras: ComposeExtras
  ]
  copyDraft: [text: string]
}>()

const step = ref(0)
const group = ref(0)
const pick = ref(0)
const author = ref('')
const text = ref('')
const secret = ref(true)
const paper = ref<StationeryId>('classic-christmas')
const encryptPaper = ref(true)
const format = ref<'plain' | 'rich'>('plain')
const showRichBar = ref(false)
const showMedia = ref(false)
const showDrafts = ref(false)
const showWrapCustom = ref(false)
const wrapPreset = ref<WrapId | null>(null)
const wrapCustom = ref<WrapCustom>({})
const revealMode = ref<ComposeExtras['revealMode']>(p.demo ? 'immediate' : 'on_open')
const revealDateLocal = ref('')
const countMode = ref<CountMode>('hidden')
const showFace = ref(false)
const signature = computed(() => revealMode.value === 'anonymous' ? '' : author.value.trim())
const revealTime = computed(() => revealMode.value === 'scheduled' && signature.value ? opening('自定义', revealDateLocal.value) : null)
const signatureHint = computed(() => {
  if (!signature.value) return '不显示署名或头像。匿名只影响展示，站点仍会处理寄信记录。'
  if (revealMode.value === 'scheduled') return '到指定时间，访客就能看到署名，即使正文仍未开放。'
  if (revealMode.value === 'on_open' && p.tree.opensAt && p.tree.opensAt > serverNow()) return '到拆信时间，所有能看树的人都能看到署名，无需等树主拆信。'
  return '所有能看树的人都能立即看到署名' + (showFace.value ? '和头像。' : '。')
})
watch([revealMode, signature], () => {
  if (revealMode.value !== 'immediate' || !signature.value) showFace.value = false
}, {flush:'sync'})
const dateError = ref('')
watch([revealTime, revealDateLocal], () => {dateError.value = ''})
const displayedLength = computed(() => visibleLength(previewFields(text.value, format.value, countMode.value, true)))
const stagedAttachments = ref<StagedAttachment[]>([])
const draftId = ref('draft-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6))
const savedDrafts = ref<WishDraft[]>([])
const currentPaper = computed(()=>STATIONERY_THEMES.find(t=>t.id===paper.value) || STATIONERY_THEMES[0])
const draftTree = p.tree.share || 'demo'
if (!p.expired) void listDrafts(draftTree).then(rows=>{ if (!discarded) savedDrafts.value = [...savedDrafts.value,...rows.filter(row=>!savedDrafts.value.some(d=>d.id===row.id))] })
const draftSavedHint = ref('')
const textareaRef = ref<HTMLTextAreaElement>()

const EMOJIS = ['🎄', '❄️', '✨', '🕯️', '🎁', '☃️', '🌟', '💌', '🧣', '☕']

const slot = ref(placement(p.tree.wishes, p.page))
const page = pageOf(slot.value)
const pageNumber = pageIds(p.tree.wishes).filter(id => id < page).length + 1
const zooming = ref(false)
const pendingSlot = ref(slot.value)
const enlargeButton = ref<HTMLButtonElement>()
const live = ref<HTMLElement>()
const chosen = computed(() => (zooming.value ? pendingSlot.value : slot.value))

function place(id: number) {
  if (zooming.value) pendingSlot.value = id
  else slot.value = id
}

async function enlarge() {
  if (p.busy) return
  pendingSlot.value = slot.value
  zooming.value = true
  await nextTick()
  const target = live.value?.querySelector<HTMLButtonElement>('.spot.chosen')
  target?.focus({ preventScroll: true })
  target?.scrollIntoView({ block: 'nearest' })
}

function finishZoom(apply: boolean) {
  if (!zooming.value) return false
  if (apply) slot.value = pendingSlot.value
  zooming.value = false
  void nextTick(() => enlargeButton.value?.focus({ preventScroll: true }))
  return true
}

const hasBody = computed(() => /[^\s\p{Z}\p{Cf}\p{Cc}\p{Mn}\p{Me}\u2800\u3164\uffa0]/u.test(text.value))
const dirty = computed(() => !!(text.value.trim() || author.value.trim() || stagedAttachments.value.length))
warnOnLeave(() => dirty.value)
let transientDraft: string | undefined
let discarded=false, pendingSave=false, revision=0, loadingCopy=false
watch(() => p.expired, lost => {
  if (!lost) return
  discarded = true
  revision++
  zooming.value = false
  clearTimeout(draftTimer)
  // An expired invitation has no draft inbox. Keep the text on screen for copying,
  // but do not leave a new automatic copy under the retired link.
  if (transientDraft === draftId.value) deleteDraft(transientDraft)
  transientDraft = undefined
  draftSavedHint.value = ''
})

// Local auto-save (never syncs private draft plaintext to server)
let draftTimer = 0
let hintTimer = 0
watch([text, author, secret, paper, wrapPreset, wrapCustom, encryptPaper, pick, format, revealMode, revealDateLocal, countMode], () => {
  clearTimeout(draftTimer)
  if (p.demo || p.expired || discarded || loadingCopy) return
  revision++
  pendingSave = true
  draftTimer = window.setTimeout(() => {
    void persistDraft(false)
  }, 320)
},{deep:true,flush:'sync'})

async function persistDraft(manual = true) {
  if (p.expired || discarded || (p.demo&&!manual)) return
  clearTimeout(draftTimer)
  pendingSave = true
  const seq = ++revision, id=draftId.value
  if (!text.value.trim() && !author.value.trim()) {
    const removed = await deleteDraft(id)
    if (seq!==revision) return
    if (!removed) {
      draftSavedHint.value='未能删除本机草稿'
      return false
    }
    pendingSave=false
    savedDrafts.value = savedDrafts.value.filter(d=>d.id!==id)
    draftSavedHint.value=''
    return
  }
  const isNew = !savedDrafts.value.some(d => d.id === draftId.value)
  if (manual) transientDraft = undefined
  else if (isNew) transientDraft = id
  const draft:WishDraft={
    id: draftId.value,
    treeShare: p.tree.share || 'demo',
    treeName: p.tree.nickname || '冬枝',
    ornament: pick.value,
    author: author.value,
    text: text.value,
    format: format.value,
    paper: paper.value,
    wrap: wrapPreset.value || '',
    wrapCustom: {...wrapCustom.value},
    encryptPaper: encryptPaper.value,
    secret: secret.value,
    revealMode: revealMode.value,
    revealDateLocal: revealDateLocal.value,
    countMode: countMode.value,
    updatedAt: Date.now(),
  }
  const saved = await saveDraft(draft)
  if (seq!==revision || discarded) return
  clearTimeout(hintTimer)
  if (!saved) {
    pendingSave=true
    draftSavedHint.value = '本机存储不可用或已满，未保存草稿，请另行备份'
    return false
  }
  pendingSave=false
  savedDrafts.value = [draft,...savedDrafts.value.filter(d=>d.id!==id)]
  draftSavedHint.value = manual ? '已保存至本机草稿箱' : '已自动保存草稿'
  hintTimer = window.setTimeout(() => { if (draftSavedHint.value) draftSavedHint.value = '' }, 2500)
}

async function loadDraft(d: WishDraft) {
  if (pendingSave) {
    if (await persistDraft(false)===false || pendingSave) return
    if (draftId.value===d.id) {
      showDrafts.value=false
      step.value=1
      await nextTick()
      textareaRef.value?.focus()
      return
    }
  }
  if (stagedAttachments.value.length && d.id!==draftId.value) {
    if (!await confirmAction('切换草稿','切换后需要重新添加附件，仍要继续吗？')) return
    stagedAttachments.value.forEach(a=>URL.revokeObjectURL(a.previewUrl))
    stagedAttachments.value=[]
  }
  loadingCopy = true
  revision++
  pendingSave=false
  clearTimeout(draftTimer)
  transientDraft = undefined
  draftId.value = d.id
  pick.value = d.ornament
  author.value = d.author
  text.value = d.text
  format.value = d.format
  paper.value = d.paper as StationeryId
  encryptPaper.value = d.encryptPaper ?? true
  wrapCustom.value = {...d.wrapCustom}
  wrapPreset.value = (d.wrap || null) as WrapId | null
  secret.value = d.secret ?? true
  revealMode.value = d.revealMode ?? 'on_open'
  revealDateLocal.value = d.revealDateLocal ?? ''
  countMode.value = d.countMode ?? 'hidden'
  showFace.value = false
  showRichBar.value = d.format === 'rich'
  showDrafts.value = false
  loadingCopy=false
  step.value=1
  await nextTick()
  textareaRef.value?.focus()
}

async function removeDraft(id: string) {
  if (id === draftId.value) {clearTimeout(draftTimer); pendingSave=false; revision++}
  if (await deleteDraft(id)) savedDrafts.value = savedDrafts.value.filter(d=>d.id!==id)
  else draftSavedHint.value = '未能删除本机草稿'
}

function flushCopy(){if (pendingSave) void persistDraft(false)}
function hide(){if (document.hidden) flushCopy()}
window.addEventListener('pagehide',flushCopy)
document.addEventListener('visibilitychange',hide)
onBeforeUnmount(() => {
  flushCopy()
  revision++
  window.removeEventListener('pagehide',flushCopy)
  document.removeEventListener('visibilitychange',hide)
  clearTimeout(draftTimer)
  clearTimeout(hintTimer)
  stagedAttachments.value.forEach(a => URL.revokeObjectURL(a.previewUrl))
})

async function allowDiscard() {
  if (finishZoom(false)) return false
  if (!dirty.value) return true
  if (!p.demo&&!p.expired && (!pendingSave || await persistDraft(false)!==false) && !stagedAttachments.value.length)
    return await confirmAction('离开草稿', '关闭后可在这棵树的草稿箱里继续写。现在离开吗？')
  return await confirmAction('离开草稿', '关闭后，草稿中未保存的文字和附件会丢失。仍要离开吗？')
}
function sent() {
  discarded=true
  revision++
  clearTimeout(draftTimer)
  deleteDraft(draftId.value)
}
defineExpose({ dirty, allowDiscard, sent })

const search = ref('')
const matches = computed(() => {
  const term = search.value.trim()
  return names.map((_, i) => i).filter(i =>
    term ? names[i].includes(term) || groups[Math.floor(i / 10)].includes(term) : Math.floor(i / 10) === group.value
  )
})
function selectGroup(i: number) {
  search.value = ''
  group.value = i
}

const length = computed(() => Array.from(text.value).length)

const safetyIssue = computed(() => {
  const bodyCheck = checkContent(text.value)
  if (!bodyCheck.ok) return bodyCheck
  const authorCheck = checkContent(signature.value)
  if (!authorCheck.ok) return authorCheck
  return null
})

function update(e: Event) {
  const el = e.target as HTMLTextAreaElement
  if ((e as InputEvent).isComposing) return
  const chars = Array.from(el.value)
  if (chars.length > 300000) el.value = chars.slice(0, 300000).join('')
  text.value = el.value
}

function insertSyntax(before: string, after = '', placeholder = '') {
  format.value = 'rich'
  const el = textareaRef.value
  if (!el) {
    text.value += before + placeholder + after
    return
  }
  const start = el.selectionStart ?? text.value.length
  const end = el.selectionEnd ?? text.value.length
  const selected = text.value.slice(start, end) || placeholder
  text.value = text.value.slice(0, start) + before + selected + after + text.value.slice(end)
  void nextTick(() => {
    el.focus()
    const pos = start + before.length + selected.length + after.length
    el.setSelectionRange(pos, pos)
  })
}

function random() {
  pick.value = (pick.value + 1 + Math.floor(Math.random() * (names.length - 1))) % names.length
  selectGroup(Math.floor(pick.value / 10))
}

const previewAttachments = computed(() =>
  stagedAttachments.value.map(a => ({ id: a.localId, kind: a.kind, url: a.previewUrl, label: a.label, encrypted: secret.value }))
)

async function next() {
  if (zooming.value || p.expired || p.busy) return
  if (step.value === 0) {
    step.value++
    return
  }
  if (!hasBody.value || safetyIssue.value) return
  const revealAt = revealTime.value
  if (revealAt !== null && (!Number.isFinite(revealAt) || !serverNow() || revealAt <= serverNow() || revealAt >= 4102444800)) {
    step.value = 1
    dateError.value = '请选择 2100 年前的未来本地时间，或改成其他署名方式。'
    await nextTick()
    document.querySelector<HTMLInputElement>('.reveal-dt')?.focus()
    return
  }
  if (step.value === 1) {
    step.value++
    return
  }
  if (!p.demo && (!secret.value || signature.value)) {
    const body = secret.value ? '拆信时间到后，树主和已授权的阅读设备可以解密正文和附件。' : '正文和附件不会端到端加密，拆信时间到后所有能看树的人都可阅读。'
    if (!await confirmAction('确认寄出', body + signatureHint.value)) return
    if (p.busy || p.expired || discarded) return
    if (revealAt !== null && revealAt <= serverNow()) {
      step.value = 1
      dateError.value = '署名时间已过，请重新选择。'
      return
    }
  }
  const customClean = Object.keys(wrapCustom.value).length ? { ...wrapCustom.value } : null
  emit(
    'hang',
    slot.value,
    pick.value,
    signature.value || null,
    text.value,
    secret.value,
    paper.value,
    encryptPaper.value,
    {
      face: showFace.value && revealMode.value === 'immediate' && author.value.trim() ? persona.value.face : null,
      countMode: countMode.value,
      wrap: wrapPreset.value,
      wrapCustom: customClean,
      format: format.value,
      revealMode: signature.value ? revealMode.value : 'anonymous',
      revealAt,
      attachments: stagedAttachments.value,
    }
  )
}
</script>

<template>
  <section v-if="expired" class="simple saved-draft">
    <small>WINTER LETTER</small>
    <h2>这封祝福还没寄出</h2>
    <p>原来的入口已失效。请先复制正文，再用树主的新链接投递。新链接无法直接读取旧入口的本机草稿。</p>
    <label v-if="author">发布昵称<input :value="author" readonly @focus="($event.target as HTMLInputElement).select()"></label>
    <label v-if="text">祝福内容<textarea rows="6" readonly :value="text" spellcheck="false" @focus="($event.target as HTMLTextAreaElement).select()"></textarea></label>
    <p v-if="secret && text" class="hint">复制后，私密正文会以明文出现在剪贴板中。</p>
    <button v-if="text" type="button" class="primary block" @click="emit('copyDraft', text)"><Copy />复制正文</button>
  </section>
  <div v-else class="split compose-pane" :class="{ 'branch-zoom': zooming }">
    <div class="live" ref="live">
      <WinterSky :scene="tree.scene" :foreground="tree.foreground" mini />
      <Pine
        :style-id="tree.style"
        :lights="tree.lights"
        :topper="tree.topper"
        :wishes="tree.wishes"
        :page="page"
        preview
        choose
        :selected="chosen"
        :pick="pick"
        @place="place"
      />
      <template v-if="!zooming">
        <button ref="enlargeButton" class="zoom-branch" type="button" @click="enlarge" :disabled="busy"><Maximize2 />放大选枝</button>
        <div class="live-caption">第 {{ pageNumber }} 页 · 点 ＋ 选枝</div>
      </template>
    </div>
    <div v-if="zooming" class="zoom-actions">
      <div class="chosen-position" role="status">
        <i v-html="ornament(pick)" />
        <div><b>第 {{ pageNumber }} 页 · 枝位 {{ (pendingSlot % pageSize) + 1 }}</b><p>点空枝试挂{{ names[pick] }}</p></div>
      </div>
      <div class="actions">
        <button type="button" class="minor" @click="finishZoom(false)">取消</button>
        <button type="button" class="primary" @click="finishZoom(true)">确认位置<Check /></button>
      </div>
    </div>
    <form v-show="!zooming" class="paper" @submit.prevent="next">
      <header>
        <small>{{ demo ? '示例树 · 仅本次可见' : 'WINTER LETTER' }}　0{{ step + 1 }} / 03</small>
        <h2>{{ ['选一个挂件', '写下你的祝福', '预览祝福与包装'][step] }}</h2>
      </header>
      <div class="scroll ornament-picker" v-if="step === 0">
        <button type="button" class="link" v-if="savedDrafts.length" @click="loadDraft(savedDrafts[0])"><FileText/>继续写上次的草稿</button>
        <div class="find-art">
          <Search /><input type="search" aria-label="搜索挂件" :placeholder="'搜索 ' + names.length + ' 款挂件，如奶茶、熊猫'" v-model="search" @keydown.enter.prevent>
          <button type="button" v-if="search" @click="search = ''" aria-label="清空搜索"><X /></button>
        </div>
        <div class="tabs"><button v-for="(s, i) in groups" :key="s" type="button" :aria-pressed="!search.trim() && group === i" @click="selectGroup(i)">{{ s }}</button></div>
        <div class="collection stickers" :key="group + '-' + search">
          <button v-for="(id, index) in matches" :key="id" type="button" :style="{ '--delay': Math.min(index, 9) * 24 + 'ms' }" :aria-pressed="pick === id" @click="pick = id">
            <i v-html="ornament(id)" /><span>{{ names[id] }}</span>
          </button>
        </div>
        <p v-if="!matches.length" class="hint">没找到这个挂件，换个名字或点分类看看吧。</p>
        <div class="pick-info">已选 · {{ names[pick] }}<button type="button" class="link" @click="random"><Shuffle />随机挑一个</button></div>
      </div>
      <div v-else-if="step === 1" class="scroll">
        <div class="compose-tools">
          <button type="button" class="tool-chip" :aria-pressed="showRichBar" @click="showRichBar = !showRichBar"><Bold />排版工具</button>
          <button type="button" class="tool-chip" :aria-pressed="showMedia" @click="showMedia = !showMedia">
            <Paperclip />多媒体{{ stagedAttachments.length ? ` (${stagedAttachments.length})` : '' }}
          </button>
          <button type="button" class="tool-chip" :aria-pressed="showDrafts" @click="showDrafts = !showDrafts">
            <FileText />草稿{{ savedDrafts.length ? ` (${savedDrafts.length})` : '' }}
          </button>
          <button type="button" class="tool-chip" :disabled="!text.trim()" @click="persistDraft(true)"><Save />存草稿</button>
          <span role="status" v-if="draftSavedHint" class="draft-hint">{{ draftSavedHint }}</span>
        </div>

        <label class="paper-choice">
          <span>信纸</span>
          <select v-model="paper" aria-label="祝福信纸">
            <option v-for="theme in STATIONERY_THEMES" :value="theme.id" :key="theme.id">{{ theme.name }}</option>
          </select>
          <svg :key="paper" width="54" height="32" viewBox="0 0 74 42" :style="{background:currentPaper.paper,color:currentPaper.ink}" aria-hidden="true">
            <path :d="currentPaper.mark" transform="translate(38 5)" fill="none" stroke="currentColor"/><path d="M7 12H33M7 21H27M7 30H34" :stroke="currentPaper.trim"/>
          </svg>
        </label>

        <div v-if="showRichBar" class="rich-toolbar" role="toolbar" aria-label="富文本排版">
          <button type="button" title="标题" @click="insertSyntax('# ', '', '冬日标题')"><Heading1 /></button>
          <button type="button" title="粗体" @click="insertSyntax('**', '**', '重点文字')"><Bold /></button>
          <button type="button" title="斜体" @click="insertSyntax('*', '*', '温柔语调')"><Italic /></button>
          <button type="button" title="引用" @click="insertSyntax('> ', '', '引用一句温暖的话')"><Quote /></button>
          <button type="button" title="无序列表" @click="insertSyntax('- ', '', '心愿一')"><List /></button>
          <button type="button" title="有序列表" @click="insertSyntax('1. ', '', '第一件事')"><ListOrdered /></button>
          <button type="button" title="居中对齐" @click="insertSyntax('[center]', '[/center]', '居中落款')"><AlignCenter /></button>
          <button type="button" title="分隔线" @click="insertSyntax('\n---\n')"><Minus /></button>
          <span class="emoji-strip">
            <button v-for="em in EMOJIS" :key="em" type="button" @click="insertSyntax(em)">{{ em }}</button>
          </span>
        </div>

        <div v-if="showDrafts" class="drafts-box">
          <p class="draft-privacy">草稿在此浏览器加密保存 30 天，不含附件。共用设备请在离开前删除草稿。</p>
          <div v-if="savedDrafts.length" class="draft-items">
            <div v-for="d in savedDrafts" :key="d.id" class="draft-row">
              <button type="button" class="draft-load" @click="loadDraft(d)">
                <b>{{ d.text.slice(0, 26) }}{{ d.text.length > 26 ? '…' : '' }}</b>
                <small>{{ d.secret ? '私密' : '公开' }} · {{ new Date(d.updatedAt).toLocaleTimeString('zh-CN', { hour12: false }) }}</small>
              </button>
              <button type="button" class="draft-del" aria-label="删除草稿" @click="removeDraft(d.id)"><Trash2 /></button>
            </div>
          </div>
          <p v-else class="hint">当前树还没有本地草稿。</p>
        </div>

        <p v-if="!demo" class="hint">本机自动保存文字和样式，寄出后删除草稿。附件需重新添加。</p>
        <label>祝福内容 <span>{{ length.toLocaleString('en-US') }} / 300,000{{ format === 'rich' ? ' · 富文本' : '' }}</span>
          <textarea ref="textareaRef" class="writing-sheet" :style="{'--sheet':currentPaper.paper,'--ink':currentPaper.ink,'--trim':currentPaper.trim}" rows="5" :value="text" @input="update" @compositionend="update" placeholder="见字如面，愿你这个冬天……" required spellcheck="false"></textarea>
        </label>

        <MediaAttach v-if="showMedia" v-model:items="stagedAttachments" :secret="secret" />

        <small v-if="text && !hasBody" role="status">请写下祝福，至少输入一个可见字符。</small>
        <div v-if="safetyIssue" class="filter-alert" role="alert">
          <strong>请检查{{ safetyIssue.label }}</strong>
          {{ safetyIssue.message }}
          <small v-if="secret">浏览器会在加密前检查内容，检查时不会上传正文。</small>
          <small v-else>原文还在信纸上，你可以继续编辑。</small>
        </div>

        <label>发布昵称 <span>选填 · 私密信也可显示署名</span><input v-model="author" maxlength="24" autocomplete="off" placeholder="留空匿名发布" :disabled="revealMode === 'anonymous'"></label>
        <button v-if="persona.name && !author && revealMode!=='anonymous'" class="link" type="button" @click="author=persona.name">填入本机昵称</button>

        <div v-if="!demo" class="reveal-row">
          <label class="reveal-label"><EyeOff />署名揭晓方式
            <select v-model="revealMode">
              <option value="immediate">立即显示署名</option>
              <option value="anonymous">始终匿名</option>
              <option value="on_open">到拆信时间显示署名</option>
              <option value="scheduled">指定时间揭晓</option>
            </select>
          </label>
          <input v-if="revealMode === 'scheduled' && signature" type="datetime-local" v-model="revealDateLocal" aria-label="署名揭晓时间" class="reveal-dt" max="2099-12-31T23:59" required>
        </div>
        <p v-if="dateError" role="alert" class="filter-alert">{{dateError}}</p>
        <p v-if="!demo" class="hint">{{signatureHint}}</p>

        <label v-if="!demo && author.trim() && revealMode === 'immediate'" class="check">
          <input type="checkbox" v-model="showFace"><span>随署名公开我的「{{ faces[persona.face] }}」头像</span>
        </label>
        <p v-if="!demo && signature" class="hint">署名会单独保存在服务器上，不随正文加密。</p>
        <div class="options" role="group" aria-label="祝福可见范围">
          <button type="button" :aria-pressed="!secret" @click="secret = false"><Globe2 />公开祝福</button>
          <button type="button" :aria-pressed="secret" @click="secret = true"><LockKeyhole />私密祝福</button>
        </div>
        <p class="hint">
          {{ demo
            ? (secret
              ? '这封信只在当前页面预览。寄给朋友时，私密祝福会加密，树主和已授权的阅读设备可以拆开。'
              : '这封信只在当前页面预览。寄给朋友后，拿到链接的人都能在拆信时间读到公开祝福。')
            : secret
              ? '正文和附件在本机端到端加密。服务器按拆信时间提供密文，树主和已授权的阅读设备用密钥解密。挂件和包装仍对访客可见。'
              : '正文和附件不做端到端加密。拆信时间到后，所有能看树的人都能阅读。' }}
        </p>
        <div v-if="!demo" class="preview-choice">
          <label>拆信前的字数预览
            <select v-model="countMode" aria-label="拆信前的字数预览">
              <option value="exact">显示准确字数</option>
              <option value="range">只显示范围</option>
              <option value="hidden">隐藏字数</option>
            </select>
          </label>
          <p class="hint">{{ countMode === 'hidden' ? '不保存预览字数，也不计入树主的字数统计。' : (secret ? '寄出即同意单独保存字数信息，仅树主可见。' : '所有能看这棵树的人都能看到字数信息。') + '预览为 ' + displayedLength + '。' }}</p>
          <p v-if="countMode !== 'hidden'" class="hint">中英文、空格和换行各计一字。组合表情按所含字符计，排版标记不计入预览。</p>
        </div>
        <label v-if="secret && !demo" class="check">
          <input type="checkbox" v-model="encryptPaper">
          <span>同时加密信纸主题（服务器看不到你选的信纸）</span>
        </label>
      </div>
      <div v-else class="scroll">
        <details class="change-paper">
          <summary>更换信纸 · {{ currentPaper.name }}</summary>
        <div class="stationery-picker" role="group" aria-label="选择祝福信纸主题">
          <button
            v-for="theme in STATIONERY_THEMES"
            :key="theme.id"
            type="button"
            class="stationery-card"
            :aria-pressed="paper === theme.id"
            @click="paper = theme.id"
          >
            <i class="stationery-swatch" :style="{ '--sw-paper': theme.paper, '--sw-ink': theme.ink, '--sw-trim': theme.trim }" aria-hidden="true" />
            <span>
              <b>{{ theme.name }}</b>
              <small>{{ theme.subtitle }}</small>
            </span>
          </button>
        </div>

        </details>

        <div class="wrap-section">
          <div class="wrap-head">
            <span><Gift /> 礼物包装（{{ WRAP_PRESETS.length }} 款预设）</span>
            <button type="button" class="link" @click="showWrapCustom = !showWrapCustom">{{ showWrapCustom ? '收起配色定制' : '自定义包装元素' }}</button>
          </div>
          <div class="wrap-grid" role="group" aria-label="选择礼物包装">
            <button type="button" class="wrap-pill" :aria-pressed="wrapPreset === null" @click="wrapPreset = null">
              <i style="background:#f5efe0;border-color:#c6a87c" />
              <span>默认信封</span>
            </button>
            <button
              v-for="wp in WRAP_PRESETS"
              :key="wp.id"
              type="button"
              class="wrap-pill"
              :aria-pressed="wrapPreset === wp.id"
              @click="wrapPreset = wp.id"
            >
              <i :style="{ background: wp.primary, borderColor: wp.ribbonColor }" />
              <span>{{ wp.name }}</span>
            </button>
          </div>
          <div v-if="showWrapCustom && wrapPreset" class="wrap-custom-row">
            <label>容器
              <select :value="wrapCustom.container || ''" @change="wrapCustom.container = (($event.target as HTMLSelectElement).value || undefined) as WrapContainer | undefined">
                <option value="">跟随预设</option>
                <option v-for="(lbl, k) in CONTAINER_LABELS" :key="k" :value="k">{{ lbl }}</option>
              </select>
            </label>
            <label>丝带
              <select :value="wrapCustom.ribbon || ''" @change="wrapCustom.ribbon = (($event.target as HTMLSelectElement).value || undefined) as WrapRibbon | undefined">
                <option value="">跟随预设</option>
                <option v-for="(lbl, k) in RIBBON_LABELS" :key="k" :value="k">{{ lbl }}</option>
              </select>
            </label>
            <label>拆封动画
              <select :value="wrapCustom.animation || ''" @change="wrapCustom.animation = (($event.target as HTMLSelectElement).value || undefined) as UnwrapAnimation | undefined">
                <option value="">跟随预设</option>
                <option v-for="(lbl, k) in ANIMATION_LABELS" :key="k" :value="k">{{ lbl }}</option>
              </select>
            </label>
            <button type="button" class="link" @click="wrapCustom = {}">恢复预设</button>
          </div>
          <GiftWrap v-if="wrapPreset" :wrap-id="wrapPreset" :custom="wrapCustom" compact />
        </div>

        <p v-if="!demo" class="hint">{{ secret ? '树主和已授权的阅读设备可读' : '拆信时间到后正文公开' }} · {{ displayedLength }}。{{signatureHint}}<template v-if="revealTime"> {{dateText(revealTime)}}</template></p>
        <h3 class="letter-to">致 {{ tree.nickname || '匿名朋友' }}</h3>
        <LetterPaper :ornament-id="pick" :paper="paper" :author="signature || '匿名朋友'" :body="text" :format="format" :attachments="previewAttachments" preview />
        <p class="hint">
          {{ demo
            ? '体验留言，仅本次可见'
            : (secret ? '私密祝福（端到端加密' + (encryptPaper ? ' · 含信纸' : '') + '）' : '公开祝福') + ' · ' + dateText(tree.opensAt) }}
          · {{ names[pick] }}
        </p>
      </div>
      <footer class="actions">
        <button v-if="step" class="minor" type="button" :disabled="busy" @click="step--"><ArrowLeft />上一步</button>
        <button class="primary" :disabled="busy || (step > 0 && (!hasBody || !!safetyIssue)) || slot === undefined">
          {{ busy ? '正在挂上…' : ['写祝福', '预览祝福', demo ? '试挂到示例树' : '确认挂上'][step] }}
          <component :is="step === 2 ? Send : ArrowRight" />
        </button>
      </footer>
    </form>
  </div>
</template>

<style scoped>
.paper .paper-choice{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:8px 0}
.paper-choice select{width:auto;max-width:60%;margin:0;border:1px solid var(--line);border-radius:999px;background:#fff9;padding:8px 14px;color:inherit}
.paper-choice svg{border-radius:4px;box-shadow:0 2px 6px #30190626;animation:swatch-turn .35s ease both}
.paper textarea.writing-sheet { color:var(--ink);background:var(--sheet);border-color:var(--trim);transition:color .26s,background-color .26s,border-color .26s }
.paper textarea.writing-sheet::placeholder{color:inherit;opacity:.72}
@keyframes swatch-turn{from{transform:perspective(120px) rotateY(-46deg);opacity:.2}}
@media(prefers-reduced-motion:reduce){.paper-choice svg{animation:none}}
.preview-choice{padding-block:3px 8px}
.change-paper summary{cursor:pointer;padding:12px 0;font-weight:600;color:#285850}
.preview-choice label{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px}
.preview-choice select{width:auto;max-width:100%;margin:0;padding:7px 14px;border:1px solid var(--line);border-radius:999px;color:inherit;background:rgba(255,255,255,.55)}
.preview-choice .hint{margin:.35em 0;line-height:1.55}
.compose-tools { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-bottom: 8px; }
.tool-chip { display: inline-flex; align-items: center; gap: 4px; padding: 4px 9px; border-radius: 7px; border: 1px solid rgba(110,88,65,.24); background: rgba(255,252,246,.82); color: #3a2d22; font-size: 12px; cursor: pointer; }
.tool-chip[aria-pressed="true"] { background: #1e4234; color: #fff; border-color: #1e4234; }
.tool-chip svg { width: 13px; height: 13px; }
.draft-hint { font-size: 11px; color: #1d5d3f; margin-left: auto; }
.rich-toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; padding: 6px 8px; margin-bottom: 8px; border-radius: 8px; background: rgba(255,250,242,.9); border: 1px solid rgba(139,105,70,.22); }
.rich-toolbar button { display: inline-flex; align-items: center; justify-content: center; width: 26px; height: 26px; border-radius: 5px; border: 1px solid rgba(100,80,60,.18); background: #fff; color: #3a2d22; cursor: pointer; padding: 0; font-size: 13px; }
.rich-toolbar button svg { width: 13px; height: 13px; }
.emoji-strip { display: inline-flex; gap: 2px; margin-left: 4px; flex-wrap: wrap; }
.drafts-box { padding: 8px 10px; margin-bottom: 8px; border-radius: 8px; background: rgba(255,250,242,.9); border: 1px solid rgba(139,105,70,.22); }
.draft-privacy { margin: 0 0 6px; font-size: 11px; color: #6e5947; }
.draft-items { display: flex; flex-direction: column; gap: 5px; }
.draft-row { display: flex; align-items: center; gap: 6px; }
.draft-load { flex: 1; text-align: left; padding: 6px 8px; border-radius: 6px; border: 1px solid rgba(100,80,60,.16); background: #fff; color: #2b211a; cursor: pointer; display: flex; justify-content: space-between; gap: 8px; font-size: 12px; }
.draft-load small { color: #7a6857; font-size: 11px; white-space: nowrap; }
.draft-del { border: none; background: transparent; color: #a33329; cursor: pointer; padding: 4px; }
.draft-del svg { width: 14px; height: 14px; }
.reveal-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 6px 0; }
.reveal-label { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: #4a3b2e; margin: 0; }
.reveal-label svg { width: 13px; height: 13px; }
.reveal-label select, .reveal-dt { width: auto; padding: 4px 8px; font-size: 12px; border-radius: 6px; border: 1px solid rgba(100,80,60,.25); background: #fff; color: #2b211a; margin: 0; }
.wrap-section { margin: 12px 0; padding: 10px; border-radius: 10px; background: rgba(255,250,242,.72); border: 1px solid rgba(139,105,70,.22); display: flex; flex-direction: column; gap: 8px; }
.wrap-head { display: flex; align-items: center; justify-content: space-between; font-size: 12px; font-weight: 600; color: #3b2d20; }
.wrap-head span { display: inline-flex; align-items: center; gap: 5px; }
.wrap-head svg { width: 14px; height: 14px; }
.wrap-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(96px, 1fr)); gap: 5px; }
.wrap-pill { display: flex; align-items: center; gap: 5px; padding: 5px 7px; border-radius: 7px; border: 1px solid rgba(100,80,60,.22); background: #fff; color: #3a2d22; font-size: 11px; cursor: pointer; text-align: left; }
.wrap-pill i { width: 12px; height: 12px; border-radius: 3px; border: 2px solid; flex-shrink: 0; }
.wrap-pill[aria-pressed="true"] { border-color: #9e2622; background: #fff5f3; font-weight: 600; }
.wrap-custom-row { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; font-size: 11px; color: #4a3b2e; }
.wrap-custom-row label { display: inline-flex; align-items: center; gap: 4px; margin: 0; }
.wrap-custom-row input[type="color"] { width: 26px; height: 22px; padding: 1px; border: 1px solid rgba(100,80,60,.25); border-radius: 4px; }
</style>
