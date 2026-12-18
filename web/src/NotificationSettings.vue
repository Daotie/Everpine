<script setup lang="ts">
import AndroidLink from './AndroidLink.vue'
import { useAutoDraft } from './autoDraft'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { BellRing, Check, ChevronDown, Mail, MessageCircle, Moon, Send } from 'lucide-vue-next'
import { manage, RequestError, serverNow, type Keys } from './api'
import { confirmAction } from './confirmAction'

const props = defineProps<{owner: Keys}>()
const channels = ['mail', 'push', 'wechat'] as const
const names = {inbox:'站内',mail:'邮件',push:'浏览器',wechat:'微信'}
const icons = {mail:Mail,push:BellRing,wechat:MessageCircle}
const categories = {
  wish:'新祝福',reply:'感谢回信',change:'修改或撤回',opened:'对方已拆封',
  reminder:'拆封倒计时与开放',capsule:'时间胶囊到期',village:'小镇活动',
  collective:'集体点亮',system:'系统公告',security:'安全提醒',
}
type External = typeof channels[number]
type Medium = External | 'inbox'
type Topic = keyof typeof categories
const mailHints = {
  queued:'验证邮件正在排队，稍后会自动更新。',
  sending:'正在发送验证邮件…',
  retrying:'暂时未能发出，冬枝会自动重试。',
  accepted:'邮件服务已受理，请查看收件箱和垃圾邮件。',
  delivered:'收件服务器已接收邮件。没有找到时，请检查垃圾邮件和过滤规则。',
  failed:'验证邮件未能送达，请稍后重新发送。',
  bounced:'邮件被退回，请检查邮箱地址后再申请。',
  locked:'验证码输错次数已达上限，请重新发送。',
  expired:'验证码已过期，请重新申请。',
}
type Preferences = {
  enabled:boolean
  quietStart:string; quietEnd:string; frequency:'instant'|'hourly'|'daily'; opened:boolean
  types:Record<Topic,Medium[]>
}
type Snapshot = {
  channels:Record<External,boolean>
  subscriptions:Record<External,'off'|'pending'|'active'>
  wechatStep?:'scan'|'checking'|'sent'|'locked'|'duplicate'|null
  mailConfirmation?:{state:keyof typeof mailHints;expiresAt?:number;resendAt?:number}|null
  preferences:Preferences
  vapidKey:string|null
}
const data=ref<Snapshot>()
const commonTopics = ['wish','reply','reminder'] as const
const hasCommon = (channel:External)=>commonTopics.every(k=>draft.value?.types[k]?.includes(channel))
function channelState(channel:External){
  if(!data.value?.channels[channel])return data.value?.subscriptions[channel]==='active'?'已绑定 · 服务暂停':'服务暂停'
  const state=data.value.subscriptions[channel]
  if(state!=='active')return state==='pending'?'待确认':'未订阅'
  if(!data.value.preferences.enabled)return '已绑定 · 已暂停'
  const count=Object.values(data.value.preferences.types).filter(t=>t.includes(channel)).length
  return count?'已绑定 · 已选 '+count+' 项':'已绑定 · 待选消息'
}
async function enableCommon(channel:External) {
  if(!data.value || !draft.value || data.value.subscriptions[channel]!=='active')return
  if(dirty.value){
    for(const k of commonTopics)if(!draft.value.types[k].includes(channel))draft.value.types[k].push(channel)
    message.value='已选中常用提醒。保存偏好后生效。'
    return
  }
  await run(async()=>{
    const prefs:Preferences=JSON.parse(JSON.stringify(data.value!.preferences))
    for(const k of commonTopics)if(!prefs.types[k].includes(channel))prefs.types[k].push(channel)
    adopt(await manage<Snapshot>(props.owner,'/alerts','PUT',prefs))
    message.value='已为'+names[channel]+'选好新祝福、感谢回信和拆封提醒。'
  })
}
async function toggleAll(){
  if(!data.value || !draft.value)return
  const enabled=!data.value.preferences.enabled
  await run(async()=>{
    const state=await manage<Snapshot>(props.owner,'/alerts','PUT',{enabled})
    if(!alive || !data.value || !draft.value)return
    if(state.preferences.enabled!==enabled)throw Error()
    // Keep unsaved choices, codes and in-progress QR binding on the current screen.
    data.value.preferences.enabled=enabled
    draft.value.enabled=enabled
    message.value=enabled?'已按保存的偏好恢复通知。':'已暂停这棵树的通知。'
  })
}
const draft=ref<Preferences>()
const dirty=computed(()=>JSON.stringify(draft.value)!==JSON.stringify(data.value?.preferences))
const busy=ref(false), message=ref(''), error=ref(''), pollOffline=ref(false)
watch(message,(value,_,onCleanup)=>{
  if(!value)return
  const timer=window.setTimeout(()=>{message.value=''},4500)
  onCleanup(()=>window.clearTimeout(timer))
})
const mailAttempt=ref(0)
const wechatCode=ref(''), qr=ref(''), expires=ref(0), now=ref(0)
const left=computed(()=>Math.max(0,expires.value-now.value))
const mailNow=ref(0)
const mailOffline=ref(false)
const mailError=ref('')
const mailAction=ref<'request'|'confirm'|'resend'|null>(null)
const mailWait=computed(()=>Math.max(0,(data.value?.mailConfirmation?.resendAt??0)-mailNow.value))
const mailLeft=computed(()=>Math.max(0,(data.value?.mailConfirmation?.expiresAt??0)-mailNow.value))
const inWechat=/MicroMessenger/i.test(navigator.userAgent)
const ios=/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform==='MacIntel' && navigator.maxTouchPoints>1)
const pushCapable=window.isSecureContext && !inWechat && 'serviceWorker' in navigator &&
  'PushManager' in window && 'Notification' in window && typeof Notification.requestPermission==='function'
