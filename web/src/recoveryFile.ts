// EPC1 is local to the browser. Version fixes the KDF parameters and the envelope
// shape, so an imported file cannot request excessive work or weaker settings.
const version = 'EPC1'
const encoder = new TextEncoder()
const context = encoder.encode('Everpine/tree-owner/recovery/' + version)
export const maxCardBytes = 4096
const invalidFile = '这张恢复卡格式有误，请选择冬枝导出的完整文件。'

function pack(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes))
}

function unpack(part: string, size?: number) {
  const bytes = Uint8Array.from(atob(part), c => c.charCodeAt(0))
  if ((size && bytes.length !== size) || pack(bytes) !== part) throw new Error(invalidFile)
  return bytes
}

function envelope(text: string) {
  const parts = text.trim().split('.')
  if (text.length > maxCardBytes || parts.length !== 4 || parts[0] !== version) throw new Error(invalidFile)
  try {
    const salt = unpack(parts[1], 16)
    const iv = unpack(parts[2], 12)
    const data = unpack(parts[3])
    if (data.length < 240 || data.length > 384) throw new Error(invalidFile)
    return {salt, iv, data}
  } catch {
    throw new Error(invalidFile)
  }
}

export async function readCard(file: Blob) {
  if (!file.size || file.size > maxCardBytes) throw new Error(invalidFile)
  const text = (await file.text()).trim()
  if (text.startsWith(version + '.')) {
    envelope(text)
    return {text, encrypted: true}
  }
  // Only accept one previously exported plaintext card or one exact EP1 key.
  const matches = text.match(/(?:^|\s)EP1\.[^\s]+/g)
  if (matches?.length !== 1 || !(text.startsWith('冬枝 Everpine · 树主恢复卡') || text.startsWith('EP1.'))) {
    throw new Error(invalidFile)
  }
  return {text:matches[0].trim(), encrypted:false}
}

async function derive(passphrase: string, salt: Uint8Array<ArrayBuffer>) {
  if (!globalThis.crypto?.subtle) throw new Error('请在支持加密的浏览器中打开冬枝安全连接。')
  const bytes = encoder.encode(passphrase)
  try {
    const key = await crypto.subtle.importKey('raw', bytes, 'PBKDF2', false, ['deriveKey'])
    return await crypto.subtle.deriveKey(
      {name:'PBKDF2', hash:'SHA-256', iterations:600000, salt}, key,
      {name:'AES-GCM', length:256}, false, ['encrypt','decrypt']
    )
  } finally { bytes.fill(0) }
}

export async function lockCard(text: string, passphrase: string) {
  if (!/^EP1\.[a-f0-9-]{36}\.[a-f0-9]{64}\.[A-Za-z0-9+/=]{120,256}$/.test(text)) throw new Error(invalidFile)
  const chars = Array.from(passphrase.trim())
  if (chars.length < 12 || passphrase.length > 128 || new Set(chars).size < 5) {
    throw new Error('请使用至少 12 个字符的长口令，避免重复字符。')
  }
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const key = await derive(passphrase, salt)
  const plain = encoder.encode(text)
  try {
    const cipher = await crypto.subtle.encrypt({name:'AES-GCM', iv, additionalData:context}, key, plain)
    return [version, pack(salt), pack(iv), pack(new Uint8Array(cipher))].join('.')
  } finally { plain.fill(0) }
}

export async function unlockCard(text: string, passphrase: string) {
  const {salt, iv, data} = envelope(text)
  if (!passphrase || passphrase.length > 128) throw new Error('请输入这张恢复卡的口令。')
  const key = await derive(passphrase, salt)
  try {
    const plain = new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM', iv, additionalData:context}, key, data))
    try { return new TextDecoder('utf-8', {fatal:true}).decode(plain) }
    finally { plain.fill(0) }
  } catch {
    throw new Error('口令不对或文件已损坏，请重新输入口令或选择其他恢复卡。')
  }
}
