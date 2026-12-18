<script setup lang="ts">
import {computed, onBeforeUnmount, onMounted, ref} from 'vue'
import {request, RequestError, serverNow} from './api'
import {confirmAction} from './confirmAction'
type Channel = 'mail' | 'wechat'
type Challenge = {challenge:string; expiresAt:number; qrUrl?:string}
const available = ref<Record<Channel,boolean>>()
const channel = ref<Channel>()
const email = ref(''), tree = ref(''), code = ref('')
const task = ref<Challenge>()
const error = ref(''), complete = ref(false), busy = ref(false), now = ref(0)
const left = computed(()=>Math.max(0, (task.value?.expiresAt ?? 0)-now.value))
const label = computed(()=>channel.value==='mail' ? '邮件' : '微信')
let timer:number|undefined
let alive=true
function reset(next?:Channel) {
  window.clearInterval(timer)
  channel.value=next
  task.value=undefined
  email.value=tree.value=error.value=code.value=''
  complete.value=false
}
async function run(action:()=>Promise<void>){
  if(busy.value)return
  busy.value=true
  error.value=''
  try { await action() }
  catch(e) { error.value=e instanceof RequestError ? e.message : '网络连接中断，请稍后重试。' }
  finally { busy.value=false }
}
async function start(event:Event){
  const form=new FormData(event.currentTarget as HTMLFormElement)
  if(channel.value==='mail'){
    email.value=String(form.get('email')||'').trim()
    tree.value=String(form.get('tree')||'').trim()
    if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(tree.value)){
      error.value='请只填写原树编号，不要粘贴密钥或分享链接。'
      return
    }
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value)){
      error.value='请检查邮箱地址。'
      return
    }
  }
  await run(async()=>{
    const result=await request<Challenge>('contact-release/'+channel.value,'POST',
      channel.value==='mail'?{email:email.value,tree:tree.value}:{})
    if(!alive)return
    if(channel.value==='wechat'&&!/^data:image\/(?:jpeg|png);base64,/.test(result.qrUrl||''))throw Error()
    email.value=tree.value=code.value=''
    task.value=result
    now.value=serverNow()
    timer=window.setInterval(()=>{
      now.value=serverNow()
      if(!left.value){
        window.clearInterval(timer)
        code.value=''
        if(task.value) task.value.qrUrl=undefined
      }
    },1000)
  })
}
async function submit(event:Event){
  const input=String(new FormData(event.currentTarget as HTMLFormElement).get('code')||'').trim()
  if(!/^\d{6}$/.test(input)){error.value='请输入收到的 6 位验证码。';return}
  await run(async()=>{
    if(!task.value || !left.value || !await confirmAction('解除'+label.value+'通知',
      '解除后，依赖本次绑定验证的云备份将无法取回。重新绑定也无法恢复原验证。请先确认另有恢复方式。') || !alive)return
    const result=await request<{released:boolean}>('contact-release/confirm','POST',{challenge:task.value.challenge,code:input})
    if(result.released!==true)throw Error()
    reset()
    complete.value=true
  })
}
function loadChannels(){
  void run(async()=>{available.value=await request<Record<Channel,boolean>>('contact-release')})
}
onMounted(loadChannels)
onBeforeUnmount(()=>{alive=false;reset()})
</script>
<template>
  <section v-if="available?.mail || available?.wechat" class="contact-release" aria-label="解除通知绑定">
    <p>验证原邮箱或微信后，可以解除对应的通知绑定。找回原树和私密祝福需要独立的恢复方式。</p>
    <p class="warning">若云备份需要这次绑定来验证，请先取回备份。解除后，原验证将失效。</p>
    <p v-if="complete" role="status">已解除通知。要在新树接收提醒，请到「通知偏好」重新绑定。</p>
    <div v-if="!channel" class="release-actions">
      <button v-if="available.mail" type="button" @click="reset('mail')">验证邮箱</button>
      <button v-if="available.wechat" type="button" @click="reset('wechat')">验证微信</button>
    </div>
    <template v-else>
      <form v-if="!task" novalidate @submit.prevent="start">
        <template v-if="channel==='mail'">
          <label>原树编号<input v-model="tree" name="tree" autocomplete="off" maxlength="36" spellcheck="false"></label>
          <p>可在原浏览器的历史记录中查看「/mine/」后的编号。同一邮箱的其他订阅不受影响。</p>
          <label>原来绑定的邮箱<input v-model="email" name="email" type="email" maxlength="254" autocomplete="email" spellcheck="false"></label>
        </template>
        <p v-else>用原来的微信扫描临时二维码。PushPlus 会核对好友关系并向已绑定的微信发送验证码。</p>
        <button type="submit" :disabled="busy">{{busy?'正在申请…':channel==='mail'?'获取解绑验证码':'生成解绑二维码'}}</button>
      </form>
      <template v-else-if="left">
        <p v-if="channel==='mail'">若原树编号与邮箱匹配，你会收到一封确认解除通知的邮件。每分钟可申请一次，每小时最多三次。</p>
        <template v-else>
          <img v-if="task.qrUrl" :src="task.qrUrl" alt="解除微信通知专用二维码" width="172" height="172">
          <p>用原微信扫码，或保存二维码后在微信扫一扫中选择图片。扫码后请查看 PushPlus 服务号，核验可能需要约一分钟。二维码请勿转发。</p>
        </template>
        <form novalidate @submit.prevent="submit">
          <label>解除{{label}}通知的验证码<input v-model="code" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" @input="error=''"></label>
          <p>剩余 {{Math.floor(left/60)}} 分 {{left%60}} 秒</p>
          <button type="submit" :disabled="busy">确认解除{{label}}通知</button>
        </form>
      </template>
      <p v-else role="status">本次验证已过期，请重新申请。</p>
      <p v-if="error" role="alert" class="warning">{{error}}</p>
      <button type="button" class="minor" :disabled="busy" @click="reset()">返回选择验证方式</button>
    </template>
  </section>
  <p v-else-if="error" role="alert">{{error}} <button type="button" class="minor" @click="loadChannels">重试</button></p>
  <p v-else role="status">{{busy?'正在查看可用的验证方式…':'暂时没有可用的验证方式，请稍后再试。'}}</p>
</template>
<style scoped>
.contact-release{margin:14px 0;line-height:1.6}
.release-actions{display:flex;flex-wrap:wrap;gap:8px}
form,label{display:grid;gap:8px;margin-bottom:8px;min-width:0}
input{max-width:100%;width:100%;box-sizing:border-box;font-size:16px}
.contact-release .warning{color:#8e3024}
.contact-release button{background:#fffc;border:1px solid #33584c47;padding:10px 15px;min-height:44px;border-radius:28px;color:#23483f;transition:background .22s}
.contact-release button[type=submit]{background:var(--pine);color:#fffdf6}
.contact-release button:disabled{opacity:.55}
p{font-size:14px;line-height:1.65;margin:.45em 0}
img{display:block;margin:auto;max-width:100%;height:auto;border-radius:12px}
.contact-release>*{animation:unfold .24s ease-out both}
@keyframes unfold{from{transform:translateY(-5px);opacity:0}}
@media(prefers-reduced-motion:reduce){.contact-release>*{animation:none}}
</style>
