import { computed, ref } from 'vue'
import { events, eventNames } from './reminders'
import { swUpdateReady } from './pwa'

export type NewsAction = 'feedback' | 'space' | 'alerts' | 'inbox'
export const announcement = ref('')
const storeKey = 'everpine.notices.read.v1'
const read = ref(new Set<string>())
export const temporaryRead = ref(false)

function restore() {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(storeKey) || '[]')
    if (Array.isArray(data)) {
      read.value = new Set(data.filter(id => typeof id === 'string').slice(-256))
    }
  } catch { /* Still allow dismissal in this tab. */ }
}
restore()
window.addEventListener('storage', e => {
  if (!e.key || e.key === storeKey) restore()
})

export function markRead(...ids: string[]) {
  if (!temporaryRead.value) restore()
  for (const id of ids) read.value.add(id)
  try {
    localStorage.setItem(storeKey, JSON.stringify([...read.value].slice(-256)))
    temporaryRead.value = false
  } catch { temporaryRead.value = true }
}

// Retain only a fingerprint of a public announcement or the current app build.
function version(text: string) {
  let hash = 2166136261
  for (let i=0; i<text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619)
  return (hash >>> 0).toString(36)
}
const build = version(document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src || '')
export const bulletin = computed(() => [
  ...(announcement.value ? [{id:'news:'+version(announcement.value), title:'冬枝公告', body:announcement.value, update:false}] : []),
  ...(swUpdateReady.value ? [{id:'update:'+build, title:'有新版本可用', body:'保存好正在编辑的内容，再刷新页面。', update:true}] : []),
].map(item => ({...item, read: read.value.has(item.id)})))

export const reminders = computed(() => events.value.map(event => {
  const id = event.kind + ':' + event.startEpoch
  return {...event, id, read:read.value.has(id), title:eventNames[event.kind],
    body:new Date(event.startEpoch*1000).toLocaleString('zh-CN',{dateStyle:'medium',timeStyle:'short'}) + ' · 已到时间', update:false}
}))
export function unreadNotices(now: number) {
  return [...bulletin.value, ...reminders.value.filter(r=>r.startEpoch <= now).reverse()].filter(item=>!item.read)
}
