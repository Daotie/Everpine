export type NewYearReviewEntry = {
  id: string
  author?: string | null
  content?: string | null
  design: { shape?: string; color?: string; effect?: string; text?: string | null }
  createdAt?: number
}
export type NewYearReviewLocale = 'zh-CN' | 'zh-TW' | 'en'

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function dateLabel(epoch: number | undefined, language: NewYearReviewLocale): string {
  if (!epoch) return ''
  try { return new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(epoch * 1000)) } catch { return '' }
}

/** Creates a zero-network review copy from already-authorized public rows only. */
export function buildNewYearReviewHtml(entries: NewYearReviewEntry[], exportedAt = new Date(), language: NewYearReviewLocale = 'zh-CN'): string {
  const publicEntries = entries.filter(entry => typeof entry.content === 'string' && entry.content.trim() !== '')
  const copy = language === 'en'
    ? { lang: 'en', title: 'New Year review', subtitle: 'Fireworks and wishes left by your friends', count: 'public wishes', footer: 'This is an offline copy saved on your device. Private content is excluded.', anonymous: 'Everpine friend', empty: 'There are no public wishes to export yet.' }
    : language === 'zh-TW'
      ? { lang: 'zh-TW', title: '元旦回顧', subtitle: '由朋友們共同留下的煙花與祝福', count: '枚公開祝福', footer: '這是儲存在你裝置上的離線副本。私密內容不會出現在這裡。', anonymous: '冬枝朋友', empty: '這片夜空還沒有可匯出的公開祝福。' }
      : { lang: 'zh-CN', title: '元旦回顾', subtitle: '由朋友们共同留下的烟花与祝福', count: '枚公开祝福', footer: '这是一份保存在你设备上的离线副本。私密内容不会出现在这里。', anonymous: '冬枝朋友', empty: '这片夜空还没有可导出的公开祝福。' }
  const cards = publicEntries.map((entry, index) => {
    const d = entry.design || {}
    const label = [d.shape, d.color, d.effect, d.text].filter(Boolean).join(' · ')
    return [
      '<article class="wish" id="wish-', String(index + 1), '"><header><span>#', String(index + 1).padStart(2, '0'), '</span><time>', escapeHtml(dateLabel(entry.createdAt, language)), '</time></header>',
      '<h2>', escapeHtml(entry.author || copy.anonymous), '</h2><p class="design">', escapeHtml(label), '</p><div>', escapeHtml(entry.content), '</div></article>'
    ].join('')
  }).join('\n')
  const empty = '<p class="empty">' + escapeHtml(copy.empty) + '</p>'
  const css = 'body{margin:0;background:#071326;color:#f7f0df;font-family:system-ui,-apple-system,Segoe UI,sans-serif;line-height:1.7}.wrap{max-width:760px;margin:0 auto;padding:32px 18px 64px}.cover{padding:28px;border:1px solid #e7b967;border-radius:18px;background:linear-gradient(145deg,#152e4a,#0b1728);margin-bottom:18px}.cover small{color:#9edcff;letter-spacing:.15em}.cover h1{margin:8px 0;font-size:30px}.cover p{color:#c3d6e8;margin:4px 0}.wish{padding:20px;margin:14px 0;border:1px solid #8db8d744;border-radius:14px;background:#0c2037}.wish header{display:flex;justify-content:space-between;color:#91bad2;font-size:12px}.wish h2{font-size:18px;color:#ffe3a1;margin:8px 0}.wish .design{font-size:12px;color:#91bad2;margin:0 0 8px}.wish div{white-space:pre-wrap;word-break:break-word}.empty{padding:24px;text-align:center;color:#abc1d2;border:1px dashed #8db8d744;border-radius:14px}.foot{margin-top:24px;font-size:12px;color:#91a9bc;text-align:center}@media print{body{background:#fff;color:#182331}.cover,.wish{break-inside:avoid}}'
  return '<!doctype html><html lang="' + copy.lang + '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Everpine · 2027 ' + copy.title + '</title><style>' + css + '</style></head><body><main class="wrap"><section class="cover"><small>EVERPINE · 2027 NEW YEAR</small><h1>' + copy.title + '</h1><p>' + copy.subtitle + '</p><p>' + publicEntries.length + ' ' + copy.count + ' · ' + escapeHtml(exportedAt.toLocaleString(language)) + '</p></section>' + (cards || empty) + '<p class="foot">' + copy.footer + '</p></main></body></html>'
}

export function downloadNewYearReview(entries: NewYearReviewEntry[], language: NewYearReviewLocale = 'zh-CN'): boolean {
  if (typeof document === 'undefined') return false
  const html = buildNewYearReviewHtml(entries, new Date(), language)
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = 'everpine-2027-new-year-review.html'
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 4000)
  return true
}
