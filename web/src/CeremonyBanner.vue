<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Bell, CalendarPlus, Sparkles, Volume2, VolumeX } from 'lucide-vue-next'
import { localOff, reduced, lowPower } from './scene'
import { stopChime, enableAudio, prepareChime } from './audioEngine'
import { annualTarget, ceremonyNow, lighting, ceremony, syncCeremony, playHolidayChime } from './ceremony'
import { chooseCalendar } from './reminders'
import { dateText } from './api'

const props = defineProps<{
  targetAt?: number | null
  title?: string
  compact?: boolean
  ambient?: boolean
}>()

const emit = defineEmits<{ illuminate: [] }>()

const chimeMuted = computed(()=>ceremony.value.chimeMuted)
const hidden = ref(false)
let endTimer=0
let pollAt=0
let liveShow=false
async function silence(){
  if(chimeMuted.value){
    try {
      await enableAudio()
      prepareChime()
      ceremony.value.chimeMuted=false
      if(lit.value)playHolidayChime()
    } catch { /* Leave muted when browser audio is unavailable. */ }
  }else{
    ceremony.value.chimeMuted=true
    stopChime()
  }
}
const lit = ref(false)
const nowSec = ref(ceremonyNow())
let timer = 0

const effectiveTarget = computed(() => props.targetAt || ceremony.value.ceremonyAt)
const serverNow = nowSec
const minimal = computed(()=>reduced.value||localOff.motion||lowPower.value||localOff.weakNet)
// Only the ambient home instance owns its countdown. The drawer has a second
// compact view. Village and collective scenes each provide a named instance.
const ownsCountdown = computed(()=>props.ambient||!!props.title)
const secondsLeft = computed(() => {
  if (!effectiveTarget.value) return 0
  return Math.max(0, Math.ceil(effectiveTarget.value - serverNow.value))
})
const active = computed(() => effectiveTarget.value > 0 && secondsLeft.value <= 0)

