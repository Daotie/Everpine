import { reactive, ref, watch } from 'vue'

const key = 'everpine.motion.v1'
const media = matchMedia('(prefers-reduced-motion: reduce)')
export const reduced = ref(media.matches)
media.addEventListener('change', e => {
  reduced.value = e.matches
})

// Automatic low-power / low-end device adaptation to keep mobile & WeChat WebView smooth.
function detectLowPower(): boolean {
  try {
    const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } }
    if (nav.connection?.saveData) return true
    if (typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 4) return true
    if (typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency <= 4) return true
  } catch { /* ignore */ }
  return false
}

function detectWeakNetwork(): boolean {
  try {
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection
    if (conn?.saveData) return true
    if (conn?.effectiveType === '2g' || conn?.effectiveType === 'slow-2g') return true
  } catch { /* ignore */ }
  return false
}

export const lowPower = ref(detectLowPower())
export const autoWeakNet = ref(detectWeakNetwork())
export const localOff = reactive({ snow: false, sway: false, lights: false, growth: false, motion: false, weakNet: false })
export const volatile = ref(false)
export const weakNetMode = () => autoWeakNet.value || localOff.weakNet

const applyMotionClass = () => {
  document.documentElement.classList.toggle('reduce-motion', reduced.value || localOff.motion)
}

const load = () => {
  try {
    const settings = JSON.parse(localStorage.getItem(key) || '{}')
    for (const k of Object.keys(localOff) as (keyof typeof localOff)[]) {
      localOff[k] = settings?.[k] === true
    }
  } catch {
    volatile.value = true
  }
  applyMotionClass()
}

load()
window.addEventListener('storage', e => {
  if (e.key === key || e.key === null) load()
})

watch([reduced, () => localOff.motion], applyMotionClass, { immediate: true })
watch(localOff, () => {
  try {
    localStorage.setItem(key, JSON.stringify(localOff))
    volatile.value = false
  } catch {
    volatile.value = true
  }
})
