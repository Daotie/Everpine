import type { StationeryId } from './stationery'

export type Look = { scene: number; style: number; lights: number; topper: number | null; foreground: number }
export type Growth = 'off' | 'count' | 'time'
export type Visibility = 'public' | 'unlisted' | 'private'
export type Profile = Look & {
  nickname: string | null
  greeting: string | null
  growth: Growth
  snow: boolean
  sway: boolean
  track: string | null
  visibility?: Visibility
  collectiveOptIn?: boolean
}
export type AttachmentMeta = {
  id: string
  kind: 'handwriting' | 'image' | 'audio' | 'custom_ornament'
  encrypted: boolean
  mime: string
  sizeBytes: number
  durationSec?: number | null
  meta?: Record<string, any> | null
}
export type Wish = {
  visibleChars?: number | null
  charBand?: number | null
  attachmentKinds?: Partial<Record<AttachmentMeta['kind'], number>>
  face?: number | null
  opened?: boolean
  receivedAt?: number
  id: string
  slot: number | null
  ornament: number
  paper?: StationeryId | string | null
  wrap?: string | null
  wrapCustom?: Record<string, string> | null
  format?: 'plain' | 'rich'
  revealMode?: 'immediate' | 'anonymous' | 'on_open' | 'scheduled'
  revealAt?: number | null
  hasReplyKey?: boolean
  replyCount?: number
  attachmentCount?: number
  private: boolean
  author: string | null
  year?: number
}
export type Tree = Profile & {
  deviceAccess?: {id:string;expires:number}
  id: string
  share: string
  publicKey: string
  createdAt: number
  opensAt: number | null
  now: number
  wishes: Wish[]
  wishStats?: {total: number; unopened: number; today: number; opened: number; exactLetters: number; totalChars: number; longest: number}
  accepting: boolean
  unreadNotifications?: number
  visibility: Visibility
  year?: number
  inheritedFrom?: string | null
  collectiveOptIn?: boolean
  collectiveSlot?: number | null
  layoutRevision?: string
}
export type Keys = { tree: string; token: string; secret: string }
export type Envelope = { v: number; epk: string; wrapped: string; salt: string; iv: string; cipher: string }
export type Letter = {
  content?: string
  box?: Envelope
  paper?: StationeryId | string | null
  wrap?: string | null
  wrapCustom?: Record<string, string> | null
  format?: 'plain' | 'rich'
  author?: string | null
  replyPublicKey?: string | null
  attachments?: AttachmentMeta[]
}
export type WishReply = {
  id: string
  paper: string | null
  private: boolean
  content: string | null
  box: Envelope | null
  attachmentsMeta?: Record<string, any> | null
  createdAt: number
}

export class RequestError extends Error {
  status: number
  code?: string
  category?: string
  appealable?: boolean

  constructor(status: number, message: string, meta?: { code?: string; category?: string; appealable?: boolean }) {
    super(message)
    this.status = status
    this.code = meta?.code
    this.category = meta?.category
    this.appealable = meta?.appealable
  }
}

// Presentation only. No local time or timer is an authority for releasing a letter.
let baseSeconds = 0, sampledAt = 0
export function sampleClock(seconds:number) {
  if(!Number.isSafeInteger(seconds) || seconds<1600000000 || seconds>5000000000)return
  baseSeconds=seconds
  sampledAt=performance.now()
}
export function serverNow(){
  return baseSeconds ? baseSeconds + Math.floor(Math.max(0,performance.now()-sampledAt)/1000) : 0
}
export async function request<T = Tree>(url: string, method = 'GET', data?: unknown, key?: Keys): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (data !== undefined) headers['Content-Type'] = 'application/json'
  if (key) headers.Authorization = 'Bearer ' + key.token
  const res = await fetch('/api/' + url, {
    headers,
    method,
    body: data !== undefined ? JSON.stringify(data) : undefined,
    cache: 'no-store',
    credentials: 'omit',
    redirect: 'error',
  })
  sampleClock(Number(res.headers.get('X-Everpine-Time')))
  if (!res.ok) {
    const reason = await res.json().catch(() => ({}))
    const hints: Record<number, string> = {
      403: '无权访问或请检查树主密钥',
      404: '这条分享链接已失效',
      409: '树上的内容刚刚更新，请重试',
      413: '内容太长了',
      422: '请检查填写的内容',
      423: '还没到拆信时间',
      429: '操作太频繁了，请等一分钟再试',
    }
    const msg = /[\u4e00-\u9fff]/.test(reason.message || '') ? reason.message : (hints[res.status] || '连接失败，请稍后重试')
    throw new RequestError(res.status, msg, {
      code: typeof reason.code === 'string' ? reason.code : undefined,
      category: typeof reason.category === 'string' ? reason.category : undefined,
      appealable: Boolean(reason.appealable),
    })
  }
  return res.json()
}

export const manage = <T = Tree>(keys: Keys, path = '', method = 'GET', data?: unknown) =>
  request<T>('mine/' + keys.tree + path, method, data, keys)

export const shareLink = (tree: Tree, print: string) => location.origin + '/t/' + tree.share + '#' + print

export function dateText(epoch: number | null) {
  if (!epoch) return '随时可拆'
  const date = new Date(epoch * 1000)
  const two = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()} 年 ${date.getMonth() + 1} 月 ${date.getDate()} 日 ${two(date.getHours())}:${two(date.getMinutes())}`
}

export const titleOf = (tree: Profile) => (tree.nickname || '匿名朋友') + '的树'
export const authorOf = (wish: Wish) => wish.author || '匿名朋友'
