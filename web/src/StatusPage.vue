<script setup lang="ts">
import { useAutoDraft } from './autoDraft'
import { computed, onMounted, onBeforeUnmount, ref } from 'vue'
import {
  ArrowLeft, RefreshCw, History, Activity, MessageSquarePlus, Check, CircleAlert,
  Globe, Database, FolderOpen, Mail, Clock3, Wrench, Send, BookOpen, LoaderCircle, Minus,
} from 'lucide-vue-next'
import { request } from './api'
import WinterSky from './WinterSky.vue'
import { localOff, lowPower, reduced, weakNetMode } from './scene'
import './utility.css'

const emit = defineEmits<{ home: [] }>()
const labels: Record<string,string> = {
  operational: '正常', outage: '中断', degraded: '部分受限', standby: '未启用', maintenance: '维护中',
  unknown: '未监测', active: '进行中', scheduled: '已安排', resolved: '已解决',
}
type Hour = { at: number; total: number; healthy: number }
type Status = {
  overall: string; announcement: string; checkedAt: number
  services: { key: string; status: string; name: string }[]
  history?: Hour[]
  incidents: { id: string; title: string; summary: string; status: string; starts_at: string; resolved_at: string | null }[]
}
type Release = { version: string; title: string; date: string; items: string[] }
const status = ref<Status>()
const releases = ref<Release[]>()
const busy = ref(false)
const tab = ref('status')
const tabNames = { status: '状态', feedback: '反馈', changelog: '更新日志' }
const pickTab = () => { tab.value = ['#feedback','#changelog'].includes(location.hash) ? location.hash.slice(1) : 'status' }
pickTab()
const serviceIcons: Record<string, typeof Globe> = { web:Globe, api:Activity, database:Database, storage:FolderOpen, mail:Mail }
const visible = ref(!document.hidden)
const visibilityChanged = () => { visible.value = !document.hidden }
const quiet = computed(() => reduced.value || localOff.motion || lowPower.value || weakNetMode() || !visible.value)
const revision = ref(0)
const count = computed(() => (status.value?.history || []).reduce((a,b) => ({ total: a.total+b.total, healthy: a.healthy+b.healthy }), { total: 0, healthy: 0 }))
const toLocal = (stamp: string | number) => new Date(typeof stamp === 'number' ? stamp * 1000 : stamp.replace(' ', 'T') + 'Z').toLocaleString('zh-CN', {hour12:false})
const summary = computed(() => ({
  operational:'主要服务运行正常', outage:'部分服务中断', degraded:'部分功能受限', maintenance:'站点维护中',
}[status.value?.overall || ''] || (busy.value ? '正在检查…' : '暂时无法获取状态')))
const hourHint = (h: Hour) => toLocal(h.at) + (h.total ? ' 起，' + h.healthy + '/' + h.total + ' 次正常' : ' 起，没有检查记录')
const selected = ref<Hour>()

async function refresh() {
  if (busy.value) return
  busy.value = true
  selected.value = undefined
  await Promise.all([
    request<Status>('status').then(data => { status.value=data }).catch(() => { status.value=undefined }),
    request<{releases: Release[]}>('changelog').then(data => { releases.value=data.releases }).catch(() => { releases.value=undefined }),
  ])
  revision.value++
  busy.value = false
}
onMounted(() => {
  window.addEventListener('hashchange',pickTab)
  document.addEventListener('visibilitychange',visibilityChanged)
  void refresh()
})
onBeforeUnmount(() => {
  window.removeEventListener('hashchange',pickTab)
  document.removeEventListener('visibilitychange',visibilityChanged)
})

