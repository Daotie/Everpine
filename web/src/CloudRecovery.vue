<script setup lang="ts">
import {computed, onBeforeUnmount, onMounted, ref, watch} from 'vue'
import {Cloud, KeyRound, LockKeyhole, RefreshCw, ShieldCheck} from 'lucide-vue-next'
import {manage, request, RequestError, type Keys} from './api'
import {keyText, parseKey} from './keys'
import {confirmAction} from './confirmAction'
import {cloudOpen, cloudSeal, fromCloudCode, fromPasskey, newCloudCode, passkeySupported,
  type CloudBox, type CloudGate, type CloudKind, type VaultKeys} from './cloudVault'

const props=defineProps<{owner?:Keys;busy?:boolean}>()
const emit=defineEmits<{restore:[Keys];changed:[boolean]}>()
type Slot={kind:CloudKind;revision:string;updated:number;gate:CloudGate;available:boolean}
type State={backups:Slot[];gates:Exclude<CloudGate,null>[]}
type Challenge={challenge:string;gate:Exclude<CloudGate,null>}
const state=ref<State>(), ready=ref(false), working=ref(false), supportsPRF=ref(false)
const mode=ref<CloudKind>(), gate=ref<CloudGate>(null), challenge=ref<Challenge>()
const code=ref(''), password=ref(''), repeat=ref(''), otp=ref(''), saved=ref(false)
const message=ref(''), error=ref(''), wait=ref(0)
const caption={code:'恢复码',passkey:'通行密钥'}, channel={mail:'邮件',wechat:'微信'}
const busy=computed(()=>!!props.busy||working.value)
const existing=computed(()=>state.value?.backups.find(b=>b.kind===mode.value))
const hasUsable=computed(()=>state.value?.backups.some(b=>b.available)??false)
let pending:VaultKeys|undefined, tick:number|undefined, epoch=0
let controller=new AbortController()

function stop(){
  epoch++
  controller.abort()
  controller=new AbortController()
  window.clearInterval(tick)
  pending=undefined
  challenge.value=mode.value=undefined
  code.value=password.value=repeat.value=otp.value=message.value=error.value=''
  gate.value=null
  wait.value=0
  working.value=saved.value=false
}
function adopt(s:State){
  state.value=s
  emit('changed',hasUsable.value)
}
async function run(action:(valid:()=>boolean)=>Promise<void>){
  if(busy.value)return
  const id=epoch, valid=()=>id===epoch
  working.value=true
  error.value=message.value=''
  try{await action(valid)}
  catch(e){
    if(!valid())return
    if(e instanceof RequestError || (e instanceof Error && /[一-龥]/.test(e.message)))error.value=e.message
    else if(e instanceof DOMException)error.value='通行密钥验证未完成。请重试，或使用恢复码。'
    else error.value='连接暂时中断，请刷新备份状态后再试。'
  }finally{if(valid())working.value=false}
}
function load(){
  const owner=props.owner
  if(!owner)return
  void run(async valid=>{
    const s=await manage<State>(owner,'/cloud')
    if(valid())adopt(s)
  })
}
function init(){
  stop()
  state.value=undefined
  ready.value=window.isSecureContext && !!globalThis.crypto?.subtle
  if(!ready.value)return
  void passkeySupported().then(ok=>supportsPRF.value=ok)
  if(props.owner)load()
}
onMounted(()=>{init();window.addEventListener('pagehide',stop)})
watch(()=>props.owner,init)
watch(()=>props.busy,b=>{if(!b && props.owner && !state.value && !error.value && ready.value)load()})
onBeforeUnmount(()=>{window.removeEventListener('pagehide',stop);stop()})

