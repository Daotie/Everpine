<script setup lang="ts">
import AlertLink from "./AlertLink.vue"
defineProps<{cards:{key:import("./api").Keys;name:string}[]}>()
import { confirmAction } from './confirmAction'
import { useAutoDraft, eraseDraft, writeDraft, readDraft } from './autoDraft'
import { computed, onMounted, onBeforeUnmount, ref, nextTick } from 'vue'
import { ArrowLeft, ArrowRight, Hourglass, LockKeyhole, Globe2, CalendarPlus, Trash2, Pencil, MailOpen, Copy, KeyRound, Share2, Check } from 'lucide-vue-next'
import { request, dateText, serverNow, sampleClock } from './api'
import { cue } from './audioEngine'
import { opening, remaining, zone } from './dates'
import { STATIONERY_THEMES, type StationeryId } from './stationery'
import { WRAP_PRESETS, type WrapId } from './wrapping'
import { chooseCalendar, rememberEvent } from './reminders'
import { checkContent } from './contentFilter'
import LetterPaper from './LetterPaper.vue'
import GiftWrap from './GiftWrap.vue'
import LetterRitual from './keepsakes/LetterRitual.vue'
import {
  auth, changeSaved, create, encodeLetter, labels, ownerCard, readOwned, readSaved,
  readingCode, receive, restore, sharePattern, storageKey, type Capsule, type Kind, type Saved,
} from './keepsakes/capsules'
import './keepsakes/keepsakes.css'

const emit = defineEmits<{ home: [] }>()
const steps = ['写信', '选信纸', '选包装', '时间与隐私', '预览']
const kind = ref<Kind>('new_year_wish')
const author = ref(''), recipient = ref(''), body = ref(''), note = ref('')
const paper = ref<StationeryId>('classic-christmas'), wrap = ref<WrapId>('deep-starry')
const isPrivate = ref(true)
const presets = ['平安夜', '元旦', '一年后', '自定义'] as const
const preset = ref<typeof presets[number]>('元旦')
const custom = ref('')
const step = ref(0), busy = ref(false), now = ref(serverNow())
const saved = ref<Saved[]>([]), shared = ref<Capsule>(), active = ref<Capsule>()
const openedBody = ref(''), editing = ref<Saved>(), editText = ref(''), rewrite = ref(false)
const notice = ref(''), error = ref(''), storageError = ref('')
const reader = ref(''), recovery = ref(''), manual = ref(''), showRestore = ref(false)
const ritual = ref<{ cap: Capsule; opening: boolean }>()
const feedback = ref<HTMLElement>(), stage = ref<HTMLElement>()
const sharedId = new URLSearchParams(location.search).get('c')
const composeDraft = useAutoDraft(sharedId===null ? 'capsule:new' : '', () => ({
  author:author.value, recipient:recipient.value, body:body.value, note:note.value,
  kind:kind.value, paper:paper.value, wrap:wrap.value, private:isPrivate.value,
  preset:preset.value, custom:custom.value,
}), d => {
  author.value=d.author; recipient.value=d.recipient; body.value=d.body; note.value=d.note
  kind.value=d.kind; paper.value=d.paper; wrap.value=d.wrap; isPrivate.value=d.private
  preset.value=d.preset; custom.value=d.custom
}, {empty:d=>!d.body&&!d.author&&!d.recipient&&!d.note})
const draftHint = composeDraft.status
// Only the sending browser retains an editing copy. The scheduled envelope
// always stays on the server until release, even for the owner.
function editKey(cap:Saved) { return 'capsule:copy:'+cap.id+':'+cap.publicKey }
const changes = useAutoDraft(()=>editing.value?'capsule:changes:'+editing.value.id:'',
  ()=>({text:editText.value}), d=>{editText.value=d.text}, {empty:d=>!d.text, expires:()=>editing.value?editing.value.opensAt*1000:undefined})
