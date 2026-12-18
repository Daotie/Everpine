<script setup lang="ts">
import { confirmAction } from '../confirmAction'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import QRCode from 'qrcode'
import {
  Activity, Server, Trees, Mail, ShieldCheck, HardDrive, Bell, Settings, Cloud, MessageSquare,
  LogOut, Sun, Moon, RefreshCw, KeyRound, Trash2, AlertTriangle, CheckCircle2,
} from 'lucide-vue-next'
import { getOpsToken, setOpsToken, opsRequest, OpsError } from './opsApi'
import { lowPower, weakNetMode } from '../scene'
import './ops.css'
import AnnouncementEditor from './AnnouncementEditor.vue'
import NotificationOps from './NotificationOps.vue'

type Tab = 'overview' | 'trees' | 'wishes' | 'collective' | 'infra' | 'feedback' | 'security' | 'backups' | 'delivery' | 'settings'

const dark = ref(true)
try { dark.value = localStorage.getItem('everpine.ops.theme') !== 'light' } catch { /* use the winter theme */ }
watch(dark, v => {
  try { localStorage.setItem('everpine.ops.theme', v ? 'dark' : 'light') } catch {}
})

const authed = ref(!!getOpsToken())
const admin = ref<{ id: string; username: string; role: string; totpEnabled: boolean } | null>(null)
const sessions = ref<any[]>([])
const canManage = computed(() => ['admin','superadmin'].includes(admin.value?.role || ''))
const canConfigure = computed(() => admin.value?.role === 'superadmin')
const credentialDialog = ref<HTMLDialogElement>()
const credentialPrompt = ref('')
const credential = ref('')
let confirmCallback: ((value:string)=>void) | undefined
function confirmAdmin(message: string): Promise<string> {
  if (!credentialDialog.value || confirmCallback) return Promise.resolve('')
  credentialPrompt.value = message
  credential.value = ''
  credentialDialog.value.showModal()
  return new Promise(resolve => { confirmCallback = resolve })
}
function closePrompt(proceed=false) {
  confirmCallback?.(proceed ? credential.value : '')
  confirmCallback = undefined
  credential.value = credentialPrompt.value = ''
  credentialDialog.value?.close()
}

// Login form
const username = ref('')
const password = ref('')
const totp = ref('')
const totpRequired = ref(false)
const loginBusy = ref(false)
const loginError = ref('')

// Console state
const tab = ref<Tab>('overview')
const loadingTab = ref<Tab>()
let loadSequence = 0
const busy = ref(false)
const error = ref('')
const notice = ref('')
const range = ref<'1h' | '24h' | '7d'>('1h')

const overview = ref<any>(null)
const historyPoints = ref<any[]>([])
const treesList = ref<any[]>([])
const treeSearch = ref('')
const treeVisFilter = ref('')
const wishesList = ref<any[]>([])
const wishScope = ref<'public' | 'private'>('public')
const reportsList = ref<any[]>([])
const collectiveData = ref<any>(null)
const securityData = ref<any>(null)
const backupsData = ref<any>(null)
const alertsData = ref<any>(null)
const costData = ref<any>(null)
const capacityData = ref<any>(null)
const versionData = ref<any>(null)
const migrationData = ref<any>(null)
const drillResult = ref<any>(null)
const feedbackData = ref<any>(null)
const incTitle = ref('')
const incSummary = ref('')
const incSeverity = ref<'info' | 'degraded' | 'outage' | 'maintenance'>('maintenance')
const settingsForm = ref<any>(null)
const confirmPwd = ref('')

// TOTP setup
const totpSetupData = ref<{ secret: string; uri: string; qr: string } | null>(null)
const totpVerifyCode = ref('')

let pollId = 0

function flash(msg: string) {
  notice.value = msg
  setTimeout(() => { if (notice.value === msg) notice.value = '' }, 4000)
}

function fmtTime(ts: number | string | null) {
  if (!ts) return '—'
  const d = typeof ts === 'number' ? new Date(ts * 1000) : new Date(/^\d{4}-\d{2}-\d{2} /.test(ts) ? ts.replace(' ','T') + 'Z' : ts)
  return isNaN(d.getTime()) ? String(ts) : d.toLocaleString('zh-CN', { hour12: false })
}

const mediaNames: Record<string, string> = {image:'图片', handwriting:'手写', audio:'语音', custom_ornament:'自定义挂件'}
function publicMedia(w: any) {
  return Object.entries(w.attachmentKinds || {}).map(([kind, count]) => (mediaNames[kind] || '附件') + ' × ' + count).join(' · ')
}

function fmtUptime(sec: number | null) {
  if (sec === null || sec === undefined) return '—'
  const d = Math.floor(sec / 86400)
  const h = Math.floor((sec % 86400) / 3600)
  const m = Math.floor((sec % 3600) / 60)
  return `${d}d ${h}h ${m}m`
}

async function doLogin() {
  loginBusy.value = true
  loginError.value = ''
  try {
    const res = await opsRequest('auth/login', 'POST', {
      username: username.value.trim(),
      password: password.value,
      ...(totp.value.trim() ? { totp: totp.value.trim() } : {}),
    })
    setOpsToken(res.token)
    admin.value = res.admin
    authed.value = true
    password.value = ''
    totp.value = ''
    totpRequired.value = false
    await loadAll()
  } catch (e) {
    if (e instanceof OpsError && e.totpRequired) totpRequired.value = true
    loginError.value = e instanceof Error ? e.message : '登录失败'
  } finally {
    loginBusy.value = false
  }
}

async function doLogout() {
  try { await opsRequest('auth/logout', 'POST') } catch {}
  setOpsToken('')
  authed.value = false
  admin.value = null
}
watch(authed, value => {
  if (value) return
  closePrompt()
  admin.value = null
  tab.value = 'overview'
  totpSetupData.value = null
  totpVerifyCode.value = confirmPwd.value = notice.value = error.value = ''
  incTitle.value = incSummary.value = treeSearch.value = ''
  for (const data of [overview,collectiveData,securityData,backupsData,alertsData,costData,capacityData,versionData,migrationData,drillResult,feedbackData,settingsForm]) data.value = null
  for (const list of [historyPoints,treesList,wishesList,reportsList,sessions]) list.value = []
}, {flush:'sync'})

async function loadMe() {
  const me = await opsRequest('auth/me')
  admin.value = me.admin
  sessions.value = me.activeSessions || []
}

async function loadOverview() {
  const [ov, hist] = await Promise.all([
    opsRequest('overview'),
    opsRequest('metrics/history?range=' + range.value),
  ])
  overview.value = ov
  historyPoints.value = hist.points || []
  if (!settingsForm.value && ov.settings) {
    settingsForm.value = JSON.parse(JSON.stringify(ov.settings))
  }
}

