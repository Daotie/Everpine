/**
 * Safe structured rich-text parser for Everpine (supports up to 300,000 chars).
 * Zero raw HTML output — every inline token renders via safe Vue text interpolation.
 */

export type RichAlign = 'left' | 'center' | 'right'
export type RichFont = 'default' | 'serif' | 'kaiti' | 'sans'
export type RichSize = 'sm' | 'md' | 'lg'

export interface InlineSpan {
  type: 'text' | 'bold' | 'italic'
  text: string
}

export type RichBlock =
  | { type: 'heading'; level: 1 | 2; spans: InlineSpan[] }
  | { type: 'quote'; spans: InlineSpan[] }
  | { type: 'divider' }
  | { type: 'ul'; items: InlineSpan[][] }
  | { type: 'ol'; items: InlineSpan[][] }
  | { type: 'paragraph'; spans: InlineSpan[] }

export interface RichMeta {
  align?: RichAlign
  font?: RichFont
  size?: RichSize
}

function parseInline(line: string): InlineSpan[] {
  const out: InlineSpan[] = []
  const re = /(\*\*[^*\r\n]+\*\*|\*[^*\r\n]+\*)/g
  let last = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(line)) !== null) {
    if (m.index > last) out.push({ type: 'text', text: line.slice(last, m.index) })
    const raw = m[0]
    if (raw.startsWith('**') && raw.endsWith('**')) {
      out.push({ type: 'bold', text: raw.slice(2, -2) })
    } else {
      out.push({ type: 'italic', text: raw.slice(1, -1) })
    }
    last = re.lastIndex
  }
  if (last < line.length) out.push({ type: 'text', text: line.slice(last) })
  return out.length ? out : [{ type: 'text', text: '' }]
}

/** Parse optional leading style directive + safe markdown-like blocks (never evaluates HTML/JS). */
export function parseRichDocument(raw: string): { meta: RichMeta; blocks: RichBlock[] } {
  const meta: RichMeta = {}
  let source = raw

  // Optional header directive line: ::style align=center font=kaiti size=lg
  const firstBreak = source.indexOf('\n')
  const firstLine = firstBreak >= 0 ? source.slice(0, firstBreak) : source
  if (firstLine.startsWith('::style ')) {
    const rest = firstLine.slice(8)
    for (const part of rest.split(/\s+/)) {
      const [k, v] = part.split('=')
      if (k === 'align' && (v === 'left' || v === 'center' || v === 'right')) meta.align = v
      if (k === 'font' && (v === 'default' || v === 'serif' || v === 'kaiti' || v === 'sans')) meta.font = v
      if (k === 'size' && (v === 'sm' || v === 'md' || v === 'lg')) meta.size = v
    }
    source = firstBreak >= 0 ? source.slice(firstBreak + 1) : ''
  }

  // Performance safeguard: for ultra-long letters (> 20,000 chars), avoid heavy block AST allocations.
  if (source.length > 20000) {
    return { meta, blocks: [{ type: 'paragraph', spans: [{ type: 'text', text: source }] }] }
  }

  const lines = source.split('\n')
  const blocks: RichBlock[] = []
  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    const trimmed = line.trim()
    if (/^-{3,}$/.test(trimmed)) {
      blocks.push({ type: 'divider' })
      i++
      continue
    }
    if (line.startsWith('## ')) {
      blocks.push({ type: 'heading', level: 2, spans: parseInline(line.slice(3)) })
      i++
      continue
    }
    if (line.startsWith('# ')) {
      blocks.push({ type: 'heading', level: 1, spans: parseInline(line.slice(2)) })
      i++
      continue
    }
    if (line.startsWith('> ')) {
      blocks.push({ type: 'quote', spans: parseInline(line.slice(2)) })
      i++
      continue
    }
    if (/^[-*]\s+/.test(line)) {
      const items: InlineSpan[][] = []
      while (i < lines.length && /^[-*]\s+/.test(lines[i])) {
        items.push(parseInline(lines[i].replace(/^[-*]\s+/, '')))
        i++
      }
      blocks.push({ type: 'ul', items })
      continue
    }
    if (/^\d+\.\s+/.test(line)) {
      const items: InlineSpan[][] = []
      while (i < lines.length && /^\d+\.\s+/.test(lines[i])) {
        items.push(parseInline(lines[i].replace(/^\d+\.\s+/, '')))
        i++
      }
      blocks.push({ type: 'ol', items })
      continue
    }
    blocks.push({ type: 'paragraph', spans: parseInline(line) })
    i++
  }

  return { meta, blocks }
}

export function stripStyleDirective(raw: string): string {
  if (!raw.startsWith('::style ')) return raw
  const nl = raw.indexOf('\n')
  return nl >= 0 ? raw.slice(nl + 1) : ''
}