const category = ref('')
const screenshot=ref('')
const preparing=ref(false)
const imageError=ref('')
async function selectImage(event:Event) {
  const input=event.target as HTMLInputElement
  const file=input.files?.[0]
  input.value=''
  if(!file || preparing.value || sending.value)return
  screenshot.value=imageError.value=''
  if(!['image/png','image/jpeg','image/webp'].includes(file.type) || file.size>8*1024*1024){
    imageError.value='请选择不超过 8 MB 的 PNG、JPEG 或 WebP 图片。'
    return
  }
  preparing.value=true
  try {
    const bitmap=await createImageBitmap(file)
    try {
      const canvas=document.createElement('canvas')
      const scale=Math.min(1,1440/Math.max(bitmap.width,bitmap.height))
      canvas.width=Math.max(1,Math.round(bitmap.width*scale))
      canvas.height=Math.max(1,Math.round(bitmap.height*scale))
      const context=canvas.getContext('2d')!
      context.fillStyle='#fff'
      context.fillRect(0,0,canvas.width,canvas.height)
      context.drawImage(bitmap,0,0,canvas.width,canvas.height)
      for(const q of [.85,.68,.5,.36]){
        const preview=canvas.toDataURL('image/jpeg',q)
        if(preview.length<=460000 && preview.startsWith('data:image/jpeg;base64,')){
          screenshot.value=preview
          return
        }
      }
      imageError.value='压缩后图片仍过大，请先裁剪截图。'
    } finally {bitmap.close()}
  } catch {imageError.value='无法读取图片，请重新选择或仅提交文字。'}
  finally {preparing.value=false}
}
const title = ref('')
const description = ref('')
const contact = ref('')
const device = ref(false)
const sending = ref(false)
const message = ref('')
const error = ref('')
const feedback=useAutoDraft('feedback',()=>({category:category.value,title:title.value,description:description.value}),d=>{
  category.value=d.category
  title.value=d.title
  description.value=d.description
},{empty:d=>!d.title && !d.description})
const feedbackStatus=feedback.status
async function send() {
  if (sending.value || preparing.value || !category.value || !title.value.trim() || !description.value.trim()) return
  error.value = message.value = ''
  const deviceInfo=device.value ? (navigator.platform || 'web') + ' · ' + innerWidth + '×' + innerHeight : null
  if ([title.value,description.value,contact.value,deviceInfo||''].some(v => /E[PCR]1\.|-----BEGIN [^-]*PRIVATE KEY-----|\bBearer\s+[a-z0-9._-]{16,}|(?:^|[\s#])(?:key|secret|token)=[^\s]{16,}/i.test(v))) {
    error.value = '内容可能含有凭证。请移除后再提交。'
    return
  }
  sending.value = true
  try {
    await request('feedback','POST',{category:category.value, title:title.value.trim(), description:description.value.trim(), contact:contact.value.trim() || null,
      deviceInfo, screenshot:screenshot.value || null })
    screenshot.value=imageError.value=category.value=''
    title.value = description.value = contact.value = ''
    device.value = false
    await feedback.clear()
    message.value = '反馈已提交，谢谢你。'
  } catch(e) { error.value = e instanceof Error ? e.message : '提交失败，请稍后重试' }
  finally { sending.value = false }
}
</script>

<template>
  <div class="utility-page st-shell" :class="{ 'st-quiet':quiet, 'st-dark':localOff.lights }">
    <div class="st-night" aria-hidden="true">
      <WinterSky :scene="3" mini :snow="!quiet && !localOff.snow" />
    </div>
    <header>
      <button type="button" @click="emit('home')"><ArrowLeft />返回冬枝</button>
      <nav aria-label="服务与支持">
        <a v-for="(label,id) in tabNames" :key="id" :href="'#'+id" :aria-current="id===tab ? 'page' : undefined">{{ label }}</a>
      </nav>
    </header>
    <main v-if="tab==='feedback'" key="feedback">
      <h1><Send aria-hidden="true" />问题反馈</h1>
      <p>请勿填写私密祝福、分享链接或密钥。联系信息可留空。</p>
      <section>
        <form @submit.prevent="send" class="fb-form">
          <fieldset :disabled="sending" style="border:0;padding:0;margin:0;min-width:0;display:grid;gap:14px">
          <small v-if="feedbackStatus" role="status">{{feedbackStatus}}</small>
          <div class="columns">
            <label>反馈类别<select v-model="category" required><option disabled value="">请选择类别</option><option value="experience">操作体验建议</option><option value="defaults">默认选项建议</option><option value="bug">使用故障</option><option value="suggestion">功能建议</option><option value="ui">界面体验</option><option value="compatibility">设备兼容</option><option value="security">安全报告</option></select></label>
            <label>联系方式（可选）<input v-model="contact" maxlength="120" placeholder="邮箱或称呼"></label>
          </div>
          <label>简要标题<input v-model="title" maxlength="120" required></label>
          <label>详细说明<textarea v-model="description" rows="5" maxlength="4000" required /></label>
          <label>截图（可选，不保存到草稿）<input type="file" accept="image/png,image/jpeg,image/webp" :disabled="preparing" @change="selectImage"></label>
          <small>上传前请遮住姓名、密钥、二维码和信件内容。选中的截图将随反馈一起交给站主。</small>
          <p v-if="preparing" role="status">正在压缩截图…</p>
          <p v-if="imageError" role="alert">{{imageError}}</p>
          <template v-if="screenshot">
            <img :src="screenshot" alt="将提交的截图" style="max-width:100%;max-height:320px;object-fit:contain">
            <button type="button" @click="screenshot=''">移除截图</button>
          </template>
          <label class="check-row"><input type="checkbox" v-model="device">附带屏幕尺寸与平台类型</label>
          <p v-if="error" role="alert"><CircleAlert />{{ error }}</p><p v-if="message" role="status"><Check />{{ message }}</p>
          <div class="actions"><button class="accent" :disabled="sending || preparing || !category || !title.trim() || !description.trim()"><LoaderCircle v-if="sending" class="turning" /><MessageSquarePlus v-else />{{ sending ? '提交中…' : '提交反馈' }}</button></div>
          </fieldset>
        </form>
      </section>
    </main>
    <main v-else-if="tab==='changelog'" key="changelog">
      <div class="line"><h1><BookOpen aria-hidden="true" />更新日志</h1><button :disabled="busy" @click="refresh"><RefreshCw :class="{turning:busy}" />刷新</button></div>
      <section :key="revision" class="st-log">
        <p v-if="!releases?.length">{{ busy ? '加载中…' : releases ? '暂无更新记录' : '加载失败，请刷新重试' }}</p>
        <article v-for="(rel,i) in releases" :key="rel.version" :style="{'--order':Math.min(i,5)}">
          <div class="line"><h2><History />{{ rel.title }}</h2><small>v{{ rel.version }} · {{ rel.date }}</small></div>
          <ul><li v-for="(item,j) in rel.items" :key="item" :style="{'--item':Math.min(j,6)}">{{ item }}</li></ul>
        </article>
      </section>
    </main>
    <main v-else key="status">
      <div class="line">
        <h1 role="status" :data-state="status?.overall">
          <LoaderCircle v-if="busy" class="turning" aria-hidden="true" />
          <Check v-else-if="status?.overall==='operational'" aria-hidden="true" />
          <CircleAlert v-else aria-hidden="true" />
          {{ summary }}
        </h1>
        <button :disabled="busy" @click="refresh"><RefreshCw :class="{turning:busy}" />刷新</button>
      </div>
      <template v-if="status">
        <small :key="revision">上次检查　{{ toLocal(status.checkedAt) }}（本地时间）</small>
        <p v-if="status.announcement">{{ status.announcement }}</p>
        <section>
          <h2><Activity />服务状态</h2>
          <div class="services" :key="revision">
            <div class="line" v-for="(svc,i) in status.services" :key="svc.key" :style="{'--order':i}">
              <span><component :is="serviceIcons[svc.key] || Activity" aria-hidden="true" />{{ svc.name || svc.key }}</span>
              <span :class="{ good:svc.status==='operational', alert:['outage','degraded','maintenance'].includes(svc.status) }">
                <Check v-if="svc.status==='operational'" /><CircleAlert v-else-if="['outage','degraded','maintenance'].includes(svc.status)" /><Minus v-else />
                {{ labels[svc.status] || '未知' }}
              </span>
            </div>
          </div>
        </section>
        <section>
          <div class="line"><h2><Clock3 />过去 24 小时</h2><b v-if="count.total">{{ count.healthy }} / {{ count.total }} 次正常 · {{ (100*count.healthy/count.total).toFixed(1) }}%</b></div>
          <div class="bars" v-if="status.history?.length" :key="revision" role="group" aria-label="每小时的检查结果">
            <button v-for="(h,i) in status.history" :key="h.at" :title="hourHint(h)" :aria-label="hourHint(h)" :aria-pressed="selected?.at===h.at" :style="{'--order':i}" :class="{pass:h.total && h.total===h.healthy, warn:h.total>h.healthy}" @click="selected=h" @focus="selected=h" @pointerenter="selected=h" />
          </div>
          <small aria-live="polite"><span :key="selected?.at">{{ selected ? hourHint(selected) : !status.history?.length ? '历史记录暂不可用' : !count.total ? '还没有定时检查记录' : '每格代表一小时。金色表示全部正常，红色表示出现过异常，灰色表示没有记录。' }}</span></small>
          <p v-if="count.total">正常率根据已完成的检查计算。</p>
        </section>
        <section>
          <h2><Wrench />故障与维护</h2>
          <p v-if="!status.incidents?.length">{{ status.overall==='outage' ? '暂时没有可显示的记录' : '近期没有公开记录' }}</p>
          <article v-for="(inc,i) in status.incidents" :key="inc.id" :style="{'--order':Math.min(i,5)}">
            <div class="line"><h3>{{ inc.title }}</h3><span>{{ labels[inc.status] }}</span></div>
            <p>{{ inc.summary }}</p><small>{{ toLocal(inc.starts_at) }} <template v-if="inc.resolved_at">至 {{ toLocal(inc.resolved_at) }}</template></small>
          </article>
        </section>
      </template>
    </main>
  </div>
</template>
<style scoped>
.st-shell {
  --utility-muted:#d1dcf0;
  --utility-line:#ffe0a538;
  --utility-gold:#ffda99;
  isolation:isolate;
  position:relative;
  background:#030f31;
  color:#fff9e9;
  font-family:var(--sans);
  text-shadow:0 2px 6px #030e26;
}
.st-night { position:fixed; inset:0; z-index:-1; pointer-events:none; overflow:hidden; }
.st-night :deep(.harbor) {
  height:100%;
  background-size:100% clamp(460px, min(65vw, 89vh), 920px);
  background-position:center bottom;
  mask-image:linear-gradient(to bottom,transparent 3%,#000 46%);
}
.st-night :deep(.flakes) { opacity:.48; }
.st-night::after {
  position:absolute; inset:0; content:'';
  background:linear-gradient(180deg,#01092325,#0210326b 42%,#041233d6 66%,#041334bd 75%,#01113230 94%);
}
.st-shell :is(header,main) { max-width:900px; }
.st-shell header { padding-bottom:9px; margin-bottom:clamp(18px,3.8vh,38px); }
.st-shell header button { color:#fff4db; }
.st-shell header button svg { transition:transform .28s var(--swift); }
.st-shell header button:hover svg { transform:translateX(-4px); }
.st-shell nav a {
  position:relative; border:none; color:var(--utility-muted);
  padding-inline:15px; transition:color .25s, background-color .25s;
}
.st-shell nav a[aria-current],.st-shell nav a:hover { color:var(--utility-gold); background:transparent; }
.st-shell nav a::after {
  content:''; position:absolute; inset:auto 14% -10px; height:2px; background:#ffd594;
  box-shadow:0 0 11px #ffbc667a; transform:scaleX(0); transition:transform .3s var(--swift);
}
.st-shell nav a[aria-current]::after { transform:scaleX(1); }
.st-shell nav a:not([aria-current]):hover::after { transform:scaleX(.4); }
.st-shell h1 { display:flex; align-items:center; gap:13px; letter-spacing:.03em; color:#fff2d6; }
.st-shell h1 svg {
  width:1.04em; height:1.04em; padding:.18em; border-radius:50%;
  background:#ffdb97; color:#3e2e18; box-shadow:0 0 22px #ffc76541; stroke-width:2.4;
}
.st-shell h1:is([data-state=outage],[data-state=degraded]) svg { background:#ffaf95; }
.st-shell main>.line>button { color:var(--utility-gold); border-color:#ffda9975; border-radius:999px; }
.st-shell main>.line>button:hover { background:#ffda9919; border-color:#ffda99; }
.st-shell main>small,.st-shell main>p { margin-top:8px; }
.st-shell main>section { gap:12px; padding:20px 0; margin-top:4px; }
.st-shell main>section:first-of-type { margin-top:23px; }
.st-shell h2 { color:#fff2d6; font-size:17px; }
.st-shell .line b { color:#ffdd9f; font-size:14px; font-variant-numeric:tabular-nums; }
.services { display:grid; grid-template-columns:repeat(auto-fit,minmax(224px,1fr)); gap:4px 40px; }
.services .line { padding:6px 0; color:#edf2ff; }
.services span { display:inline-flex; align-items:center; gap:8px; }
.services span:first-child svg { width:16px; height:16px; color:#bdccea; }
.services span:last-child { color:#c2cce1; font-size:14px; gap:4px; }
.services span.good { color:#ffdd9f; }
.services span.alert { color:#ffb19b; }
.services span:last-child svg { width:15px; height:15px; stroke-width:2.1; }
.bars { display:grid; grid-template-columns:repeat(24,minmax(0,1fr)); gap:clamp(2px,.4vw,5px); }
.bars button { padding:0; min-height:36px; border:0; border-radius:5px; background:none; }
.bars button::before {
  content:''; display:block; width:100%; height:24px;
  border:1px solid #e4edff21; border-radius:4px; background:#61779b83;
  transition:transform .24s var(--swift),border-color .22s; transform-origin:center;
}
.bars .pass::before { background:#ffda91; box-shadow:0 0 12px #ffb9553b; }
.bars .warn::before { background:repeating-linear-gradient(130deg,#f1927a 0 4px,#ffbb9d 4px 6px); }
.bars button:is(:hover,[aria-pressed=true])::before { transform:scaleY(1.33); border-color:#fff8df; }
.st-shell .bars+small { min-height:22px; }
.st-shell section>p { font-size:14px; }
.st-shell article { padding-left:20px; position:relative; }
.st-shell article::before {
  content:''; position:absolute; width:7px; height:7px; border-radius:50%; left:0; margin-top:9px;
  background:var(--utility-gold); box-shadow:0 0 10px #ffc366a1;
}
.st-shell article ul { margin-top:10px; }
.st-shell article li::marker { color:var(--utility-gold); }
.st-log h2 svg { display:none; }
.st-shell .fb-form { gap:13px; }
.st-shell .fb-form .columns { gap:13px 22px; }
.st-shell .fb-form :is(input:not([type=checkbox]),textarea,select) {
  background:#091b40eb; border-color:#c3d6fd55; border-radius:9px;
  transition:border-color .22s,box-shadow .22s,background-color .22s;
}
.st-shell .fb-form :is(input:not([type=checkbox]),textarea,select):focus {
  outline:none; background:#102550; border-color:#ffdb96; box-shadow:0 0 0 3px #ffd28427;
}
.fb-form label:focus-within { color:var(--utility-gold); }
.fb-form textarea { resize:vertical; min-height:100px; }
.fb-form p[role] { display:flex; align-items:center; gap:8px; }
.fb-form button.accent { border-radius:999px; padding-inline:25px; }
.fb-form button.accent:enabled:hover { background:#ffe5af; transform:translateY(-2px); }
.fb-form button.accent:disabled { background:#5a6380; color:#fff9e9; opacity:1; }
.st-shell :is(main,header,section,article,.services .line,main>small,.bars+small span,.fb-form p[role]) {
  animation:st-arrive .42s var(--swift) backwards;
}
.st-shell main>section:nth-of-type(2) { animation-delay:.08s; }
.st-shell main>section:nth-of-type(3) { animation-delay:.15s; }
.st-shell :is(article,.services .line) { animation-delay:calc(var(--order,0) * 55ms); }
.st-shell .bars button { animation:st-hour .36s var(--swift) calc(var(--order) * 19ms) backwards; }
.st-shell nav a[aria-current]::after { animation:st-rule .38s var(--swift); }
.st-shell .turning { animation:st-turn .85s linear infinite; }
.st-shell:not(.st-quiet,.st-dark) h1[data-state=operational] svg:not(.turning) { animation:st-glow 4.5s ease-in-out infinite; }
.st-shell.st-quiet :deep(.twinkle) { animation:none; }
.st-shell button {
  transition:background-color .22s, border-color .22s, color .22s, opacity .22s, transform .22s var(--swift), scale .16s;
}
.st-shell button:enabled:active { scale:.96; }
.st-shell .services span:first-child svg, .st-shell article::before {
  transition:color .25s, scale .25s var(--swift);
}
.st-shell .services .line:hover span:first-child svg, .st-shell article:hover::before {
  color:var(--utility-gold); scale:1.2;
}
.st-shell .services .good svg, .fb-form input[type=checkbox]:checked, .fb-form button:enabled svg {
  animation:st-check .35s var(--swift) backwards;
}
.st-shell .services .good svg { animation-delay:calc(120ms + var(--order) * 55ms); }
.st-shell .bars+small span { display:inline-block; }
.st-shell .fb-form label { transition:color .22s; }
.st-shell .fb-form > *, .st-shell .st-log li { animation:st-arrive .36s var(--swift) backwards; }
.st-shell .fb-form > :nth-child(2) { animation-delay:.05s; }
.st-shell .fb-form > :nth-child(3) { animation-delay:.1s; }
.st-shell .fb-form > .check-row { animation-delay:.15s; }
.st-shell .fb-form > .actions { animation-delay:.2s; }
.st-shell .st-log li { animation-delay:calc(65ms + var(--order) * 55ms + var(--item) * 36ms); }
.st-shell.st-quiet *, .st-shell.st-quiet ::before, .st-shell.st-quiet ::after {
  animation:none!important; transition:none!important;
}
@keyframes st-check { from { opacity:0; scale:.6; } 70% { scale:1.12; } }
@keyframes st-arrive { from { opacity:0; translate:0 8px; } }
@keyframes st-hour { from { opacity:0; transform:scaleY(.3); } }
@keyframes st-rule { from { transform:scaleX(.08); } }
@keyframes st-turn { to { transform:rotate(360deg); } }
@keyframes st-glow { 50% { box-shadow:0 0 30px #ffc7658c,0 0 0 7px #ffc7650d; } }
@media (max-width:760px),(max-aspect-ratio:9/10) {
  .st-night :deep(.harbor) { background-size:auto min(62vh,600px); background-position:12% bottom; }
  .st-night::after { background:linear-gradient(#030f3140 25%,#030f31d9 72%,#030f31b3); }
  .st-shell main>section { padding:16px 0; gap:9px; }
  .st-shell main>section:first-of-type { margin-top:18px; }
  .st-shell h1 { font-size:clamp(21px,5.9vw,28px); gap:8px; }
  .st-shell h2 { font-size:16px; }
  .st-shell .services { gap:1px 25px; }
  .st-shell nav a { padding-inline:8px; }
  .st-shell nav a::after { bottom:-10px; }
  .st-shell .fb-form button { width:100%; }
}
@media(max-width:600px) {
  .bars { grid-template-columns:repeat(12,minmax(0,1fr)); gap:1px 4px; }
  .bars button { min-height:30px; }
  .bars button::before { height:18px; }
}
@media(max-width:359px) {
  .st-shell nav a { padding-inline:5px; }
  .st-shell main>.line>button { padding-inline:9px; }
}
@media(prefers-reduced-motion:reduce) {
  .st-shell *,.st-shell ::before,.st-shell ::after { animation:none!important; transition:none!important; }
}
:global(html.reduce-motion .st-shell nav a::after),:global(html.reduce-motion .st-shell .bars button::before) {
  animation:none; transition:none;
}
</style>
