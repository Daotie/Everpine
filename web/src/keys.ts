import type { Tree, Keys, Envelope } from './api'
import type { StationeryId } from './stationery'

// Kept inline so keys.ts has zero runtime relative imports (supports direct Node 22 TS execution in test harnesses).
const STATIONERY_ORDER: readonly StationeryId[] = [
  'classic-christmas',
  'warm-handwritten',
  'deep-winter-night',
  'vintage-kraft',
  'snowflake-crystal',
  'burgundy-champagne',
  'minimal-white',
  'pine-botanical',
  'starry-moon',
  'warm-fairytale',
  'aurora-fjord',
  'camellia-silk',
  'cocoa-check',
  'cobalt-porcelain',
]

const curve = { name: 'ECDH', namedCurve: 'P-256' }
const encoder = new TextEncoder()
const utf = (s: string) => encoder.encode(s)
const random = (n: number) => crypto.getRandomValues(new Uint8Array(n))
const hex = (b: ArrayBuffer) => Array.from(new Uint8Array(b), v => v.toString(16).padStart(2, '0')).join('')

const V2_HEADER_MAGIC = 0x45500000
const V2_HEADER_MASK = 0xffff0000

function b64(b: ArrayBuffer | Uint8Array) {
  const bytes = new Uint8Array(b)
  let s = ''
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return btoa(s)
}

function bytes(b: string) {
  const s = atob(b)
  const v = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) v[i] = s.charCodeAt(i)
  return v
}

export const fingerprint = async (key: string) => hex(await crypto.subtle.digest('SHA-256', bytes(key)))

/** Accept a complete SHA-256 digest, a local share link or the public fingerprint QR payload. */
export function parseFingerprint(input: string, origin: string): { share?: string; digest: string } {
  const raw = input.trim()
  const qr = /^everpine-fp:([a-f0-9]{32}):([a-f0-9]{64})$/i.exec(raw)
  if (qr) return { share: qr[1], digest: qr[2].toLowerCase() }
  const digest = raw.replace(/^#/, '').replace(/\s/g, '').toLowerCase()
  if (/^[a-f0-9]{64}$/.test(digest)) return { digest }
  if (raw.startsWith(origin + '/t/')) {
    const link = /^\/t\/([a-f0-9]{32})#([a-f0-9]{64})$/i.exec(raw.slice(origin.length))
    if (link) return { share: link[1], digest: link[2].toLowerCase() }
  }
  throw new Error('请填写完整的 64 位十六进制指纹，或包含指纹的本站分享链接。')
}

export async function generate() {
  if (!crypto.subtle) throw new Error('请从本机地址或 HTTPS 打开，才能创建密钥')
  const pair = await crypto.subtle.generateKey(curve, true, ['deriveBits'])
  const token = hex(random(32).buffer)
  return {
    token,
    secret: b64(await crypto.subtle.exportKey('pkcs8', pair.privateKey)),
    publicKey: b64(await crypto.subtle.exportKey('raw', pair.publicKey)),
    ownerHash: hex(await crypto.subtle.digest('SHA-256', utf(token))),
  }
}

export const keyText = (k: Keys) => ['EP1', k.tree, k.token, k.secret].join('.')

export function parseKey(s: string): Keys {
  const match = s.match(/(?:^|\s|。)EP1\.([a-f0-9-]{36})\.([a-f0-9]{64})\.([A-Za-z0-9+/=]{120,256})(?=\s|$)/)
  if (!match) throw new Error('请输入完整的 EP1 树主密钥，或粘贴整张恢复卡')
  return { tree: match[1], token: match[2], secret: match[3] }
}

const importSecret = (k: Keys, ext = false) => crypto.subtle.importKey('pkcs8', bytes(k.secret), curve, ext, ['deriveBits'])

export async function checkKeys(k: Keys, tree: Tree) {
  const jwk = await crypto.subtle.exportKey('jwk', await importSecret(k, true))
  const pub = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y }, curve, true, [])
  if (tree.id !== k.tree || b64(await crypto.subtle.exportKey('raw', pub)) !== tree.publicKey) {
    throw new Error('恢复卡与树的公钥不匹配')
  }
}

async function wrappingKey(secret: CryptoKey, raw: string, salt: Uint8Array<ArrayBuffer>, id: string) {
  const other = await crypto.subtle.importKey('raw', bytes(raw), curve, false, [])
  const bits = await crypto.subtle.deriveBits({ name: 'ECDH', public: other }, secret, 256)
  const base = await crypto.subtle.importKey('raw', bits, 'HKDF', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt, info: utf('Everpine/v1/' + id) },
    base,
    { name: 'AES-KW', length: 256 },
    false,
    ['wrapKey', 'unwrapKey']
  )
}

