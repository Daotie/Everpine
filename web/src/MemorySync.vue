<script setup lang="ts">
import {onMounted,onBeforeUnmount,ref,computed} from 'vue'
import {manage,RequestError,type Keys} from './api'
import {wishCopies,readDraft,insertDraft} from './autoDraft'
import {combineDrafts,sameDraft} from './memoryDrafts'
import {mergeReceipts,importReceipts,type SentReceipt,type WishDraft} from './drafts'
import {openMemory,sealMemory} from './memoryBox'
import {confirmAction} from './confirmAction'
type CapsuleDraft={body:string;author:string;recipient:string;private:boolean}
type Memory={receipts:SentReceipt[];drafts:WishDraft[];capsule?:CapsuleDraft}
type Slot={updated:number|null;revision:string|null;envelope?:string|null}
const props=defineProps<{owner:Keys}>()
const emit=defineEmits<{changed:[]}>()
const busy=ref(false),letters=ref(false),drafts=ref(false),capsule=ref(false),note=ref(''),state=ref<Slot>()
const any=computed(()=>letters.value||drafts.value||capsule.value)
let gone=false
onBeforeUnmount(()=>gone=true)
async function run(task:()=>Promise<string>){
  if(busy.value)return
  busy.value=true
  note.value=''
  try{note.value=await task()}
  catch(e){
    note.value=e instanceof RequestError&&e.status===409?'另一台设备刚更新了资料。请刷新后再合并，两个版本都还在。':
      e instanceof Error&&/[一-龥]/.test(e.message)?e.message:'未能合并资料，请检查网络和浏览器存储后重试。'
  }finally{busy.value=false}
}
async function refresh(){
  const remote=await manage<Slot>(props.owner,'/memory')
  state.value=remote
  return ''
}
onMounted(()=>run(refresh))
function remove(){
  void run(async()=>{
    const previous=state.value?.revision
    if(!previous||!await confirmAction('删除同步资料','删除这棵树的云端寄信记录和草稿副本？各设备上的本机资料和树主备份会保留。')||gone)return ''
    await manage(props.owner,'/memory','DELETE',{previous})
    state.value={updated:null,revision:null}
    return '已删除云端副本。'
  })
}
function sync(){
  void run(async()=>{
    const slot=state.value,k=props.owner
    if(!slot||!any.value)return ''
    const previous=slot.revision
    const data:Memory=previous&&slot.envelope?await openMemory(k,previous,slot.envelope):{receipts:[],drafts:[]}
    if(previous&&!slot.envelope)throw Error('请先刷新云端资料。')
    if(!Array.isArray(data.receipts)||!Array.isArray(data.drafts))throw Error('资料格式不完整。')
    if(letters.value){
      const local=JSON.parse(localStorage.getItem('everpine.sent.v1')||'[]')
      if(!Array.isArray(local))throw Error('无法读取本机寄信记录。')
      data.receipts=mergeReceipts(local,data.receipts)
    }
    let copies=0
    const additions:WishDraft[]=[]
    if(drafts.value){
      const current=await wishCopies<WishDraft>()
      const merged=await combineDrafts(current,data.drafts)
      additions.push(...merged.additions)
      copies=merged.copies
      data.drafts=merged.drafts
    }
    let addCapsule=false
    if(capsule.value){
      const local=await readDraft<CapsuleDraft>('capsule:new')
      if(local&&data.capsule&&!sameDraft(local,data.capsule))throw Error('两台设备的胶囊草稿不同。请先另存其中一份，或取消勾选时间胶囊后同步其他资料。')
      addCapsule=!!data.capsule&&!local
      data.capsule=local??data.capsule
    }
    if(!data.drafts.length&&!data.receipts.length&&!data.capsule)return '还没有可同步的资料。'
    const box=await sealMemory(k,data)
    if(gone)return ''
    const result=await manage<Slot>(k,'/memory','PUT',{previous,...box})
    if(gone)return ''
    state.value={...result,...box}
    let changed=false
    try{
      if(letters.value){importReceipts(data.receipts);emit('changed')}
      for(const d of additions){
        if(gone)return ''
        if(!await insertDraft('wish-copy:'+d.id,d))changed=true
      }
      if(addCapsule&&!gone&&!await insertDraft('capsule:new',data.capsule))changed=true
    }catch{throw Error('云端已保存，部分资料未能写入本机。请检查浏览器存储空间后重新同步。')}
    if(changed)return '云端已保存。本机刚更新的草稿已保留，请重新同步以核对两份内容。'
    return copies?'已同步，另存了 '+copies+' 份内容不同的祝福草稿。':'已合并所选资料。在另一台设备上选择相同项目，再点一次同步。'
  })
}
</script>
<template>
  <div class="mem-sync">
    <p>只同步本次勾选的内容。范围包括此浏览器中所有树的相关记录，合并前请确认它们都属于你。</p>
    <p class="hint">用完整树主密钥在本机加密。每次同步会把整份云端资料再保留 30 天，包括先前同步过的项目。清除本机记录不会删除云端副本。换设备后需先恢复这棵树。</p>
    <p v-if="state">{{state.updated?'上次同步于 '+new Date(state.updated*1000).toLocaleString():'暂无云端资料'}}</p>
    <fieldset :disabled="busy||!state">
      <label class="check"><input v-model="letters" type="checkbox">寄信记录、管理凭证和回信密钥</label>
      <label class="check"><input v-model="drafts" type="checkbox">祝福草稿（不含附件）</label>
      <label class="check"><input v-model="capsule" type="checkbox">尚未封存的时间胶囊草稿</label>
      <button type="button" class="minor block" :disabled="!any" @click="sync">合并并加密同步</button>
    </fieldset>
    <div class="actions">
      <button type="button" class="link" :disabled="busy" @click="run(refresh)">刷新资料状态</button>
      <button v-if="state?.revision" type="button" class="link" :disabled="busy" @click="remove">删除云端副本</button>
    </div>
    <p role="status">{{busy?'正在核对资料…':note}}</p>
  </div>
</template>
<style scoped>
.mem-sync fieldset{margin:0;padding:0;border:0;min-width:0}
.mem-sync .check{min-height:44px;margin:0;font-size:14px}
.mem-sync p{font-size:14px;line-height:1.6}
.mem-sync .actions{flex-wrap:wrap;justify-content:space-between}
</style>
