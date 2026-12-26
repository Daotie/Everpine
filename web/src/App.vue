<script setup lang="ts">
import { useAutoDraft, eraseDraft } from './autoDraft'
import { confirmAction } from './confirmAction'
import { ref, computed, onMounted, watch, nextTick, onBeforeUnmount, defineAsyncComponent } from 'vue'
import {
  ArrowRight, X, KeyRound, Share2, ChevronRight, ChevronLeft, LayoutGrid, MailPlus, Sprout,
  PencilLine, LockKeyhole, Mail, Plus, Copy, Download, TreePine, CircleHelp, MailX,
} from 'lucide-vue-next'
import { chooseCalendar, selection } from './reminders'
import { cue } from './audioEngine'
import WinterSky from './WinterSky.vue'
import Pine from './Pine.vue'
import WishSign from './WishSign.vue'
import { pageIds, pageOf } from './pages'
const Editor = defineAsyncComponent(() => import('./Editor.vue'))
import type { ComposeExtras } from './Composer.vue'
import { previewFields } from './wishPreview'
const Composer = defineAsyncComponent(() => import('./Composer.vue'))
import TopControls from './TopControls.vue'
import { t as translate, locale } from './i18n'
const Mailbox = defineAsyncComponent(() => import('./Mailbox.vue'))
const Reader = defineAsyncComponent(() => import('./Reader.vue'))
const ShareSheet = defineAsyncComponent(() => import('./ShareSheet.vue'))
import type { RenderedAttachment } from './LetterPaper.vue'
import { useMailbox } from './mailbox'
import { useKeyring } from './keyring'
import { warnOnLeave } from './leave'
import { remaining, zone } from './dates'
import { localOff, reduced, weakNetMode } from './scene'
import { progress, treeScale, growthStage } from './growth'
import { trees } from './tree'
import { generate, seal, unsealEnvelope, keyText, parseKey, checkKeys, fingerprint } from './keys'
import RecoveryCard from './RecoveryCard.vue'
import { Cloud, MonitorSmartphone, ShieldCheck, Bell, Hourglass, House, BookHeart, QrCode, Unlink, Pin } from 'lucide-vue-next'
import { primaries, chooseMain, firstTree, forgetMain } from './primaryTree'
import './winterIdentity.css'
const DeviceList=defineAsyncComponent(()=>import('./DeviceList.vue'))
const DevicePair=defineAsyncComponent(()=>import('./DevicePair.vue'))
const CloudRecovery=defineAsyncComponent(()=>import('./CloudRecovery.vue'))
const MemorySync=defineAsyncComponent(()=>import('./MemorySync.vue'))
const ContactRelease=defineAsyncComponent(()=>import('./ContactRelease.vue'))
const identityStep=ref('')
const remoteBackup=ref<boolean>()
const toggleStep=(step:string)=>{identityStep.value=identityStep.value===step?'':step}
import {
  encryptMediaBlob, decryptMediaBlob, uploadAttachment, fetchAttachmentBlob,
  generateReplyKeypair, sealToPublicKey, unsealWithSecret, type EncryptedMediaMeta,
} from './mediaCrypto'
import { listSentReceipts, saveSentReceipt, removeSentReceipt, generateSenderToken, type SentReceipt } from './drafts'
import NoticePopup from './NoticePopup.vue'
import { announcement, unreadNotices, type NewsAction } from './notices'
import { STATIONERY_IDS, type StationeryId } from './stationery'
import {
  request, manage, RequestError, authorOf, titleOf, shareLink, dateText,
  type Wish, type Tree, type Keys, type Profile, type Letter, type WishReply,
} from './api'

import PersonaEditor from './PersonaEditor.vue'
import AlertLink from './AlertLink.vue'
import NotificationCenter from './NotificationCenter.vue'
import CalendarSheet from './CalendarSheet.vue'
const PosterStudio = defineAsyncComponent(() => import('./PosterStudio.vue'))
const LayoutEditor = defineAsyncComponent(() => import('./LayoutEditor.vue'))
const CollectivePage = defineAsyncComponent(() => import('./CollectivePage.vue'))
const OpsConsole = defineAsyncComponent(() => import('./ops/OpsConsole.vue'))
const CapsulesPage = defineAsyncComponent(() => import('./CapsulesPage.vue'))
const VillagePage = defineAsyncComponent(() => import('./VillagePage.vue'))
const MemoriesPage = defineAsyncComponent(() => import('./MemoriesPage.vue'))
const PrivacySecurityPage = defineAsyncComponent(() => import('./PrivacySecurityPage.vue'))
const StatusPage = defineAsyncComponent(() => import('./StatusPage.vue'))
const NewYearPage = defineAsyncComponent(() => import('./newyear/NewYearPage.vue'))

const OPS_PATH = (import.meta.env.VITE_OPS_PATH || '/ops-console').replace(/\/+$/, '')

const initial = [
  [0, 1, '冬青', '祝你每一次出发，都有值得期待的相遇。'],
  [1, 0, '', '愿窗外有雪，屋里有一盏为你留的灯。'],
  [2, 2, '阿栗', '新的一年，再一起去看海吧！'],
  [3, 5, '小满', '给认真生活的你，送一颗姜饼味的拥抱。'],
  [5, 41, '鱼丸', '很高兴今年也和你做朋友。'],
  [7, 10, '', '累了就停一会儿，明天也有好天气。'],
  [9, 3, '薄荷', '愿你每天醒来，都能遇见一件甜甜的小事。'],
  [10, 8, '', '送你一份打开就有好心情的礼物。'],
  [12, 15, '小鹿', '祝你一路都有星光。'],
  [13, 0, '', '这一年，辛苦啦。'],
  [16, 4, '小雪', '等下雪了，一起堆雪人吧！'],
  [18, 20, '', '愿你每一天都平平安安。'],
  [20, 9, '', '冬天快乐！'],
  [21, 50, '阿茶', '这一杯加满珍珠，也加满好运。'],
  [22, 71, '毛球', '希望你一开门，就有人摇着尾巴来接你。'],
  [23, 81, '葵葵', '新的一年，也要向着有光的地方走。'],
  [25, 51, '抹茶控', '下次见面，换我请你喝奶茶。'],
  [27, 96, '', '想和你开着车，慢悠悠地绕一圈湖。'],
  [29, 69, '小糖', '想念我们一起走过的那条小吃街。'],
  [32, 70, '团子', '愿你睡饱、吃好，还有大把时间晒太阳。'],
  [33, 52, '', '夏天欠你的那瓶汽水，冬天补上。'],
  [35, 64, '海苔', '下次饭局，还是老地方见！'],
  [36, 76, '云朵', '今晚的梦软绵绵，像一小群羊。'],
  [38, 82, '', '送你一片小小的好运。'],
  [40, 93, '江南', '赶得上每一班想搭的车，去想去的地方。'],
  [42, 99, '安安', '从很远的地方，寄一张晚霞给你。'],
  [43, 91, '远帆', '风正好，祝你一路顺风。'],
  [44, 83, '春天', '约好明年一起看樱花。'],
  [45, 53, '', '喝一杯热咖啡，再出发也来得及。'],
  [47, 77, '岛屿', '给你一个大大的拥抱！'],
  [49, 60, '小麦', '好好吃饭，有空一起吃汉堡。'],
  [51, 80, '小花', '愿努力生长的你有自己的花期。'],
  [52, 94, '', '按自己喜欢的方向走吧。'],
  [54, 79, '蓝蓝', '新的一年，也有好多好多朋友牵你的手。'],
  [55, 68, '', '把今天的烦恼留在布丁杯底。'],
  [58, 97, '灯塔', '愿每次晚归，路灯都刚好亮起。'],
  [59, 74, '', '记得给今天的自己鼓鼓掌。'],
  [61, 90, '山野', '一起去山里看一整晚星星吧！'],
] as const

const demo = ref<Tree>({
  id: 'demo',
  growth: 'off',
  snow: true,
  sway: true,
  foreground: 0,
  topper: null,
  track: null,
  accepting: true,
  visibility: 'public',
  createdAt: 0,
  nickname: '冬枝',
  greeting: null,
  style: 0,
  lights: 0,
  scene: 0,
  opensAt: null,
  now: 0,
  publicKey: '',
  share: '',
  wishes: initial.map(([slot, ornament, author]) => ({
    slot,
    ornament,
    paper: STATIONERY_IDS[Math.floor(ornament / 10)] ?? 'classic-christmas',
    author,
    private: false,
    id: 'd' + slot,
  })),
})
const sampleText = new Map<string, string>(initial.map(([s, , , t]) => ['d' + s, t]))

const tree = ref<Tree | null>(null)
const current = computed(() => tree.value ?? demo.value)
const owner = ref<Keys | null>(null)
const { marks, markRead, star, toggleSave, clearMarks, forgetMail } = useMailbox(() => owner.value?.tree ?? '')
const queue = ref<Wish[]>([])
const fromInbox = ref(false)
const layoutDirty = ref(false)
const layoutConflict = ref(false)
let readSeq = 0

const showSnow = computed(() => current.value.snow && !localOff.snow && !localOff.motion && !weakNetMode() && !reduced.value)
const editStart = ref<'look'|'profile'|'access'>('look')
function editSpace(start:'look'|'profile'|'access'='look') {
  if (!canEditTree.value || busy.value) return
  editStart.value=start
  modal('edit')
}
const visible = computed(() => current.value.wishes.filter(w => w.slot !== null))
const page = ref(0)
const direction = ref(1)
const freshId = ref('')
const pages = computed(() => pageIds(current.value.wishes))
const pageIndex = computed(() => Math.max(0, pages.value.indexOf(page.value)))
const shownPage = computed(() => pages.value[pageIndex.value])
watch(pages, ids => {
  if (!ids.includes(page.value)) page.value = ids[0]
})

function previewTree(delta: number) {
  cue('select')
  demo.value.style = (demo.value.style + delta + trees.length) % trees.length
}
function flip(delta: number) {
  const count = pages.value.length
  if (count < 2) return
  cue('page')
  direction.value = delta
  page.value = pages.value[(pageIndex.value + delta + count) % count]
  freshId.value = ''
}

let origin: { x: number; y: number } | undefined
let blockClickUntil = 0
let sparkleTimer = 0