async function loadTab(t: Tab, background = false) {
  const seq = background ? 0 : ++loadSequence
  if (!background) loadingTab.value = t
  error.value = ''
  try {
    if (t === 'overview') await loadOverview()
    else if (t === 'trees') {
      const qs = new URLSearchParams()
      if (treeSearch.value.trim()) qs.set('q', treeSearch.value.trim())
      if (treeVisFilter.value) qs.set('visibility', treeVisFilter.value)
      treesList.value = (await opsRequest('trees?' + qs.toString())).trees || []
    } else if (t === 'wishes') {
      const requestedScope = wishScope.value
      wishesList.value = []
      const [w, r] = await Promise.all([
        opsRequest('wishes?scope=' + wishScope.value),
        canManage.value ? opsRequest('reports') : Promise.resolve({reports:[]}),
      ])
      if (!authed.value || requestedScope !== wishScope.value || (!background && seq !== loadSequence)) return
      wishesList.value = w.wishes || []
      reportsList.value = r.reports || []
    } else if (t === 'collective') {
      collectiveData.value = await opsRequest('collective')
    } else if (t === 'security') {
      const [sec] = await Promise.all([opsRequest('security'), loadMe()])
      securityData.value = sec
    } else if (t === 'backups') {
      const [bk, al] = await Promise.all([opsRequest('backups'), opsRequest('alerts')])
      backupsData.value = bk
      alertsData.value = al
    } else if (t === 'infra') {
      const [co, ca, ve, mi] = await Promise.all([
        opsRequest('cost'),
        opsRequest('capacity'),
        opsRequest('version'),
        opsRequest('migration-readiness'),
      ])
      costData.value = co
      capacityData.value = ca
      versionData.value = ve
      migrationData.value = mi
    } else if (t === 'feedback') {
      feedbackData.value = await opsRequest('feedback')
    } else if (t === 'settings') {
      settingsForm.value = JSON.parse(JSON.stringify((await opsRequest('settings')).settings))
    }
  } catch (e) {
    if (e instanceof OpsError && e.status === 401) {
      authed.value = false
      return
    }
    error.value = e instanceof Error ? e.message : '加载数据失败'
  } finally {
    if (!background && seq === loadSequence) loadingTab.value = undefined
  }
}

async function loadAll() {
  busy.value = true
  try {
    await loadMe()
    await loadTab(tab.value)
  } catch (e) {
    if (e instanceof OpsError && e.status === 401) authed.value = false
    else error.value = e instanceof Error ? e.message : '初始化失败'
  } finally {
    busy.value = false
  }
}

watch(tab, next => { if (authed.value) void loadTab(next) })
watch(range, () => { if (authed.value && tab.value === 'overview') void loadTab('overview') })
watch(wishScope, () => { if (authed.value && tab.value === 'wishes') void loadTab('wishes') })

async function collectNow() {
  busy.value = true
  try {
    await opsRequest('metrics/collect', 'POST')
    await loadOverview()
    flash('已采集并写入最新服务器与数据库监控样本')
  } catch (e) {
    error.value = e instanceof Error ? e.message : '采集失败'
  } finally {
    busy.value = false
  }
}

async function patchTree(tree: any, changes: Record<string, unknown>) {
  try {
    await opsRequest('trees/' + tree.id, 'PATCH', changes)
    await loadTab('trees')
    flash('已更新圣诞树配置并记录审计日志')
  } catch (e) {
    error.value = e instanceof Error ? e.message : '更新失败'
  }
}

async function renewShare(tree: any) {
  if (!await confirmAction('重置链接', `确定重置「${tree.nickname || '匿名朋友'}」的分享链接？旧链接将立即失效。`)) return
  try {
    await opsRequest('trees/' + tree.id + '/renew-share', 'POST')
    await loadTab('trees')
    flash('已重置分享链接')
  } catch (e) {
    error.value = e instanceof Error ? e.message : '重置失败'
  }
}

async function deleteTree(tree: any) {
  const pwd = await confirmAdmin(`危险操作：永久删除圣诞树「${tree.nickname || tree.id}」及其全部祝福。\n请输入管理员密码确认：`)
  if (!pwd) return
  try {
    await opsRequest('trees/' + tree.id, 'DELETE', { confirmPassword: pwd })
    await loadTab('trees')
    flash('已永久删除该圣诞树')
  } catch (e) {
    error.value = e instanceof Error ? e.message : '删除失败'
  }
}

async function deleteWish(w: any) {
  if (!await confirmAction('永久删除', '确定永久删除该祝福？')) return
  try {
    await opsRequest('wishes/' + w.id, 'DELETE')
    await loadTab('wishes')
    flash('已删除该祝福')
  } catch (e) {
    error.value = e instanceof Error ? e.message : '删除失败'
  }
}

const reviewLabels:Record<string,string>={open:'待处理',reviewing:'处理中',resolved:'已处理'}
const topicLabels:Record<string,string>={bug:'使用故障',suggestion:'功能建议',experience:'操作体验',defaults:'默认选项',ui:'界面体验',security:'安全报告',compatibility:'设备兼容',abusive:'不友好内容',harassment:'骚扰',privacy:'个人信息',spam:'广告或刷屏',scam_fraud:'诈骗',explicit_porn:'色情',gambling:'赌博',drugs:'违禁品',external_link:'外部链接',other:'其他'}
async function showScreenshot(item:any) {
  if(item.image){item.image='';return}
  try {item.image=(await opsRequest('feedback/'+item.id+'/image')).image}
  catch {error.value='无法加载截图，请稍后重试。'}
}
async function review(kind:'reports'|'feedback',item:any) {
  if(item.saving)return
  item.saving=true
  const status=item.status==='open'?'reviewing':item.status==='reviewing'?'resolved':'open'
  try {
    item.status=(await opsRequest(kind+'/'+item.id,'PATCH',{status})).status
    flash('已更新为「'+reviewLabels[item.status]+'」')
  } catch (e) {
    error.value = e instanceof Error ? e.message : '操作失败'
  } finally {item.saving=false}
}

async function removeCollective(treeShareOrId: string) {
  // Filter on the server so older shares outside the latest 100 can be found.
  try {
    const all = (await opsRequest('trees?visibility=public&q=' + encodeURIComponent(treeShareOrId))).trees || []
    const target = all.find((t: any) => t.share === treeShareOrId || t.id === treeShareOrId)
    if (!target) { error.value = '未找到目标树木'; return }
    if (!await confirmAction('移出共生之树', `确定将「${target.nickname || '匿名朋友'}」从共生之树移除？`)) return
    await opsRequest('collective/' + target.id + '/remove', 'POST')
    await loadTab('collective')
    flash('已从共生之树移除并刷新缓存')
  } catch (e) {
    error.value = e instanceof Error ? e.message : '移除失败'
  }
}

async function startTotpSetup() {
  try {
    const res = await opsRequest('auth/totp/setup', 'POST')
    const qr = await QRCode.toDataURL(res.uri, { width: 200, margin: 2 })
    totpSetupData.value = { secret: res.secret, uri: res.uri, qr }
  } catch (e) {
    error.value = e instanceof Error ? e.message : '初始化 TOTP 失败'
  }
}

async function enableTotp() {
  try {
    await opsRequest('auth/totp/enable', 'POST', { code: totpVerifyCode.value.trim() })
    totpSetupData.value = null
    totpVerifyCode.value = ''
    await loadMe()
    flash('已开启 TOTP 双因素认证')
  } catch (e) {
    error.value = e instanceof Error ? e.message : '验证失败'
  }
}

