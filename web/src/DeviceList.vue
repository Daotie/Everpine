<script setup lang="ts">
import { ref, watch, onBeforeUnmount, defineAsyncComponent } from 'vue'
import { MonitorSmartphone, ShieldCheck, RefreshCw } from 'lucide-vue-next'
import { manage, type Keys } from './api'
import { confirmAction } from './confirmAction'
const DevicePair = defineAsyncComponent(()=>import('./DevicePair.vue'))
const props=defineProps<{owner:Keys}>()
type Device={id:string;label:string;added:number;expires:number;last_seen:number|null}
const devices=ref<Device[]>([]), busy=ref(false), message=ref(''), pairing=ref(false)
let revision=0
const date=(n:number)=>new Date(n*1000).toLocaleDateString('zh-CN',{year:'numeric',month:'short',day:'numeric'})
async function load(){
  const rev=++revision
  busy.value=true
  message.value=''
  try{
    const result=await manage<{devices:Device[]}>(props.owner,'/devices')
    if(rev===revision)devices.value=result.devices
  }catch{if(rev===revision)message.value='暂时无法读取设备清单，请刷新。'}
  finally{if(rev===revision)busy.value=false}
}
watch(()=>props.owner,()=>{devices.value=[];pairing.value=false;void load()},{immediate:true})
onBeforeUnmount(()=>revision++)
async function revoke(d:Device){
  const rev=revision
  if(!await confirmAction('撤销授权','撤销「'+d.label+'」的阅读权限？已保存在那台设备上的内容仍可能被查看。') || rev!==revision)return
  busy.value=true
  try{
    await manage(props.owner,'/devices/'+d.id,'DELETE')
    if(rev===revision){await load();if(!message.value)message.value='已撤销这台设备的授权。'}
  }catch{if(rev===revision)message.value='撤销未完成，请刷新设备清单后重试。'}
  finally{if(rev===revision)busy.value=false}
}
</script>
<template>
  <div class="device-list">
    <h3><MonitorSmartphone/> 已授权的阅读设备</h3>
    <p>仅列出这棵树通过配对授权的设备。每份授权有效期 90 天，可阅读到期信件和站内通知。持有原始树主密钥的设备不在此列。</p>
    <button class="primary block" type="button" :aria-expanded="pairing" @click="pairing=!pairing"><ShieldCheck/>{{ pairing?'收起配对':'授权新设备' }}</button>
    <DevicePair v-if="pairing" :owner="owner" @changed="load"/>
    <button class="link" type="button" @click="load" :disabled="busy"><RefreshCw/> 刷新设备清单</button>
    <p v-if="message" role="status">{{message}}</p>
    <p v-else-if="!devices.length" class="hint">{{busy?'正在读取…':'还没有已配对的设备。'}}</p>
    <article v-for="d in devices" :key="d.id">
      <div><b>{{d.label}}</b><p class="hint">{{date(d.added)}} 授权 · {{date(d.expires)}} 到期<br>{{d.last_seen?'最近使用于 '+date(d.last_seen):'尚未使用'}}</p></div>
      <button class="minor" :disabled="busy" @click="revoke(d)">撤销授权</button>
    </article>
    <p class="hint">只在自己信任的设备上配对。撤销后将停止后续访问，已下载的信件和私钥副本不会远程删除。</p>
  </div>
</template>
<style scoped>
.device-list h3,.device-list article{display:flex;align-items:center;gap:8px}
.device-list article{justify-content:space-between;border-top:1px solid #264a4a24;padding:14px 0;animation:show-device .3s ease-out}
.device-list article div{min-width:0;overflow-wrap:anywhere}
.device-list article button{flex:none;padding-inline:12px}
.device-list article p{margin:4px 0 0}
@keyframes show-device{from{opacity:0;transform:translateY(4px)}}
@media(prefers-reduced-motion:reduce){.device-list article{animation:none}}
</style>