function swipeStart(e: TouchEvent) {
  const t = e.touches[0]
  origin = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : undefined
}
function swipeEnd(e: TouchEvent) {
  const start = origin
  origin = undefined
  if (!start || e.touches.length || !e.changedTouches.length || pages.value.length < 2) return
  const touch = e.changedTouches[0]
  const dx = touch.clientX - start.x
  const dy = touch.clientY - start.y
  if (Math.abs(dx) > 46 && Math.abs(dx) > Math.abs(dy) * 1.45) {
    blockClickUntil = performance.now() + 400
    flip(dx < 0 ? 1 : -1)
  }
}
async function acknowledgeWish(id: string) {
  const keys = owner.value, t = tree.value
  if (!keys || !t || active.value?.id !== id) return
  markRead(id)
  const wish = t.wishes.find(w => w.id === id)
  if (!wish || wish.opened) return
  try {
    await manage(keys, '/wishes/' + id + '/seen', 'POST')
    if (tree.value !== t || wish.opened) return
    wish.opened = true
    if (t.wishStats && t.wishStats.unopened > 0) {
      t.wishStats.opened++
      t.wishStats.unopened--
    }
  } catch { notify('拆信状态暂未同步，重新打开时会再试。') }
}
function openOnTree(w: Wish) {
  if (performance.now() >= blockClickUntil) void read(w)
}
function landed(w: Wish) {
  cue('hang')
  direction.value = pageOf(w.slot!) >= shownPage.value ? 1 : -1
  page.value = pageOf(w.slot!)
  freshId.value = w.id
  clearTimeout(sparkleTimer)
  sparkleTimer = window.setTimeout(() => (freshId.value = ''), 2100)
}
function keyboard(e: KeyboardEvent) {
  if (panel.value || loading.value || pageError.value || e.altKey || e.ctrlKey || e.metaKey) return
  if (e.target instanceof HTMLElement && e.target.closest('.nav-controls,.ep-popup,input,textarea,dialog')) return
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault()
    const delta = e.key === 'ArrowLeft' ? -1 : 1
    if (!tree.value && e.target instanceof HTMLElement && e.target.closest('.arrow,.tree-label')) previewTree(delta)
    else flip(delta)
  }
}

const active = ref<Wish | null>(null)
const activePaper = ref<StationeryId | string | null>(null)
const activeFormat = ref<'plain' | 'rich'>('plain')
const activeAttachments = ref<RenderedAttachment[]>([])
const activeReplyKey = ref<string | null>(null)
const activeReplies = ref<Array<{ id: string; content: string; paper: string | null; private: boolean; createdAt: number }>>([])
const body = ref('')
const sentReceipts = ref<SentReceipt[]>(listSentReceipts())
const senderReplyView = ref<Record<string, string[]>>({})
const editingReceipt = ref<SentReceipt | null>(null)
const editReceiptBody = ref('')
const opening = ref(false)
const openError = ref('')
const readIndex = computed(() => queue.value.findIndex(item => item.id === active.value?.id))
const print = ref('')
const verified = ref(false)
const url = computed(() => (tree.value?.share ? shareLink(tree.value, print.value) : ''))
const dialog = ref<HTMLDialogElement>()
const toast = ref('')
const busy = ref(false)
const error = ref('')
const loading = ref(false)
const pageError = ref('')
const composer = ref<InstanceType<typeof Composer>>()
const panel = ref('')
const calendarSettings = ref(false)
const {status:editHint,clear:clearEdit}=useAutoDraft(
  ()=>panel.value==='keys' && editingReceipt.value ? 'edit-wish:'+editingReceipt.value.wishId : '',
  ()=>({text:editReceiptBody.value}),d=>{editReceiptBody.value=d.text},
  {empty:d=>!d.text,expires:()=>editingReceipt.value?.opensAt ? editingReceipt.value.opensAt*1000 : undefined}
)
const editor = ref<{clearDraft:()=>Promise<void>;allowLeave:()=>Promise<boolean>}>()
const layoutEditor = ref<{clearDraft:()=>Promise<void>;flushDraft:()=>Promise<boolean>}>()
async function setupAlerts() {
  if (busy.value || !canContinue.value) return
  calendarSettings.value=true
  modal('notifications')
}
const restore = ref('')
const remember = ref(false)
const fresh = ref(false)
const backed = ref(false)
const awaitingBackup = ref('')
watch(() => owner.value?.tree, () => { awaitingBackup.value = '' })
function confirmBackup() {
  if (!owner.value || awaitingBackup.value !== owner.value.tree) return
  backed.value = true
  awaitingBackup.value = ''
}
const savedHere = computed(() => !!owner.value && keyring.value.some(r => r.saved && keyText(r.key) === keyText(owner.value!)))
const canContinue = computed(() => backed.value || savedHere.value || remoteBackup.value===true)
const backupError=ref(false),mutedBackup=ref(false)
const reminderId=()=> 'everpine.muteBackup.'+owner.value?.tree
function muteReminder(){
  mutedBackup.value=true
  try{localStorage.setItem(reminderId(),'1')}catch{}
}
watch([panel,owner,()=>tree.value?.deviceAccess],async ([view,k,reader],_,onCleanup)=>{
  if(view!=='keys'||!k||reader)return
  let live=true
  onCleanup(()=>live=false)
  mutedBackup.value=false
  try{mutedBackup.value=localStorage.getItem(reminderId())==='1'}catch{}
  backupError.value=false
  remoteBackup.value=undefined
  try{
    const data=await manage<{backups:{available:boolean}[]}>(k,'/cloud')
    if(live&&remoteBackup.value===undefined)remoteBackup.value=data.backups.some(s=>s.available)
  }catch{if(live&&remoteBackup.value===undefined)backupError.value=true}
})
const sentSection=ref<HTMLElement>()
function showSent(){
  sentSection.value?.scrollIntoView({behavior:reduced.value||localOff.motion?'instant':'smooth',block:'start'})
  sentSection.value?.focus({preventScroll:true})
}
warnOnLeave(() => fresh.value && !canContinue.value)

const now = ref(Date.now() / 1000)
import {sampleClock,serverNow} from './api'
const demoGrowth = ref(1)
const growthProgress = computed(() => !tree.value ? demoGrowth.value : progress(current.value.growth, visible.value.length, current.value.createdAt, current.value.opensAt, now.value))
const scale = computed(() => (localOff.growth ? 1 : treeScale(growthProgress.value)))
const stageLevel = computed<0 | 1 | 2 | 3 | 4>(() => (localOff.growth || (tree.value && current.value.growth === 'off') ? 4 : growthStage(growthProgress.value)))
const routeMode = ref<'main' | 'collective' | 'ops' | 'capsules' | 'village' | 'memories' | 'privacy' | 'security' | 'status' | 'newyear'>('main')
const newYearShare = ref('')
const newYearEnabled = ref(false)
const creatingNewYear = ref(false)
const villageSlug = ref('')
const noticeCount = computed(() => unreadNotices(now.value).length + (current.value.unreadNotifications || 0))
const myCollectiveShares = ref<string[]>([])
const locked = computed(() => !!current.value.opensAt && current.value.opensAt > now.value)
const editing = computed(() => panel.value === 'edit' || panel.value === 'layout')
const draftExpired = computed(() => panel.value === 'write' && !!pageError.value)
const split = computed(() => !draftExpired.value && (editing.value || ['gallery', 'create', 'write'].includes(panel.value)))
const storageWarning = ref('')

const { keyring, syncKeys, rememberKey, removeKey } = useKeyring(
  id => {
    if (id === owner.value?.tree) {
      if (panel.value === 'write' && composer.value?.dirty) expirePage('此树的密钥已从本机移除。')
      else home()
      notify('密钥已从其他标签页移除，已退出树主管理')
    }
  },
  () => notify('本机密钥无法读取，请使用恢复卡')
)

let displayedUrl = location.href
function visit(path: string) {
  history.pushState({}, '', path)
  displayedUrl = location.href
}

let toastTimer = 0
let clock = 0
let syncTimer = 0
let sequence = 0

function notify(msg: string) {
  toast.value = msg
  clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => (toast.value = ''), 3900)
}
function fail(e: unknown) {
  return e instanceof Error && /[^\x00-\x7F]/.test(e.message) ? e.message : '暂时无法完成，请检查网络连接后重试'
}
async function perform(fn: () => Promise<void>) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  const seq = sequence
  try {
    await fn()
  } catch (e) {
    if (sequence === seq) error.value = fail(e)
  } finally {
    busy.value = false
  }
}

function modal(name = '') {
  if (name !== 'create') creatingNewYear.value = false
  if(name!==panel.value)identityStep.value=''
  if(name !== 'notifications') calendarSettings.value=false
  error.value = ''
  toast.value = ''
  panel.value = name
  if (!editing.value) editStart.value = 'look'
  if (name !== 'keys') {
    editingReceipt.value=null
    editReceiptBody.value=''
    restore.value = ''
    remember.value = false
  }
  if (name !== 'card') {
    fresh.value = false
    storageWarning.value = ''
  }
  if (name !== 'layout') {
    layoutConflict.value = false
    layoutDirty.value = false
  }
  if (name !== 'read') {
    readSeq++
    active.value = null
    activePaper.value = null
    activeFormat.value = 'plain'
    activeAttachments.value.forEach(a => URL.revokeObjectURL(a.url))
    activeAttachments.value = []
    activeReplyKey.value = null
    activeReplies.value = []
    body.value = ''
    openError.value = ''
    opening.value = false
    queue.value = []
    fromInbox.value = false
  }
  if (name === 'keys') {
    sentReceipts.value = listSentReceipts()
  }
}

async function allowLayoutExit() {
  if (!layoutDirty.value) return true
  if (await layoutEditor.value?.flushDraft()) return true
  return await confirmAction('离开编辑', '未能保存本机草稿，离开后这次调整会丢失。确认离开吗？')
}
import { saveBeforeNavigation } from './town/guard'
async function canLeave() {
  if (busy.value) return false
  if (!await saveBeforeNavigation()) return false
  if (panel.value === 'write' && composer.value && !await composer.value.allowDiscard()) return false
  if (panel.value === 'layout' && !await allowLayoutExit()) return false
  if (editor.value && !await editor.value.allowLeave()) return false
  return !fresh.value || canContinue.value || await confirmAction('继续离开', '还没有备份密钥。关闭或刷新页面后，可能无法找回这棵树。仍要继续吗？')
}
async function close() {
  if (await canLeave()) modal()
}
async function onNavigation() {
  if (!await canLeave()) {
    if (displayedUrl !== location.href) visit(displayedUrl)
    return
  }
  void route()
}

watch(panel, async name => {
  await nextTick()
  if (!dialog.value) return
  if (!name) dialog.value.close()
  else {
    if (!dialog.value.open) dialog.value.showModal()
    dialog.value.querySelector<HTMLElement>('.dismiss')?.focus({ preventScroll: true })
    dialog.value.querySelectorAll('.scroll,.simple').forEach(el => (el.scrollTop = 0))
  }
})

const pendingSave = ref<boolean | null>(null)
async function toggleSaved(e: Event) {
  const card = keyring.value.find(r => owner.value && keyText(r.key) === keyText(owner.value))
  if (!card) return
  const el = e.target as HTMLInputElement
  const save = el.checked
  if (busy.value || (!save && !await confirmAction('停止保存', '请先备份恢复卡，刷新后需要密钥才能找回。确定停止在本机保存吗？'))) {
    el.checked = card.saved
    return
  }
  pendingSave.value = save
  void perform(async () => {
    try {
      const success = save ? await rememberKey(card.key, card.name, true) : await removeKey(card.key, true)
      if (owner.value?.tree !== card.key.tree) return
      if (!success) error.value = '本地存储不可用，设置未更改，请手动备份密钥'
      else {
        storageWarning.value = ''
      }
    } finally {
      pendingSave.value = null
    }
  })
}

async function forget(k: Keys) {
  if (!await confirmAction('从本机忘记', '请确认已备份恢复卡。忘记将移除本机凭据和阅读标记，并退出其他使用此保存密钥的标签页。树和祝福仍会保留。')) return
  void perform(async () => {
    const removed = await removeKey(k)
    if (removed === false) {
      error.value = '浏览器不允许更改存储，请在浏览器设置中移除站点数据'
      return
    }
    const cleared = forgetMail(k.tree)
    if(!keyring.value.some(c=>c.key.tree===k.tree))forgetMain(k.tree)
    if (owner.value?.tree === k.tree) home()
    notify(removed === null ? '已从当前页面忘记。无法检查本机保存的副本，请查看浏览器站点数据。' : cleared ? '已从本机忘记' : '已忘记密钥，浏览器未允许清除阅读标记。')
  })
}

