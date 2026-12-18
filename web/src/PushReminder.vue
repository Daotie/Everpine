<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { BellRing, BellOff } from 'lucide-vue-next'
import { request } from './api'
import { rememberEvent, type EventKind } from './reminders'
const props = defineProps<{kind:EventKind; at:number}>()
const store = 'everpine.push.'+props.at
const status = ref(''), busy=ref(false), scheduled=ref(false), publicKey=ref('')
const supported = window.isSecureContext && !/MicroMessenger/i.test(navigator.userAgent) && 'Notification' in window && typeof Notification.requestPermission==='function' && 'PushManager' in window && 'serviceWorker' in navigator

onMounted(async()=>{
  try {
    scheduled.value=!!localStorage.getItem(store)
    for(const k of Object.keys(localStorage)) {
      if(/^everpine\.push\.\d+$/.test(k) && Number(k.slice(14)) < Date.now()/1000-3600) localStorage.removeItem(k)
    }
    if(supported) publicKey.value=(await request<{key:string|null}>('reminders')).key || ''
  } catch { status.value='推送设置暂时不可用，可选择日历提醒。' }
})
async function change() {
  if(busy.value) return
  busy.value=true
  try {
    if(scheduled.value) {
      const cancel=localStorage.getItem(store)
      if(!cancel) throw Error()
      await request('reminders','DELETE',{cancel})
      localStorage.removeItem(store)
      scheduled.value=false
      status.value='已取消此时间的推送。本机提醒仍保留。'
      return
    }
    if(!publicKey.value || await Notification.requestPermission()!=='granted') {
      status.value='没有通知权限，请使用日历或站内提醒。'
      return
    }
    const registration = await navigator.serviceWorker.getRegistration()
    if(!registration?.active) { status.value='推送服务尚未就绪，请稍后重试。'; return }
    const sub = await registration.pushManager.getSubscription() ||
      await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:publicKey.value})
    const cancel=Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,'0')).join('')
    if(!rememberEvent(props.kind,props.at)) throw Error()
    localStorage.setItem(store,cancel)
    try {
      await request('reminders','POST',{time:props.at,endpoint:sub.endpoint,cancel})
    } catch (e) {
      // A lost response may follow a committed schedule. Retain the ability to cancel.
      scheduled.value=true
      status.value='未能确认推送。可先取消再重试，或使用日历提醒。'
      return
    }
    scheduled.value=true
    status.value='已设置提醒。请保持浏览器通知开启。请在清除浏览器数据前取消推送。'
  } catch { status.value='无法更新推送，请检查网络和浏览器权限。' }
  finally { busy.value=false }
}
</script>
<template>
  <div class="push">
    <button v-if="scheduled || publicKey" type="button" :disabled="busy" @click="change">
      <BellOff v-if="scheduled"/><BellRing v-else/>{{scheduled?'取消此时间的推送':'到时通过浏览器提醒'}}
    </button>
    <p role="status">{{status || (scheduled || publicKey ? '冬枝会保存推送地址和提醒时间。同一时间只发一条通知，不含信件内容。' : supported ? '站点暂未启用浏览器推送。' : '此浏览器暂不支持推送。iOS 请先添加到主屏幕。')}}</p>
  </div>
</template>
<style scoped>
.push button{display:flex;align-items:center;gap:12px;width:100%;min-height:47px;font:500 15px var(--sans)}
p{font:13px/1.6 var(--sans);color:#516076;margin:8px 0}
</style>
