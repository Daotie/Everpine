export const times = ['平安夜', '圣诞节', '元旦', '随时可拆', '自定义'] as const
export type ClockChoice = typeof times[number]

// Holiday presets anchored to Beijing Time (UTC+8) and rolled forward dynamically every year.
// Values are [monthIndex (0-based), day, hourInUTC8].
const beijingPresets = {
  '平安夜': [11, 24, 20],
  '圣诞节': [11, 25, 8],
  '元旦': [0, 1, 0],
} as const

const BEIJING_OFFSET_MS = 8 * 60 * 60 * 1000

/** Compute a UTC Unix timestamp for a Beijing Time (UTC+8) wall clock date. */
function beijingTimestamp(year: number, monthIndex: number, day: number, hour: number): number {
  return Math.floor((Date.UTC(year, monthIndex, day, hour, 0, 0) - BEIJING_OFFSET_MS) / 1000)
}

export function opening(choice: ClockChoice, custom: string, reference = new Date()): number | null {
  if (choice === '随时可拆') return null
  if (choice === '自定义') {
    const stamp = new Date(custom)
    // Reject invalid local times, including a skipped hour in a daylight-saving transition.
    if (!Number.isFinite(stamp.getTime())) return NaN
    const wall = new Date(stamp.getTime() - stamp.getTimezoneOffset() * 60000)
    return wall.toISOString().slice(0, 16) === custom.slice(0, 16) ? Math.floor(stamp.getTime() / 1000) : NaN
  }
  const [month, day, hour] = beijingPresets[choice]
  const refUtcSec = Math.floor(reference.getTime() / 1000)
  const beijingNow = new Date(reference.getTime() + BEIJING_OFFSET_MS)
  let year = beijingNow.getUTCFullYear()
  let ts = beijingTimestamp(year, month, day, hour)
  if (ts <= refUtcSec) {
    year += 1
    ts = beijingTimestamp(year, month, day, hour)
  }
  return ts
}

const two = (n: number) => String(n).padStart(2, '0')

export function zone(epoch: number) {
  const offset = -new Date(epoch * 1000).getTimezoneOffset()
  return 'UTC' + (offset >= 0 ? '+' : '−') + two(Math.floor(Math.abs(offset) / 60)) + ':' + two(Math.abs(offset) % 60)
}

export function isBeijingTimezone(epoch: number): boolean {
  return -new Date(epoch * 1000).getTimezoneOffset() === 480
}

export function beijingDateText(epoch: number): string {
  const d = new Date(epoch * 1000 + BEIJING_OFFSET_MS)
  return `${d.getUTCFullYear()} 年 ${d.getUTCMonth() + 1} 月 ${d.getUTCDate()} 日 ${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`
}

export function remaining(until: number, now: number) {
  const seconds = Math.max(0, Math.ceil(until - now))
  const days = Math.floor(seconds / 86400)
  return (days ? days + ' 天 ' : '') + two(Math.floor(seconds / 3600) % 24) + ':' + two(Math.floor(seconds / 60) % 60) + ':' + two(seconds % 60)
}