const countdownText = computed(() => {
  const s = secondsLeft.value
  const d = Math.floor(s / 86400)
  const h = Math.floor((s % 86400) / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return d > 0 ? `${d}天 ${pad(h)}:${pad(m)}:${pad(sec)}` : `${pad(h)}:${pad(m)}:${pad(sec)}`
})

function triggerIlluminate(automatic=false) {
  if(lit.value)return
  liveShow=automatic
  if(automatic)lighting.value=effectiveTarget.value
  lit.value = true
  if (!chimeMuted.value) playHolidayChime()
  if(!automatic)emit('illuminate')
  endTimer=window.setTimeout(() => finish(), 7200)
}

function finish(){
  clearTimeout(endTimer)
  if(ownsCountdown.value&&(liveShow||!lit.value))hidden.value=true
  lit.value=false
  liveShow=false
  stopChime()
}
function tick(){
  if(document.hidden)return
  nowSec.value=ceremonyNow()
  if(serverNow.value>=ceremony.value.ceremonyAt+24*3600){
    ceremony.value.ceremonyAt=annualTarget(serverNow.value)
    hidden.value=false
  }
  const monotonic=performance.now()/1000
  if(monotonic>=pollAt){
    const delay=!active.value&&secondsLeft.value<120 ? ceremony.value.recommendedPollSec : Math.min(600,Math.max(20,secondsLeft.value-100))
    pollAt=monotonic+(active.value?600:delay)+Math.random()*1.8
    void syncCeremony().then(()=>{nowSec.value=ceremonyNow()})
  }
  if(ownsCountdown.value&&!hidden.value&&ceremony.value.enabled&&active.value&&serverNow.value-effectiveTarget.value<7&&lighting.value!==effectiveTarget.value)triggerIlluminate(true)
}
function downloadReminder() {
  if (!effectiveTarget.value) return
  chooseCalendar('ceremony',effectiveTarget.value)
}

watch(effectiveTarget,()=>{hidden.value=false;pollAt=0})
function visibleAgain(){
  if(!document.hidden){pollAt=0;tick()}
}
onMounted(() => {
  tick()
  document.addEventListener('visibilitychange',visibleAgain)
  timer = window.setInterval(tick, 1000)
})
onBeforeUnmount(() => {
  if(lit.value)stopChime()
  clearInterval(timer)
  clearTimeout(endTimer)
  document.removeEventListener('visibilitychange',visibleAgain)
})
</script>

<template>
  <Teleport to="body">
    <div v-if="lit || (ownsCountdown && ceremony.enabled && !hidden && !active && secondsLeft <= 60)" class="winter-light" :class="{ignited:lit,minimal}">
      <div v-if="!minimal" class="sky-glow" aria-hidden="true"><i/><i/><i/></div>
      <div class="light-caption">
        <Sparkles/>
        <strong v-if="lit" role="status">愿万家灯火，也有一盏为你</strong>
        <strong v-else role="timer">{{ targetAt ? '小镇点灯' : '平安夜点灯' }} · {{ countdownText }}</strong>
        <button :aria-label="chimeMuted?'开启仪式声音':'关闭仪式声音'" @click="silence"><component :is="chimeMuted ? VolumeX : Volume2" /></button>
        <button aria-label="跳过仪式" @click="finish">跳过</button>
      </div>
    </div>
  </Teleport>
  <div v-if="!ambient && effectiveTarget && (targetAt || ceremony.enabled)" class="ceremony-bar" :class="{ compact, active, lit }" role="region" aria-label="节日拆封仪式倒计时">
    <div class="cb-left">
      <Sparkles class="cb-icon" />
      <span class="cb-label">{{ title || '平安夜集体拆封仪式' }}</span>
      <time v-if="!active" class="cb-time" role="timer">{{ countdownText }}</time>
      <span v-else class="cb-live">已到点灯时刻</span>
      <span v-if="!compact" class="cb-date">{{ dateText(effectiveTarget) }}</span>
    </div>
    <div class="cb-actions">
      <button type="button" class="cb-btn" :title="chimeMuted ? '开启节日钟声' : '关闭节日钟声'" @click="silence">
        <component :is="chimeMuted ? VolumeX : Volume2" />
      </button>
      <button type="button" class="cb-btn" title="体验集体点亮与钟声" @click="triggerIlluminate()">
        <Bell /><span>点亮</span>
      </button>
      <button type="button" class="cb-btn" title="添加日历提醒" @click="downloadReminder">
        <CalendarPlus /><span>日历</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.ceremony-bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding: 8px 14px; border-radius: 12px; background: rgba(15, 25, 38, .78); border: 1px solid rgba(246, 206, 134, .32); color: #f7eedc; font-size: 12px; backdrop-filter: blur(8px); transition: box-shadow .5s, border-color .5s; }
.ceremony-bar.compact { padding: 6px 12px; font-size: 11px; }
.ceremony-bar.lit, .ceremony-bar.active { border-color: rgba(249, 212, 132, .72); box-shadow: 0 0 22px rgba(245, 198, 108, .28); }
.cb-left { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.cb-icon { width: 14px; height: 14px; color: #f6ce86; flex-shrink: 0; }
.cb-label { font-weight: 600; color: #fbe8c4; }
.cb-time { font-variant-numeric: tabular-nums; font-weight: 700; color: #fff; background: rgba(246,206,134,.14); padding: 2px 8px; border-radius: 6px; }
.cb-live { color: #9cf0b8; font-weight: 600; }
.cb-date { opacity: .72; font-size: 11px; }
.cb-actions { display: flex; align-items: center; gap: 6px; }
.cb-btn { display: inline-flex; align-items: center; gap: 4px; padding: 6px 9px; min-height:32px; border-radius: 7px; border: 1px solid rgba(255,255,255,.16); background: rgba(255,255,255,.08); color: #f7eedc; font-size: 11px; cursor: pointer; }
.cb-btn:hover { background: rgba(246,206,134,.2); border-color: rgba(246,206,134,.45); }
.cb-btn svg { width: 12px; height: 12px; }
.winter-light{position:fixed;inset:0;overflow:hidden;pointer-events:none;z-index:120;color:#fff3cf}
.light-caption{display:flex;align-items:center;gap:10px;width:max-content;max-width:94vw;margin:12dvh auto 0;padding:8px 12px;border-radius:14px;background:#102338ed;border:1px solid #f3d79e77;box-shadow:0 0 38px #ffd38542;font-size:clamp(12px,2vw,16px);font-variant-numeric:tabular-nums}
.light-caption svg{width:17px}
.light-caption button{pointer-events:auto;background:#ffffff21;color:inherit;border-radius:8px;padding:8px 12px;min-height:36px;white-space:nowrap}
.sky-glow{position:absolute;inset:0;background:linear-gradient(180deg,#07122822 15%,transparent 90%);z-index:-1}
.ignited .sky-glow{background:radial-gradient(ellipse at 50% 87%,#ffcf654d,transparent 71%);animation:dawn 6.8s both}
.ignited i{position:absolute;inset:-10%;background:radial-gradient(ellipse at 52% 85%,#ffedab69,transparent 45%);animation:chord 4s both}
.ignited i:nth-child(2){background:radial-gradient(ellipse at 15% 72%,#fcad575e,transparent 45%);animation-delay:.65s}
.ignited i:nth-child(3){background:radial-gradient(ellipse at 85% 50%,#ffe79342,transparent 53%);animation-delay:1.3s}
:global(body:has(.winter-light.ignited:not(.minimal)) .world .showcase .pine){animation:tree-dawn 6s both}
@keyframes tree-dawn{0%{filter:brightness(.85)}15%{filter:brightness(1.17) drop-shadow(0 0 15px #fdbe5d55)}39%{filter:brightness(1.05) drop-shadow(0 0 6px #fdbe5d22)}54%{filter:brightness(1.13) drop-shadow(0 0 10px #fdbe5d44)}100%{filter:none}}
@keyframes dawn{0%,100%{opacity:0}22%,55%{opacity:1}}
@keyframes chord{0%{opacity:0;transform:scale(.7)}25%{opacity:1}100%{opacity:0;transform:scale(1.28) translateY(-12%)}}
@media(max-width:470px){.light-caption{gap:7px;font-size:12px;padding:4px 10px;margin-top:clamp(142px,17.1svh,200px)}.light-caption button{padding:7px}.light-caption>svg{display:none}}
</style>
