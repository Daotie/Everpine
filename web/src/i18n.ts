import { ref, watch } from 'vue'

export type Locale = 'zh-CN' | 'zh-TW' | 'en'

export const LOCALE_LABELS: Record<Locale, string> = {
  'zh-CN': '简体中文',
  'zh-TW': '繁體中文',
  en: 'English',
}

const STORAGE_KEY = 'everpine.lang.v1'

function detectInitialLocale(): Locale {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved === 'zh-CN' || saved === 'zh-TW' || saved === 'en') return saved
  } catch { /* ignore */ }
  const nav = (typeof navigator !== 'undefined' ? navigator.language : 'zh-CN').toLowerCase()
  if (nav.startsWith('zh-tw') || nav.startsWith('zh-hk') || nav.startsWith('zh-hant')) return 'zh-TW'
  if (nav.startsWith('en')) return 'en'
  return 'zh-CN'
}

export const locale = ref<Locale>(detectInitialLocale())

watch(locale, val => {
  try { localStorage.setItem(STORAGE_KEY, val) } catch { /* ignore */ }
  if (typeof document !== 'undefined') document.documentElement.lang = val
}, { immediate: true })

const MESSAGES: Record<Locale, Record<string, string>> = {
  'zh-CN': {
    brand: '冬枝',
    tagline: 'A little warmth, privately shared.',
    plantTree: '种下我的树',
    tryWish: '试挂祝福',
    myTrees: '我的树',
    collective: '共生之树',
    village: '冬日小镇',
    capsules: '时间胶囊',
    memories: '纪念馆',
    privacy: '隐私与安全',
    status: '服务状态',
    howToPlay: '玩法说明',
    ceremonyCountdown: '距平安夜集体拆封仪式',
    ceremonyActive: '平安夜集体拆封仪式进行中',
    weakNet: '弱网省流模式',
    installApp: '安装到桌面',
    updateReady: '发现新版本，点击刷新体验',
    addToCalendar: '添加到系统日历 (.ics)',
    skipAnimation: '跳过动画直接阅读',
  },
  'zh-TW': {
    brand: '冬枝',
    tagline: 'A little warmth, privately shared.',
    plantTree: '種下我的樹',
    tryWish: '試掛祝福',
    myTrees: '我的樹',
    collective: '共生之樹',
    village: '冬日小鎮',
    capsules: '時間膠囊',
    memories: '紀念館',
    privacy: '隱私與安全',
    status: '服務狀態',
    howToPlay: '玩法說明',
    ceremonyCountdown: '距平安夜集體拆封儀式',
    ceremonyActive: '平安夜集體拆封儀式進行中',
    weakNet: '弱網省流模式',
    installApp: '安裝到桌面',
    updateReady: '發現新版本，點擊重新整理',
    addToCalendar: '加入系統行事曆 (.ics)',
    skipAnimation: '略過動畫直接閱讀',
  },
  en: {
    brand: 'Everpine',
    tagline: 'A little warmth, privately shared.',
    plantTree: 'Plant My Tree',
    tryWish: 'Hang a Wish',
    myTrees: 'My Trees',
    collective: 'Collective',
    village: 'Village',
    capsules: 'Capsules',
    memories: 'Memories',
    privacy: 'Privacy & Security',
    status: 'Status',
    howToPlay: 'How to Play',
    ceremonyCountdown: 'Christmas Eve Unsealing Ceremony',
    ceremonyActive: 'Christmas Eve Ceremony is Live',
    weakNet: 'Low-Data Mode',
    installApp: 'Install App',
    updateReady: 'New version available — tap to refresh',
    addToCalendar: 'Add to Calendar (.ics)',
    skipAnimation: 'Skip animation',
  },
}

export function t(key: string): string {
  return MESSAGES[locale.value]?.[key] ?? MESSAGES['zh-CN'][key] ?? key
}

export function formatLocaleDate(epoch: number): string {
  return new Intl.DateTimeFormat(locale.value, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(epoch * 1000))
}

export function formatLocaleNumber(n: number): string {
  return new Intl.NumberFormat(locale.value).format(n)
}
