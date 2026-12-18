<script setup lang="ts">
import {ref} from 'vue'
import {Smartphone,X} from 'lucide-vue-next'
defineProps<{suggest?:boolean}>()
const downloadable=import.meta.env.VITE_ANDROID_DOWNLOAD === 'true'
const app=/EverpineAndroid/i.test(navigator.userAgent)
const android=/Android/i.test(navigator.userAgent)
const wechat=/MicroMessenger/i.test(navigator.userAgent)
const hidden=ref(false)
const key='ep.android.seen.30000'
try{hidden.value=localStorage.getItem(key)==='1'}catch{}
function dismiss(){hidden.value=true;try{localStorage.setItem(key,'1')}catch{}}
</script>
<template>
 <aside v-if="downloadable&&!app&&(!suggest||android&&!hidden)" class="ep-android">
  <details :open="suggest">
   <summary><Smartphone/>冬枝 Android 版</summary>
   <p>横屏逛小镇，也可以在手机上设置每日回访提醒。首次打开时，请用恢复卡或旧设备接回自己的树。</p>
   <p v-if="wechat">请在系统浏览器中打开此页下载。</p>
   <a v-else href="/everpine-3.0.0.apk" download>下载 Android 版</a>
   <small>Android 8 及以上 · 3.0.0 · <a href="/everpine-3.0.0.apk.sha256" download>校验文件</a></small>
  </details>
  <button v-if="suggest" type="button" aria-label="不再提示 Android 版" @click="dismiss"><X/></button>
 </aside>
</template>
<style scoped>
.ep-android{display:flex;align-items:flex-start;justify-content:space-between;gap:8px;grid-column:1/-1;color:#e1edf9;background:#12304caa;border:1px solid #fff3;border-radius:26px;padding:12px 17px;font-size:14px;animation:ep-in .35s ease-out}
.ep-android{position:relative;isolation:isolate;display:grid;grid-template-columns:minmax(0,1fr) auto;max-width:100%;box-sizing:border-box}
.ep-android details{min-width:0;overflow-wrap:anywhere;grid-column:1}
.ep-android summary{display:flex;align-items:center;gap:8px;cursor:pointer;color:#ffe1a3;font-weight:600;min-height:44px}
.ep-android svg{width:19px;height:19px}.ep-android p{line-height:1.75;margin:6px 0}
.ep-android a{display:inline-flex;align-items:center;min-height:42px;color:#ffe0a6;text-decoration:underline;text-underline-offset:4px}
.ep-android small{display:block;color:#cadcea;letter-spacing:normal;white-space:normal}.ep-android button{min-width:42px;min-height:42px;padding:0;display:grid;place-items:center;border:1px solid #fff3;border-radius:50%;background:#ffffff0d;color:inherit}
.ep-android button{position:relative;z-index:1;grid-column:2;grid-row:1;width:44px;height:44px;touch-action:manipulation}
@keyframes ep-in{from{opacity:0;transform:translateY(6px)}}
</style>
