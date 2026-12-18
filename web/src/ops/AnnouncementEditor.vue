<script setup lang="ts">
import { ref, watch } from 'vue'
import { confirmAction } from '../confirmAction'
import { opsRequest } from './opsApi'
import preset from './december.txt?raw'
const props=defineProps<{published:string}>()
const emit=defineEmits<{saved:[value:string]}>()
const draft=ref(props.published)
const busy=ref(false)
const status=ref('')
watch(()=>props.published,(value,old)=>{if(draft.value===old)draft.value=value})
async function change(withdraw=false) {
  const value=withdraw ? '' : draft.value.trim()
  const label=withdraw?'撤回公告':'发布公告'
  if(busy.value || value===props.published || (!withdraw && !value))return
  if(!await confirmAction(label,withdraw?'刷新首页后，公告将从提醒和通知中心撤下。':'所有访客都能看到这条公告。更新内容会再次提醒，确认公开发布？'))return
  status.value=''
  busy.value=true
  try {
    const data=await opsRequest('settings','PATCH',{announcement:value})
    const saved=data.settings.announcement || ''
    emit('saved',saved)
    if(!withdraw)draft.value=saved
    status.value=withdraw?'公告已撤回，编辑框保留原文。':'首页公告已发布。'
  } catch(e) {status.value=e instanceof Error?e.message:'保存失败，请重试。'}
  finally {busy.value=false}
}
async function fill() {
  if(!draft.value || await confirmAction('使用预设','替换编辑框中的内容？已发布的公告不变。'))draft.value=preset.trim()
}
</script>
<template>
  <section class="ops-card news-editor">
    <h3>首页公告 · {{ published?'已发布':'未发布' }}</h3>
    <label class="ops-field">公告正文（纯文本，段落之间留一空行）
      <textarea v-model="draft" maxlength="4000" rows="9" :disabled="busy"/>
    </label>
    <p>{{draft.length}} / 4000 · 编辑后点发布才会公开。已读记录保存在访客的浏览器中。</p>
    <div class="ops-topbar-actions">
      <button type="button" class="ops-btn" :disabled="busy" @click="fill">载入圣诞公告</button>
      <button type="button" class="ops-btn primary" :disabled="busy || !draft.trim() || draft.trim()===published" @click="change()">发布公告</button>
      <button type="button" class="ops-btn danger" :disabled="busy || !published" @click="change(true)">撤回公告</button>
    </div>
    <p role="status">{{status}}</p>
  </section>
</template>
<style scoped>
.news-editor{max-width:640px;margin-bottom:18px}
.news-editor textarea{width:100%;resize:vertical;min-height:160px;color:inherit;font:inherit;line-height:1.7;background:transparent;border:1px solid var(--ops-muted);border-radius:8px;padding:12px}
.news-editor .ops-topbar-actions{flex-wrap:wrap}
.news-editor p{font-size:13px;line-height:1.6}
</style>
