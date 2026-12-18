import { request, type Envelope } from '../api'
import { generate } from '../keys'
import { readDelivery, sealToPublicKey, unsealWithSecret } from '../mediaCrypto'
import type { StationeryId } from '../stationery'
import type { WrapId } from '../wrapping'

export const labels = {
  new_year_wish: '新年心愿',
  future_self: '给未来的自己',
  future_friend: '给未来的好友',
}
export type Kind = keyof typeof labels
export interface Capsule {
  id: string
  share: string
  publicKey: string
  kind: Kind
  recipientLabel: string | null
  author?: string | null
  opensAt: number
  private: boolean
  paper: StationeryId
  wrap: WrapId
  year: number
  hasDelivery?: boolean
  createdAt?: number
  now?: number
}

export type Saved = Capsule & {
  token: string
  secret: string
  review?: 'done' | 'ongoing'
  opened?: boolean
  note?: string
  identity?: string
}
type Letter = { box?: Envelope & { delivery?: string }; content?: string }
export const storageKey = 'everpine.capsules.v1'
export const sharePattern = /^[a-f0-9]{32}$/
const validId = /^[a-f0-9-]{36}$/

export function readSaved(): Saved[] {
  const values = JSON.parse(localStorage.getItem(storageKey) || '[]')
  if (!Array.isArray(values) || !values.every(c => c && validId.test(c.id) && sharePattern.test(c.share)
      && Object.hasOwn(labels, c.kind) && typeof c.token === 'string' && typeof c.secret === 'string')) {
    throw new Error('本机胶囊记录异常，未覆盖原有记录。')
  }
  return values
}

export function changeSaved(id: string, value: Saved | null): Promise<Saved[]> {
  const save = () => {
    const next = readSaved().filter(c => c.id !== id)
    if (value) next.unshift(value)
    localStorage.setItem(storageKey, JSON.stringify(next))
    return next
  }
  return navigator.locks ? navigator.locks.request(storageKey, save) : Promise.resolve().then(save)
}

const enc = new TextEncoder()
const digest = async (value: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(value)))
const hex = (bytes: Uint8Array) => Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('')

// One unguessable, domain-separated reader key per capsule. Rewrites rotate the
// message key, keeping any previously sent code valid. Never send this code to an API.
export async function readingCode(secret: string) {
  return 'ER1.' + btoa(String.fromCharCode(...await digest('Everpine/reader/v1/' + secret)))
}
async function readerKey(code: string) {
  if (!/^ER1\.[A-Za-z0-9+/]{43}=$/.test(code.trim())) throw new Error('请填写寄件人另发的完整 ER1 阅读码。')
  const raw = Uint8Array.from(atob(code.trim().slice(4)), c => c.charCodeAt(0))
  return crypto.subtle.importKey('raw', raw, 'AES-KW', false, ['wrapKey', 'unwrapKey'])
}

const friendContext = (pub: string) => 'capsule:friend:v1:' + pub
const ownerContext = async (token: string) => 'capsule:' + hex(await digest(token))

export async function encodeLetter(cap: Pick<Saved, 'private' | 'kind' | 'token' | 'secret' | 'publicKey'>, body: string) {
  if (!cap.private) return { content: body }
  const friend = cap.kind === 'future_friend'
  const context = friend ? friendContext(cap.publicKey) : await ownerContext(cap.token)
  const key = friend ? await readerKey(await readingCode(cap.secret)) : undefined
  return { box: await sealToPublicKey(cap.publicKey, context, body, key) }
}

export async function create(
  fields: Pick<Capsule, 'kind' | 'recipientLabel' | 'author' | 'opensAt' | 'private' | 'paper' | 'wrap'>,
  body: string
): Promise<Saved> {
  const pair = await generate()
  const encoded = await encodeLetter({ ...fields, ...pair }, body)
  const res = await request<Capsule>('capsules', 'POST', {
    ...fields, publicKey: pair.publicKey, ownerHash: pair.ownerHash, ...encoded,
  })
  if (res.publicKey !== pair.publicKey || !validId.test(res.id) || !sharePattern.test(res.share)) {
    throw new Error('无法核对胶囊凭据，请勿分享。')
  }
  return { ...res, token: pair.token, secret: pair.secret }
}

export const auth = (cap: Saved) => ({ tree: cap.id, token: cap.token, secret: '' })

export async function readOwned(cap: Saved): Promise<string> {
  const letter = await request<Letter>('capsules/mine/' + cap.id + '/open', 'GET', undefined, auth(cap))
  if (!cap.private && letter.content) return letter.content
  if (!letter.box) throw new Error('无法读取胶囊。')
  const context = letter.box.delivery ? friendContext(cap.publicKey) : await ownerContext(cap.token)
  return unsealWithSecret(cap.secret, cap.publicKey, context, letter.box)
}

export async function receive(cap: Capsule, code: string): Promise<string> {
  const key = cap.private ? await readerKey(code) : null
  const letter = await request<Letter>('capsules/' + cap.share + '/open')
  if (!key && letter.content) return letter.content
  const box = letter.box
  if (!key || !box?.delivery) throw new Error('这封胶囊仅限寄件人开启。')
  try {
    return await readDelivery(key, cap.publicKey, friendContext(cap.publicKey), {
      delivery: box.delivery, iv: box.iv, cipher: box.cipher,
    })
  } catch {
    throw new Error('阅读码不匹配或密信已损坏，请与寄件人核对。')
  }
}

export function ownerCard(cap: Saved) {
  return ['EC1', cap.id, cap.token, cap.secret].join('.')
}

export async function restore(card: string): Promise<Saved> {
  const parsed = card.trim().match(/^EC1\.([a-f0-9-]{36})\.([a-f0-9]{64})\.([A-Za-z0-9+/=]{120,256})$/)
  if (!parsed) throw new Error('请粘贴完整的 EC1 胶囊恢复凭据。')
  const [, id, token, secret] = parsed
  const cap = await request<Capsule>('capsules/mine/' + id, 'GET', undefined, { tree: id, token, secret: '' })
  const raw = Uint8Array.from(atob(secret), c => c.charCodeAt(0))
  const curve = { name: 'ECDH', namedCurve: 'P-256' }
  const privateKey = await crypto.subtle.importKey('pkcs8', raw, curve, true, ['deriveBits'])
  const { x, y } = await crypto.subtle.exportKey('jwk', privateKey)
  const pub = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x, y }, curve, true, [])
  const publicKey = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.exportKey('raw', pub))))
  if (cap.id !== id || publicKey !== cap.publicKey) throw new Error('胶囊与恢复凭据不匹配。')
  return { ...cap, token, secret }
}