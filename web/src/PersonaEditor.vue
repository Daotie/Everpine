<script setup lang="ts">
import { useAutoDraft } from './autoDraft'
import { ref } from 'vue'
import { TreePine, MoonStar, Snowflake, Bell, House, Star } from 'lucide-vue-next'
import { persona, faces, updatePersona } from './persona'
const name = ref(persona.value.name)
const face = ref(persona.value.face)
const message = ref('')
const {status:draftStatus,clear:discard}=useAutoDraft('persona',()=>({name:name.value,face:face.value}),d=>{
  name.value=d.name
  face.value=d.face
})
function save(clear=false) {
  if(clear) {name.value='';face.value=0}
  const saved=updatePersona(name.value,face.value)
  if(saved) void discard()
  message.value = saved ? clear?'已清除本机资料':'已保存到本机' : '此浏览器未允许保存资料。'
}
</script>
<template>
  <details class="persona">
    <summary><component :is="[TreePine,MoonStar,Snowflake,Bell,House,Star][persona.face]"/>{{ persona.name || '匿名朋友' }} · 本机资料</summary>
    <div><button v-for="(icon,i) in [TreePine,MoonStar,Snowflake,Bell,House,Star]" :key="i" :aria-pressed="i===face" :aria-label="faces[i]+'头像'" @click="face=i"><component :is="icon"/></button></div>
    <label>常用昵称<input maxlength="24" autocomplete="off" placeholder="选填，默认匿名" v-model="name"></label>
    <p>资料默认保存在本机。写信时可以主动公开头像，写信或建树时填入的昵称也可能公开。</p>
    <button class="minor" @click="save()">保存资料</button> <button class="link" @click="save(true)">清除资料</button>
    <p role="status">{{draftStatus || message}}</p>
  </details>
</template>
<style scoped>
.persona{border-block:1px solid var(--line);padding:10px 0;font:14px var(--sans)}
summary{display:flex;align-items:center;gap:8px;cursor:pointer;min-height:36px;overflow-wrap:anywhere}
summary::after{content:'编辑';margin-left:auto;color:var(--pine);flex:none}
.persona div{display:flex;justify-content:space-between;margin-top:8px}
.persona div button{width:38px;height:38px;border-radius:50%;background:#ebe7dc}
.persona div button[aria-pressed=true]{color:#ffdc94;background:#163653}
</style>
