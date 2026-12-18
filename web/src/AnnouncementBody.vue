<script setup lang="ts">
import { computed } from 'vue'
import type { NewsAction } from './notices'
const props = defineProps<{ text:string; manager?:boolean; hasKeys?:boolean }>()
const emit = defineEmits<{ action:[name:NewsAction] }>()
const paragraphs = computed(() => props.text.split(/\n\s*\n/))
</script>
<template>
  <div class="news-letter">
    <template v-for="(line,index) in paragraphs" :key="index">
      <strong v-if="(index===0 && paragraphs.length>1 && line.length<=36) || /^关于[^\n]{1,18}$/.test(line)">{{ line }}</strong>
      <p v-else>{{ line }}</p>
    </template>
    <div v-if="text.length>120" class="news-links">
      <button type="button" @click="emit('action','feedback')">意见反馈</button>
      <button type="button" @click="emit('action','space')">{{ manager?'空间设置':'选择自己的树' }}</button>
      <button v-if="hasKeys" type="button" @click="emit('action','alerts')">通知设置</button>
      <details>
        <summary>举报说明</summary>
        在持有树主密钥的设备上拆开来信，选择「举报」。只有主动勾选附带原文，私密信正文才会随举报发送。
        <button v-if="manager" type="button" @click="emit('action','inbox')">打开收信箱</button>
      </details>
    </div>
    <small v-if="!manager && text.length>120">在「我的冬枝」打开自己的树后即可调整空间设置。{{hasKeys?'阅读授权不能更改树主设置。':'种树或恢复树主密钥后，可在通知中心设置提醒。'}}</small>
  </div>
</template>
<style scoped>
.news-letter{font:400 15px/1.82 var(--sans);white-space:pre-line;overflow-wrap:anywhere;min-width:0;text-align:left}
.news-letter p,.news-letter strong{display:block;color:inherit;font:inherit;margin:0 0 .76em}
.news-letter strong{font-weight:650;margin-top:1.15em}
.news-letter strong:first-child{margin-top:0;font-size:1.12em}
.news-letter small{display:block;margin-top:10px;font:400 13px/1.65 var(--sans);white-space:normal;letter-spacing:normal;color:inherit;opacity:.88}
.news-letter :is(button,details,summary){max-inline-size:100%;min-inline-size:0;white-space:normal;overflow-wrap:anywhere;box-sizing:border-box}
.news-links{display:flex;flex-wrap:wrap;gap:6px;align-items:start}
.news-links button,.news-links summary{font:500 14px/1.4 var(--sans);padding:10px 12px;color:inherit;min-height:44px;background:transparent;border:1px solid currentColor;border-radius:22px;cursor:pointer}
.news-links details[open]{width:100%}
.news-links details[open] summary{width:fit-content;margin-bottom:8px}
.news-links details button{display:block;margin-top:8px}
</style>