function begin(kind:CloudKind){
  stop()
  mode.value=kind
  if(props.owner){
    gate.value=existing.value?.gate??null
    if(kind==='code')code.value=newCloudCode()
  }
}
function download(){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([code.value+'\n'],{type:'text/plain;charset=utf-8'}))
  a.download='冬枝-云恢复码.txt'
  a.click()
  window.setTimeout(()=>URL.revokeObjectURL(a.href),10000)
}
function remove(slot:Slot){
  const owner=props.owner
  if(!owner)return
  void run(async valid=>{
    if(!await confirmAction('删除云备份','删除后，这份'+caption[slot.kind]+'备份将无法取回。请先另存恢复卡。你的树和本机密钥都会保留。')||!valid())return
    const s=await manage<State>(owner,'/cloud','DELETE',{kind:slot.kind,revision:slot.revision})
    if(valid()){
      adopt(s)
      message.value=slot.kind==='passkey'?'备份已删除。如需移除通行密钥，请到系统密码管理器中操作。':'备份已删除。'
    }
  })
}
function submit(){
  const kind=mode.value,owner=props.owner
  if(!kind)return
  void run(async valid=>{
    if(challenge.value && pending){
      if(!/^\d{6}$/.test(otp.value))throw Error('请输入 6 位数字验证码。')
      return retrieve(pending,valid,true)
    }
    const previous=existing.value?.revision??null
    if(owner && gate.value && !state.value?.gates.includes(gate.value))throw Error('请重新绑定该验证渠道，或更换验证方式。')
    if(owner && kind==='code'){
      if(!saved.value)throw Error('请先单独保存恢复码，再确认已保存。')
      if(password.value!==repeat.value)throw Error('两次输入的口令不同。')
      if(Array.from(password.value.trim()).length<12 || new Set(password.value.trim()).size<5 ||
        password.value.includes(code.value))throw Error('请用至少 12 个字符的独立长口令，避免重复字符和恢复码。')
    }
    const keys=kind==='passkey'?await fromPasskey(!!owner,controller.signal):await fromCloudCode(code.value,password.value)
    if(!valid())return
    if(!owner)return retrieve(keys,valid,false)
    const box=await cloudSeal(keys,keyText(owner),gate.value)
    if(!valid())return
    if(await cloudOpen(keys,box)!==keyText(owner))throw Error('未能验证备份，请重新创建。')
    if(!valid())return
    const s=await manage<State>(owner,'/cloud','PUT',{...box,previous})
    if(!valid())return
    adopt(s)
    stop()
    message.value='加密备份已保存。请保留一份独立恢复卡。'
  })
}
async function retrieve(keys:VaultKeys,valid:()=>boolean,confirm:boolean){
  const data={kind:keys.kind,locator:keys.locator,...(confirm?{challenge:challenge.value?.challenge,code:otp.value}:{})}
  otp.value=''
  const result=await request<Challenge|CloudBox>('cloud/recover','POST',data)
  if(!valid())return
  if('challenge' in result){
    pending=keys
    challenge.value=result
    code.value=password.value=''
    const started=performance.now()
    wait.value=60
    window.clearInterval(tick)
    tick=window.setInterval(()=>{
      wait.value=Math.max(0,60-Math.floor((performance.now()-started)/1000))
      if(!wait.value)window.clearInterval(tick)
    },1000)
    return
  }
  const restored=parseKey(await cloudOpen(keys,result))
  if(!valid())return
  stop()
  emit('restore',restored)
}
function resend(){
  const keys=pending
  if(keys&&!wait.value)void run(valid=>retrieve(keys,valid,false))
}
</script>

