import { ref } from 'vue'
import { buildIcsContent } from './ics'

export const eventNames = {
  ceremony: '平安夜集体点亮',
  letter: '祝福拆封',
  capsule: '时间胶囊开启',
  wish: '回顾新年心愿',
  friend: '好友来信开启',
} as const
export type EventKind = keyof typeof eventNames
type Reminder = { kind: EventKind; startEpoch: number }
const key = 'everpine.reminders.v1'
export const selection = ref<Reminder>()
export const events = ref<Reminder[]>([])
function valid(r: Reminder) {
  return r && Object.hasOwn(eventNames, r.kind) && Number.isSafeInteger(r.startEpoch) && r.startEpoch>0 && r.startEpoch<253402300800
}
function load() {
  try {
    const data = JSON.parse(localStorage.getItem(key) || '[]')
    events.value = Array.isArray(data) ? data.filter(valid).slice(0,128) : []
  } catch { events.value = [] }
}
load()
window.addEventListener('storage', e => { if (!e.key || e.key === key) load() })
export function chooseCalendar(kind: EventKind, startEpoch: number) {
  if(valid({kind, startEpoch})) selection.value = {kind, startEpoch}
}
export function rememberEvent(kind: EventKind, startEpoch: number, remove = false) {
  if(!valid({kind,startEpoch})) return false
  load()
  const items = events.value.filter(r => r.kind !== kind || r.startEpoch !== startEpoch)
  if (!remove) items.push({kind,startEpoch})
  items.sort((a,b)=>a.startEpoch-b.startEpoch)
  while (items.length > 128 && items[0].startEpoch < Date.now()/1000) items.shift()
  if(items.length > 128) return false
  try {
    localStorage.setItem(key, JSON.stringify(items))
    events.value = items
    return true
  } catch { return false }
}

// Deliberately accept no URL, nickname, free text, tree id or credential.
export function calendarEvent({kind, startEpoch}: Reminder) {
  const title = '冬枝 · ' + eventNames[kind]
  const description = '请回到 Everpine 查看。'
  const start = new Date(startEpoch * 1000)
  const end = new Date((startEpoch + 1800) * 1000)
  const stamp = (d:Date) => d.toISOString().replace(/[-:]|\.000/g, '')
  const google = new URLSearchParams({action:'TEMPLATE', text:title, dates:stamp(start)+'/'+stamp(end),details:description})
  const outlook = new URLSearchParams({path:'/calendar/action/compose',rru:'addevent',subject:title,body:description,startdt:start.toISOString(),enddt:end.toISOString()})
  const options = {title,description,startEpoch,durationMinutes:30}
  const when = new Intl.DateTimeFormat('zh-CN',{dateStyle:'full',timeStyle:'short'}).format(start) + ' · ' + Intl.DateTimeFormat().resolvedOptions().timeZone
  return {options, when, text:title+'\n'+when, google:'https://calendar.google.com/calendar/render?'+google, outlook:'https://outlook.live.com/calendar/0/deeplink/compose?'+outlook,
    file:() => new File([buildIcsContent(options)], 'Everpine.ics', {type:'text/calendar'})}
}