function update(t: Tree) {
  tree.value = t
  sampleClock(t.now)
  now.value = t.now
}
function reset() {
  selection.value=undefined
  page.value = 0
  freshId.value = ''
  sequence++
  tree.value = null
  owner.value = null
  pageError.value = ''
  verified.value = false
  print.value = ''
  loading.value = false
  modal()
}
function home() {
  routeMode.value = 'main'
  reset()
  if (location.pathname !== '/' || location.hash) visit('/')
}

async function resolveMyShares() {
  // Resolve owner's saved tree shares in background so "Find My Tree" highlights them without exposing keys.
  const shares: string[] = []
  for (const card of keyring.value.slice(0, 6)) {
    try {
      const owned = await manage(card.key)
      if (owned.share) shares.push(owned.share)
    } catch { /* ignore stale card */ }
  }
  myCollectiveShares.value = shares
}

async function navigateTo(path: string) {
  if (!await canLeave()) return
  const transition = (document as Document & {startViewTransition?:(fn:()=>Promise<void>)=>unknown}).startViewTransition
  const change = async () => { visit(path); void route(); await nextTick(); window.scrollTo(0,0) }
  if(transition && !localOff.motion && !reduced.value && !weakNetMode() && !panel.value) transition.call(document,change)
  else void change()
}

function visitFromCollective(path: string) {
  routeMode.value = 'main'
  visit(path)
  void route()
}

function setRobotsMeta(noindex: boolean) {
  let meta = document.querySelector<HTMLMetaElement>('meta[name="robots"]')
  if (!meta) {
    meta = document.createElement('meta')
    meta.name = 'robots'
    document.head.appendChild(meta)
  }
  meta.content = noindex ? 'noindex, nofollow, noarchive' : 'index, follow'
}

const recentKey='everpine.recent-tree'
const season=computed(()=>new Date((serverNow()||now.value)*1000+28800000).getUTCFullYear())
const fullCards=computed(()=>keyring.value.filter(c=>!c.paired))
function setPrimary(year:number,id:string) {
  const saved=chooseMain(year,id)
  notify(!saved?'此浏览器未允许保存选择。':id?'已设为 '+year+' 年的主树。':'已取消主树，首页会打开最近的树。')
}
async function anotherTree(){
  if(keyring.value.some(c=>c.year===season.value&&!c.paired) &&
    !await confirmAction('再种一棵树','今年已经有树了。新树有独立的密钥、通知和祝福，原树会保留。仍要创建吗？')) {
    // A cancelled confirmation must never leak the New Year creation intent
    // into a later ordinary tree creation flow.
    creatingNewYear.value = false
    return
  }
  modal('create')
}
function recentCards() {
  let recent=''
  try { recent=localStorage.getItem(recentKey) || '' } catch {}
  return firstTree(keyring.value,season.value,recent)
}
function markRecent(id:string){
  if (!keyring.value.some(c=>c.saved && c.key.tree===id)) return
  try { localStorage.setItem(recentKey,id) } catch {}
}
async function enter(t: Tree, k: Keys, push = true, checkList = false) {
  const seq = sequence
  await checkKeys(k, t)
  const mark = await fingerprint(t.publicKey)
  if (seq !== sequence) return false
  if (checkList && !keyring.value.some(c => keyText(c.key) === keyText(k))) {
    throw new Error('本机已移除此密钥，请用恢复卡重新进入')
  }
  page.value = 0
  freshId.value = ''
  sequence++
  owner.value = k
  remoteBackup.value=undefined
  backed.value=false
  const entry=keyring.value.find(c=>c.key.tree===t.id && c.key.token===k.token)
  if(entry){
    entry.year=t.year
    entry.paired=!!t.deviceAccess
  }
  markRecent(t.id)
  verified.value = true
  print.value = mark
  update(t)
  modal()
  pageError.value = ''
  setRobotsMeta(true)
  if (push) visit('/mine/' + t.id)
  return true
}

async function route(initial = false) {
  displayedUrl = location.href
  reset()
  const seq = sequence
  const p = location.pathname.replace(/\/+$/, '') || '/'
  if (p === OPS_PATH || location.hostname.startsWith('ops.')) {
    routeMode.value = 'ops'
    setRobotsMeta(true)
    return
  }
  const newYearMatch = p.match(/^\/newyear\/([a-f0-9]{32})$/)
  if (newYearMatch) {
    newYearShare.value = newYearMatch[1]
    routeMode.value = newYearEnabled.value ? 'newyear' : 'main'
    // Share links may contain personal wishes. Keep them out of search indexes
    // even while the activity is enabled.
    setRobotsMeta(true)
    return
  }
  if (p === '/newyear') {
    if (!newYearEnabled.value) {
      routeMode.value = 'main'
      setRobotsMeta(true)
      return
    }
    const card = keyring.value.find(item => item.year === 2027 && !item.paired)
    if (card) {
      try {
        const owned = await manage(card.key)
        if (owned.share) {
          visit('/newyear/' + owned.share)
          newYearShare.value = owned.share
        }
      } catch { /* show the activity landing page when the saved key is stale */ }
    }
    routeMode.value = 'newyear'
    setRobotsMeta(false)
    return
  }
  if (p === '/collective') {
    void resolveMyShares()
    routeMode.value = 'collective'
    setRobotsMeta(false)
    return
  }
  if (p === '/capsules') {
    routeMode.value = 'capsules'
    setRobotsMeta(false)
    return
  }
  if (p === '/village' || p.startsWith('/v/')) {
    routeMode.value = 'village'
    villageSlug.value = p.startsWith('/v/') ? p.slice(3).replace(/\/.*$/, '') : ''
    setRobotsMeta(false)
    return
  }
  if (p === '/memories') {
    routeMode.value = 'memories'
    setRobotsMeta(true)
    return
  }
  if (p === '/privacy' || p === '/account/privacy') {
    routeMode.value = 'privacy'
    setRobotsMeta(false)
    return
  }
  if (p === '/security' || p === '/account/security') {
    routeMode.value = 'security'
    setRobotsMeta(false)
    return
  }
  if (p === '/status') {
    routeMode.value = 'status'
    setRobotsMeta(false)
    return
  }
  routeMode.value = 'main'
  const share = location.pathname.match(/^\/t\/([a-f0-9]{32})$/)
  const mine = location.pathname.match(/^\/mine\/([a-f0-9-]{36})$/)
  if (location.pathname === '/') {
    setRobotsMeta(false)
    if (location.hash === '#notifications') {
      history.replaceState(history.state, '', '/')
      displayedUrl = location.href
      modal('notifications')
    } else if (location.hash === '#plant') {
      history.replaceState(history.state,'','/')
      displayedUrl=location.href
      await anotherTree()
    } else if (initial && !location.hash && !location.search && keyring.value.length) {
      loading.value=true
      try {
        for(const {key} of recentCards()) {
          if (seq!==sequence || panel.value) break
          try {
            const t=await manage(key)
            if(seq!==sequence || panel.value) break
            if(await enter(t,key,false,true)){
              history.replaceState(history.state,'','/mine/'+t.id)
              displayedUrl=location.href
              break
            }
          } catch(e) {
            if (!(e instanceof RequestError && [401,403,404,410].includes(e.status))) break
          }
        }
      } finally { if(seq===sequence || owner.value)loading.value=false }
    }
    return
  }
  setRobotsMeta(true)
  loading.value = true
  try {
    if (share) {
      const t = await request('t/' + share[1])
      const mark = await fingerprint(t.publicKey)
      if (seq !== sequence) return
      update(t)
      print.value = mark
      verified.value = location.hash === '#' + mark && t.share === share[1]
    } else if (mine) {
      const key = keyring.value.find(r => r.key.tree === mine[1])?.key
      if (!key) {
        pageError.value = '这里是树主管理页。访客请向树主索取「邀请朋友」生成的链接。树主可以用密钥找回这棵树。'
        modal('keys')
        return
      }
      const t = await manage(key)
      if (seq === sequence) await enter(t, key, false, true)
    } else pageError.value = '找不到这棵树'
  } catch (e) {
    if (seq === sequence) pageError.value = fail(e)
  } finally {
    if (seq === sequence || owner.value) loading.value = false
  }
}

function expirePage(message: string) {
  if (panel.value === 'write' && composer.value?.dirty) {
    sequence++
    tree.value = null
    owner.value = null
    print.value = ''
    verified.value = false
    loading.value = false
    error.value = ''
    toast.value = ''
  } else reset()
  pageError.value = message
}

async function publicTree(t: Tree, background = false) {
  const seq = sequence
  try {
    return await request('t/' + t.share)
  } catch (e) {
    const stillIdle = !background || (!panel.value && !busy.value && !document.hidden)
    if (e instanceof RequestError && (e.status === 404 || e.status === 403) && seq === sequence && tree.value === t && !owner.value && stillIdle) {
      expirePage(e.status === 403 ? '这棵树已设为私密，分享链接暂时无法访问。' : '这条分享链接已失效，请向树主索取新链接。')
    }
    throw e
  }
}

async function currentOwnerRequest<T = Tree>(path = '', method = 'GET', data?: unknown) {
  const seq = sequence
  const k = owner.value!
  const result = await manage<T>(k, path, method, data)
  if (seq !== sequence || k.tree !== owner.value?.tree) throw new Error('树主身份已更改')
  return result
}

let checkingTree=false, pollAfter=0, fullAfter=0, failures=0, cursor='', cursorTree=''
async function refresh(force=true) {
  const t = tree.value
  const seq = sequence
  if (!t || busy.value || document.hidden || panel.value || checkingTree || (!force && performance.now()<pollAfter)) return
  checkingTree=true
  try {
    let nextCursor=''
    const key=owner.value
    if(key && !force){
      try{
        const pulse=await manage<{version:string,unread:number,interval:number}>(key,'/notifications/pulse')
        if(seq!==sequence||tree.value!==t||busy.value||panel.value)return
        t.unreadNotifications=pulse.unread
        nextCursor=pulse.version
        pollAfter=performance.now()+pulse.interval*1000
        if(cursorTree===t.id && cursor===nextCursor && performance.now()<fullAfter){failures=0;return}
      }catch{pollAfter=performance.now()+30000}
    }else pollAfter=performance.now()+(key?3000:16000)
    const result = key ? await manage(key) : await publicTree(t, true)
    if (seq !== sequence || tree.value !== t || busy.value || panel.value) return
    if (t.publicKey !== result.publicKey || t.id !== result.id) {
      verified.value = false
      return
    }
    const before=new Set(t.wishes.map(w=>w.id))
    const arrivals=key ? result.wishes.filter(w=>w.slot!==null && !before.has(w.id)) : []
    update(result)
    cursor=nextCursor
    cursorTree=t.id
    fullAfter=performance.now()+60000
    failures=0
    const newest=arrivals.at(-1)
    if(newest){
      await nextTick()
      if(seq===sequence && !panel.value) {
        try{landed(newest)}catch{}
        notify(arrivals.length>1?'收到 '+arrivals.length+' 封新祝福':'收到一封新祝福')
      }
    }
  } catch (e) {
    if(seq===sequence && t.deviceAccess && e instanceof RequestError && e.status===403){
      home()
      notify('这台设备的授权已结束，请重新配对。')
      return
    }
    pollAfter=performance.now()+Math.min(60000,3000*2**Math.min(5,++failures))
  } finally {checkingTree=false}
}

