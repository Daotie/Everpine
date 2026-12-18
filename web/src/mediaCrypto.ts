import type { Envelope, Keys } from './api'

const CURVE = { name: 'ECDH', namedCurve: 'P-256' } as const
const enc = new TextEncoder()
const dec = new TextDecoder()

function rand(n: number): Uint8Array<ArrayBuffer> {
  return crypto.getRandomValues(new Uint8Array(new ArrayBuffer(n)))
}

function toB64(b: ArrayBuffer | Uint8Array): string {
  const bytes = b instanceof Uint8Array ? b : new Uint8Array(b)
  let s = ''
  for (let i = 0; i < bytes.length; i += 8192) {
    s += String.fromCharCode(...bytes.subarray(i, i + 8192))
  }
  return btoa(s)
}

function fromB64(s: string): Uint8Array<ArrayBuffer> {
  const raw = atob(s)
  const out = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

async function deriveKek(secret: CryptoKey, peerRawB64: string, salt: Uint8Array<ArrayBuffer>, info: string) {
  const other = await crypto.subtle.importKey('raw', fromB64(peerRawB64), CURVE, false, [])
  const bits = await crypto.subtle.deriveBits({ name: 'ECDH', public: other }, secret, 256)
  const base = await crypto.subtle.importKey('raw', bits, 'HKDF', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt, info: enc.encode(info) },
    base,
    { name: 'AES-KW', length: 256 },
    false,
    ['wrapKey', 'unwrapKey']
  )
}

export interface EncryptedMediaMeta {
  v: 1
  epk: string
  salt: string
  iv: string
  wrapped: string
  origMime: string
  origSize: number
  label?: string
}

/**
 * Encrypts binary media strictly client-side with a fresh 256-bit AES-GCM key
 * wrapped to the recipient's P-256 public key (ECDH + HKDF-SHA256 + AES-256-KW).
 */
export async function encryptMediaBlob(
  recipientPublicKeyB64: string,
  contextId: string,
  plainBytes: ArrayBuffer,
  origMime: string
): Promise<{ cipherBlob: Blob; meta: EncryptedMediaMeta }> {
  const eph = await crypto.subtle.generateKey(CURVE, true, ['deriveBits'])
  const cek = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt'])
  const salt = rand(16)
  const iv = rand(12)
  const kek = await deriveKek(eph.privateKey, recipientPublicKeyB64, salt, 'Everpine/Media/v1/' + contextId)
  const wrapped = await crypto.subtle.wrapKey('raw', cek, kek, 'AES-KW')
  const aad = enc.encode(JSON.stringify(['EPM1', contextId, origMime]))
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad }, cek, plainBytes)

  return {
    cipherBlob: new Blob([cipher], { type: 'application/octet-stream' }),
    meta: {
      v: 1,
      epk: toB64(await crypto.subtle.exportKey('raw', eph.publicKey)),
      salt: toB64(salt),
      iv: toB64(iv),
      wrapped: toB64(wrapped),
      origMime,
      origSize: plainBytes.byteLength,
    },
  }
}

/**
 * Decrypts an E2EE binary attachment client-side using the tree owner's private key.
 */
export async function decryptMediaBlob(
  ownerSecretPkcs8B64: string,
  contextId: string,
  cipherBytes: ArrayBuffer,
  meta: EncryptedMediaMeta
): Promise<Blob> {
  const priv = await crypto.subtle.importKey('pkcs8', fromB64(ownerSecretPkcs8B64), CURVE, false, ['deriveBits'])
  const kek = await deriveKek(priv, meta.epk, fromB64(meta.salt), 'Everpine/Media/v1/' + contextId)
  const cek = await crypto.subtle.unwrapKey('raw', fromB64(meta.wrapped), kek, 'AES-KW', 'AES-GCM', false, ['decrypt'])
  const aad = enc.encode(JSON.stringify(['EPM1', contextId, meta.origMime]))
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(meta.iv), additionalData: aad }, cek, cipherBytes)
  return new Blob([plain], { type: meta.origMime || 'application/octet-stream' })
}

/** Generate an ephemeral P-256 keypair for anonymous senders to receive E2EE thank-you replies. */
export async function generateReplyKeypair(): Promise<{ publicKey: string; secret: string }> {
  const pair = await crypto.subtle.generateKey(CURVE, true, ['deriveBits'])
  return {
    publicKey: toB64(await crypto.subtle.exportKey('raw', pair.publicKey)),
    secret: toB64(await crypto.subtle.exportKey('pkcs8', pair.privateKey)),
  }
}

/** Encrypt a text message (reply or time capsule) to any P-256 public key using Everpine v1 envelope format. */
export async function sealToPublicKey(
  recipientPublicKeyB64: string,
  contextId: string,
  content: string,
  deliveryKey?: CryptoKey
): Promise<Envelope & { delivery?: string }> {
  const points = Array.from(content)
  if (!content.trim() || points.length > 300000) throw new Error('内容长度无效')
  const buf = new DataView(new ArrayBuffer(points.length * 4))
  points.forEach((p, i) => buf.setUint32(i * 4, p.codePointAt(0)!))

  const eph = await crypto.subtle.generateKey(CURVE, true, ['deriveBits'])
  const cek = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt'])
  const salt = rand(16)
  const iv = rand(12)
  const kek = await deriveKek(eph.privateKey, recipientPublicKeyB64, salt, 'Everpine/v1/' + contextId)
  const wrapped = await crypto.subtle.wrapKey('raw', cek, kek, 'AES-KW')
  const aad = enc.encode(JSON.stringify(['EP1-MSG', contextId, recipientPublicKeyB64]))
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad }, cek, buf.buffer)
  return {
    ...(deliveryKey ? { delivery: toB64(await crypto.subtle.wrapKey('raw', cek, deliveryKey, 'AES-KW')) } : {}),
    v: 1,
    epk: toB64(await crypto.subtle.exportKey('raw', eph.publicKey)),
    salt: toB64(salt),
    iv: toB64(iv),
    wrapped: toB64(wrapped),
    cipher: toB64(cipher),
  }
}