// One Unicode scalar per big-endian uint32. For v2, prepend one 32-bit header word
// carrying the stationery theme index so private wishes can hide stationery choice from the server.
// EP3 pads before authenticated encryption. Length and optional paper are inside the envelope.
const paddedLengths = [4096, 16384, 65536, 262144, 524288, 1048576, 1200008]
function encodeText(s: string, paperIndex?: number, padded=false) {
  const points = Array.from(s)
  if (points.length > 300000 || !s.trim()) throw new Error('请写下 1 至 300,000 字祝福')
  const offset = padded ? 8 : paperIndex !== undefined ? 4 : 0
  const needed = offset + points.length * 4
  const out = new DataView(new ArrayBuffer(padded ? paddedLengths.find(n=>n>=needed)! : needed))
  if (padded) {
    out.setUint32(0, 0x45503300 | (paperIndex ?? 255))
    out.setUint32(4, points.length)
  } else if (paperIndex !== undefined) {
    out.setUint32(0, (V2_HEADER_MAGIC | (paperIndex & 0xff)) >>> 0)
  }
  points.forEach((p, i) => out.setUint32(offset + i * 4, p.codePointAt(0)!))
  return out.buffer
}

function decodeText(buf: ArrayBuffer, version: number): { content: string; paper: StationeryId | null } {
  const maxBytes = version === 3 ? 1200008 : version === 2 ? 1200004 : 1200000
  const minBytes = version === 2 ? 8 : 4
  if (buf.byteLength < minBytes || buf.byteLength % 4 || buf.byteLength > maxBytes) {
    throw new Error('密信长度无效')
  }
  const view = new DataView(buf)
  let start = 0
  let paper: StationeryId | null = null
  let end = buf.byteLength
  if (version === 3) {
    if (!paddedLengths.includes(end)) throw new Error('密信长度无效')
    const tag = view.getUint32(0), idx = tag & 255, count = view.getUint32(4)
    if ((tag >>> 8) !== 0x455033 || (idx !== 255 && idx >= STATIONERY_ORDER.length)) throw new Error('密信信纸编号无效')
    if (!count || count > 300000 || 8 + count * 4 > end) throw new Error('密信长度无效')
    if (idx !== 255) paper = STATIONERY_ORDER[idx]
    start = 8
    end = start + count * 4
  } else if (version === 2) {
    const header = view.getUint32(0)
    if (((header & V2_HEADER_MASK) >>> 0) !== V2_HEADER_MAGIC) {
      throw new Error('密信信纸头无效')
    }
    const idx = header & 0xff
    if (idx >= STATIONERY_ORDER.length) {
      throw new Error('密信信纸编号无效')
    }
    paper = STATIONERY_ORDER[idx]
    start = 4
  }
  const chars: string[] = []
  for (let i = start; i < end; i += 4) {
    const cp = view.getUint32(i)
    if (cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) throw new Error('密信编码无效')
    chars.push(String.fromCodePoint(cp))
  }
  return { content: chars.join(''), paper }
}

const metadata = (version: number, tree: Tree, author: string | null, ornament: number) =>
  utf(JSON.stringify(['EP' + version, tree.id, tree.publicKey, author, ornament, tree.opensAt]))

export async function seal(
  tree: Tree,
  author: string | null,
  ornament: number,
  content: string,
  paper?: StationeryId | null,
  padLength = false
): Promise<Envelope> {
  const paperIndex = paper ? STATIONERY_ORDER.indexOf(paper) : -1
  const version = padLength ? 3 : paperIndex >= 0 ? 2 : 1
  const pair = await crypto.subtle.generateKey(curve, true, ['deriveBits'])
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt'])
  const salt = random(16)
  const iv = random(12)
  const kek = await wrappingKey(pair.privateKey, tree.publicKey, salt, tree.id)
  const wrapped = await crypto.subtle.wrapKey('raw', key, kek, 'AES-KW')
  const cipher = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: metadata(version, tree, author, ornament) },
    key,
    encodeText(content, paperIndex >= 0 ? paperIndex : undefined, padLength)
  )
  return {
    v: version,
    epk: b64(await crypto.subtle.exportKey('raw', pair.publicKey)),
    salt: b64(salt),
    iv: b64(iv),
    wrapped: b64(wrapped),
    cipher: b64(cipher),
  }
}

export async function unsealEnvelope(
  k: Keys,
  tree: Tree,
  author: string | null,
  ornament: number,
  box: Envelope
): Promise<{ content: string; paper: StationeryId | null }> {
  if ((box.v !== 1 && box.v !== 2 && box.v !== 3) || k.tree !== tree.id) {
    throw new Error('密信版本或密钥不匹配')
  }
  const kek = await wrappingKey(await importSecret(k), box.epk, bytes(box.salt), tree.id)
  const key = await crypto.subtle.unwrapKey('raw', bytes(box.wrapped), kek, 'AES-KW', 'AES-GCM', false, ['decrypt'])
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: bytes(box.iv), additionalData: metadata(box.v, tree, author, ornament) },
    key,
    bytes(box.cipher)
  )
  return decodeText(plain, box.v)
}

export async function unseal(k: Keys, tree: Tree, author: string | null, ornament: number, box: Envelope): Promise<string> {
  return (await unsealEnvelope(k, tree, author, ornament, box)).content
}