const visible=computed(()=>channels.filter(c=>data.value?.channels[c] || ['active','pending'].includes(data.value?.subscriptions[c] || '')))
const subscribed=computed(()=>channels.filter(c=>data.value?.channels[c] && data.value.subscriptions[c]==='active'))
const media=computed<Medium[]>(()=>['inbox',...subscribed.value])
const quiet=computed({
  get:()=>!!draft.value?.quietStart,
  set:(value:boolean)=>{if(draft.value){
    draft.value.quietStart=value?'22:00':''
    draft.value.quietEnd=value?'08:00':''
  }},
})
const conflict=computed(()=>quiet.value && (!draft.value?.quietEnd || draft.value.quietStart===draft.value.quietEnd))
let timer:number|undefined
let alive=true
let revision=0
let checking=false
function stopPolling(){
  window.clearInterval(timer)
  pollOffline.value=false
  wechatCode.value=''
  qr.value=''
  expires.value=0
}
onUnmounted(()=>{alive=false;stopPolling()})

async function run(action:()=>Promise<void>){
  if(busy.value) return
  revision++
  busy.value=true
  error.value=message.value=''
  try {await action()}
  catch(e){
    error.value=e instanceof RequestError && e.status!==404 ? e.message : '未能确认设置，请刷新后重试。'
  } finally {busy.value=false}
}
const {status:preferenceStatus,clear:clearPreferences}=useAutoDraft(
  ()=>data.value && draft.value?'notification-prefs:'+props.owner.tree:'',
  ()=>draft.value,
  d=>{
    if(!d || !draft.value) return
    // A draft never grants read receipts or re-enables an unbound destination.
    for(const topic of Object.keys(categories) as Topic[]) {
      draft.value.types[topic]=d.types[topic].filter(c=>media.value.includes(c))
    }
    draft.value.quietStart=d.quietStart
    draft.value.quietEnd=d.quietEnd
    draft.value.frequency=d.frequency
  },{empty:d=>!d || !dirty.value}
)
function adopt(state:Snapshot,keepEdits=true) {
  const previous=data.value?.preferences
  const changes=keepEdits && dirty.value?draft.value:undefined
  // The backend owns defaults. Do not select any external channel on the client's behalf.
  const prefs=state.preferences
  prefs.enabled ??= true
  for (const key of Object.keys(categories) as Topic[]) {
    if(!Array.isArray(prefs.types[key])) prefs.types[key]=['inbox']
  }
  prefs.quietStart ||= ''
  prefs.quietEnd ||= ''
  data.value=state
  const next:Preferences=JSON.parse(JSON.stringify(prefs))
  // Binding must neither save nor discard edits. Apply only local differences to a fresh snapshot.
  if(changes && previous){
    if(changes.frequency!==previous.frequency)next.frequency=changes.frequency
    if(changes.opened!==previous.opened)next.opened=changes.opened
    if(changes.quietStart!==previous.quietStart || changes.quietEnd!==previous.quietEnd){
      next.quietStart=changes.quietStart
      next.quietEnd=changes.quietEnd
    }
    for(const topic of Object.keys(categories) as Topic[]){
      for(const c of ['inbox',...channels] as const){
        const selected=changes.types[topic].includes(c)
        if(selected===previous.types[topic].includes(c))continue
        if(!selected)next.types[topic]=next.types[topic].filter(v=>v!==c)
        else if((c==='inbox'||state.subscriptions[c]==='active')&&!next.types[topic].includes(c))next.types[topic].push(c)
      }
    }
  }
  draft.value=next
  if(state.subscriptions.wechat!=='pending')stopPolling()
}
async function load(){
  const state=await manage<Snapshot>(props.owner,'/alerts')
  if(alive)adopt(state)
  return state
}
function refresh(){void run(async()=>{await load()})}
onMounted(refresh)
async function save(){
  if(!draft.value || conflict.value)return
  await run(async()=>{
    adopt(await manage<Snapshot>(props.owner,'/alerts','PUT',draft.value),false)
    await clearPreferences()
    message.value='已保存这棵树的通知偏好。'
  })
}
async function test(channel:External){
  await run(async()=>{
    const result=await manage<{queued:boolean}>(props.owner,'/alerts/'+channel+'/test','POST',{})
    if(result.queued!==true)throw Error()
    message.value='测试通知已排队，请在'+names[channel]+'中查看。'
  })
}
async function unlink(channel:External){
  const action=data.value?.subscriptions[channel]==='pending'?'取消绑定':'取消订阅'
  const warning=channel!=='push' && data.value?.subscriptions[channel]==='active'
    ? '若云备份依赖这次绑定，请先更换备份验证方式。取消后原验证将失效。':''
  if(!await confirmAction(action,'确认取消这棵树的'+names[channel]+'通知？重新开启时需要再次授权。'+warning) || !alive)return
  await run(async()=>{
    const result=await manage<Snapshot>(props.owner,'/alerts/'+channel,'DELETE')
    // A browser subscription may also be used by other trees or calendar reminders.
    if(channel==='wechat')stopPolling()
    if(channel==='mail')mailError.value=''
    adopt(result)
    if(result.subscriptions[channel]==='off') message.value='已取消这棵树的'+names[channel]+'通知。'
  })
}
// Follow only this tree's verification. Keep unsaved topic choices and the entered code in memory.
watch(()=>data.value?.mailConfirmation?.expiresAt,(expiry,_,onCleanup)=>{
  mailOffline.value=false
  if(!expiry)return
  mailNow.value=serverNow()
  let next=performance.now()+2400, waiting=false, stopped=false
  const interval=window.setInterval(async()=>{
    mailNow.value=serverNow()
    if(stopped || waiting || busy.value || document.hidden || !data.value || performance.now()<next)return
    const status=data.value.mailConfirmation?.state
    if(mailLeft.value && (status==='delivered' || status==='failed' || status==='locked'))return
    const at=revision
    waiting=true
    try {
      const state=await manage<Snapshot>(props.owner,'/alerts')
      if(stopped || !alive || at!==revision)return
      mailOffline.value=false
      data.value.subscriptions.mail=state.subscriptions.mail
      data.value.mailConfirmation=state.mailConfirmation ?? (state.subscriptions.mail==='off'?{state:'expired'}:null)
      next=performance.now()+(state.mailConfirmation?.state==='accepted'?15000:5000)
    }catch{
      if(!stopped && alive && at===revision)mailOffline.value=true
      next=performance.now()+10000
    }finally{waiting=false}
  },1000)
  onCleanup(()=>{stopped=true;window.clearInterval(interval)})
})
async function mail(action:'request'|'confirm'|'resend',form?:Event){
  if(busy.value)return
  const confirm=action==='confirm',resend=action==='resend'
  mailError.value=''
  // The browser owns these fields. Vue renders (drafts, timers) must not overwrite silent autofill.
  const field=confirm?'code':'email'
  const value=form?.currentTarget instanceof HTMLFormElement
    ? String(new FormData(form.currentTarget).get(field)??'').trim() : ''
  if(action==='request' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)){
    mailError.value=value?'请填写完整的邮箱地址，检查 @ 和域名。':'请先填写接收通知的邮箱。'
    return
  }
  if(confirm && !/^\d{6}$/.test(value)){mailError.value='请输入邮件中的 6 位数字。';return}
  mailAction.value=action
  await run(async()=>{
    const body=confirm?{code:value}:resend?{resend:true}:{email:value}
    let state:Snapshot
    try {state=await manage<Snapshot>(props.owner,'/alerts/mail'+(confirm?'/confirm':''),'POST',body)}
    catch(e){
      mailError.value=e instanceof RequestError?e.message:'暂时无法连接，请检查网络后重试。'
      return
    }
    if(!alive)return
    adopt(state)
    if(resend)mailAttempt.value++
    if(state.subscriptions.mail==='active')message.value='已验证邮箱，请选择想收到的邮件。'
    else if(resend && state.subscriptions.mail==='pending')message.value='请使用最新邮件中的验证码。'
  })
  mailAction.value=null
}
async function push(){
  await run(async()=>{
    if(!pushCapable || !data.value?.vapidKey)return
    if(await Notification.requestPermission()!=='granted'){
      error.value='请在设备设置中允许冬枝发送通知，也可使用日历提醒。'
      return
    }
    const registration=await navigator.serviceWorker.getRegistration()
    if(!registration?.active){error.value='浏览器推送尚未就绪，请刷新页面后重试。';return}
    const subscription=await registration.pushManager.getSubscription() ||
      await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:data.value.vapidKey})
    if(!alive)return
    const state=await manage<Snapshot>(props.owner,'/alerts/push','POST',{subscription:{endpoint:subscription.endpoint}})
    adopt(state)
    if(state.subscriptions.push==='active')message.value='已订阅浏览器推送，请选择要接收的消息。'
    else error.value='未能确认订阅，请刷新后重试。'
  })
}
async function poll(){
  if(checking || busy.value || document.hidden)return
  const at=revision
  checking=true
  try{
    const state=await manage<Snapshot>(props.owner,'/alerts')
    if(!alive || revision!==at || !qr.value)return
    if(state.subscriptions.wechat==='active'){
      adopt(state)
      error.value=''
      message.value='微信已绑定，请选择要接收的消息。'
    }else if(state.subscriptions.wechat==='off'){
      stopPolling()
      error.value='本次绑定已结束，请重新获取二维码。'
    }else {
      if(data.value) data.value.wechatStep=state.wechatStep
      if(state.wechatStep==='duplicate'||state.wechatStep==='locked')stopPolling()
      pollOffline.value=false
    }
  }catch{if(alive && at===revision)pollOffline.value=true}
  finally{checking=false}
}
async function confirmWechat(){
  await run(async()=>{
    const state=await manage<Snapshot>(props.owner,'/alerts/wechat/confirm','POST',{code:wechatCode.value.trim()})
    adopt(state)
    if(state.subscriptions.wechat==='active')message.value='微信已绑定，请选择要接收的消息。'
    else error.value='尚未完成绑定，请核对验证码后再试。'
  })
}
async function wechat(){
  await run(async()=>{
    stopPolling()
    const result=await manage<{qrUrl:string;expiresAt:number}>(props.owner,'/alerts/wechat','POST',{})
    const state=await load()
    if(!alive || state.subscriptions.wechat==='active')return
    const image=result.qrUrl
    if(!/^data:image\/(?:jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(image))throw Error()
    now.value=serverNow()
    if(!Number.isFinite(result.expiresAt) || result.expiresAt<=now.value)throw Error()
    expires.value=result.expiresAt
    qr.value=image
    let next=now.value+4
    timer=window.setInterval(()=>{
      now.value=serverNow()
      if(!left.value){
        window.clearInterval(timer)
        void poll()
      }else if(now.value>=next){next=now.value+4;void poll()}
    },1000)
  })
}
</script>
<template>
  <div class="prefs" :aria-busy="busy">
    <AndroidLink/>
    <p v-if="!data && busy" role="status">正在读取通知偏好…</p>
    <template v-if="draft && data">
      <div class="master">
        <button type="button" role="switch" aria-label="这棵树的通知" :aria-checked="data.preferences.enabled"
          :disabled="busy" aria-describedby="master-info" @click="toggleAll">
          <strong>这棵树的通知</strong>
          <span>{{data.preferences.enabled?'已开启':'已暂停'}}</span><i aria-hidden="true"/>
        </button>
        <p id="master-info">{{data.preferences.enabled?'关闭后，站内和已绑定渠道的提醒一起暂停。':'已保留绑定和下方设置。重新开启后只提醒新消息。'}}验证码和手动测试仍可接收。首页公告与已添加的日历提醒单独管理。</p>
      </div>
      <p v-if="!visible.length" role="status">当前可设置站内消息。邮件、浏览器推送和微信暂不可用。</p>
      <section v-if="visible.length">
        <h3>接收方式</h3>
        <p>验证后，请勾选消息并保存。绑定后可发测试通知，排队成功不代表已送达。提醒不含信件正文、附件或密钥。</p>
        <details v-for="channel in visible" :key="channel">
          <summary>
            <component :is="icons[channel]"/>{{names[channel]}}通知
            <small>{{channelState(channel)}}</small>
            <ChevronDown class="chevron"/>
          </summary>
          <div class="detail">
            <template v-if="channel==='wechat'">
              <p>微信通知由 PushPlus 提供。可用微信接收提醒、验证解绑，也可以主动开启云备份的额外验证。</p>
              <p class="wechat-bell" role="note"><BellRing aria-hidden="true"/><span>在微信里打开 PushPlus 服务号，点一下铃铛，设为<strong>「重要通知」</strong>，可减少错过提醒的情况。</span></p>
            </template>
            <template v-if="data.channels[channel] && data.subscriptions[channel]==='active'">
              <button v-if="!hasCommon(channel)" class="common-alerts" :disabled="busy" @click="enableCommon(channel)">{{data.preferences.enabled&&!dirty?'开启':'选中'}}新祝福、回信和拆封提醒</button>
              <p v-else>已选新祝福、回信和拆封提醒，可在下方调整。</p>
            </template>
            <template v-if="data.channels[channel] && data.subscriptions[channel]!=='active'">
              <template v-if="channel==='mail'">
                <p v-if="data.mailConfirmation" role="status">{{mailOffline?'正在重新连接，稍后会自动更新邮件状态。':mailHints[data.mailConfirmation.state]}}</p>
                <template v-if="data.subscriptions.mail==='pending'">
                  <form novalidate @submit.prevent="mail('confirm',$event)">
                    <label>邮件验证码<input :key="[mailAttempt,data.mailConfirmation?.expiresAt].join(':')" name="code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="6 位验证码，10 分钟内有效" required @input="mailError=''"></label>
                    <div class="row">
                      <button type="submit" class="primary" :disabled="busy || data.mailConfirmation?.state==='locked'">{{mailAction==='confirm'?'正在确认…':'确认订阅'}}</button>
                      <button type="button" :disabled="busy || mailWait>0" @click="mail('resend')">{{mailWait?mailWait+' 秒后可重发':mailAction==='resend'?'正在申请…':'重新发送'}}</button>
                    </div>
                  </form>
                  <p v-if="mailLeft" class="mail-expiry">验证码剩余 {{Math.floor(mailLeft/60)}} 分 {{String(mailLeft%60).padStart(2,'0')}} 秒，重发后旧码失效。</p>
                </template>
                <form v-else novalidate @submit.prevent="mail('request',$event)">
                  <label>接收通知的邮箱<input name="email" type="email" autocomplete="email" maxlength="254" autocapitalize="none" spellcheck="false" required @input="mailError=''"></label>
                  <button type="submit" class="primary" :disabled="busy">{{mailAction==='request'?'正在申请…':'获取验证码'}}</button>
                </form>
                <p v-if="mailError" role="alert">{{mailError}}</p>
                <p>邮箱可接收提醒和解绑验证码，也可用于云备份的额外验证。仅凭验证码无法找回这棵树。</p>
              </template>
              <template v-if="channel==='push'">
                <button v-if="pushCapable && data.vapidKey" :disabled="busy" @click="push">允许本机推送</button>
                <p v-else>{{inWechat?'请用系统浏览器打开冬枝。':ios?'请先在 Safari 中将冬枝添加到主屏幕，再从主屏幕打开。':'此浏览器暂不支持推送。'}}也可将拆封时间加入日历。</p>
              </template>
              <template v-else-if="channel==='wechat'">
                <template v-if="qr && left">
                  <p>用微信扫码，按指引关注后，回到此页输入微信收到的验证码。同一台手机上可长按识别，或用微信扫一扫识别截图。</p>
                  <img :src="qr" alt="本次微信绑定二维码" width="184" height="184" referrerpolicy="no-referrer">
                  <p class="count" role="status">{{data.wechatStep==='checking'?'已扫码，正在核对好友关系…':data.wechatStep==='sent'?'验证码已提交给 PushPlus，请查看微信。':data.wechatStep==='locked'?'尝试次数已用完，请重新获取二维码。':'等待扫码'}}</p>
                  <p class="count">剩余 {{left}} 秒</p>
                  <p v-if="pollOffline" role="status">正在重新连接，稍后会自动核对微信绑定状态。</p>
                  <p>请勿转发二维码，完成后请删除截图。</p>
                </template>
                <template v-else>
                  <p v-if="qr">二维码已过期。</p>
                  <p v-if="data.wechatStep==='duplicate'" role="alert">这个微信已绑定另一棵树。换浏览器可导入恢复卡。要改绑，请先在原树取消订阅。无法进入原树时，可在找回页面验证微信解除通知。</p>
                  <p v-if="data.wechatStep==='locked'" role="alert">尝试次数已用完，请重新获取二维码。</p>
                  <button :disabled="busy" @click="wechat">{{qr || data.subscriptions.wechat==='pending'?'重新获取二维码':'生成绑定二维码'}}</button>
                </template>
                <form v-if="data.subscriptions.wechat==='pending' && data.wechatStep!=='duplicate' && data.wechatStep!=='locked' && (!qr || left)" @submit.prevent="confirmWechat">
                  <label>微信验证码<input v-model="wechatCode" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" placeholder="输入微信收到的 6 位验证码" required></label>
                  <button :disabled="busy || !wechatCode.trim()">确认绑定</button>
                </form>
              </template>
            </template>
            <div class="row">
              <button v-if="data.channels[channel] && data.subscriptions[channel]==='active'" :disabled="busy" @click="test(channel)"><Send/>发送测试通知</button>
              <button v-if="data.subscriptions[channel]==='active' || data.subscriptions[channel]==='pending'" :disabled="busy" @click="unlink(channel)">{{data.subscriptions[channel]==='pending'?'取消绑定':'取消订阅'}}</button>
            </div>
            <p v-if="channel==='push' && data.subscriptions.push==='active'">每棵树只向一个浏览器推送，可能是之前的设备。要切换到本机，请先取消原订阅，再允许本机推送。</p>
            <p v-else-if="data.subscriptions[channel]==='active'">更换接收方式时，请先取消订阅，再重新绑定。</p>
          </div>
        </details>
      </section>
      <fieldset :disabled="busy || !!(qr && left)">
        <legend>接收哪些通知</legend>
        <p v-if="!draft.types.wish.length || !draft.types.reminder.length">想知道何时收到新祝福、何时能拆信？可分别勾选「新祝福」和「拆封倒计时与开放」，也可以保留当前选择。</p>
        <p v-if="!data.preferences.enabled">通知已暂停。可以继续调整偏好，开启总开关后生效。</p>
        <div v-for="(label,topic) in categories" :key="topic" class="topic">
          <span>{{label}}</span>
          <div class="row">
            <label v-for="medium in media" :key="medium" class="pill">
              <input v-model="draft.types[topic]" type="checkbox" :value="medium" :aria-label="label+' · '+names[medium]">
              <span><Check v-if="draft.types[topic].includes(medium)"/>{{names[medium]}}</span>
            </label>
          </div>
        </div>
        <p v-if="preferenceStatus" role="status">{{preferenceStatus}}，保存偏好后生效。</p>
        <label class="allow"><input v-model="draft.opened" type="checkbox">允许寄信人知道我已拆封祝福</label>
        <template v-if="subscribed.length">
          <h3>站外提醒时间</h3>
          <label class="row">发送频率
            <select v-model="draft.frequency"><option value="instant">逐条提醒</option><option value="hourly">每小时汇总</option><option value="daily">每天汇总</option></select>
          </label>
          <label class="allow"><input v-model="quiet" type="checkbox"><Moon/>免打扰（北京时间）</label>
          <div v-if="quiet" class="times">
            <label>开始<input type="time" v-model="draft.quietStart"></label>
            <label>结束<input type="time" v-model="draft.quietEnd"></label>
          </div>
          <p v-if="conflict" role="alert">请选择不同的开始和结束时间。</p>
        </template>
      </fieldset>
    </template>
    <footer v-if="dirty || error || message || busy">
      <p v-if="error" role="alert">{{error}}</p>
      <p v-else-if="message" role="status">{{message}}</p>
      <div class="row">
        <button v-if="dirty" class="primary" :disabled="busy || conflict" @click="save">保存偏好</button>
        <button v-if="dirty && data" :disabled="busy" @click="adopt(data,false);clearPreferences();error=message=''">撤销修改</button>
        <button v-else-if="error" :disabled="busy" @click="refresh">刷新状态</button>
      </div>
    </footer>
  </div>
</template>
<style scoped>
.prefs{font:14px/1.5 var(--sans);color:var(--ink)}
.prefs h3,legend{font:650 15px/1.5 var(--sans);margin-bottom:6px;padding:0}
.prefs p{font-size:13px;margin:6px 0 10px;color:#465c70}
.prefs p[role=alert]{color:#8e3518}
.prefs .wechat-bell{display:flex;align-items:flex-start;gap:8px;margin:10px 0 14px;padding:10px 12px;color:#a32236;background:#ffebe8d9;border:1px solid #d8616b66;border-radius:16px;line-height:1.65;font-weight:550}
.prefs .wechat-bell svg{flex:0 0 18px;width:18px;height:18px;margin-top:2px;color:inherit;transform-origin:50% 12%}
.prefs .common-alerts{max-width:100%;height:auto;white-space:normal;line-height:1.45;padding:10px 16px}
@media(prefers-reduced-motion:no-preference){details[open] .wechat-bell svg{animation:bell-notice .65s ease-out}}
@keyframes bell-notice{25%{transform:rotate(15deg)}50%{transform:rotate(-12deg)}75%{transform:rotate(5deg)}}
.prefs details{border-bottom:1px solid var(--line)}
.prefs summary,.row,.allow,.topic,.times{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.prefs summary{cursor:pointer;min-height:48px;list-style:none;flex-wrap:nowrap}
.prefs summary::-webkit-details-marker{display:none}
.prefs small{margin-left:auto;color:#53687d;letter-spacing:0;font:13px var(--sans)}
.prefs .chevron{width:16px;transition:rotate .25s var(--swift)}
details[open] .chevron{rotate:180deg}
.detail{padding:0 2px 12px}
.detail label,.prefs label{margin:0;min-width:0;font-weight:500}
.prefs input:not([type=checkbox]){background:#ffffff88;margin:6px 0 10px;font-size:16px;padding:7px 10px}
.prefs :is(button,select){min-height:41px;padding:6px 14px;border:1px solid #16365135;border-radius:26px;font-size:14px;background:#1736500d;color:var(--ink)}
.prefs button.primary{background:#123250ed;color:var(--ep-cream)}
.prefs .master{padding-bottom:10px;margin-bottom:12px;border-bottom:1px solid var(--line)}
.prefs .master button{width:100%;display:flex;align-items:center;gap:8px;min-height:46px;background:#22485b0a}
.prefs .master span{margin-left:auto;font-size:13px}
.prefs .master i{display:block;width:40px;height:24px;padding:3px;border-radius:20px;background:#667581;box-sizing:border-box}
.prefs .master i::before{content:'';display:block;width:18px;height:18px;border-radius:50%;background:#fffcf4}
.prefs .master button[aria-checked=true]{background:#22604d0e;border-color:#22604d44}
.prefs .master button[aria-checked=true] i{background:#21604d}
.prefs .master button[aria-checked=true] i::before{transform:translateX(16px)}
@media(prefers-reduced-motion:no-preference){
 .prefs .master i::before{transition:transform .24s var(--swift)}
 .prefs .master i,.prefs .master button{transition:background .24s,border-color .24s}
}
.prefs button:disabled{opacity:.55;cursor:default}
.prefs .mail-expiry{font-variant-numeric:tabular-nums}
.prefs img{display:block;max-width:100%;height:auto;margin:auto}
.prefs .count{text-align:center;font-variant-numeric:tabular-nums;color:#754216}
.prefs fieldset{margin:20px 0 0;padding:0;border:0;min-width:0}
.prefs .topic{justify-content:space-between;border-bottom:1px solid #16365117;padding:6px 0}
.prefs .topic .row{margin-left:auto;justify-content:flex-end;gap:4px}
.prefs .pill{position:relative;cursor:pointer}
.prefs .pill input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}
.prefs .pill span{float:none;display:inline-flex;gap:3px;align-items:center;justify-content:center;min-height:36px;border-radius:24px;padding:0 10px;color:var(--muted);background:#1736500a;border:1px solid #17365025;font-size:13px}
.prefs .pill svg{width:14px;stroke-width:2.5}
.prefs .pill input:focus-visible+span{outline:2px solid #bb6628;outline-offset:2px}
.prefs .pill input:checked+span{background:#fbd88c66;color:#684019;border-color:#9767347a}
.prefs .allow{margin:15px 0;cursor:pointer;display:grid;grid-template-columns:max-content auto;justify-content:start}
.prefs .allow:has(svg){grid-template-columns:max-content max-content auto}
.prefs .times label{flex:1}
.prefs footer{position:sticky;bottom:-1px;z-index:1;padding:8px 0;background:#fffbf3;border-top:1px solid var(--line)}
.prefs footer .row:empty{display:none}
@media(prefers-reduced-motion:no-preference){
 .prefs,.detail,.prefs footer,.prefs .times,.prefs form,.prefs img{animation:ep-arrive .25s var(--swift)}
 .pill span{transition:background .22s,border-color .22s,color .22s}
}
</style>
