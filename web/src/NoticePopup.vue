<script setup lang="ts">
import { computed, reactive } from 'vue'
import { Bell, Check, X } from 'lucide-vue-next'
import AnnouncementBody from './AnnouncementBody.vue'
import type { NewsAction } from './notices'
import { markRead, temporaryRead, unreadNotices } from './notices'
import { applySwUpdate } from './pwa'

const props = defineProps<{ now:number; hidden:boolean; manager:boolean; hasKeys:boolean }>()
const emit = defineEmits<{ inbox:[]; action:[name:NewsAction] }>()
const dismissed = reactive(new Set<string>())
const pending = computed(() => unreadNotices(props.now).filter(n => !dismissed.has(n.id)))
const first = computed(() => pending.value[0])
function dismiss() {
  for (const item of pending.value) dismissed.add(item.id)
}
</script>
<template>
  <Transition name="ep-pop">
    <section v-if="!hidden && first" class="ep-popup" role="dialog" aria-label="冬枝通知" @keydown.esc.stop="dismiss">
      <header>
        <Bell aria-hidden="true"/><strong>{{ first.title }}</strong>
        <button aria-label="稍后提醒" title="稍后提醒" @click="dismiss"><X/></button>
      </header>
      <div v-if="first.id.startsWith('news:')" :key="first.id" class="news-scroll" tabindex="0">
        <AnnouncementBody :text="first.body" :manager="manager" :has-keys="hasKeys" @action="emit('action',$event)"/>
      </div>
      <p v-else :key="first.id" tabindex="0" role="status">{{ first.body }}</p>
      <footer>
        <button v-if="first.update" @click="applySwUpdate">立即更新</button>
        <button v-else @click="emit('inbox')">通知中心{{ pending.length>1 ? ' · '+pending.length : '' }}</button>
        <button class="read" @click="markRead(first.id)"><Check/>已读，不再提醒</button>
      </footer>
    </section>
  </Transition>
  <div v-if="temporaryRead && !hidden" class="ep-temporary" role="status">已在本页标为已读。允许本站保存数据后，刷新也能保留记录。<button @click="temporaryRead=false">知道了</button></div>
</template>
<style scoped>
.ep-popup,.ep-temporary {
  position:fixed; z-index:12; right:clamp(14px,4vw,60px); top:max(98px,calc(env(safe-area-inset-top) + 72px));
  width:min(356px,calc(100vw - 28px)); padding:16px 19px 19px; border-radius:22px;
  background:linear-gradient(125deg,#183855ed,#081b37ee); color:var(--ep-cream);
  box-shadow:0 16px 48px #020e2866,inset 0 1px #ffffff18; border:1px solid var(--ep-rim);
  backdrop-filter:blur(16px); font:14px/1.7 var(--sans); text-align:left; overflow-wrap:anywhere;
}
.ep-popup{max-height:calc(100dvh - max(120px,env(safe-area-inset-top) + 98px) - env(safe-area-inset-bottom));display:flex;flex-direction:column;overflow:auto;box-sizing:border-box}
.ep-popup:has(.news-scroll){width:min(440px,calc(100vw - 28px))}
.news-scroll{max-height:45dvh;overflow:auto;overscroll-behavior:contain;margin:12px 0 16px;padding-right:6px;min-height:74px;touch-action:pan-y}
.ep-popup header,.ep-popup footer { display:flex;align-items:center;gap:8px }
.ep-popup header { color:var(--ep-gold);font-size:17px }
.ep-popup header button { margin-left:auto;width:36px;padding:0 }
.ep-popup p { white-space:pre-line;margin:8px 0 16px;color:inherit;max-height:min(28dvh,180px);overflow:auto;animation:sheet-rise .28s var(--swift) }
.ep-popup footer { flex-wrap:wrap;justify-content:space-between }
.ep-popup button,.ep-temporary button { padding:5px 12px;min-height:36px;border-radius:999px;background:var(--ep-glass);border:1px solid var(--ep-rim);color:inherit;font:13px var(--sans);gap:4px }
.ep-popup .read { background:var(--ep-selected);color:#322719 }
.ep-popup svg { width:17px;height:17px }
.ep-temporary { top:auto;bottom:18px }
@media(prefers-reduced-motion:no-preference){.ep-pop-enter-active,.ep-pop-leave-active { transition:opacity .22s,transform .33s var(--swift) }
.ep-pop-enter-from,.ep-pop-leave-to { opacity:0;transform:translateY(-12px) scale(.96) }}
@media(max-width:600px){.ep-popup {top:max(68px,calc(env(safe-area-inset-top) + 60px));right:14px;padding:12px 14px 15px}}
</style>