const canEditTree=computed(()=>!!owner.value && !!tree.value && !tree.value.deviceAccess)
function newsAction(name:NewsAction) {
  if(name==='feedback') return void navigateTo('/status#feedback')
  if(name==='alerts' && keyring.value.length){calendarSettings.value=true;modal('notifications');return}
  if(!canEditTree.value)return modal('keys')
  if(name==='inbox') return modal('inbox')
  editSpace('access')
}
let newsTimer=0, newsLoading=false
async function refreshNews() {
  if(document.hidden || newsLoading)return
  newsLoading=true
  try {
    const data=await request<{announcement?:string;features?:Record<string,unknown>}>('site-status')
    if(typeof data.announcement==='string')announcement.value=data.announcement.trim()
    newYearEnabled.value=data.features?.new_year_activity === true || data.features?.new_year_activity === 1 || data.features?.new_year_activity === '1'
    if (!newYearEnabled.value && routeMode.value === 'newyear') {
      routeMode.value = 'main'
      newYearShare.value = ''
      creatingNewYear.value = false
    } else if (newYearEnabled.value && routeMode.value === 'main' && location.pathname.startsWith('/newyear')) {
      void route()
    }
  } catch { /* Retry on reconnect or when the page is visible again. */ }
  finally {newsLoading=false}
}

// Keep the owner pulse adaptive to the server-advertised interval. Guests use a
// longer cadence, and hidden or modal views do not spend requests at all.
function scheduleSync(delay = 1000) {
  clearTimeout(syncTimer)
  syncTimer = window.setTimeout(async () => {
    if (!tree.value) {
      scheduleSync(30000)
      return
    }
    if (document.hidden || panel.value || busy.value) {
      scheduleSync(10000)
      return
    }
    await refresh(false)
    const wait = pollAfter > performance.now()
      ? Math.max(1000, Math.min(30000, pollAfter - performance.now()))
      : 3000
    scheduleSync(wait)
  }, Math.max(250, delay))
}

function visibility() {
  void refreshNews()
  if (!document.hidden) {
    syncKeys()
    void request('health').then(()=>{ if(serverNow()) now.value=serverNow() }).catch(()=>{})
    void refresh()
  }
  scheduleSync(document.hidden ? 10000 : 1000)
}
function pageShown(event: PageTransitionEvent) {
  if (event.persisted) visibility()
}

onMounted(() => {
  syncKeys()
  void route(true)
  void refreshNews()
  newsTimer=window.setInterval(refreshNews,120000)
  window.addEventListener('popstate', onNavigation)
  window.addEventListener('pageshow', pageShown)
  window.addEventListener('keydown', keyboard)
  document.addEventListener('visibilitychange', visibility)
  clock = window.setInterval(() => (now.value = serverNow() || now.value + 1), 1000)
  scheduleSync(1000)
  window.addEventListener('online',visibility)
})

onBeforeUnmount(() => {
  window.removeEventListener('online',visibility)
  clearTimeout(sparkleTimer)
  window.removeEventListener('keydown', keyboard)
  clearInterval(newsTimer)
  clearInterval(clock)
  clearTimeout(syncTimer)
  window.removeEventListener('popstate', onNavigation)
  window.removeEventListener('pageshow', pageShown)
  document.removeEventListener('visibilitychange', visibility)
})

function save(data: Profile, opensAt: number | null, rememberMe: boolean) {
  void perform(async () => {
    if (panel.value === 'edit' && owner.value) {
      const t = await currentOwnerRequest('', 'PATCH', data)
      await editor.value?.clearDraft()
      update(t)
      const saved = await rememberKey(owner.value, titleOf(t))
      if (owner.value?.tree !== t.id) return
      modal()
      notify(saved ? '已保存，所有祝福都还在' : '已保存树的设置，未能更新本机的树名')
    } else {
      const forceNewYear = creatingNewYear.value
      creatingNewYear.value = false
      const { token, secret, publicKey, ownerHash } = await generate()
      const t = await request('trees', 'POST', { ...data, opensAt, publicKey, ownerHash, ...(forceNewYear ? { year: 2027 } : {}) })
      const key = { tree: t.id, token, secret }
      const completedEditor=editor.value
      if (!(await enter(t, key))) return
      await completedEditor?.clearDraft()
      const saved = await rememberKey(key, titleOf(t), rememberMe, t.year,false)
      if(rememberMe && saved && t.year && !primaries.value[t.year])chooseMain(t.year,t.id)
      if (owner.value?.tree !== t.id) return
      markRecent(t.id)
      fresh.value = true
      backed.value = false
      modal('card')
      if (!saved) storageWarning.value = '本机保存失败，请下载恢复卡'
    }
  })
}

function recover(key?: Keys, imported?: Keys, migrated=false) {
  void perform(async () => {
    const shouldSave = !key && remember.value
    const k = key ?? imported ?? parseKey(restore.value.trim())
    const t = await manage(k)
    if(t.deviceAccess && keyring.value.some(c=>c.key.tree===t.id && !c.paired && c.key.token!==k.token)){
      throw new Error('此浏览器已有这棵树的树主密钥，请直接打开原树。')
    }
    if (!(await enter(t, k, true, !!key))) return
    const saved = await rememberKey(k, titleOf(t), shouldSave,t.year,!!t.deviceAccess)
    markRecent(t.id)
    if(migrated&&!t.deviceAccess&&owner.value?.tree===t.id&&(!shouldSave||!saved))modal('card')
    if (owner.value?.tree === t.id) notify(!saved?'已打开这棵树，无法保存在本机。':t.deviceAccess?'已进入阅读模式。':shouldSave||key?'已进入树主管理':'已恢复，仅本页可用。可在「密钥」中选择本机保存。')
  })
}

function download(href: string, file: string) {
  const a = document.createElement('a')
  a.href = href
  a.download = file
  a.click()
}

function downloadEncryptedCard(encrypted: string) {
  const href = URL.createObjectURL(new Blob([encrypted], { type: 'application/octet-stream' }))
  download(href, '冬枝-加密恢复卡-' + owner.value!.tree.slice(0, 8) + '.everpine')
  setTimeout(() => URL.revokeObjectURL(href), 10000)
  awaitingBackup.value = owner.value!.tree
  notify('请确认恢复卡已下载，并把口令单独保存')
}

function downloadKey() {
  const k = owner.value!
  const text = '冬枝 Everpine · 树主恢复卡\n请勿转发。持有者可以管理树并在到点后阅读私密祝福。\n在原站点打开「我的树」，粘贴整张卡即可恢复。\n\n' + keyText(k) + '\n'
  const href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }))
  download(href, '冬枝-树主密钥-' + k.tree.slice(0, 8) + '.txt')
  setTimeout(() => URL.revokeObjectURL(href), 3000)
  awaitingBackup.value = k.tree
  notify('请将恢复卡保存在安全的位置')
}

async function copy(value: string, isKey = false, draft = false, customMsg?: string) {
  let ok = false
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value)
      ok = true
    }
  } catch { /* fallback below */ }
  if (!ok) {
    try {
      const ta = document.createElement('textarea')
      ta.value = value
      ta.setAttribute('readonly', '')
      ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0'
      document.body.appendChild(ta)
      ta.select()
      ok = document.execCommand('copy')
      ta.remove()
    } catch { ok = false }
  }
  if (ok) {
    if (isKey && owner.value && value === keyText(owner.value)) awaitingBackup.value = owner.value.tree
    notify(customMsg || (draft ? '已复制正文，请留意剪贴板隐私' : isKey ? '已复制密钥，请妥善保管' : '已复制访问链接'))
  } else {
    error.value = '复制失败，请长按或选中后手动复制'
  }
}

function compose() {
  if (!current.value.accepting) {
    notify('树主已暂停收信')
    return
  }
  modal('write')
}

function hang(
  slot: number,
  orn: number,
  author: string | null,
  content: string,
  secret: boolean,
  paper: StationeryId,
  encryptPaper: boolean,
  extras?: ComposeExtras
) {
  void perform(async () => {
    if (draftExpired.value || panel.value !== 'write') return
    if (!tree.value) {
      const id = 's' + slot
      sampleText.set(id, content)
      const wish: Wish = { slot, id, ornament: orn, paper, wrap: extras?.wrap ?? null, format: extras?.format ?? 'plain', author, private: secret }
      composer.value?.sent()
      demo.value.wishes.push(wish)
      landed(wish)
      modal()
      notify('已试挂 · 只在当前页面可见')
      return
    }
    const t = tree.value
    const seq = sequence
    const freshTree = owner.value ? await manage(owner.value) : await publicTree(t)
    if (seq !== sequence) return
    if (
      !verified.value ||
      freshTree.share !== t.share ||
      freshTree.opensAt !== t.opensAt ||
      freshTree.id !== t.id ||
      freshTree.publicKey !== t.publicKey ||
      (!owner.value && location.hash !== '#' + print.value)
    ) {
      throw new Error('公钥指纹不一致，请向树主索取原链接')
    }
    if (!freshTree.accepting) throw new Error('树主已暂停收信。草稿还在当前窗口，恢复后可重试。')

    // Upload staged multimedia attachments (client-side E2EE before upload if wish is private!)
    const attachmentIds: string[] = []
    for (const att of extras?.attachments ?? []) {
      if (secret) {
        const plainBuf = await att.blob.arrayBuffer()
        const { cipherBlob, meta } = await encryptMediaBlob(t.publicKey, t.id, plainBuf, att.mime)
        const uploaded = await uploadAttachment({
          treeId: owner.value ? t.id : undefined,
          treeShare: owner.value ? undefined : t.share,
          ownerKey: owner.value,
          kind: att.kind,
          file: cipherBlob,
          filename: 'encrypted.bin',
          encrypted: true,
          durationSec: att.durationSec,
          meta: meta as unknown as Record<string, any>,
        })
        attachmentIds.push(uploaded.id)
      } else {
        const uploaded = await uploadAttachment({
          treeId: owner.value ? t.id : undefined,
          treeShare: owner.value ? undefined : t.share,
          ownerKey: owner.value,
          kind: att.kind,
          file: att.blob,
          filename: att.filename,
          encrypted: false,
          durationSec: att.durationSec,
          meta: { ...(att.meta || {}), label: att.label },
        })
        attachmentIds.push(uploaded.id)
      }
    }
    if (seq !== sequence) return

    const hidePaper = secret && encryptPaper
    const preview = previewFields(content, extras?.format ?? 'plain', extras?.countMode ?? 'hidden', secret)
    // Delayed names may be absent or newly visible at decryption time.
    const effectiveAuthorForAad = !extras || extras.revealMode === 'immediate' ? author : null
    const data = secret
      ? { box: await seal(t, effectiveAuthorForAad, orn, content, hidePaper ? paper : null, extras?.countMode !== 'exact') }
      : { content }
    if (seq !== sequence) return

    // Ephemeral reply keypair + unguessable sender management token
    let replyKp: { publicKey: string; secret: string } | null = null
    let senderCred: { token: string; hash: string } | null = null
    try { replyKp = await generateReplyKeypair() } catch {}
    try { senderCred = await generateSenderToken() } catch {}

    const payload: Record<string, unknown> = {
      slot,
      author,
      face: extras?.face ?? null,
      ...preview,
      ornament: orn,
      paper: hidePaper ? null : paper,
      wrap: extras?.wrap ?? null,
      wrapCustom: extras?.wrap ? (extras?.wrapCustom ?? null) : null,
      format: extras?.format ?? 'plain',
      revealMode: extras?.revealMode ?? 'immediate',
      revealAt: extras?.revealAt ?? null,
      senderTokenHash: senderCred?.hash ?? null,
      replyPublicKey: replyKp?.publicKey ?? null,
      attachmentIds,
      private: secret,
      ...data,
    }

    const result = owner.value
      ? await manage<{ id: string; slot: number; paper?: string | null }>(owner.value, '/wishes', 'POST', payload)
      : await request<{ id: string; slot: number; paper?: string | null }>('t/' + t.share + '/wishes', 'POST', payload).catch(async e => {
          if (e instanceof RequestError && (e.status === 404 || e.status === 403) && !owner.value && seq === sequence) {
            await publicTree(t)
          }
          throw e
        })
    if (seq !== sequence) return

    if (senderCred) {
      saveSentReceipt({
        wishId: result.id,
        treeId: t.id,
        fingerprint: print.value,
        hiddenPaper: hidePaper ? paper : undefined,
        countMode: extras?.countMode ?? 'hidden',
        format: extras?.format ?? 'plain',
        treeShare: t.share,
        treeName: titleOf(t),
        senderToken: senderCred.token,
        replySecret: replyKp?.secret,
        replyPublicKey: replyKp?.publicKey,
        private: secret,
        opensAt: t.opensAt,
        createdAt: Date.now(),
      })
      sentReceipts.value = listSentReceipts()
    }

    const wish: Wish = {
      id: result.id,
      slot: result.slot,
      paper: result.paper ?? null,
      wrap: extras?.wrap ?? null,
      wrapCustom: (extras?.wrapCustom as Record<string, string>) ?? null,
      format: extras?.format ?? 'plain',
      author: extras?.revealMode === 'immediate' ? author : null,
      ornament: orn,
      private: secret,
      attachmentCount: attachmentIds.length,
      revealMode: extras?.revealMode,
      face: extras?.face ?? null,
      ...(owner.value || !secret ? previewFields(content, extras?.format ?? 'plain', extras?.countMode ?? 'hidden', true) : {}),
    }
    composer.value?.sent()
    t.wishes.push(wish)
    landed(wish)
    modal()
    notify(result.slot === slot ? '祝福已挂上树' : '原枝位刚被选走，祝福已挂到另一处空枝')
    window.setTimeout(refresh, 100)
  })
}