async function disableTotp() {
  const pwd = await confirmAdmin('关闭 TOTP 双因素认证需要输入当前管理员密码确认：')
  if (!pwd) return
  try {
    await opsRequest('auth/totp/disable', 'POST', { confirmPassword: pwd })
    await loadMe()
    flash('已关闭 TOTP 双因素认证')
  } catch (e) {
    error.value = e instanceof Error ? e.message : '操作失败'
  }
}

async function revokeAllSessions() {
  const pwd = await confirmAdmin('撤销全部管理员会话（含当前设备）需要输入管理员密码确认：')
  if (!pwd) return
  try {
    await opsRequest('auth/revoke-all', 'POST', { confirmPassword: pwd })
    setOpsToken('')
    authed.value = false
  } catch (e) {
    error.value = e instanceof Error ? e.message : '撤销失败'
  }
}

async function resolveAlert(id: string) {
  try {
    await opsRequest('alerts/' + id + '/resolve', 'POST')
    await loadTab('backups')
    flash('已标记告警为已解决')
  } catch (e) {
    error.value = e instanceof Error ? e.message : '操作失败'
  }
}

async function saveSettings() {
  if (!settingsForm.value) return
  try {
    const payload = { ...settingsForm.value, ...(confirmPwd.value ? { confirmPassword: confirmPwd.value } : {}) }
    delete payload.announcement
    const res = await opsRequest('settings', 'PATCH', payload)
    settingsForm.value = JSON.parse(JSON.stringify(res.settings))
    confirmPwd.value = ''
    flash('系统配置已保存并记录审计日志')
  } catch (e) {
    error.value = e instanceof Error ? e.message : '保存失败'
  }
}