const editHint = changes.status
async function keepCopy(cap:Saved,text:string) {
  try { await writeDraft(editKey(cap), text, cap.opensAt*1000) }
  catch {
    await eraseDraft(editKey(cap)).catch(()=>{})
    storageError.value='信已封存，但本机未能保存编辑副本。到期前只能重新填写全文。'
  }
}
async function discardComposition() {
  if (!await confirmAction('删除草稿','删除这封还没封存的信和本机草稿？')) return
  body.value = note.value = author.value = recipient.value = custom.value = ''
  step.value = 0
  await composeDraft.clear()
}
const owner = computed(() => saved.value.find(c => c.id === active.value?.id))
const startedAt = ref(serverNow())
const opensAt = computed(() => {
  if (!now.value) return 0
  if (preset.value !== '一年后') return opening(preset.value, custom.value, new Date(now.value*1000))!
  const nextYear = new Date((startedAt.value || now.value)*1000)
  nextYear.setFullYear(nextYear.getFullYear()+1)
  return Math.floor(nextYear.getTime()/1000)
})
const count = computed(() => Array.from(body.value).length)
const hints = {
  new_year_wish: '到期后回来看看，可以记下心愿是否实现。',
  future_self: '写给未来的自己。请保留本机凭据，到期后回来拆信。',
  future_friend: '封存后把链接发给好友。私密信还需要通过另一条渠道发送阅读码。',
}
function problem(text: string) {
  if (!text.trim()) return '请先写下正文。'
  if (Array.from(text).length > 300000) return '正文最多 300,000 字。'
  return checkContent(text).message || ''
}
async function go(n: number) {
  if (busy.value) return
  error.value = notice.value = manual.value = ''
  if (n > step.value) {
    error.value = problem(body.value)
    if (!error.value && n===4 && !now.value) {
      busy.value=true
      try { await calibrate() } finally { busy.value=false }
      if(!now.value) error.value='暂时无法核对时间。草稿会保留，请联网后再点下一步。'
    }
    if (!error.value && n === 4 && (!opensAt.value || opensAt.value <= now.value || opensAt.value > 4102444799)) {
      error.value = '请选择有效的未来时间，最晚可选至 2099 年。'
    }
    if (error.value) { focusFeedback(); return }
  }
  step.value = n
  cue('page')
  nextTick(() => stage.value?.focus({ preventScroll: true }))
}
function focusFeedback() {
  nextTick(() => feedback.value?.scrollIntoView({ block: 'nearest' }))
}
async function run(task: () => Promise<void>) {
  if (busy.value) return
  busy.value = true
  error.value = notice.value = manual.value = ''
  try { await task() }
  catch (e) {
    error.value = e instanceof Error && !(e instanceof DOMException) ? e.message : '操作未完成，请核对密钥与浏览器权限。'
  } finally { busy.value = false; if (error.value || notice.value || manual.value) focusFeedback() }
}
function reload() {
  try {
    saved.value = readSaved()
    if (active.value && !shared.value && !owner.value) closeReader()
  } catch { storageError.value = '无法读取本机胶囊，请检查浏览器存储权限并备份已有凭据。' }
}
async function save(cap: Saved, remove = false) {
  try {
    saved.value = await changeSaved(cap.id, remove ? null : cap)
  } catch {
    saved.value = [...(remove ? [] : [cap]), ...saved.value.filter(s => s.id !== cap.id)]
    storageError.value = remove ? '本机存储无法更新，刷新后可能仍看到旧记录。' : '此页仅临时保存，请立即复制恢复凭据，离开后可能无法再开启。'
  }
}
function seal() {
  if (step.value < 4) return go(step.value + 1)
  void run(async () => {
    const invalid = problem(body.value)
    if (invalid) throw new Error(invalid)
    if (!opensAt.value || opensAt.value <= now.value) throw new Error('请返回上一步，重新设置开启时间。')
    const cap = await create({
      kind: kind.value, author: author.value.trim() || null, recipientLabel: recipient.value.trim() || null,
      paper: paper.value, wrap: wrap.value, private: isPrivate.value, opensAt: opensAt.value,
    }, body.value)
    cap.note = note.value.trim()
    if(cap.kind!=='future_friend') rememberEvent(cap.kind==='new_year_wish'?'wish':'capsule',cap.opensAt)
    await save(cap)
    await keepCopy(cap,body.value)
    body.value = note.value = author.value = recipient.value = ''
    await composeDraft.clear()
    step.value = 0
    notice.value = '时间胶囊已封存。请单独保管恢复凭据。'
    ritual.value = { cap, opening: false }
  })
}
function closeReader() {
  active.value = undefined
  openedBody.value = reader.value = ''
}
function open(cap: Capsule, mine?: Saved) {
  void run(async () => {
    const text = mine ? await readOwned(mine) : await receive(cap, reader.value)
    if (mine && !mine.opened) await save({ ...mine, opened: true })
    reader.value = ''
    active.value = cap
    openedBody.value = text
    ritual.value = { cap, opening: true }
  })
}
function finish() {
  ritual.value = undefined
  nextTick(() => document.getElementById(active.value ? 'cap-reader' : 'cap-list')?.scrollIntoView({ block: 'start' }))
}
function beginEdit(cap:Saved) {
  void run(async()=>{
    if (editing.value?.id===cap.id) return
    if (editing.value && !await changes.flush()) throw Error('当前修改还没保存，请先备份。')
    const copy = await readDraft<string>(editKey(cap)).catch(()=>undefined)
    // Switch the storage key first. Otherwise the synchronous watcher queues
    // the next letter as an edit to the previously opened one.
    editing.value = cap
    editText.value = copy ?? ''
    rewrite.value = copy === undefined
    await nextTick()
    document.getElementById('cap-revise')?.focus()
  })
}
async function closeEdit() {
  if (!await changes.flush() && !await confirmAction('放弃修改','未能保存这次修改。仍要关闭吗？')) return
  editing.value = undefined
  editText.value = ''
}
function edit(cap: Saved) {
  void run(async () => {
    const invalid = problem(editText.value)
    if (invalid) throw new Error(invalid)
    if (rewrite.value && !await confirmAction('替换原信','本机没有原文。保存后将用现在的内容替换整封信，仍要继续吗？')) return
    const text = editText.value
    const result = await request<Capsule>('capsules/mine/' + cap.id, 'PATCH', await encodeLetter(cap, text), auth(cap))
    if (result.id!==cap.id || result.publicKey!==cap.publicKey || result.private!==cap.private)
      throw Error('胶囊信息不一致，请检查本机恢复凭据。')
    await save({ ...cap, ...result })
    await keepCopy(cap,text)
    await changes.clear()
    editing.value = undefined
    editText.value = ''
    notice.value = '已更新封存中的正文。'
  })
}
async function withdraw(cap: Saved) {
  if (!await confirmAction('撤回信件', '撤回后，服务器将清空这封信，已分享的链接也会失效。确定撤回？')) return
  void run(async () => {
    await request('capsules/mine/' + cap.id, 'DELETE', undefined, auth(cap))
    await save(cap, true)
    if(!saved.value.some(item=>item.kind===cap.kind && item.opensAt===cap.opensAt)) rememberEvent(cap.kind==="future_friend"?"friend":cap.kind==="new_year_wish"?"wish":"capsule",cap.opensAt,true)
    if (active.value?.id === cap.id) closeReader()
    if (editing.value?.id === cap.id) { await changes.clear(); editing.value = undefined; editText.value = '' }
    try { await eraseDraft(editKey(cap)); await eraseDraft('capsule:changes:'+cap.id) }
    catch { storageError.value='胶囊已撤回，未能清除本机编辑副本。请在隐私设置中清除草稿。' }
    notice.value = '时间胶囊已撤回，正文已清空。'
  })
}
function importCard() {
  void run(async () => {
    const cap = await restore(recovery.value)
    await save({ ...saved.value.find(c => c.id === cap.id), ...cap })
    showRestore.value = false
    recovery.value = ''
    notice.value = '已在本机恢复胶囊。'
  })
}
async function copy(cap: Saved, what: 'link' | 'code' | 'owner') {
  if (what === 'owner' && !await confirmAction('复制恢复凭据', '此凭据可管理并读取这封信，仅供自己恢复。请保管好剪贴板内容，不要发给好友。')) return
  void run(async () => {
    const value = what === 'owner' ? ownerCard(cap) : what === 'code' ? await readingCode(cap.secret) : location.origin + '/capsules?c=' + cap.share
    try {
      await navigator.clipboard.writeText(value)
      notice.value = what === 'code' ? '已复制阅读码，请与链接分开发送。' : what === 'link' ? '已复制收信链接。' : '已复制恢复凭据，请勿分享。'
    } catch { manual.value = value; notice.value = '无法访问剪贴板，请手动复制并妥善保管。' }
  })
}
function calendar(cap: Capsule) {
  chooseCalendar(cap.kind==='future_friend'?'friend':cap.kind==='new_year_wish'?'wish':'capsule',cap.opensAt)
}
let timer: number
let clockRequest:Promise<void>|undefined
async function calibrate() {
  if(document.hidden)return
  if(clockRequest)return clockRequest
  clockRequest=request('health').then(()=>{
    now.value=serverNow()
    startedAt.value ||= now.value
  }).catch(()=>{now.value=serverNow()}).finally(()=>{clockRequest=undefined})
  return clockRequest
}
function sync(event: StorageEvent) { if (!event.key || event.key === storageKey) reload() }
function protect(e: BeforeUnloadEvent) {
  if ([draftHint.value,editHint.value].some(s=>s==='正在保存…'||s.startsWith('未能')) || busy.value) { e.preventDefault(); e.returnValue = true }
}
async function home() {
  if (busy.value) return
  const saved = await Promise.all([composeDraft.flush(),changes.flush()])
  if (saved.every(Boolean) || await confirmAction('离开时间胶囊', '未能保存本机草稿，仍要离开吗？')) emit('home')
}
onMounted(() => {
  reload()
  void calibrate()
  document.addEventListener('visibilitychange',calibrate)
  window.addEventListener('online',calibrate)
  timer = window.setInterval(() => { now.value = serverNow() }, 1000)
  window.addEventListener('storage', sync)
  window.addEventListener('beforeunload', protect)
  if (sharedId !== null) void run(async () => {
    if (!sharePattern.test(sharedId)) throw new Error('这条收信链接不完整。')
    shared.value = await request<Capsule>('capsules/' + sharedId)
    if (shared.value.now) sampleClock(shared.value.now)
    now.value=serverNow()
  })
})
onBeforeUnmount(() => {
  clearInterval(timer)
  document.removeEventListener('visibilitychange',calibrate)
  window.removeEventListener('online',calibrate)
  window.removeEventListener('storage', sync)
  window.removeEventListener('beforeunload', protect)
})
</script>
<template>
  <div class="keepsakes capsules-page">
    <header class="ks-head">
      <button :disabled="busy" @click="home"><ArrowLeft /> 返回冬枝</button>
      <strong><Hourglass/>时间胶囊</strong>
      <a v-if="sharedId !== null" href="/capsules">写一封信</a>
      <button v-else @click="showRestore = !showRestore; recovery = ''"><KeyRound/>恢复胶囊</button>
    </header>
    <main>
      <form v-if="showRestore" class="ks-row" @submit.prevent="importCard">
        <input aria-label="胶囊恢复凭据" v-model="recovery" autocomplete="off" type="password" placeholder="粘贴 EC1 恢复凭据，仅在自己的设备使用" required />
        <button :disabled="busy" class="ks-main">恢复到本机</button>
      </form>
      <div ref="feedback" aria-live="polite">
        <p v-if="storageError" class="ks-error">{{ storageError }}</p>
        <p v-if="error" class="ks-error" role="alert">{{ error }}</p>
        <p v-if="notice" class="ks-notice">{{ notice }}</p>
        <div v-if="manual" class="ks-row"><input readonly aria-label="手动复制" :value="manual" @focus="($event.target as HTMLInputElement).select()"/><button @click="manual = ''">隐藏</button></div>
      </div>
      <section id="cap-reader" v-if="active && openedBody && !ritual" class="cap-reader">
        <LetterPaper :ornament-id="0" :paper="active.paper" :author="active.author || '匿名朋友'" :body="openedBody" />
        <div v-if="owner?.kind === 'new_year_wish'" class="ks-row">
          <span>这份心愿怎么样了？</span>
          <button :aria-pressed="owner.review==='done'" @click="save({ ...owner, review:'done' })">已实现</button>
          <button :aria-pressed="owner.review==='ongoing'" @click="save({ ...owner, review:'ongoing' })">继续努力</button>
        </div>
        <button @click="closeReader">收起信件</button>
      </section>
      <section v-if="sharedId !== null && !active" class="cap-incoming">
        <template v-if="shared">
          <GiftWrap :wrap-id="shared.wrap"/>
          <h1>{{ shared.recipientLabel || '给未来的你' }}</h1>
          <p>来自{{ shared.author || '匿名朋友' }} · {{ dateText(shared.opensAt) }} {{ zone(shared.opensAt) }}</p>
          <p v-if="!now">正在核对拆封时间…</p>
          <p v-else-if="shared.opensAt > now">距离拆封还有 {{ remaining(shared.opensAt, now) }}</p>
          <p v-if="shared.private && !shared.hasDelivery">这封私密胶囊仅限寄件人开启。</p>
          <form v-else @submit.prevent="open(shared)">
            <label v-if="shared.private">阅读码<input v-model="reader" type="password" autocomplete="off" required placeholder="输入寄件人另发的 ER1 阅读码" /></label>
            <div class="ks-row">
              <button :disabled="busy || !now || shared.opensAt>now" class="ks-main"><MailOpen/>拆开来信</button>
              <button type="button" @click="calendar(shared)"><CalendarPlus/>日历提醒</button>
            </div>
          </form>
        </template>
        <p v-else-if="busy">正在查找来信…</p>
        <button v-else @click="home">返回首页</button>
      </section>
      <div v-if="sharedId === null" class="cap-spread">
        <form class="cap-desk" @submit.prevent="seal">
          <h1>封存一封给未来的信</h1>
          <div class="ks-row" v-if="draftHint || body || recipient || note || author">
            <small role="status">{{ draftHint }}</small>
            <button type="button" :disabled="busy" @click="discardComposition"><Trash2/>删除草稿</button>
          </div>
          <ol class="cap-steps"><li v-for="(label,i) in steps" :key="label" :aria-current="step===i?'step':undefined" :class="{ complete: i < step }">{{ label }}</li></ol>
          <fieldset :disabled="busy" :key="step" ref="stage" tabindex="-1" :aria-label="steps[step]">
            <template v-if="step===0">
              <div class="cap-choice" role="group" aria-label="信件类型">
                <button v-for="(label,id) in labels" :key="id" type="button" :aria-pressed="kind===id" @click="kind=id; preset=id==='new_year_wish'?'元旦':'平安夜'">{{ label }}</button>
              </div>
              <p :key="kind" class="cap-hint">{{ hints[kind] }}</p>
              <div class="cap-paper">
                <input v-model="recipient" aria-label="收件对象" maxlength="32" :placeholder="kind==='future_friend'?'写给谁（可选）':'给这封信起个名字（可选）'">
                <textarea v-model="body" aria-label="信件正文" :placeholder="kind==='new_year_wish'?'新的一年，我希望……':'有些话，想留到那天再说……'" rows="5" spellcheck="false"/>
                <div class="ks-row"><span>{{ count.toLocaleString() }} / 300,000</span><input aria-label="署名" v-model="author" maxlength="24" placeholder="署名（留空显示匿名朋友）"></div>
              </div>
            </template>
            <template v-else-if="step===1">
              <LetterPaper :key="paper" preview :paper="paper" :author="author" :ornament-id="0" :body="body"/>
              <div class="samples" aria-label="选择信纸">
                <button type="button" v-for="t in STATIONERY_THEMES" :key="t.id" :aria-pressed="paper===t.id" @click="paper=t.id; cue('page')">
                  <svg viewBox="0 0 74 42" :style="{ background:t.paper, color:t.ink }" aria-hidden="true">
                    <path :d="t.mark" transform="translate(38 5)" fill="none" stroke="currentColor"/><path d="M7 12H33M7 21H27M7 30H34" :stroke="t.trim"/>
                  </svg>{{ t.name.replace('信纸','') }}
                </button>
              </div>
            </template>
            <div class="samples wraps" v-else-if="step===2" aria-label="选择包装">
              <button v-for="w in WRAP_PRESETS" type="button" :key="w.id" :aria-pressed="wrap===w.id" @click="wrap=w.id; cue('ribbon')">
                <GiftWrap :wrap-id="w.id" compact />{{ w.name }}
              </button>
            </div>
            <template v-else-if="step===3">
              <h2>什么时候拆封？</h2>
              <div class="cap-choice">
                <button type="button" v-for="p in presets" :key="p" :aria-pressed="preset===p" @click="preset=p">{{ p }}</button>
              </div>
              <input v-if="preset==='自定义'" aria-label="自定义开启时间" type="datetime-local" v-model="custom" required />
              <p v-if="!now" role="status">正在核对开启时间…</p>
              <p v-else-if="opensAt">{{ dateText(opensAt) }} · {{ zone(opensAt) }}</p>
              <div class="cap-choice">
                <button type="button" :aria-pressed="isPrivate" @click="isPrivate=true"><LockKeyhole/>私密</button>
                <button type="button" :aria-pressed="!isPrivate" @click="isPrivate=false"><Globe2/>公开</button>
              </div>
              <p>由服务器按时开放。{{ isPrivate ? (kind==='future_friend'?'正文在本机加密，好友还需要单独的阅读码。':'正文在本机加密，请保管好恢复凭据。'):'正文以明文存放，到期后持链接者均可阅读。' }}署名和收件对象不加密，拿到链接的人在拆信前也能看到。</p>
              <label>提醒备忘（仅存本机）<input v-model="note" maxlength="120" placeholder="例如，和那年跨年的朋友一起拆封"></label>
            </template>
            <template v-else>
              <div class="ks-row"><GiftWrap :key="wrap" :wrap-id="wrap" compact/><div><h2>{{ recipient || labels[kind] }}</h2><p>{{ isPrivate?'私密':'公开' }} · {{ dateText(opensAt) }} {{ zone(opensAt) }}</p></div></div>
              <LetterPaper preview :ornament-id="0" :paper="paper" :author="author" :body="body"/>
              <p>封存后不能改时间。管理凭据和加密编辑副本会保存在此浏览器，拆信前可在这里续写。请勿在共用设备上保存。</p>
            </template>
          </fieldset>
          <div class="ks-row cap-next">
            <button type="button" v-if="step" @click="go(step-1)" :disabled="busy"><ArrowLeft/>上一步</button>
            <button class="ks-main" type="submit" :disabled="busy || (step===0 && (!body.trim() || count>300000))">{{ busy ? '处理中…' : step===4 ? '封存时间胶囊' : '下一步 · '+steps[step+1] }}<ArrowRight/></button>
          </div>
        </form>
        <section id="cap-list">
          <h2>我的胶囊 <span>{{ saved.length }}</span></h2>
          <div v-if="!saved.length" class="cap-empty"><img src="/capsule.webp" alt="" /><p>第一封信会保存在这里。<br>约定的日子到来前，可以修改或撤回。</p></div>
          <article v-for="cap in saved" :key="cap.id" class="cap-item">
            <div class="ks-row">
              <GiftWrap :wrap-id="cap.wrap" compact/>
              <div><p>{{ labels[cap.kind] }} · {{ cap.private?'私密':'公开' }}</p>
                <h3>{{ cap.recipientLabel || cap.author || '匿名朋友' }}</h3>
                <p>{{ dateText(cap.opensAt) }} 开启</p>
              </div>
            </div>
            <p v-if="cap.note">{{ cap.note }}</p>
            <p v-if="cap.opensAt <= now && !cap.opened" role="status" class="ks-notice">{{ cap.kind==='new_year_wish'?'可以回顾当年的心愿了。':'你有一封到期的信。' }}</p>
            <p v-if="cap.review">{{ cap.review==='done'?'心愿已实现':'还在努力中' }}</p>
            <div class="ks-row">
              <button :disabled="busy || !now || cap.opensAt>now" @click="open(cap, cap)"><MailOpen/>{{ cap.opensAt>now?'尚未到期':'拆开信件' }}</button>
              <button @click="calendar(cap)"><CalendarPlus/>日历提醒</button>
              <button v-if="!cap.private || cap.hasDelivery" @click="copy(cap, 'link')"><Share2/>复制收信链接</button>
              <button v-if="cap.hasDelivery" @click="copy(cap,'code')"><Copy/>复制阅读码</button>
            </div>
            <p v-if="cap.hasDelivery">请通过不同渠道分开发送链接和阅读码。</p>
            <p v-else-if="cap.private && cap.kind==='future_friend'">旧版仅本人可读。到期前可重写正文，启用好友阅读码。</p>
            <div class="ks-row">
              <AlertLink v-if="cap.opensAt>now" :cards="cards" kind="capsule" :id="cap.id" :proof="cap.token"/>
              <button @click="copy(cap,'owner')"><KeyRound/>恢复凭据</button>
              <button v-if="cap.opensAt>now" :disabled="busy" @click="beginEdit(cap)"><Pencil/>修改</button>
              <button :disabled="busy" @click="withdraw(cap)" class="danger"><Trash2/>撤回</button>
            </div>
            <form class="cap-revise" v-if="editing?.id===cap.id" @submit.prevent="edit(cap)">
              <p>{{ rewrite ? '本机没有原文。可以回到写信时的浏览器继续编辑，或在这里重新填写全文。' : '正在编辑本机副本。选择「保存修改」才会更新已封存的信。' }}</p>
              <textarea id="cap-revise" :disabled="busy" aria-label="替换正文" v-model="editText" rows="6" spellcheck="false" required/>
              <small role="status">{{ editHint }}</small>
              <div class="ks-row"><button type="button" :disabled="busy" @click="closeEdit">收起</button><button :disabled="busy || cap.opensAt<=now || !editText.trim()" class="ks-main"><Check/>保存修改</button></div>
            </form>
          </article>
        </section>
      </div>
      <LetterRitual v-if="ritual" :cap="ritual.cap" :opening="ritual.opening" @done="finish"/>
    </main>
  </div>
</template>
<style scoped>
.cap-revise { animation:unfold-edit .32s ease-out both; transform-origin:top }
.cap-revise textarea { width:100%; min-height:10em; resize:vertical; line-height:1.75 }
.cap-revise small,.cap-desk small { color:#b9d8db }
@keyframes unfold-edit { from {opacity:0; transform:perspective(650px) rotateX(-15deg) translateY(-4px)} }
@media(prefers-reduced-motion:reduce){.cap-revise{animation:none}}
</style>