async function read(w: Wish, list?: Wish[]) {
  const seq = ++readSeq
  if (owner.value && panel.value !== 'read') {
    fromInbox.value = !!list
    queue.value = list ? [...list] : [...visible.value].sort((a, b) => a.slot! - b.slot!)
  }
  active.value = w
  activePaper.value = w.paper ?? null
  activeFormat.value = w.format ?? 'plain'
  activeAttachments.value.forEach(a => URL.revokeObjectURL(a.url))
  activeAttachments.value = []
  activeReplyKey.value = null
  activeReplies.value = []
  body.value = ''
  openError.value = ''
  opening.value = false
  modal('read')
  if (locked.value) return
  if (!tree.value) {
    body.value = sampleText.get(w.id) || ''
    return
  }
  if (w.private && !owner.value) return
  opening.value = true
  try {
    const t = tree.value
    const k = owner.value
    const item = k ? await manage<Letter>(k, '/wishes/' + w.id) : await request<Letter>('t/' + t.share + '/wishes/' + w.id)
    let result = ''
    let resolvedPaper: StationeryId | string | null = item.paper ?? w.paper ?? null
    if (item.box && k) {
      const aadAuthor = !w.revealMode || w.revealMode === 'immediate' ? item.author ?? w.author : null
      const opened = await unsealEnvelope(k, t, aadAuthor, w.ornament, item.box)
      result = opened.content
      if (opened.paper) resolvedPaper = opened.paper
    } else {
      result = item.content || ''
    }
    if (seq !== readSeq) return
    if (!result) throw new Error('未能打开这封信')
    if (item.author !== undefined) w.author = item.author
    activePaper.value = resolvedPaper
    activeFormat.value = item.format ?? w.format ?? 'plain'
    activeReplyKey.value = item.replyPublicKey ?? null
    body.value = result
    opening.value = false

    // Decrypt or load attachments client-side
    const loadedAtts: RenderedAttachment[] = []
    for (const att of item.attachments || []) {
      try {
        const raw = await fetchAttachmentBlob(att.id, k, t.share)
        let blob: Blob
        if (att.encrypted && k && att.meta) {
          blob = await decryptMediaBlob(k.secret, t.id, raw, att.meta as unknown as EncryptedMediaMeta)
        } else {
          blob = new Blob([raw], { type: att.mime || 'application/octet-stream' })
        }
        loadedAtts.push({
          id: att.id,
          kind: att.kind,
          url: URL.createObjectURL(blob),
          label: typeof att.meta?.label === 'string' ? att.meta.label : undefined,
          encrypted: att.encrypted,
        })
      } catch { /* skip unreadable attachment */ }
    }
    if (seq === readSeq) activeAttachments.value = loadedAtts

    // Fetch thank-you replies if owner
    if (k && (w.replyCount ?? 0) > 0) {
      try {
        const repRes = await request<{ replies: WishReply[] }>('wishes/' + w.id + '/replies', 'GET', undefined, k)
        if (seq === readSeq) {
          activeReplies.value = (repRes.replies || []).map(r => ({
            id: r.id,
            content: r.private ? '（回信已加密，需使用寄信时生成的回信密钥阅读）' : (r.content || ''),
            paper: r.paper,
            private: r.private,
            createdAt: r.createdAt,
          }))
        }
      } catch { /* ignore */ }
    }

    await nextTick()
  } catch (e) {
    if (seq === readSeq) {
      openError.value =
        e instanceof RequestError && e.status === 404
          ? '暂时无法查看这封信。它可能已被隐藏，或邀请链接已更换。'
          : '未能打开这封信，请确认拆信时间和密钥是否正确。'
    }
  } finally {
    if (seq === readSeq) opening.value = false
  }
}

function sendReply(payload: { wish: Wish; content: string; paper: StationeryId; encrypted: boolean; done?:()=>void }) {
  if (!owner.value) return
  const seq = readSeq
  void perform(async () => {
    let reqData: Record<string, unknown> = { paper: payload.paper, private: false, content: payload.content }
    if (payload.encrypted) {
      if (!activeReplyKey.value) throw Error('未找到回信公钥，请重新打开这封信后再试。')
      const box = await sealToPublicKey(activeReplyKey.value, 'reply:' + payload.wish.id, payload.content)
      reqData = { paper: payload.paper, private: true, box }
    }
    await currentOwnerRequest('/wishes/' + payload.wish.id + '/reply', 'POST', reqData)
    payload.done?.()
    if (seq === readSeq) activeReplies.value.push({
      id: 'local-' + Date.now(),
      content: payload.encrypted ? '（回信已加密，需使用寄信时生成的回信密钥阅读）' : payload.content,
      paper: payload.paper,
      private: payload.encrypted,
      createdAt: Math.floor(Date.now() / 1000),
    })
    notify('感谢回信已寄出')
  })
}

async function withdrawSentReceipt(rec: SentReceipt) {
  if (!await confirmAction('撤回祝福', `这封祝福只能在拆信时间前撤回。确定从「${rec.treeName}」的树上取回它吗？`)) return
  void perform(async () => {
    const res = await fetch('/api/wishes/' + encodeURIComponent(rec.wishId) + '/sender', {
      method: 'DELETE',
      headers: { Accept: 'application/json', 'X-Sender-Token': rec.senderToken },
      credentials: 'omit',
    })
    if (!res.ok) {
      const err = await res.json().catch(() => ({}))
      throw new Error(err.message || '撤回失败（可能已到拆封时间）')
    }
    if (editingReceipt.value?.wishId===rec.wishId) {
      await clearEdit()
      editingReceipt.value=null
    } else await eraseDraft('edit-wish:'+rec.wishId).catch(()=>{})
    saveSentReceipt({...rec,withdrawnAt:Date.now(),senderToken:'',replySecret:undefined,replyPublicKey:undefined})
    sentReceipts.value = listSentReceipts()
    notify('祝福已成功撤回')
  })
}

async function submitEditReceipt() {
  const rec = editingReceipt.value
  if (!rec || !editReceiptBody.value.trim()) return
  void perform(async () => {
    const preview = previewFields(editReceiptBody.value, rec.format ?? 'plain', rec.countMode ?? 'hidden', rec.private)
    let bodyPayload: Record<string, unknown> = { content: editReceiptBody.value, ...preview }
    if (rec.private) {
      // Re-fetch recipient tree public key & re-encrypt with fresh ephemeral key & nonce
      const targetTree = await request<Tree>('t/' + rec.treeShare)
      const targetPrint=await fingerprint(targetTree.publicKey)
      const pinned=rec.fingerprint || (verified.value && tree.value?.share===rec.treeShare ? print.value : '')
      if (!pinned) throw new Error('请先从树主的完整分享链接打开这棵树，再回到「我的树」修改。')
      if (targetTree.share!==rec.treeShare || (rec.treeId && targetTree.id!==rec.treeId) ||
          targetTree.opensAt!==rec.opensAt || targetPrint!==pinned) throw new Error('收件树或公钥已变化，修改未寄出。请与树主核对。')
      const matchedWish = targetTree.wishes.find(w => w.id === rec.wishId)
      if (!matchedWish) throw new Error('暂时无法读取这枚挂件，请联系树主确认是否已隐藏。')
      const box = await seal(targetTree, matchedWish.revealMode === 'immediate' ? matchedWish.author : null, matchedWish.ornament, editReceiptBody.value,rec.hiddenPaper,rec.countMode !== 'exact')
      bodyPayload = { box, ...preview }
    }
    const res = await fetch('/api/wishes/' + encodeURIComponent(rec.wishId) + '/sender', {
      method: 'PUT',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-Sender-Token': rec.senderToken },
      body: JSON.stringify(bodyPayload),
      credentials: 'omit',
    })
    if (!res.ok) {
      const err = await res.json().catch(() => ({}))
      throw new Error(err.message || '修改失败')
    }
    await clearEdit()
    saveSentReceipt({...rec,edits:[...(rec.edits??[]),Date.now()]})
    sentReceipts.value=listSentReceipts()
    editingReceipt.value = null
    editReceiptBody.value = ''
    notify('已重新保存这封未拆封祝福')
  })
}