<template>
  <div class="ep-vault" :aria-busy="working">
    <h3><Cloud/>{{owner?'加密云备份':'从云备份找回'}}</h3>
    <p v-if="!ready">请使用支持加密的浏览器，在安全连接下打开冬枝。</p>
    <template v-else-if="!mode">
      <p v-if="owner">这里只备份这棵树的树主密钥。加密在本机完成，冬枝无法重置口令。要带走寄信记录和草稿，请另选「同步寄信记录与草稿」。</p>
      <p v-else>请选择备份时使用的方式。仅凭邮件或微信验证码无法找回这棵树。</p>
      <div v-for="slot in state?.backups" :key="slot.kind" class="vault-slot">
        <p><ShieldCheck/> {{caption[slot.kind]}} · {{new Date(slot.updated*1000).toLocaleDateString()}}<span v-if="slot.gate"> · {{channel[slot.gate]}}验证</span></p>
        <p v-if="!slot.available" class="warn">原验证渠道暂不可用。若已解绑，请重新创建这份备份。</p>
        <button type="button" class="link" :disabled="busy" @click="remove(slot)">删除{{caption[slot.kind]}}备份</button>
      </div>
      <div v-if="!owner||state" class="vault-actions">
        <button type="button" class="minor" :disabled="busy" @click="begin('code')"><LockKeyhole/>{{owner?(state?.backups.some(b=>b.kind==='code')?'更换恢复码':'创建云恢复码'):'使用云恢复码'}}</button>
        <button v-if="supportsPRF" type="button" class="minor" :disabled="busy" @click="begin('passkey')"><KeyRound/>{{owner?(state?.backups.some(b=>b.kind==='passkey')?'更换通行密钥':'设置通行密钥'):'使用通行密钥'}}</button>
      </div>
      <p v-if="!supportsPRF">此浏览器未报告通行密钥加密支持。可使用恢复码或本机恢复卡。</p>
      <button v-if="owner&&!working" type="button" class="link" :disabled="busy" @click="load"><RefreshCw/> 刷新备份状态</button>
    </template>
    <form v-else autocomplete="off" @submit.prevent="submit">
      <fieldset :disabled="busy">
        <template v-if="challenge">
          <p>已申请{{channel[challenge.gate]}}验证码，10 分钟内有效。请勿转发。</p>
          <label>取回备份的验证码<input v-model="otp" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required></label>
          <button type="button" class="link" :disabled="wait>0" @click="resend">{{wait?wait+' 秒后可重发':'重新发送'}}</button>
        </template>
        <template v-else>
          <template v-if="mode==='code'">
            <template v-if="owner">
              <p>换设备时需要下方恢复码和独立口令，缺一不可。请分开保存。恢复码只在这里显示一次。</p>
              <code>{{code}}</code>
              <button type="button" class="minor block" @click="download">下载云恢复码</button>
              <label class="check"><input type="checkbox" v-model="saved">我已单独保存恢复码</label>
            </template>
            <label v-else>云恢复码<input v-model="code" type="password" maxlength="100" autocomplete="off" required></label>
            <label>{{owner?'设置独立口令（至少 12 个字符）':'云备份口令'}}<input v-model="password" type="password" autocomplete="new-password" maxlength="128" required></label>
            <label v-if="owner">再次输入独立口令<input v-model="repeat" type="password" autocomplete="new-password" maxlength="128" required></label>
          </template>
          <p v-else>{{owner?'系统将创建并再次验证一把通行密钥。':'请在系统弹窗中选择创建备份时使用的通行密钥。'}}密钥可能由系统密码管理器同步。换设备前，请确认新设备也能使用它。</p>
          <label v-if="owner&&(state?.gates.length||gate)">取回时额外验证
            <select v-model="gate">
              <option :value="null">不额外验证</option>
              <option v-for="ch in state?.gates" :value="ch" :key="ch">{{channel[ch]}}验证码</option>
              <option v-if="gate&&!state?.gates.includes(gate)" :value="gate" disabled>{{channel[gate]}}暂不可用</option>
            </select>
          </label>
          <p v-if="owner&&gate" class="warn">解除当前绑定后，这份备份将无法取回。换绑前请重新备份。</p>
          <p v-if="existing" class="warn">保存后，旧{{caption[mode]}}备份将失效。请先保留一张恢复卡。</p>
        </template>
        <button class="primary block" type="submit">{{working?'正在处理…':owner?(existing?'确认覆盖这份备份':'保存加密备份'):challenge?'验证并找回':'取回加密备份'}}</button>
      </fieldset>
      <button type="button" class="link" :disabled="busy" @click="stop">取消</button>
    </form>
    <p v-if="error" class="warn" role="alert">{{error}}</p>
    <p v-if="message" role="status">{{message}}</p>
  </div>
</template>

<style scoped>
.ep-vault{margin:14px 0;padding:14px 15px;border-radius:22px;border:1px solid #39645738;background:#d9e7dc59;overflow-wrap:anywhere}
.ep-vault h3,.vault-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:0}
.ep-vault svg{height:1.15em;width:1.15em;vertical-align:middle}
.ep-vault p{font-size:.9rem;line-height:1.65;margin:8px 0}
.ep-vault .warn{color:#8f392d}
.ep-vault code{display:block;user-select:all;line-height:1.6;border-radius:12px;padding:12px;background:#fff9;font-size:1rem}
.ep-vault fieldset{margin:0;padding:0;border:0;min-width:0}
.ep-vault .vault-slot{border-top:1px solid #305f4c38;padding:6px 0}
.ep-vault button.link{min-height:40px;padding:6px 2px}
.vault-actions button{flex:1 1 152px;min-height:44px}
@media(prefers-reduced-motion:no-preference){.ep-vault form,.vault-slot,.ep-vault [role]{animation:vault-show .24s ease both}}
@keyframes vault-show{from{opacity:0;transform:translateY(4px)}}
</style>
