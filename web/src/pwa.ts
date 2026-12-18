import { ref } from 'vue'

export const installPromptEvent = ref<any>(null)
export const canInstallPwa = ref(false)
export const swUpdateReady = ref(false)
let waitingWorker: ServiceWorker | null = null

export function initPwa() {
  if (typeof window === 'undefined') return

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault()
    installPromptEvent.value = e
    canInstallPwa.value = true
  })

  window.addEventListener('appinstalled', () => {
    installPromptEvent.value = null
    canInstallPwa.value = false
  })

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === '127.0.0.1' || location.hostname === 'localhost')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').then(reg => {
        if (reg.waiting) {
          waitingWorker = reg.waiting
          swUpdateReady.value = true
        }
        reg.addEventListener('updatefound', () => {
          const next = reg.installing
          if (!next) return
          next.addEventListener('statechange', () => {
            if (next.state === 'installed' && navigator.serviceWorker.controller) {
              waitingWorker = next
              swUpdateReady.value = true
            }
          })
        })
      }).catch(() => { /* non-fatal */ })
    })
  }
}

export async function triggerInstallPwa(): Promise<boolean> {
  const evt = installPromptEvent.value
  if (!evt || typeof evt.prompt !== 'function') return false
  await evt.prompt()
  const choice = await evt.userChoice
  installPromptEvent.value = null
  canInstallPwa.value = false
  return choice?.outcome === 'accepted'
}

export function applySwUpdate() {
  if (waitingWorker) {
    navigator.serviceWorker.addEventListener('controllerchange',()=>window.location.reload(),{once:true})
    waitingWorker.postMessage({ type: 'SKIP_WAITING' })
  }
}

export async function clearPwaSensitiveCaches() {
  if (typeof caches === 'undefined') return true
  try {
    const keys = await caches.keys()
    await Promise.all(keys.filter(k => k.startsWith('everpine-static-')).map(k => caches.delete(k)))
    return true
  } catch { return false }
}