async function checkSenderReplies(rec: SentReceipt) {
  void perform(async () => {
    const res = await fetch('/api/wishes/' + encodeURIComponent(rec.wishId) + '/replies', {
      headers: { Accept: 'application/json', 'X-Sender-Token': rec.senderToken },
      credentials: 'omit',
    })
    if (!res.ok) throw new Error('暂无法获取感谢回信')
    const data = await res.json() as { replies: WishReply[] }
    const msgs: string[] = []
    for (const rep of data.replies || []) {
      if (rep.private && rep.box && rec.replySecret && rec.replyPublicKey) {
        try {
          msgs.push(await unsealWithSecret(rec.replySecret, rec.replyPublicKey, 'reply:' + rec.wishId, rep.box))
        } catch {
          msgs.push('（无法解密此私密回信）')
        }
      } else if (rep.content) {
        msgs.push(rep.content)
      }
    }
    saveSentReceipt({...rec,replies:data.replies.length})
    sentReceipts.value=listSentReceipts()
    senderReplyView.value[rec.wishId] = msgs.length ? msgs : ['还没有收到感谢回信。']
  })
}

async function onInheritedTree(created: Tree, key: Keys) {
  if (!(await enter(created, key))) return
  await rememberKey(key, titleOf(created), false,created.year,false)
  if (owner.value?.tree !== created.id) return
  routeMode.value = 'main'
  fresh.value = true
  backed.value = false
  modal('card')
  notify('已继承上一年风格创建新树，未复制任何旧祝福')
}

async function onTreeDeletedFromPrivacy(treeId: string) {
  forgetMain(treeId)
  const found = keyring.value.find(r => r.key.tree === treeId)
  if (found) await removeKey(found.key)
  forgetMail(treeId)
  if (owner.value?.tree === treeId) home()
}

function jump(delta: number) {
  const item = queue.value[readIndex.value + delta]
  if (item) void read(item)
}

async function copyLetter() {
  const wish = active.value
  if (!wish || !body.value || locked.value || opening.value) return
  if (wish.private && !await confirmAction('复制正文', '这是一封私密信。复制后正文将以明文进入系统剪贴板，确认复制吗？')) return
  void copy(body.value, false, true)
}

async function exportLetter() {
  const wish = active.value
  if (!wish || !body.value || locked.value || opening.value) return
  if (wish.private && !await confirmAction('导出信件', '这是一封私密信。将保存为未加密的纯文本文件，拿到文件的人都能阅读。确认导出吗？')) return
  const text = '冬枝 Everpine\n来自 ' + authorOf(wish) + '\n\n' + body.value
  const file = URL.createObjectURL(new Blob(['\uFEFF', text], { type: 'text/plain;charset=utf-8' }))
  download(file, '冬枝-来信-' + wish.id.slice(0, 8) + '.txt')
  window.setTimeout(() => URL.revokeObjectURL(file), 5000)
}

function hide(w: Wish) {
  void perform(async () => {
    update(await currentOwnerRequest('/wishes/' + w.id, 'PATCH', { hidden: w.slot !== null }))
    modal('inbox')
    notify(w.slot === null ? '挂件已恢复' : '已隐藏，随时可以恢复')
  })
}

async function deleteWish(w: Wish) {
  if (!owner.value || !await confirmAction('永久删除', '确定永久删除这封祝福吗？删除后无法恢复。')) return
  void perform(async () => {
    update(await currentOwnerRequest('/wishes/' + w.id, 'DELETE'))
    modal(fromInbox.value ? 'inbox' : '')
    notify('已永久删除这封祝福')
  })
}

async function reportStatus(id:string,done:(status:string)=>void) {
  if(!owner.value || tree.value?.deviceAccess)return
  try {
    const result=await currentOwnerRequest<{status:string|null}>('/wishes/'+id+'/report')
    done(result.status || '')
  } catch {done('unknown')}
}
function reportWish(payload: { wish: Wish; category: string; note: string; includePlaintext: boolean; done?:()=>void }) {
  if (!owner.value) return
  void perform(async () => {
    await currentOwnerRequest('/wishes/' + payload.wish.id + '/report', 'POST', {
      category: payload.category,
      note: payload.note || null,
      includePlaintext: payload.includePlaintext,
      plaintext: payload.includePlaintext ? body.value : null,
    })
    payload.done?.()
    notify('已记录举报。再次打开「举报」可查看处理进度。')
  })
}

async function renew() {
  if (!await confirmAction('重置链接', '旧链接、二维码和海报将立即失效。已保存的内容无法远程撤回。确定重置吗？')) return
  void perform(async () => {
    update(await currentOwnerRequest('/renew', 'POST', {}))
    notify(tree.value?.visibility === 'private' ? '旧链接已失效，新链接仍为停用状态' : '已生成新的分享链接')
  })
}

function receiving() {
  void perform(async () => {
    const accepting = !tree.value!.accepting
    update(await currentOwnerRequest('/receiving', 'PATCH', { accepting }))
    notify(!accepting ? '已暂停收信，已有祝福仍可拆阅' : tree.value?.visibility === 'private' ? '已恢复收信，访客仍不能进入私密树' : '已恢复收信，访问者可以挂祝福')
  })
}

async function backToEditor() {
  if (await allowLayoutExit()) modal('edit')
}

async function reloadLayout() {
  if (busy.value || (layoutDirty.value && !await confirmAction('重新载入布局', '将用树上的最新位置替换当前布局草稿。要继续吗？'))) return
  void perform(async () => {
    const freshTree = await currentOwnerRequest()
    await layoutEditor.value?.clearDraft()
    update(freshTree)
    layoutDirty.value = false
    layoutConflict.value = false
  })
}

function saveLayout(positions: Record<string, number>, at: number) {
  void perform(async () => {
    try {
      const t = await currentOwnerRequest('/layout', 'PATCH', { revision: tree.value!.layoutRevision, positions })
      await layoutEditor.value?.clearDraft()
      update(t)
      page.value = pageIds(t.wishes).includes(at) ? at : pageIds(t.wishes)[0]
      modal('edit')
      notify('已保存挂件位置，信件内容保持原样')
    } catch (e) {
      if (e instanceof RequestError && e.status === 409) {
        layoutConflict.value = true
        return
      }
      throw e
    }
  })
}

const local = computed(() => ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname))

function exportPoster() {
  void perform(async () => {
    const latest = await currentOwnerRequest()
    if (latest.publicKey !== tree.value?.publicKey) throw new Error('树的公钥已变化，暂停生成海报')
    update(latest)
    modal('poster')
  })
}

function onShareStatus(msg: string, isErr = false) {
  if (isErr) error.value = msg
  else notify(msg)
}
</script>

