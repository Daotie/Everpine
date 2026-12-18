import type { Tree } from './api'

export interface ShareCapabilities {
  canShare: boolean
  canShareFiles: boolean
  canShareCombo: boolean
  isWeChat: boolean
}

export type ShareOutcome =
  | { status: 'shared' }
  | { status: 'cancelled' }
  | { status: 'unsupported'; message: string }
  | { status: 'error'; message: string }

/**
 * Runtime feature detection for Web Share API (never UA-gated).
 * WeChat UA is detected purely to display helpful WeChat menu / long-press hints.
 */
export function detectShareCapabilities(): ShareCapabilities {
  const nav = typeof navigator !== 'undefined' ? navigator : undefined
  const canShare = Boolean(nav && typeof nav.share === 'function')
  let canShareFiles = false
  let canShareCombo = false

  if (canShare && nav && typeof nav.canShare === 'function' && typeof File !== 'undefined') {
    try {
      const probe = new File([new Uint8Array([137, 80, 78, 71])], 'probe.png', { type: 'image/png' })
      canShareFiles = nav.canShare({ files: [probe] })
      if (canShareFiles) {
        canShareCombo = nav.canShare({
          files: [probe],
          title: 'Everpine 冬枝',
          text: '来给我的冬枝挂一封祝福吧',
          url: typeof location !== 'undefined' ? location.origin : 'https://everpine.local',
        })
      }
    } catch {
      canShareFiles = false
      canShareCombo = false
    }
  }

  const isWeChat = Boolean(nav && /MicroMessenger/i.test(nav.userAgent || ''))
  return { canShare, canShareFiles, canShareCombo, isWeChat }
}

/** Build a clean, OS-safe PNG filename without sensitive info. */
export function posterFilename(nickname?: string | null, suffix = ''): string {
  const clean = (nickname || '')
    .trim()
    .replace(/[\\/:*?"<>|\r\n\t]+/g, '')
    .replace(/\s+/g, '-')
    .slice(0, 20)
  const parts = ['Everpine', '冬枝']
  if (clean) parts.push(clean)
  if (suffix) parts.push(suffix)
  return parts.join('-') + '.png'
}

/** Synchronously decode a PNG data URL into a standard File object (preserves user gesture activation). */
export function dataUrlToPngFile(dataUrl: string, filename: string): File {
  const comma = dataUrl.indexOf(',')
  if (comma < 0) throw new Error('海报数据格式无效')
  const bin = atob(dataUrl.slice(comma + 1))
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  const blob = new Blob([bytes], { type: 'image/png' })
  return new File([blob], filename, { type: 'image/png', lastModified: Date.now() })
}

/** Strictly sanitize public share payload — never include EP1 keys, tokens, or /mine/ URLs. */
function assertPublicShareSafe(text: string, url?: string) {
  const combined = `${text}\n${url || ''}`
  if (/EP1\.[a-f0-9-]{36}\./i.test(combined) || /\/mine\/[a-f0-9-]{36}/i.test(combined)) {
    throw new Error('检测到疑似树主密钥或管理路径，已阻止分享以保护隐私')
  }
}

export function defaultInviteCopy(tree: Pick<Tree, 'nickname' | 'greeting' | 'accepting'>, shareUrl: string): string {
  const host = tree.nickname ? `「${tree.nickname}」` : '我'
  const line = tree.greeting?.trim() || (tree.accepting ? '想收到你的一封冬日来信。' : '来看看这棵冬枝吧。')
  return `🎄 来看看${host}种下的冬枝 Everpine！\n${line}\n打开链接挂上你的冬日祝福：${shareUrl}`
}

function classifyShareError(err: unknown): ShareOutcome {
  if (err instanceof DOMException) {
    if (err.name === 'AbortError') return { status: 'cancelled' }
    if (err.name === 'NotAllowedError') {
      return { status: 'error', message: '浏览器限制了本次系统分享权限，请重试或改用复制链接 / 保存海报。' }
    }
    if (err.name === 'DataError' || err.name === 'TypeError') {
      return { status: 'unsupported', message: '当前设备或浏览器不支持此分享格式，已保留复制与海报保存方式。' }
    }
  }
  if (err instanceof TypeError) {
    return { status: 'unsupported', message: '当前浏览器不支持所选的原生分享内容。' }
  }
  if (err instanceof Error && /[\u4e00-\u9fff]/.test(err.message)) {
    return { status: 'error', message: err.message }
  }
  return { status: 'error', message: '系统分享未能调起，请直接复制链接或保存海报。' }
}

/** Invoke OS native share sheet for link + custom invite copy. */
export async function shareLinkNative(title: string, text: string, url: string): Promise<ShareOutcome> {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
    return { status: 'unsupported', message: '当前浏览器不支持系统分享' }
  }
  try {
    assertPublicShareSafe(text, url)
    await navigator.share({ title, text, url })
    return { status: 'shared' }
  } catch (e) {
    return classifyShareError(e)
  }
}

/** Invoke OS native share sheet for a pre-built PNG File (optionally combined with copy/link if supported). */
export async function sharePosterNative(
  file: File,
  opts: { title: string; text?: string; url?: string; allowCombo?: boolean }
): Promise<ShareOutcome> {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
    return { status: 'unsupported', message: '当前浏览器不支持系统分享' }
  }
  if (file.size > 12 * 1024 * 1024) {
    return { status: 'error', message: '海报文件过大，建议直接保存到相册后发送。' }
  }
  try {
    if (opts.text || opts.url) assertPublicShareSafe(opts.text || '', opts.url)
    const comboData: ShareData = {
      files: [file],
      title: opts.title,
      ...(opts.text ? { text: opts.text } : {}),
      ...(opts.url ? { url: opts.url } : {}),
    }
    if (opts.allowCombo && typeof navigator.canShare === 'function' && navigator.canShare(comboData)) {
      await navigator.share(comboData)
      return { status: 'shared' }
    }
    const fileOnly: ShareData = { files: [file], title: opts.title }
    if (typeof navigator.canShare === 'function' && !navigator.canShare(fileOnly)) {
      return { status: 'unsupported', message: '当前浏览器不支持直接分享图片文件，请保存海报后发送。' }
    }
    await navigator.share(fileOnly)
    return { status: 'shared' }
  } catch (e) {
    return classifyShareError(e)
  }
}
