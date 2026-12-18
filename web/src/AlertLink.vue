<script setup lang="ts">
import { ref, watch } from 'vue'
import type { Keys } from './api'
const props=defineProps<{cards:{key:Keys;name:string}[];kind:'wish'|'capsule';id:string;proof:string}>()
const tree=ref(props.cards[0]?.key.tree || ''), busy=ref(false), message=ref('')
watch(tree,()=>message.value='')
async function change(remove=false){
  const card=props.cards.find(c=>c.key.tree===tree.value)
  if(!card||busy.value)return
  busy.value=true
  try{
    const r=await fetch('/api/mine/'+card.key.tree+'/alerts/link',{method:remove?'DELETE':'POST',credentials:'omit',cache:'no-store',redirect:'error',
      headers:{'Content-Type':'application/json',Accept:'application/json',Authorization:'Bearer '+card.key.token,'X-Notification-Proof':props.proof},
      body:JSON.stringify({kind:props.kind,id:props.id})})
    message.value=r.ok?(remove?'已取消这棵树的关联。':'已关联，请在通知中心选择接收方式。'):r.status===409?'已在另一棵树上关联，请先解除。':'未能关联，请检查这封信和树主凭据。'
  }catch{message.value='暂时无法连接，请稍后再试。'}
  finally{busy.value=false}
}
</script>
<template>
  <details v-if="cards.length" class="link-alert">
    <summary>{{kind==='wish'?'回信与拆封提醒':'胶囊到期提醒'}}</summary>
    <p>选择自己的树接收提醒。关联只对你可见。{{kind==='wish'?'对方允许时才会收到拆封提醒。':''}}</p>
    <select :disabled="busy" aria-label="接收提醒的树" v-model="tree">
      <option v-for="c in cards" :key="c.key.tree" :value="c.key.tree">{{c.name}} · {{c.key.tree.slice(0,6)}}</option>
    </select>
    <button class="link" type="button" :disabled="busy" @click="change()">关联提醒</button>
    <button class="link" type="button" :disabled="busy" @click="change(true)">解除关联</button>
    <p role="status">{{message}}</p>
  </details>
</template>
<style scoped>
.link-alert{display:block;width:100%;font-size:13px;line-height:1.6}
summary{cursor:pointer;min-height:36px;padding:8px 0}
details[open]>*:not(summary){animation:link-in .25s ease-out}
select{max-width:100%;border:1px solid currentColor;border-radius:20px;padding:7px 10px}
button{margin:4px;min-height:40px}
@keyframes link-in{from{opacity:0;transform:translateY(-5px)}}
</style>