<template>
  <CalendarSheet v-if="selection" :can-configure="routeMode==='main' && !!keyring.length && (!panel || panel==='notifications')"
    @settings="calendarSettings=true; modal('notifications')"/>
  <OpsConsole v-if="routeMode === 'ops'" />
  <CollectivePage
    v-else-if="routeMode === 'collective'"
    :my-shares="myCollectiveShares"
    @home="home"
    @plant="home(); anotherTree()"
    @visit-tree="visitFromCollective"
  />
  <CapsulesPage :cards="fullCards" v-else-if="routeMode === 'capsules'" @home="home" />
  <VillagePage
    v-else-if="routeMode === 'village'"
    :initial-slug="villageSlug"
    :keyring="fullCards"
    @home="home"
    @navigate="navigateTo"
    @visit-tree="visitFromCollective"
  />
  <MemoriesPage
    v-else-if="routeMode === 'memories'"
    :keyring="fullCards"
    @home="home"
    @open-tree="k => { routeMode = 'main'; recover(k) }"
    @navigate="navigateTo"
    @inherited="onInheritedTree"
  />
  <PrivacySecurityPage
    v-else-if="routeMode === 'privacy' || routeMode === 'security'"
    :initial-tab="routeMode === 'security' ? 'security' : 'privacy'"
    :keyring="keyring"
    @navigate="navigateTo"
    @home="home"
    @forget-key="forget"
    @tree-deleted="onTreeDeletedFromPrivacy"
  />
  <StatusPage v-else-if="routeMode === 'status'" @home="home" />
  <NewYearPage v-else-if="routeMode === 'newyear' && newYearEnabled" :share="newYearShare" @home="home" @create="home(); creatingNewYear=true; anotherTree()" />
  <template v-else>
  <main class="world" :class="{ 'preview-growth': !tree, 'quiet-scene': localOff.motion || reduced }">
    <WinterSky :scene="tree ? current.scene : 3" :foreground="current.foreground" :snow="showSnow" />
    <NoticePopup :manager="canEditTree" :has-keys="!!keyring.length" @action="newsAction" :now="now" :hidden="!!panel || !!selection || loading || busy || !!pageError" @inbox="modal('notifications')" />
    <nav>
      <button class="brand" @click="home" :aria-label="translate('home')"><img src="/pine.svg" alt=""><b>Everpine</b><span>冬枝</span></button>
      <aside>
        <TopControls :due="noticeCount" :tree="current" :owner="!!owner && !tree?.deviceAccess" :progress="growthProgress" :new-year-enabled="newYearEnabled" @preview="demoGrowth = $event" @edit="editSpace('profile')" @navigate="navigateTo" @notifications="modal('notifications')" @keys="modal('keys')" />
        <button class="nav-card my-tree" :title="translate('myTrees')" :aria-label="translate('myTrees')" @click="modal('keys')"><KeyRound />{{ translate('myTrees') }}</button>
      </aside>
    </nav>
    <section v-if="pageError || loading" class="unavailable">
      <h2>{{ loading ? translate('loading') : pageError }}</h2>
      <button v-if="!loading" class="cta" @click="home">{{ translate('goHome') }}</button>
    </section>
    <section v-else class="stage">
      <div class="intro" v-if="!tree">
        <div class="eyebrow"><i /> A little warmth, privately shared. <i /></div>
        <h1>{{ translate('homeTitle') }}<br>{{ locale === 'en' ? ' ' : '' }}{{ translate('homeVerb') }}<em>{{ translate('homeBrand') }}</em>{{ translate('homeEnd') }}</h1>
        <svg class="trail" viewBox="0 0 205 120" aria-hidden="true">
          <path d="M4 100C85 120 118 60 88 57C53 53 89 117 160 38" stroke="#f9d49a" stroke-width="1.6" stroke-dasharray="5 6" fill="none" />
          <g transform="translate(144 17) rotate(-22)"><rect width="47" height="33" rx="3" fill="#ffe8c5" /><path d="M2 30L20 15M26 15L45 30M1 2L23 20L46 2" stroke="#d68f62" fill="none" stroke-width="1.6" /><path d="M23 23Q11 15 18 13Q21 12 23 15Q28 9 30 15Q31 18 23 23" fill="#cc4c40" /></g>
        </svg>
        <p>{{ translate('introStart') }}<br>{{ locale === 'en' ? ' ' : '' }}{{ translate('introEnd') }}</p>
        <div class="hero-actions">
          <button v-if="keyring.length" class="cta" :disabled="busy" @click="recover(recentCards()[0].key)"><TreePine />{{ translate('backToTree') }}<ArrowRight /></button>
          <button v-else class="cta" @click="anotherTree"><Sprout />{{ translate('plantTree') }}<ArrowRight /></button>
          <button class="outline" @click="compose"><MailPlus />{{ translate('tryWish') }}</button>
        </div>
      </div>
      <div v-else class="intro real" :class="{ long: (tree.nickname?.length ?? 0) > 10 || (tree.greeting?.length ?? 0) > 38 }">
        <button v-if="canEditTree" class="space-scope" aria-haspopup="dialog" @click="editSpace('access')">
          <ShieldCheck/>{{ tree.visibility === 'private' ? '私密圣诞树' : tree.visibility === 'public' ? (tree.collectiveOptIn ? '公开 · 已加入共生' : '公开圣诞树') : '链接访问' }}
          <span>{{ tree.visibility === 'private' ? '访客不可见' : tree.accepting ? '正在收信' : '已暂停收信' }}</span><ChevronRight/>
        </button>
        <div v-else class="eyebrow"><i />{{ tree.deviceAccess ? '授权阅读' : '冬日来信' }}<i /></div>
        <h1>{{ titleOf(tree) }}</h1>
        <p>{{ tree.greeting || (tree.accepting ? '想收到你的一封冬日来信。' : '欢迎来看看这棵冬枝。') }}</p>
        <div v-if="locked && tree.opensAt" class="opening-time">
          <div class="stamp"><LockKeyhole /><span>{{ dateText(tree.opensAt) }}<span class="when">（{{ zone(tree.opensAt) }}）拆信</span></span></div>
          <div class="till">距离拆信 <time role="timer">{{ remaining(tree.opensAt, now) }}</time> <button class="calendar-link" @click="chooseCalendar('letter',tree.opensAt)">添加提醒</button></div>
        </div>
        <div v-else class="stamp"><Mail />{{ visible.length }} 封祝福　·　{{ tree.opensAt ? '已到拆信时间' : '随时可拆' }}</div>
        <p v-if="!verified" class="warning">链接缺少正确的公钥指纹，已暂停发布。请向树主索取完整链接。</p>
        <div class="hero-actions">
          <button v-if="tree.deviceAccess" class="cta" @click="modal('keys')"><MonitorSmartphone/>阅读设备</button>
          <button v-else-if="owner" class="cta" @click="modal('share')">
            <component :is="tree.visibility==='private' ? LockKeyhole : Share2"/>{{ tree.visibility==='private' ? '分享设置' : tree.accepting ? '邀请朋友' : '分享这棵树' }}
          </button>
          <button v-else class="cta" @click="compose" :disabled="!verified || !tree.accepting"><component :is="tree.accepting ? MailPlus : MailX" />{{ tree.accepting ? '挂个祝福' : '暂停收信中' }}</button>
          <button v-if="owner" class="outline" @click="modal('inbox')"><Mail />我的信箱</button>
          <button v-else class="outline" @click="anotherTree"><Sprout />我也种一棵</button>
        </div>
        <div v-if="owner && !tree.deviceAccess" class="tools">
          <button @click="editSpace()"><PencilLine />空间设置</button>
          <button @click="modal('card')"><KeyRound />密钥</button>
          <button v-if="tree.accepting" @click="compose"><MailPlus />挂个祝福</button>
          <button v-else @click="modal('share')"><MailX />已暂停收信</button>
        </div>
      </div>
      <div class="showcase" :class="{ preview: !tree }">
        <div class="tree-wrap">
          <Pine
            :style-id="current.style"
            :topper="current.topper"
            :lights="current.lights"
            :wishes="current.wishes"
            :page="shownPage"
            :fresh-id="freshId"
            :sway="current.sway && !panel"
            :scale="scale"
            :stage="stageLevel"
            :class="{ backward: direction < 0 }"
            @open="openOnTree"
            @touchstart.passive="swipeStart"
            @touchend.passive="swipeEnd"
            @touchcancel="origin = undefined"
          />
          <WishSign :count="visible.length" />
          <template v-if="!tree">
            <button class="arrow prev" :aria-label="translate('prevTree')" :title="translate('prevTree')" @click="previewTree(-1)"><ChevronLeft /></button>
            <button class="arrow next" :aria-label="translate('nextTree')" :title="translate('nextTree')" @click="previewTree(1)"><ChevronRight /></button>
          </template>
        </div>
        <div class="pager" v-if="pages.length > 1" role="group" aria-label="祝福翻页" :data-page="pageIndex + 1" :data-count="pages.length">
          <button aria-label="上一页祝福" @click="flip(-1)"><ChevronLeft /></button>
          <span class="page-number" :key="shownPage" aria-hidden="true">{{ pageIndex + 1 }}/{{ pages.length }}</span>
          <button aria-label="下一页祝福" @click="flip(1)"><ChevronRight /></button>
          <span aria-live="polite" class="sr-only">第 {{ pageIndex + 1 }} 页，共 {{ pages.length }} 页</span>
        </div>
        <button v-if="!tree" class="tree-label" @click="modal('gallery')" :title="translate('gallery')" aria-haspopup="dialog">
          <LayoutGrid /><b :key="current.style">{{ trees[current.style][0] }}</b>
          <span>{{ String(current.style + 1).padStart(2, '0') }} / {{ trees.length }}</span>
        </button>
        <span v-if="!tree" class="sr-only" aria-live="polite">预览{{ trees[current.style][0] }}，第 {{ current.style + 1 }} 种，共 {{ trees.length }} 种</span>
      </div>
    </section>
    <footer class="bottom">
      <button :aria-label="translate('howToPlay')" @click="modal('about')"><CircleHelp /><span>{{ translate('howToPlay') }}</span></button>
      <span v-if="!tree && !pageError && !loading"><span>示例树 · </span>{{ translate('demoHint') }}</span>
    </footer>
    <div v-if="toast && !panel" class="toast" role="status">{{ toast }}</div>
  </main>
  <dialog ref="dialog" :class="{ wide: split, 'poster-window': panel === 'poster', 'mail-window': panel === 'inbox', 'reader-window': panel === 'read' }" aria-label="冬枝操作面板" @cancel.prevent="close" @click.self="close">
    <div class="surface">
      <button class="dismiss" aria-label="关闭" :disabled="busy" @click="close"><X /></button>
      <Editor ref="editor"
        v-if="editing || panel === 'gallery' || panel === 'create'"
        v-show="panel !== 'layout'"
        :key="editing ? 'edit' : panel"
        :tree="editing ? tree : null"
        :start="current.style"
        :start-section="editStart"
        :sample="demo.wishes"
        :page="shownPage"
        :busy="busy"
        :gallery="panel === 'gallery'"
        @select="demo.style = $event; modal()"
        @layout="modal('layout')"
        @save="save"
      />
      <LayoutEditor ref="layoutEditor"
        v-if="panel === 'layout' && tree && owner"
        :key="tree.layoutRevision"
        :tree="tree"
        :page="shownPage"
        :busy="busy"
        :conflict="layoutConflict"
        @save="saveLayout"
        @back="backToEditor"
        @reload="reloadLayout"
        @dirty="layoutDirty = $event"
      />
      <Composer
        v-else-if="panel === 'write'"
        ref="composer"
        :expired="draftExpired"
        @copy-draft="copy($event, false, true)"
        :tree="current"
        :page="shownPage"
        :demo="!tree"
        :busy="busy"
        @hang="hang"
      />
      <NotificationCenter :manager="canEditTree" @action="newsAction" v-else-if="panel === 'notifications'" :owner-id="owner?.tree" :cards="keyring" :now="now" :show-settings="calendarSettings" @settings-opened="calendarSettings=false" @keys="modal('keys')" @route="navigateTo" @read="(id,remaining) => {if(tree?.id === id) tree.unreadNotifications=remaining}"/>
      <div class="simple identity-area" v-else-if="panel === 'keys'">
        <h2>我的冬枝</h2>
        <p v-if="pageError" class="hint" role="status">{{ pageError }}</p>
        <div class="home-grid" aria-label="我的冬枝快捷入口">
          <button v-if="owner" @click="modal('inbox')"><Mail/>我的信箱</button>
          <button @click="showSent"><MailPlus/>我寄出的祝福</button>
          <button @click="modal('notifications')"><Bell/>通知中心</button>
          <button @click="navigateTo('/capsules')"><Hourglass/>时间胶囊</button>
          <button @click="navigateTo('/village')"><House/>冬日小镇</button>
          <button @click="navigateTo('/memories')"><BookHeart/>历年纪念馆</button>
          <button @click="navigateTo('/security')"><ShieldCheck/>隐私与安全</button>
        </div>
        <template v-if="owner && tree">
          <p v-if="tree.deviceAccess" class="access-status">阅读授权至 {{dateText(tree.deviceAccess.expires)}}。可阅读已到期的信件和站内通知。要管理树和备份，请使用原设备。</p>
          <template v-else>
            <div class="access-status" role="status" :class="{caution:remoteBackup===false&&!backed,missing:remoteBackup===false&&!savedHere&&!backed}">
              <b>{{titleOf(tree)}}</b> · {{remoteBackup===undefined?(backupError?'暂时无法核对云备份':'正在核对云备份…'):remoteBackup?'已设置独立恢复方式':backed?'已确认保管恢复凭据':savedHere?'仅确认此浏览器已保存':'尚未确认已保存恢复凭据'}}
              <p v-if="remoteBackup===false&&!backed&&!mutedBackup">换设备前，请保存恢复卡或设置云备份。<button class="link" @click="muteReminder">不再提醒</button></p>
            </div>
            <button class="way" @click="modal('card')"><KeyRound/>密钥与恢复卡<ChevronRight/></button>
            <button class="way" :aria-expanded="identityStep==='manage-cloud'" @click="toggleStep('manage-cloud')"><Cloud/>管理加密云备份<ChevronRight/></button>
            <div class="identity-expand" v-if="identityStep==='manage-cloud'"><CloudRecovery :key="owner.tree" :owner="owner" @changed="remoteBackup=$event"/></div>
            <button class="way" :aria-expanded="identityStep==='memory'" @click="toggleStep('memory')"><BookHeart/>同步寄信记录与草稿<ChevronRight/></button>
            <div class="identity-expand" v-if="identityStep==='memory'"><MemorySync :owner="owner" :key="owner.tree" @changed="sentReceipts=listSentReceipts()"/></div>
            <button class="way" :aria-expanded="identityStep==='devices'" @click="toggleStep('devices')"><MonitorSmartphone/>设备管理与授权<ChevronRight/></button>
            <div class="identity-expand" v-if="identityStep==='devices'"><DeviceList :owner="owner" :key="owner.tree"/></div>
          </template>
        </template>
        <h3>{{ translate('myTrees') }}</h3>
        <PersonaEditor/>
        <div class="list" v-if="keyring.length">
          <div class="tree-line" v-for="r in recentCards()" :key="r.key.tree">
            <button @click="recover(r.key)" class="row" :disabled="busy"><TreePine /> <span>{{ r.name }}<sub>{{r.year ? r.year+' · ' : ''}}{{r.paired?'阅读设备 · ':''}}{{ r.saved ? '已在本机保存' : '仅当前页面' }} · {{ r.key.tree.slice(0, 6) }}</sub></span><ChevronRight /></button>
            <button v-if="r.year && r.saved && !r.paired" class="link pin" :aria-pressed="primaries[r.year]===r.key.tree" @click="setPrimary(r.year,primaries[r.year]===r.key.tree?'':r.key.tree)"><Pin v-if="primaries[r.year]===r.key.tree"/>{{primaries[r.year]===r.key.tree?'主树':'设为主树'}}</button>
            <button class="link" @click="forget(r.key)" :disabled="busy">忘记</button>
          </div>
        </div>
        <p v-else>这里会列出你在此浏览器保留的树。换了设备，也可以用树主密钥找回。</p>
        <button class="minor block" @click="anotherTree"><Plus />种一棵新树</button>
        <hr>
        <h3>换设备找回这棵树</h3>
        <p class="hint">邮箱和微信绑定随树保留。浏览器提醒需重新授权。寄信记录和草稿可在恢复后单独同步，已封存的胶囊请另存凭据。</p>
        <label class="check"><input type="checkbox" v-model="remember">在此浏览器记住密钥</label>
        <p v-if="remember" class="hint">本机保存的密钥未加密。请仅在私人设备上选择。</p>
        <button class="way" :aria-expanded="identityStep==='recover-cloud'" @click="toggleStep('recover-cloud')"><Cloud/>从云备份恢复<ChevronRight/></button>
        <div class="identity-expand" v-if="identityStep==='recover-cloud'"><CloudRecovery @restore="recover(undefined,$event)"/></div>
        <button class="way" :aria-expanded="identityStep==='pair'" @click="toggleStep('pair')"><QrCode/>用旧设备授权阅读<ChevronRight/></button>
        <div class="identity-expand" v-if="identityStep==='pair'"><DevicePair :busy="busy" @restore="recover(undefined,$event)"/></div>
        <button class="way" :aria-expanded="identityStep==='migrate'" @click="toggleStep('migrate')"><MonitorSmartphone/>迁移树主身份<ChevronRight/></button>
        <div class="identity-expand" v-if="identityStep==='migrate'">
          <p>{{remember?'接收后会在这台设备上记住密钥。':'当前未选择记住密钥。关闭页面前请保存恢复卡。'}}</p>
          <DevicePair migrate :busy="busy" @restore="recover(undefined,$event,true)"/>
        </div>
        <RecoveryCard :busy="busy" @import="recover(undefined, $event)" />
        <form @submit.prevent="recover()">
          <label>用密钥找回<input type="password" autocomplete="off" v-model="restore" @paste.prevent="restore = ($event.clipboardData?.getData('text/plain') || '').trim()" placeholder="粘贴 EP1 密钥或恢复卡内容" required></label>
          <button class="minor block" :disabled="!restore.trim() || busy"><KeyRound />恢复树主身份</button>
        </form>
        <button class="way" :aria-expanded="identityStep==='unlink'" @click="toggleStep('unlink')"><Unlink/>丢失密钥后解除通知绑定<ChevronRight/></button>
        <div class="identity-expand" v-if="identityStep==='unlink'"><ContactRelease/></div>
        <hr>
        <h3 ref="sentSection" tabindex="-1">我寄出的祝福（{{ sentReceipts.length }}）</h3>
        <p v-if="!sentReceipts.length" class="hint">此浏览器还没有寄信记录。</p>
        <template v-if="sentReceipts.length">
          <p class="hint">这里保留最近 60 条本机记录。拆封前可以修改或撤回。点「查看回信」更新回信数量。</p>
          <div class="list">
            <div v-for="rec in sentReceipts" :key="rec.wishId" style="flex-direction:column;align-items:stretch;gap:6px;padding:8px 0;border-bottom:1px dashed rgba(128,110,90,.2)">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
                <span><b>致 {{ rec.treeName }}</b> · {{ rec.private ? '私密' : '公开' }}</span>
                <small>{{new Date(rec.createdAt).toLocaleDateString()}} 寄出{{rec.withdrawnAt?' · 已撤回':rec.replies!==undefined?' · '+rec.replies+' 封回信':''}}</small>
                <div v-if="!rec.withdrawnAt" style="display:flex;gap:8px;flex-wrap:wrap">
                  <button type="button" class="link" @click="editingReceipt = rec; editReceiptBody = ''">修改</button>
                  <button type="button" class="link" @click="withdrawSentReceipt(rec)">撤回</button>
                  <button type="button" class="link" @click="checkSenderReplies(rec)">查看回信</button>
                </div>
              </div>
              <details v-if="rec.edits?.length"><summary>修改过 {{rec.edits.length}} 次</summary><p v-for="at in rec.edits" :key="at">{{new Date(at).toLocaleString()}}</p></details>
              <button v-if="rec.withdrawnAt" class="link" @click="removeSentReceipt(rec.wishId);sentReceipts=listSentReceipts()">移除本机记录</button>
              <AlertLink v-else :cards="keyring" kind="wish" :id="rec.wishId" :proof="rec.senderToken" />
              <div v-if="senderReplyView[rec.wishId]" style="font-size:12px;background:rgba(139,105,70,.08);padding:6px 8px;border-radius:6px">
                <p v-for="(m, mi) in senderReplyView[rec.wishId]" :key="mi" style="margin:2px 0">{{ m }}</p>
              </div>
            </div>
          </div>
          <div v-if="editingReceipt" style="margin-top:8px;display:flex;flex-direction:column;gap:6px">
            <label>修改寄给 {{ editingReceipt.treeName }} 的祝福
              <textarea v-model="editReceiptBody" :disabled="busy" rows="3" placeholder="写下新的祝福" />
              <small v-if="editHint" role="status">{{editHint}}</small>
            </label>
            <div class="actions">
              <button type="button" class="minor" @click="editingReceipt = null">取消</button>
              <button type="button" class="primary" :disabled="busy || !editReceiptBody.trim()" @click="submitEditReceipt">保存修改</button>
            </div>
          </div>
        </template>
      </div>
      <div class="simple identity-area" v-else-if="panel === 'card' && owner && !tree?.deviceAccess">
        <h2>{{ fresh ? '树种好了！请备份密钥' : '树主密钥' }}</h2>
        <p>建议将加密恢复卡与口令分开保存。换设备后可在「我的树」找回。邮箱或微信验证码无法单独恢复密钥。<strong>请勿转发密钥或恢复卡。</strong></p>
        <button class="way" :aria-expanded="identityStep==='backup'" @click="toggleStep('backup')"><Cloud/>设置加密云备份<ChevronRight/></button>
        <div class="identity-expand" v-if="identityStep==='backup'"><CloudRecovery :key="owner.tree" :owner="owner" @changed="remoteBackup=$event"/></div>
        <p class="notice" v-if="storageWarning">{{ storageWarning }}</p>
        <RecoveryCard :key="owner.tree" :owner="owner" :busy="busy" @download="downloadEncryptedCard"/>
        <p class="hint">下方复制的密钥和普通恢复卡均为明文，拿到的人可以管理这棵树。</p>
        <input aria-label="树主密钥" type="password" readonly autocomplete="off" :value="keyText(owner)" @focus="($event.target as HTMLInputElement).select()">
        <div class="actions">
          <button class="minor" @click="copy(keyText(owner), true)"><Copy />复制密钥</button>
          <button class="minor" @click="downloadKey"><Download />下载恢复卡</button>
        </div>
        <div v-if="!backed && awaitingBackup === owner.tree" class="notice" role="status">
          <p>请先确认能找到恢复卡文件，或已将密钥另存到安全的地方。剪贴板里的内容可能被清除。</p>
          <button type="button" class="minor block" @click="confirmBackup">我已保存恢复凭据</button>
        </div>
        <p v-if="backed" class="hint" role="status">已确认保管恢复凭据。</p>
        <hr>
        <label class="check"><input type="checkbox" :checked="pendingSave ?? savedHere" @change="toggleSaved" :disabled="busy">在此浏览器记住密钥</label>
        <p class="hint">本机保存未加密，共用设备请勿勾选。清除浏览器数据会移除本机密钥，请另存恢复卡。</p>
        <section class="tree-reminders" v-if="fresh">
          <strong>想在收到祝福时知道吗？</strong>
          <p class="hint">站内通知已开启。{{ canContinue ? '你可以再选择其他提醒方式。' : '请先备份密钥或在此浏览器记住密钥，再设置其他提醒。' }}</p>
          <button class="primary block" :disabled="!canContinue || busy" @click="setupAlerts">设置新祝福通知</button>
        </section>
        <button class="minor block" @click="close">{{ fresh ? '进入我的树' : '完成' }}<ArrowRight /></button>
      </div>
      <ShareSheet
        v-else-if="panel === 'share' && tree && canEditTree"
        :tree="tree"
        :url="url"
        :page="shownPage"
        :scale="treeScale(growthProgress)"
        :local="local"
        :busy="busy"
        @copy="(v, label) => copy(v, false, false, label)"
        @open-poster="exportPoster"
        @toggle-receiving="receiving"
        @edit-access="editSpace('access')"
        @renew="renew"
        @status="onShareStatus"
      />
      <PosterStudio v-else-if="panel === 'poster' && tree && canEditTree && tree.visibility !== 'private'" :tree="tree" :link="url" :page="shownPage" :scale="treeScale(growthProgress)" :local="local" @back="modal('share')" />
      <Mailbox
        v-else-if="tree && owner && (panel === 'inbox' || (panel === 'read' && fromInbox))"
        v-show="panel === 'inbox'"
        :tree="tree"
        :busy="busy"
        :marks="marks"
        :locked="locked"
        :now="now"
        @read="read"
        @hide="hide"
        @invite="modal('share')"
        @star="star"
        @persist="toggleSave"
        @clear="clearMarks"
      />
      <div v-else-if="panel === 'about'" class="simple">
        <h2>冬枝怎么玩？</h2>
        <h3>01　挑一棵树</h3>
        <p>点树两侧的箭头换树，点树名查看全部 {{ trees.length }} 款。种下后，请备份树主密钥。换设备时可在「我的树」恢复。</p>
        <h3>02　邀请朋友</h3>
        <p>确认树允许访客访问、已开启收信，再分享链接或海报。链接可以转发。朋友能选择挂件和信纸，写下公开或私密的祝福。</p>
        <h3>03　等一封来信</h3>
        <p>种树时选好拆信时间，创建后就不能改。到时点挂件即可读信。能访问这棵树的人可以读公开祝福。私密祝福的正文和附件经过端到端加密，树主和已授权的阅读设备可解密。</p>
        <button class="primary block" @click="anotherTree"><Sprout />{{ translate('plantTree') }}</button>
      </div>
      <Reader
        @seen="acknowledgeWish"
        v-if="panel === 'read' && active"
        :tree="current"
        :wish="active"
        :paper="activePaper"
        :format="activeFormat"
        :attachments="activeAttachments"
        :replies="activeReplies"
        :has-reply-key="!!activeReplyKey"
        :index="readIndex"
        :total="queue.length"
        :now="now"
        :starred="marks.starred.has(active.id)"
        :owner="!!owner"
        :demo="!tree"
        :verified="verified"
        :opening="opening"
        :error="openError"
        :body="body"
        :locked="locked"
        :busy="busy"
        @open="read(active)"
        @inbox="modal('inbox')"
        @compose="compose"
        @jump="jump"
        @star="star(active.id)"
        @download="exportLetter"
        @copy-body="copyLetter"
        @delete-wish="deleteWish"
        @report-status="reportStatus" @report-wish="reportWish"
        @send-reply="sendReply"
      />
      <div v-if="error || toast" role="status" class="toast" :class="{ err: error }" @click="error = ''; toast = ''">{{ error || toast }}</div>
    </div>
  </dialog>
  </template>
</template>
