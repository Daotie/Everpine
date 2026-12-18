import type { Wish } from './api'

export type CountMode = 'exact' | 'range' | 'hidden'
const bands = [50, 100, 300, 500, 1000, 3000, 10000, 30000, 100000, 300000]

// Keep identical to App\Services\WishPreview. The input limit and cipher format
// both use Unicode scalar values, including one scalar for a normalized newline.
export function letterLength(raw: string, format: 'plain' | 'rich' = 'plain') {
  let text = raw.replace(/\r\n?/g, '\n').replace(/<\/?[a-zA-Z][^<>\n]*>/g, '')
  if (format === 'rich') {
    text = text.replace(/^::style [^\n]*(?:\n|$)/, '')
      .replace(/^(?:[ \t]*-{3,}[ \t]*$|#{1,2} |> |(?:[-*]|[0-9]+\.)[ \t]+)/gm, '')
      .replace(/\*\*([^*\n]+)\*\*|\*([^*\n]+)\*/g, '$1$2')
  }
  return Array.from(text).length
}

export function previewFields(text: string, format: 'plain' | 'rich', countMode: CountMode, encrypted: boolean) {
  if (!encrypted || countMode === 'hidden') return { countMode }
  const count = letterLength(text, format)
  return countMode === 'exact'
    ? { countMode, visibleChars: count }
    : { countMode, charBand: bands.find(high => count <= high) }
}

export function visibleLength(wish: Pick<Wish, 'visibleChars' | 'charBand'>) {
  if (wish.visibleChars != null) return wish.visibleChars.toLocaleString('zh-CN') + ' 字'
  if (wish.charBand == null) return '未显示字数'
  const index = bands.indexOf(wish.charBand)
  if (index < 0) return '未显示字数'
  if (!index) return '50 字以内'
  return (bands[index - 1] + 1).toLocaleString('zh-CN') + '–' + wish.charBand.toLocaleString('zh-CN') + ' 字'
}