export async function unsealWithSecret(
  secretPkcs8B64: string,
  recipientPublicKeyB64: string,
  contextId: string,
  box: Envelope
): Promise<string> {
  const priv = await crypto.subtle.importKey('pkcs8', fromB64(secretPkcs8B64), CURVE, false, ['deriveBits'])
  const kek = await deriveKek(priv, box.epk, fromB64(box.salt), 'Everpine/v1/' + contextId)
  const cek = await crypto.subtle.unwrapKey('raw', fromB64(box.wrapped), kek, 'AES-KW', 'AES-GCM', false, ['decrypt'])
  return decryptMessage(cek, recipientPublicKeyB64, contextId, box)
}

export async function readDelivery(
  key: CryptoKey, publicKey: string, context: string, box: Pick<Envelope, 'iv' | 'cipher'> & { delivery: string }
) {
  const cek = await crypto.subtle.unwrapKey('raw', fromB64(box.delivery), key, 'AES-KW', 'AES-GCM', false, ['decrypt'])
  return decryptMessage(cek, publicKey, context, box)
}

async function decryptMessage(cek: CryptoKey, recipientPublicKeyB64: string, contextId: string, box: Pick<Envelope, 'iv' | 'cipher'>) {
  const aad = enc.encode(JSON.stringify(['EP1-MSG', contextId, recipientPublicKeyB64]))
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(box.iv), additionalData: aad }, cek, fromB64(box.cipher))
  const view = new DataView(plain)
  const out: string[] = []
  for (let i = 0; i < plain.byteLength; i += 4) {
    out.push(String.fromCodePoint(view.getUint32(i)))
  }
  return out.join('')
}

/**
 * Strips all EXIF / GPS / camera metadata client-side by re-drawing onto an HTML5 Canvas
 * and exporting compressed WebP/JPEG/PNG. Rejects SVG/HTML.
 */
export async function compressAndStripExif(
  file: File,
  maxDimension = 1600,
  quality = 0.86,
  forcePng = false
): Promise<{ blob: Blob; width: number; height: number; mime: string }> {
  if (/svg|html|xml/i.test(file.type) || /\.(svg|html?)$/i.test(file.name)) {
    throw new Error('为了安全，不支持 SVG 或 HTML 文件，请选择 PNG / JPEG / WebP 图片')
  }
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('无法读取该图片，请确认格式为 PNG / JPEG / WebP'))
      el.src = url
    })
    const scale = Math.min(1, maxDimension / Math.max(img.naturalWidth || 1, img.naturalHeight || 1))
    const width = Math.max(1, Math.round((img.naturalWidth || 1) * scale))
    const height = Math.max(1, Math.round((img.naturalHeight || 1) * scale))
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(img, 0, 0, width, height)
    const mime = forcePng ? 'image/png' : (file.type === 'image/png' ? 'image/png' : 'image/jpeg')
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(b => (b ? resolve(b) : reject(new Error('图片处理失败'))), mime, quality)
    })
    return { blob, width, height, mime }
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function uploadAttachment(params: {
  treeShare?: string
  treeId?: string
  ownerKey?: Keys | null
  kind: 'handwriting' | 'image' | 'audio' | 'custom_ornament'
  file: Blob
  filename: string
  encrypted: boolean
  durationSec?: number
  meta?: Record<string, any>
}) {
  const fd = new FormData()
  if (params.treeId) fd.append('treeId', params.treeId)
  else if (params.treeShare) fd.append('treeShare', params.treeShare)
  fd.append('kind', params.kind)
  fd.append('encrypted', params.encrypted ? '1' : '0')
  if (params.durationSec) fd.append('durationSec', String(Math.round(params.durationSec)))
  if (params.meta) fd.append('meta', JSON.stringify(params.meta))
  fd.append('file', params.file, params.filename)

  const headers: Record<string, string> = { Accept: 'application/json' }
  if (params.ownerKey) headers.Authorization = 'Bearer ' + params.ownerKey.token

  const res = await fetch('/api/media/upload', {
    method: 'POST',
    headers,
    body: fd,
    credentials: 'omit',
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.message || '附件上传失败')
  }
  return res.json() as Promise<{
    id: string
    kind: 'handwriting' | 'image' | 'audio' | 'custom_ornament'
    encrypted: boolean
    mime: string
    sizeBytes: number
    durationSec?: number | null
  }>
}

export async function fetchAttachmentBlob(
  id: string,
  ownerKey?: Keys | null,
  treeShare?: string
): Promise<ArrayBuffer> {
  const headers: Record<string, string> = {}
  if (ownerKey) headers.Authorization = 'Bearer ' + ownerKey.token
  const qs = !ownerKey && treeShare ? '?share=' + encodeURIComponent(treeShare) : ''
  const res = await fetch('/api/media/' + encodeURIComponent(id) + qs, {
    headers,
    credentials: 'omit',
    cache: 'no-store',
  })
  if (!res.ok) throw new Error('无法读取附件')
  return res.arrayBuffer()
}

export { dec }
