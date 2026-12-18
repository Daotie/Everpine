<script setup lang="ts">
import { computed, ref, onMounted } from 'vue'
import { CalendarDays, BellPlus, CalendarPlus, Copy, Download, Share2, X, ArrowUpRight, SlidersHorizontal } from 'lucide-vue-next'
import { calendarEvent, rememberEvent, selection } from './reminders'
import PushReminder from './PushReminder.vue'
import { downloadIcsEvent } from './ics'

defineProps<{canConfigure?:boolean}>()
const emit = defineEmits<{settings:[]}>()
const host = ref<HTMLDialogElement>()
const info = computed(() => selection.value && calendarEvent(selection.value))
const message = ref('')
const manual = ref(false)
const embedded = /MicroMessenger/i.test(navigator.userAgent)
const canShare = computed(() => {
  try { return !!info.value && !!navigator.share && navigator.canShare?.({files:[info.value.file()]}) }
  catch { return false }
})
onMounted(()=>host.value?.showModal())
async function share() {
  if(!info.value) return
  try { await navigator.share({files:[info.value.file()]}) }
  catch(e) { if ((e as Error).name !== 'AbortError') message.value = '无法唤起分享，请下载文件或复制时间。' }
}
async function copy() {
  if(!info.value) return
  try { await navigator.clipboard.writeText(info.value.text); message.value='已复制事件和时区' }
  catch { manual.value = true }
}
function remember() {
  const r = selection.value
  if(!r) return
  message.value = rememberEvent(r.kind, r.startEpoch) ? '已保存到本机通知中心，打开冬枝即可查看。' : '未能保存，请检查浏览器存储或清理旧提醒。'
}
function download() {
  if (!info.value) return
  downloadIcsEvent({...info.value.options,filename:'Everpine.ics'})
  message.value = '请在日历中打开文件并确认导入。文件包含提前 15 分钟的提醒。'
}
</script>
<template>
  <dialog ref="host" class="ep-calendar" aria-labelledby="calendar-title" @close="selection = undefined" @click.self="host?.close()">
    <article v-if="info">
      <header><CalendarDays/><h2 id="calendar-title">添加日历提醒</h2><button aria-label="关闭日历" @click="host?.close()"><X/></button></header>
      <p><b>{{ info.options.title }}</b><br>{{ info.when }}</p>
      <p v-if="!canShare && !embedded">可下载日程文件，在系统日历中打开，也可选择在线日历。</p>
      <p v-if="embedded">微信内若无法导入，请复制事件信息，或在系统浏览器中打开。</p>
      <button v-if="canShare" @click="share"><Share2/>系统分享至日历</button>
      <a :href="info.google" target="_blank" rel="noopener noreferrer"><CalendarPlus/>Google 日历<ArrowUpRight/></a>
      <a :href="info.outlook" target="_blank" rel="noopener noreferrer"><CalendarPlus/>Outlook 日历<ArrowUpRight/></a>
      <button @click="download"><Download/>Apple 日历导入 / 下载 ICS</button>
      <button @click="copy"><Copy/>复制事件信息</button>
      <button @click="remember"><BellPlus/>加入站内提醒</button>
      <button v-if="canConfigure" @click="host?.close();emit('settings')"><SlidersHorizontal/>管理树的通知偏好</button>
      <PushReminder v-if="selection && selection.startEpoch>Date.now()/1000" :key="selection.startEpoch" :kind="selection.kind" :at="selection.startEpoch"/>
      <textarea v-if="manual" readonly :value="info.text" aria-label="手动复制事件信息" @focus="($event.target as HTMLTextAreaElement).select()"/>
      <p role="status">{{ message || '日程只包含通用名称和时间。请在日历中确认保存并选择提醒时间。' }}</p>
    </article>
  </dialog>
</template>
<style scoped>
dialog.ep-calendar{width:min(92vw,408px);padding:0;max-height:88dvh;overflow:auto;background:#fffbf3;border:0;border-radius:16px;color:#18324a}
article{padding:20px 24px}header,article>button,a{display:flex;align-items:center;gap:12px}
h2{font:650 19px/1.5 var(--sans);margin:0}header button,a svg:last-child{margin-left:auto}
header button{width:36px;height:36px}
article>button,a,article :deep(.push button){width:100%;min-height:44px;font:500 14px var(--sans);justify-content:flex-start;border:1px solid #17365025;border-radius:26px;margin-top:6px;padding:8px 14px;background:#17365009;text-decoration:none;color:inherit}
header button{border-radius:50%;background:#1736500d;flex:none}
@media(prefers-reduced-motion:no-preference){article>button,a{animation:ep-arrive .25s var(--swift)}}
article>button:hover,a:hover{color:#915012;background:#fbf0d7}
p{margin:12px 0;color:#43556a;line-height:1.75;font-size:13px}
textarea{width:100%}
</style>