function polyline(key: 'cpu' | 'mem' | 'disk' | 'latencyMs', maxVal = 100): string {
  const pts = historyPoints.value.filter(p => p[key] !== null && p[key] !== undefined)
  if (pts.length < 2) return ''
  const w = 420
  const h = 110
  const cap = Math.max(maxVal, ...pts.map(p => Number(p[key])))
  return pts
    .map((p, i) => {
      const x = (i / (pts.length - 1)) * w
      const y = h - (Number(p[key]) / cap) * (h - 12) - 6
      return `${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(' ')
}

async function runBackupDrill() {
  busy.value = true
  try {
    drillResult.value = await opsRequest('backups/drill', 'POST')
    flash(drillResult.value.ok ? '已识别 SQL 文件头，尚未验证恢复' : '未找到备份文件或未识别 SQL 文件头')
  } catch (e) {
    error.value = e instanceof Error ? e.message : '演练失败'
  } finally {
    busy.value = false
  }
}

async function publishIncident() {
  if (!incTitle.value.trim()) return
  try {
    await opsRequest('incidents', 'POST', {
      severity: incSeverity.value,
      status: 'active',
      title: incTitle.value.trim(),
      summary: incSummary.value.trim() || null,
    })
    incTitle.value = ''
    incSummary.value = ''
    await loadTab('feedback')
    flash('已发布公开状态页公告')
  } catch (e) {
    error.value = e instanceof Error ? e.message : '发布失败'
  }
}

async function resolveIncident(id: string) {
  try {
    await opsRequest('incidents/' + id + '/resolve', 'POST')
    await loadTab('feedback')
    flash('已将该状态事件标记为已恢复')
  } catch (e) {
    error.value = e instanceof Error ? e.message : '操作失败'
  }
}

const navItems: Array<{ id: Tab; label: string; icon: any }> = [
  { id: 'overview', label: '监控总览', icon: Activity },
  { id: 'trees', label: '圣诞树管理', icon: Trees },
  { id: 'wishes', label: '公开祝福与举报', icon: Mail },
  { id: 'collective', label: '共生之树管理', icon: Server },
  { id: 'infra', label: '成本、容量与迁移', icon: Cloud },
  { id: 'feedback', label: '用户反馈与状态', icon: MessageSquare },
  { id: 'security', label: '安全与审计', icon: ShieldCheck },
  { id: 'delivery', label: '用户通知', icon: Bell },
  { id: 'backups', label: '备份与告警', icon: HardDrive },
  { id: 'settings', label: '首页公告与系统设置', icon: Settings },
]

const dailyMax = computed(() => {
  const rows = overview.value?.business?.daily || []
  return Math.max(1, ...rows.map((d: any) => Math.max(d.trees, d.wishes)))
})

onMounted(() => {
  if (authed.value) void loadAll()
  pollId = window.setInterval(() => {
    if (authed.value && tab.value === 'overview' && !document.hidden) void loadTab('overview', true)
  }, 10000)
})

onBeforeUnmount(() => { clearInterval(pollId); closePrompt() })
</script>

<template>
  <div class="ops-shell" :class="{ dark, 'ops-lite': lowPower || weakNetMode() }">
    <dialog ref="credentialDialog" class="ops-login-card" aria-labelledby="credential-title" @cancel.prevent="closePrompt()">
      <form @submit.prevent="closePrompt(true)">
        <h2 id="credential-title">再次验证管理员身份</h2>
        <p>{{ credentialPrompt }}</p>
        <label class="ops-field">管理员密码<input v-model="credential" type="password" autocomplete="current-password" required autofocus></label>
        <div class="ops-topbar-actions"><button type="button" class="ops-btn" @click="closePrompt()">取消</button><button class="ops-btn primary">确认</button></div>
      </form>
    </dialog>
    <!-- Independent Admin Authentication Gate -->
    <div v-if="!authed" class="ops-login-wrap">
      <form class="ops-login-card" :aria-busy="loginBusy" @submit.prevent="doLogin">
        <div class="ops-brand" style="border:0;padding:0;margin:0 0 12px">
          <small>EVERPINE CONTROL CENTER</small>
          <h1>站主运维管理中心</h1>
        </div>
        <p>独立认证入口。无公开注册，管理员账号仅通过服务器 CLI 创建。</p>
        <div v-if="loginError" class="ops-alert-banner" role="alert">{{ loginError }}</div>
        <label class="ops-field">管理员账号
          <input v-model="username" autocomplete="username" required placeholder="输入 CLI 创建的管理员用户名">
        </label>
        <label class="ops-field">密码
          <input v-model="password" type="password" autocomplete="current-password" required>
        </label>
        <label v-if="totpRequired" class="ops-field">TOTP 双因素动态码（6 位）
          <input v-model="totp" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" placeholder="请输入验证器 6 位数字" required>
        </label>
        <button class="ops-btn primary" style="width:100%;height:40px" :disabled="loginBusy">
          <KeyRound />{{ loginBusy ? '验证中…' : '安全登录' }}
        </button>
      </form>
    </div>

    <!-- Authenticated Operations Control Center -->
    <div v-else class="ops-layout">
      <aside class="ops-nav">
        <div class="ops-brand">
          <small>EVERPINE OPS</small>
          <strong>站主运维中心</strong>
        </div>
        <button
          v-for="item in navItems.filter(i => (!['feedback','delivery'].includes(i.id) || canManage) && (i.id !== 'settings' || canConfigure))"
          :key="item.id"
          type="button"
          :aria-current="tab === item.id ? 'page' : undefined"
          @click="tab = item.id"
        >
          <component :is="item.icon" />{{ item.label }}
        </button>
        <div class="ops-nav-footer">
          <button type="button" @click="dark = !dark"><component :is="dark ? Sun : Moon" />{{ dark ? '浅色模式' : '深色模式' }}</button>
          <button type="button" @click="doLogout"><LogOut />安全退出 ({{ admin?.username }})</button>
        </div>
      </aside>

      <main class="ops-main" :class="{ 'ops-loading': loadingTab === tab || busy }">
        <div v-if="error" class="ops-alert-banner" role="alert">{{ error }}</div>
        <div v-if="notice" class="ops-info-banner" role="status">{{ notice }}</div>

        <!-- TAB 1: Overview & Real System / App Monitoring -->
        <section v-if="tab === 'overview'">
          <div class="ops-topbar">
            <h2>系统与应用监控总览</h2>
            <div class="ops-topbar-actions">
              <span v-if="overview?.live" class="ops-badge neutral">数据源：{{ overview.live.source }}</span>
              <button type="button" class="ops-btn" v-if="canManage" :disabled="busy" @click="collectNow"><RefreshCw />立即采集样本</button>
            </div>
          </div>

          <template v-if="overview">
            <div v-if="overview.alerts?.length" class="ops-alert-banner">
              <strong><AlertTriangle style="display:inline;width:15px;vertical-align:-2px" /> 当前存在 {{ overview.alerts.length }} 条活跃告警：</strong>
              {{ overview.alerts.map((a: any) => a.title + '（' + a.detail + '）').join('；') }}
            </div>

            <div class="ops-grid">
              <div class="ops-card">
                <div class="ops-kpi-label">CPU / 系统负载 ({{ overview.live.cpu.coreCount }} 核)</div>
                <div class="ops-kpi-value">{{ overview.live.cpu.usagePercent !== null ? overview.live.cpu.usagePercent + '%' : 'N/A' }}</div>
                <div class="ops-kpi-sub">Load: {{ (overview.live.cpu.load || []).map((v: any) => v ?? '—').join(' / ') }}</div>
              </div>
              <div class="ops-card">
                <div class="ops-kpi-label">内存使用率</div>
                <div class="ops-kpi-value">{{ overview.live.memory.usedPercent !== null ? overview.live.memory.usedPercent + '%' : (overview.live.memory.phpProcessMb + ' MB') }}</div>
                <div class="ops-kpi-sub">
                  <template v-if="overview.live.memory.totalMb">{{ overview.live.memory.usedMb }} / {{ overview.live.memory.totalMb }} MB (缓存 {{ overview.live.memory.cachedMb }} MB)</template>
                  <template v-else>PHP 进程内存（Linux 生产机显示完整系统内存）</template>
                </div>
              </div>
              <div class="ops-card">
                <div class="ops-kpi-label">磁盘容量</div>
                <div class="ops-kpi-value">{{ overview.live.disk.usedPercent !== null ? overview.live.disk.usedPercent + '%' : '—' }}</div>
                <div class="ops-kpi-sub">{{ overview.live.disk.usedGb }} / {{ overview.live.disk.totalGb }} GB（可用 {{ overview.live.disk.availableGb }} GB）</div>
              </div>
              <div class="ops-card">
                <div class="ops-kpi-label">MySQL ({{ overview.live.application.mysql.version || '—' }})</div>
                <div class="ops-kpi-value">{{ overview.live.application.mysql.connections ?? '—' }} <small style="font-size:13px">连接</small></div>
                <div class="ops-kpi-sub">库占用 {{ overview.live.application.mysql.databaseSizeMb }} MB · 慢查询 {{ overview.live.application.mysql.slowQueries ?? '—' }}</div>
              </div>
              <div class="ops-card">
                <div class="ops-kpi-label">HTTP 请求与延迟 (窗口 {{ overview.live.application.http.windowSeconds }}s)</div>
                <div class="ops-kpi-value">{{ overview.live.application.http.total }} <small style="font-size:13px">req</small></div>
                <div class="ops-kpi-sub"><template v-if="overview.live.application.http.total">P50 {{ overview.live.application.http.p50LatencyMs }}ms · P95 {{ overview.live.application.http.p95LatencyMs }}ms · P99 {{ overview.live.application.http.p99LatencyMs }}ms · 5xx {{ overview.live.application.http.s5xx }}</template><template v-else>本窗口尚无请求样本</template></div>
              </div>
              <div class="ops-card">
                <div class="ops-kpi-label">业务统计</div>
                <div class="ops-kpi-value">{{ overview.business.totalTrees }} <small style="font-size:13px">棵树</small></div>
                <div class="ops-kpi-sub">共生 {{ overview.business.collectiveTrees }} · 公开信 {{ overview.business.publicWishes }} · 密信 {{ overview.business.encryptedWishes }} · 举报 {{ overview.business.openReports }}</div>
              </div>
            </div>

            <div class="ops-two-col">
              <div class="ops-card">
                <div class="ops-topbar" style="margin-bottom:8px">
                  <h3 style="margin:0">资源历史趋势</h3>
                  <div class="ops-topbar-actions">
                    <button v-for="r in (['1h', '24h', '7d'] as const)" :key="r" type="button" class="ops-btn" :class="{ primary: range === r }" @click="range = r">{{ r }}</button>
                  </div>
                </div>
                <svg v-if="historyPoints.length >= 2" class="ops-chart" viewBox="0 0 420 120" preserveAspectRatio="none">
                  <polyline fill="none" stroke="#14b8a6" stroke-width="2" :points="polyline('disk', 100)" />
                  <polyline fill="none" stroke="#3b82f6" stroke-width="2" :points="polyline('cpu', 100)" />
                  <polyline fill="none" stroke="#f59e0b" stroke-width="2" :points="polyline('mem', 100)" />
                </svg>
                <p v-else class="ops-kpi-sub">暂无足够历史样本，点击右上角「立即采集样本」或配置每分钟 cron 采集后将自动绘制趋势曲线。</p>
                <div class="ops-kpi-sub" style="display:flex;gap:14px;margin-top:6px">
                  <span style="color:#3b82f6">● CPU%</span>
                  <span style="color:#f59e0b">● 内存%</span>
                  <span style="color:#14b8a6">● 磁盘%</span>
                </div>
              </div>

              <div class="ops-card">
                <h3>服务健康与近 14 日增长</h3>
                <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">
                  <span class="ops-badge ok"><CheckCircle2 style="width:12px;margin-right:4px" />Laravel {{ overview.live.system.laravelVersion }}</span>
                  <span class="ops-badge" :class="overview.live.application.mysql.ready ? 'ok' : 'danger'">MySQL {{ overview.live.application.mysql.ready ? '在线' : '异常' }}</span>
                  <span class="ops-badge neutral">PHP {{ overview.live.system.phpVersion }} ({{ overview.live.application.services.phpFpm }})</span>
                  <span class="ops-badge" :class="overview.live.system.debug ? 'danger' : 'ok'">APP_DEBUG={{ overview.live.system.debug ? 'true' : 'false' }}</span>
                  <span class="ops-badge neutral">运行 {{ fmtUptime(overview.live.system.uptimeSeconds) }}</span>
                </div>
                <div style="display:flex;align-items:flex-end;gap:4px;height:78px;padding-top:8px">
                  <div v-for="d in overview.business.daily" :key="d.date" style="flex:1;display:flex;flex-direction:column;align-items:center;gap:2px" :title="`${d.date}: +${d.trees} 树 / +${d.wishes} 祝福`">
                    <div class="ops-daily-bars" style="width:100%;display:flex;gap:1px;align-items:flex-end;height:56px">
                      <i :style="{ flex: 1, background: '#0f766e', borderRadius: '2px', height: Math.max(0, (d.trees / dailyMax) * 56) + 'px' }" />
                      <i :style="{ flex: 1, background: '#f59e0b', borderRadius: '2px', height: Math.max(0, (d.wishes / dailyMax) * 56) + 'px' }" />
                    </div>
                    <span style="font-size:9px;color:var(--ops-muted)">{{ d.date.slice(8) }}</span>
                  </div>
                </div>
                <div class="ops-kpi-sub" style="margin-top:4px">青色=每日新建树 · 琥珀色=每日新祝福</div>
              </div>
            </div>
          </template>
        </section>

        <!-- TAB 2: Trees Management -->
        <section v-else-if="tab === 'trees'">
          <div class="ops-topbar">
            <h2>圣诞树管理</h2>
            <div class="ops-topbar-actions">
              <input v-model="treeSearch" placeholder="按昵称 / UUID / 分享码搜索" class="ops-btn" style="width:210px" @keydown.enter="loadTab('trees')">
              <select v-model="treeVisFilter" class="ops-btn" @change="loadTab('trees')">
                <option value="">全部权限</option>
                <option value="public">公开</option>
                <option value="unlisted">仅限链接</option>
                <option value="private">私密</option>
              </select>
              <button type="button" class="ops-btn primary" @click="loadTab('trees')">查询</button>
            </div>
          </div>
          <div class="ops-card ops-table-wrap">
            <table class="ops-table">
              <thead>
                <tr><th>树主昵称 / ID</th><th>权限</th><th>共生</th><th>祝福 (密信)</th><th>收信</th><th>配额</th><th>操作</th></tr>
              </thead>
              <tbody>
                <tr v-for="t in treesList" :key="t.id">
                  <td><strong>{{ t.nickname || '匿名朋友' }}</strong><br><small style="color:var(--ops-muted)">{{ t.id.slice(0, 8) }} · {{ fmtTime(t.createdAt) }}</small></td>
                  <td>
                    <select :disabled="!canManage" :value="t.visibility" class="ops-btn" @change="patchTree(t, { visibility: ($event.target as HTMLSelectElement).value })">
                      <option value="public">公开</option>
                      <option value="unlisted">仅链接</option>
                      <option value="private">私密</option>
                    </select>
                  </td>
                  <td>
                    <span class="ops-badge" :class="t.collectiveOptIn ? 'ok' : 'neutral'">
                      {{ t.collectiveOptIn ? '#' + (t.collectiveSlot + 1) : '未参与' }}
                    </span>
                  </td>
                  <td>{{ t.wishCount }}（密 {{ t.encryptedCount }}）</td>
                  <td>
                    <button type="button" class="ops-btn" :disabled="!canManage" @click="patchTree(t, { accepting: !t.accepting })">{{ t.accepting ? '收信中' : '已暂停' }}</button>
                  </td>
                  <td>{{ t.wishQuota ?? '默认' }}</td>
                  <td style="display:flex;gap:6px;flex-wrap:wrap">
                    <button type="button" class="ops-btn" v-if="canManage" @click="renewShare(t)">重置链接</button>
                    <button type="button" class="ops-btn danger" v-if="canConfigure" aria-label="永久删除此树" @click="deleteTree(t)"><Trash2 /></button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <!-- TAB 3: Public Wishes & Reports -->
        <section v-else-if="tab === 'wishes'">
          <div class="ops-topbar">
            <h2>公开祝福审核与举报处理</h2>
            <div class="ops-topbar-actions">
              <button type="button" class="ops-btn" :class="{ primary: wishScope === 'public' }" @click="wishScope = 'public'">公开祝福</button>
              <button type="button" class="ops-btn" :class="{ primary: wishScope === 'private' }" @click="wishScope = 'private'">端到端加密祝福（仅元数据）</button>
              <button type="button" class="ops-btn" @click="loadTab('wishes')" :disabled="loadingTab === 'wishes'"><RefreshCw />刷新列表</button>
            </div>
          </div>
          <div class="ops-info-banner">
            管理员仅可审查公开祝福及树主主动附带明文的举报记录。公开祝福到拆信时间才显示摘要。附件只列类型与数量，私密祝福不显示正文和附件。
          </div>
          <div class="ops-card ops-table-wrap" style="margin-bottom:16px">
            <h3>{{ wishScope === 'public' ? '最新公开祝福' : '最新私密祝福（端到端加密）' }}</h3>
            <table class="ops-table">
              <thead><tr><th>所属树</th><th>署名</th><th>正文摘要</th><th>时间</th><th>操作</th></tr></thead>
              <tbody>
                <tr v-for="w in wishesList" :key="w.id">
                  <td>{{ w.treeNickname || '匿名朋友' }}</td>
                  <td>{{ w.author || '匿名朋友' }}</td>
                  <td>
                    <span v-if="w.private" class="ops-badge neutral">[端到端加密密文 · 管理员不可见]</span>
                    <template v-else>
                      <span v-if="w.sealed" class="ops-badge neutral">未到拆信时间<template v-if="w.opensAt"> · {{ fmtTime(w.opensAt) }}</template></span>
                      <span v-else-if="w.contentPreview?.trim()" style="overflow-wrap:anywhere">{{ w.contentPreview }}</span>
                      <span v-else-if="publicMedia(w)" class="ops-badge warn">有附件，无可显示的正文</span>
                      <span v-else class="ops-badge warn">暂无可显示的正文，请核查</span>
                      <div v-if="publicMedia(w)"><small>{{ publicMedia(w) }}</small></div>
                    </template>
                  </td>
                  <td>{{ fmtTime(w.createdAt) }}</td>
                  <td><button type="button" class="ops-btn danger" v-if="canManage" @click="deleteWish(w)">删除</button></td>
                </tr>
              </tbody>
            </table>
          </div>
          <div v-if="canManage" class="ops-card ops-table-wrap">
            <h3>树主举报记录 ({{ reportsList.length }})</h3>
            <table class="ops-table">
              <thead><tr><th>类别</th><th>备注</th><th>自愿举证明文</th><th>时间</th><th>操作</th></tr></thead>
              <tbody>
                <tr v-for="rep in reportsList" :key="rep.id">
                  <td><span class="ops-badge warn">{{ topicLabels[rep.category] || rep.category }}</span></td>
                  <td>{{ rep.note || '—' }}</td>
                  <td><details v-if="rep.include_plaintext && rep.reported_content"><summary>查看自愿附文</summary><p style="white-space:pre-wrap;overflow-wrap:anywhere;max-width:360px">{{rep.reported_content}}</p></details><span v-else>{{rep.include_plaintext?'暂不可读':'未附文'}}</span></td>
                  <td>{{ fmtTime(rep.created_at) }}</td>
                  <td>{{ reviewLabels[rep.status] }} <button type="button" class="ops-btn" :disabled="rep.saving" @click="review('reports',rep)">{{rep.status==='open'?'开始处理':rep.status==='reviewing'?'标记已处理':'重新打开'}}</button></td>
                </tr>
                <tr v-if="!reportsList.length"><td colspan="5" style="color:var(--ops-muted);text-align:center">暂无待处理举报</td></tr>
              </tbody>
            </table>
          </div>
        </section>

        <!-- TAB 4: Collective Management -->
        <section v-else-if="tab === 'collective'">
          <div class="ops-topbar">
            <h2>共生之树管理</h2>
            <button type="button" class="ops-btn" @click="loadTab('collective')"><RefreshCw />刷新</button>
          </div>
          <template v-if="collectiveData">
            <div class="ops-grid">
              <div class="ops-card"><div class="ops-kpi-label">参与的树</div><div class="ops-kpi-value">{{ collectiveData.stats.totalTrees }}</div></div>
              <div class="ops-card"><div class="ops-kpi-label">当前阶段</div><div class="ops-kpi-value">{{ collectiveData.stage.name }}</div><div class="ops-kpi-sub">进度 {{ Math.round(collectiveData.stage.progress * 100) }}%</div></div>
              <div class="ops-card"><div class="ops-kpi-label">轮廓容量</div><div class="ops-kpi-value">{{ collectiveData.stage.outlineSlots }}</div><div class="ops-kpi-sub">{{ collectiveData.stage.outlineRows }} 层三角树冠</div></div>
            </div>
            <div class="ops-card ops-table-wrap">
              <table class="ops-table">
                <thead><tr><th>席位</th><th>树主昵称</th><th>成长阶段</th><th>公开祝福</th><th>加入时间</th><th>操作</th></tr></thead>
                <tbody>
                  <tr v-for="ct in collectiveData.trees" :key="ct.slot">
                    <td>#{{ ct.slot + 1 }}</td>
                    <td>{{ ct.nickname || '匿名朋友' }}</td>
                    <td>Stage {{ ct.growthStage }}</td>
                    <td>{{ ct.wishCount }}</td>
                    <td>{{ fmtTime(ct.joinedAt) }}</td>
                    <td><button type="button" class="ops-btn danger" v-if="canManage" @click="removeCollective(ct.share)">移出共生之树</button></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </template>
        </section>

        <!-- TAB 4.5: Cloud Cost, Capacity Forecast, Version & Migration Assistant -->
        <section v-else-if="tab === 'infra'">
          <div class="ops-topbar">
            <h2>云成本、容量预测、版本与服务器迁移助手</h2>
            <button type="button" class="ops-btn" @click="loadTab('infra')"><RefreshCw />刷新</button>
          </div>
          <div class="ops-two-col">
            <div class="ops-card" v-if="costData">
              <h3>云资源费用监控（{{ costData.provider }}）</h3>
              <p class="ops-kpi-sub">状态：<span class="ops-badge" :class="costData.configured ? 'ok' : 'warn'">{{ costData.configured ? '已读取账单摘要' : '未配置账单导出' }}</span></p>
              <p class="ops-kpi-sub" style="margin-top:8px">{{ costData.note || costData.message }}</p>
              <pre class="ops-log" v-if="costData.configured">{{ JSON.stringify(costData.billing,null,2) }}</pre>
              <ul v-if="costData.setupGuide?.length" style="font-size:12px;color:var(--ops-muted);padding-left:18px;margin-top:8px">
                <li v-for="(s, i) in costData.setupGuide" :key="i">{{ s }}</li>
              </ul>
            </div>

            <div class="ops-card" v-if="capacityData">
              <h3>容量分析与耗尽预测</h3>
              <p class="ops-kpi-sub">MySQL：<strong>{{ capacityData.databaseSizeMb }} MB</strong> · 密文：<strong>{{ capacityData.ciphertextMb }} MB</strong> · 日志：<strong>{{ capacityData.logMb }} MB</strong></p>
              <p class="ops-kpi-sub" style="margin-top:6px">磁盘剩余：<strong>{{ capacityData.disk?.availableGb ?? '—' }} GB</strong>（已用 {{ capacityData.disk?.usedPercent ?? '—' }}%）</p>
              <p class="ops-kpi-sub" style="margin-top:6px">
                <strong>{{ capacityData.forecast?.estimatedDaysUntilFull != null ? '以当前速度预计约 ' + capacityData.forecast.estimatedDaysUntilFull + ' 天后接近上限' : capacityData.forecast?.note }}</strong>
                <br>{{ capacityData.forecast?.sampleCount }} 个样本 <template v-if="capacityData.forecast?.sufficient">· 跨度 {{ capacityData.forecast.spanDays }} 天 · 日增 {{ capacityData.forecast.dailyGrowthGb }} GB</template>
              </p>
            </div>
          </div>

          <div class="ops-two-col" style="margin-top:16px">
            <div class="ops-card" v-if="versionData">
              <h3>版本管理与部署报告（仅站主可见）</h3>
              <p class="ops-kpi-sub">应用版本：<strong>v{{ versionData.appVersion }}</strong> · 加密协议：<strong>{{ versionData.cryptoProtocol }}</strong></p>
              <p class="ops-kpi-sub">PHP {{ versionData.phpVersion }} · Laravel {{ versionData.laravelVersion }} · 迁移数 {{ versionData.migrationsCount }}</p>
              <p class="ops-kpi-sub">Commit：<code>{{ versionData.gitCommit }}</code> · 前端构建：{{ fmtTime(versionData.frontendBuiltAt) }}</p>
            </div>

            <div class="ops-card" v-if="migrationData">
              <h3>服务器迁移助手（GCP → 阿里云 ECS / 通用 Linux）</h3>
              <p class="ops-kpi-sub">云厂商锁定：<span class="ops-badge ok">{{ migrationData.cloudLockIn }}（完全可迁移）</span></p>
              <p class="ops-kpi-sub" style="margin-top:6px">
                资产清点：{{ migrationData.inventory.trees }} 棵树 · {{ migrationData.inventory.wishes }} 祝福（密信 {{ migrationData.inventory.encryptedWishes }}）·
                {{ migrationData.inventory.capsules }} 胶囊 · {{ migrationData.inventory.villages }} 小镇 · 媒体 {{ migrationData.inventory.mediaMb }} MB
              </p>
              <p class="ops-kpi-sub" style="margin-top:6px">迁移脚本：<code>{{ migrationData.script }}</code></p>
              <p class="ops-kpi-sub" style="margin-top:6px">{{ migrationData.securityNote }}</p>
            </div>
          </div>
        </section>

        <!-- TAB 4.6: User Feedback & Public Status Incidents -->
        <section v-else-if="tab === 'feedback'">
          <div class="ops-topbar">
            <h2>用户反馈与公开服务状态公告</h2>
            <button type="button" class="ops-btn" @click="loadTab('feedback')"><RefreshCw />刷新</button>
          </div>
          <div class="ops-two-col" v-if="feedbackData">
            <div class="ops-card">
              <h3>发布公开状态页公告 (/status)</h3>
              <label class="ops-field">级别
                <select v-model="incSeverity">
                  <option value="maintenance">计划维护</option>
                  <option value="info">通知</option>
                  <option value="degraded">性能降级</option>
                  <option value="outage">服务中断</option>
                </select>
              </label>
              <label class="ops-field">标题<input v-model="incTitle" placeholder="例如：12 月 20 日 03:00 例行数据库优化"></label>
              <label class="ops-field">说明<input v-model="incSummary" placeholder="简要说明影响范围（勿包含内部 IP 或凭证）"></label>
              <button type="button" class="ops-btn primary" :disabled="!incTitle.trim()" @click="publishIncident">发布至公开状态页</button>

              <div class="ops-table-wrap" style="margin-top:12px">
                <table class="ops-table">
                  <thead><tr><th>标题</th><th>状态</th><th>操作</th></tr></thead>
                  <tbody>
                    <tr v-for="inc in feedbackData.incidents" :key="inc.id">
                      <td>{{ inc.title }}</td>
                      <td><span class="ops-badge" :class="inc.status === 'resolved' ? 'ok' : 'warn'">{{ inc.status }}</span></td>
                      <td><button v-if="inc.status !== 'resolved'" type="button" class="ops-btn" @click="resolveIncident(inc.id)">标记恢复</button></td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <div class="ops-card ops-table-wrap">
              <h3>用户自愿反馈列表 ({{ feedbackData.feedback.length }})</h3>
              <table class="ops-table">
                <thead><tr><th>类型</th><th>摘要与说明</th><th>时间</th></tr></thead>
                <tbody>
                  <tr v-for="fb in feedbackData.feedback" :key="fb.id">
                    <td><span class="ops-badge neutral">{{ topicLabels[fb.category] || fb.category }}</span></td>
                    <td><strong>{{ fb.title }}</strong><br><small style="color:var(--ops-muted)">{{ fb.description }}</small>
                      <p v-if="fb.contact">联系信息 · {{fb.contact}}</p><p v-if="fb.device_info">设备 · {{fb.device_info}}</p>
                      <button v-if="fb.has_image" class="ops-btn" @click="showScreenshot(fb)">{{fb.image?'收起截图':'查看截图'}}</button>
                      <img v-if="fb.image" :src="fb.image" alt="反馈截图" style="display:block;max-width:min(500px,65vw)">
                    </td>
                    <td>{{ fmtTime(fb.created_at) }} · {{reviewLabels[fb.status]}}
                      <button class="ops-btn" :disabled="fb.saving" @click="review('feedback',fb)">{{fb.status==='open'?'开始处理':fb.status==='reviewing'?'标记已处理':'重新打开'}}</button></td>
                  </tr>
                  <tr v-if="!feedbackData.feedback.length"><td colspan="3" style="text-align:center;color:var(--ops-muted)">暂无用户反馈</td></tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <!-- TAB 5: Security, TOTP 2FA & Audit Logs -->
        <section v-else-if="tab === 'security'">
          <div class="ops-topbar"><h2>安全中心、TOTP 2FA 与审计日志</h2></div>
          <div class="ops-two-col">
            <div class="ops-card">
              <h3>管理员双因素认证（TOTP）</h3>
              <p class="ops-kpi-sub">当前状态：<strong :style="{ color: admin?.totpEnabled ? 'var(--ops-ok)' : 'var(--ops-warn)' }">{{ admin?.totpEnabled ? '已启用 TOTP 保护' : '尚未启用（强烈建议开启）' }}</strong></p>
              <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap">
                <button v-if="!admin?.totpEnabled" type="button" class="ops-btn primary" @click="startTotpSetup">初始化 TOTP 密钥</button>
                <button v-else type="button" class="ops-btn danger" @click="disableTotp">关闭 TOTP</button>
                <button type="button" class="ops-btn danger" @click="revokeAllSessions">撤销全部会话 ({{ sessions.length }})</button>
              </div>
              <div v-if="totpSetupData" class="ops-setup" style="margin-top:14px;padding-top:12px;border-top:1px solid var(--ops-border)">
                <img :src="totpSetupData.qr" alt="TOTP 二维码" style="border-radius:8px;background:#fff;padding:4px" />
                <p class="ops-kpi-sub">密钥：<code>{{ totpSetupData.secret }}</code></p>
                <div style="display:flex;gap:8px;margin-top:8px">
                  <input v-model="totpVerifyCode" placeholder="输入 6 位验证码确认开启" class="ops-btn" style="width:190px">
                  <button type="button" class="ops-btn primary" @click="enableTotp">验证并启用</button>
                </div>
              </div>
            </div>

            <div class="ops-card" v-if="securityData">
              <h3>内容过滤规则状态 & 7日安全事件</h3>
              <p class="ops-kpi-sub">内容过滤引擎：<strong>{{ securityData.contentFilter.enabled ? '已启用（最小必要原则）' : '已停用' }}</strong></p>
              <div style="display:flex;gap:6px;flex-wrap:wrap;margin:10px 0">
                <span v-for="c in securityData.contentFilter.categories" :key="c.key" class="ops-badge neutral">{{ c.label }}</span>
              </div>
              <div class="ops-kpi-sub">7日统计：{{ JSON.stringify(securityData.eventStats7d) }}</div>
            </div>
          </div>

          <div class="ops-card ops-table-wrap" v-if="securityData" style="margin-bottom:16px">
            <h3>管理员操作审计日志</h3>
            <table class="ops-table">
              <thead><tr><th>时间</th><th>管理员</th><th>动作</th><th>目标</th><th>IP</th></tr></thead>
              <tbody>
                <tr v-for="log in securityData.auditLogs" :key="log.id">
                  <td>{{ fmtTime(log.created_at) }}</td>
                  <td>{{ log.admin_username }}</td>
                  <td><code>{{ log.action }}</code></td>
                  <td>{{ log.target_type }} {{ log.target_id ? String(log.target_id).slice(0, 8) : '' }}</td>
                  <td>{{ log.ip }}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div class="ops-card" v-if="securityData">
            <h3>应用错误摘要（仅时间与级别）</h3>
            <div class="ops-log">{{ securityData.errorLogTail.length ? securityData.errorLogTail.join('\n') : '（暂无错误日志）' }}</div>
          </div>
        </section>

        <!-- TAB 6: Backups & Alerts -->
        <NotificationOps v-else-if="tab === 'delivery' && canManage" :configure="canConfigure" />
        <section v-else-if="tab === 'backups'">
          <div class="ops-topbar"><h2>数据库备份状态与资源告警</h2></div>
          <div class="ops-two-col">
            <div class="ops-card" v-if="backupsData">
              <h3>数据库备份巡检</h3>
              <p class="ops-kpi-sub">目录：<code>{{ backupsData.directory }}</code> · 保留策略：{{ backupsData.retentionDays }} 天 · 现有 {{ backupsData.count }} 份</p>
              <p v-if="backupsData.latest" class="ops-kpi-sub">最近备份：{{ backupsData.latest.name }}（{{ backupsData.latest.sizeMb }} MB，距今 {{ backupsData.ageHours }} 小时）</p>
              <p v-else class="ops-kpi-sub">当前目录未发现 `.sql.gz` 备份文件（部署至宝塔并启用 `deploy/scripts/backup-db.sh` 定时任务后自动展示校验信息）。</p>
              <div style="margin-top:10px">
                <button type="button" class="ops-btn" v-if="canManage" :disabled="busy" @click="runBackupDrill">只读检查最新备份文件头</button>
                <p v-if="drillResult" class="ops-kpi-sub ops-drill-result" style="margin-top:6px">
                  文件头检查：<strong>{{ drillResult.ok ? '通过' : '未通过' }}</strong> — {{ drillResult.note || drillResult.message }}
                </p>
              </div>
              <div class="ops-table-wrap" v-if="backupsData.files.length" style="margin-top:10px">
                <table class="ops-table">
                  <thead><tr><th>文件名</th><th>大小</th><th>体积检查</th><th>SHA-256</th></tr></thead>
                  <tbody>
                    <tr v-for="f in backupsData.files" :key="f.name">
                      <td>{{ f.name }}</td>
                      <td>{{ f.sizeMb }} MB</td>
                      <td><span class="ops-badge" :class="f.valid ? 'ok' : 'danger'">{{ f.valid ? '大于 32 B' : '过小' }}</span></td>
                      <td><code>{{ f.sha256 ? f.sha256.slice(0, 14) + '…' : '—' }}</code></td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <div class="ops-card" v-if="alertsData">
              <h3><Bell style="display:inline;width:15px;vertical-align:-2px" /> 资源与服务告警历史</h3>
              <div class="ops-table-wrap">
                <table class="ops-table">
                  <thead><tr><th>状态</th><th>告警</th><th>详情</th><th>操作</th></tr></thead>
                  <tbody>
                    <tr v-for="al in alertsData.alerts" :key="al.id">
                      <td><span class="ops-badge" :class="al.status === 'active' ? (al.severity === 'critical' ? 'danger' : 'warn') : 'ok'">{{ al.status }}</span></td>
                      <td>{{ al.title }}</td>
                      <td>{{ al.detail }}</td>
                      <td><button v-if="canManage && al.status === 'active'" type="button" class="ops-btn" @click="resolveAlert(al.id)">解决</button></td>
                    </tr>
                    <tr v-if="!alertsData.alerts.length"><td colspan="4" style="color:var(--ops-muted);text-align:center">暂无告警记录</td></tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>

        <!-- TAB 7: Maintenance & Alert Thresholds -->
        <section v-else-if="tab === 'settings' && settingsForm">
          <div class="ops-topbar"><h2>维护模式、系统公告与告警阈值</h2></div>
          <AnnouncementEditor :published="settingsForm.announcement || ''" @saved="settingsForm.announcement=$event"/>
          <form class="ops-card" style="max-width:640px" @submit.prevent="saveSettings">
            <label class="ops-field"><input type="checkbox" v-model="settingsForm.maintenance_mode" style="width:auto;display:inline;margin-right:8px">开启维护模式（暂停建树与提交祝福）</label>
            <label class="ops-field"><input type="checkbox" v-model="settingsForm.pause_tree_creation" style="width:auto;display:inline;margin-right:8px">暂停新建圣诞树</label>
            <label class="ops-field"><input type="checkbox" v-model="settingsForm.pause_wish_submission" style="width:auto;display:inline;margin-right:8px">暂停提交新祝福</label>
            <label class="ops-field"><input type="checkbox" v-model="settingsForm.content_filter_enabled" style="width:auto;display:inline;margin-right:8px">启用公开内容最小必要过滤</label>
            <label class="ops-field"><input type="checkbox" v-model="settingsForm.peak_protection" style="width:auto;display:inline;margin-right:8px">开启节日高峰保护（暂缓 >2MB 大附件上传，优先保障核心拆封）</label>
            <label class="ops-field">默认每树祝福上限配额
              <input type="number" v-model.number="settingsForm.default_wish_quota" min="10" max="50000">
            </label>
            <template v-if="settingsForm.feature_flags">
              <h3 style="margin-top:18px">服务端功能开关（Feature Flags · 服务端实际拦截生效）</h3>
              <div class="ops-grid">
                <label v-for="(_, fk) in settingsForm.feature_flags" :key="fk" class="ops-field" style="flex-direction:row;align-items:center;gap:6px">
                  <input type="checkbox" v-model="settingsForm.feature_flags[fk]" style="width:auto">
                  <span>{{ fk }}</span>
                </label>
              </div>
            </template>
            <template v-if="settingsForm.media_quotas">
              <h3 style="margin-top:18px">多媒体与存储配额（可配置上限）</h3>
              <div class="ops-grid">
                <label class="ops-field">单张图片上限 (MB)<input type="number" v-model.number="settingsForm.media_quotas.max_image_mb" min="1" max="50"></label>
                <label class="ops-field">单条语音时长 (秒)<input type="number" v-model.number="settingsForm.media_quotas.max_audio_sec" min="10" max="600"></label>
                <label class="ops-field">单祝福最大附件数<input type="number" v-model.number="settingsForm.media_quotas.max_attachments_per_wish" min="1" max="30"></label>
                <label class="ops-field">单树存储配额 (MB)<input type="number" v-model.number="settingsForm.media_quotas.tree_storage_quota_mb" min="10" max="5000"></label>
              </div>
            </template>
            <h3 style="margin-top:18px">告警阈值配置</h3>
            <div class="ops-grid">
              <label class="ops-field">CPU (%)<input type="number" v-model.number="settingsForm.alert_thresholds.cpu_percent" min="10" max="100"></label>
              <label class="ops-field">内存 (%)<input type="number" v-model.number="settingsForm.alert_thresholds.mem_percent" min="10" max="100"></label>
              <label class="ops-field">磁盘 (%)<input type="number" v-model.number="settingsForm.alert_thresholds.disk_percent" min="10" max="100"></label>
              <label class="ops-field">MySQL 连接数<input type="number" v-model.number="settingsForm.alert_thresholds.db_connections" min="5" max="10000"></label>
            </div>
            <label class="ops-field">管理员二次密码确认（变更维护/暂停/过滤开关时必填）
              <input type="password" v-model="confirmPwd" autocomplete="current-password" placeholder="输入当前管理员密码">
            </label>
            <button class="ops-btn primary" style="height:38px;padding:0 18px">保存运维配置</button>
          </form>
        </section>
      </main>
    </div>
  </div>
</template>
