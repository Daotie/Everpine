import assert from 'node:assert/strict'
import { buildOfflineHtml, buildEncryptedOfflineHtml, buildZipBlob } from '../src/keepsakeExport.ts'
import { parseRichDocument } from '../src/richText.ts'
import { encryptMediaBlob, decryptMediaBlob, sealToPublicKey, unsealWithSecret, generateReplyKeypair } from '../src/mediaCrypto.ts'
import { generate } from '../src/keys.ts'

const book = {
  title: '冬枝的 2026 纪念册',
  year: 2026,
  treeNickname: '冬枝',
  greeting: '岁寒安暖',
  exportedAt: '2026-12-25 00:00:00',
  wishes: [
    {
      id: 'w1',
      author: '阿栗',
      paper: 'classic-christmas',
      private: true,
      body: '愿你平安喜乐 <script>alert(1)</script>',
      ornamentName: '姜饼人',
    },
  ],
}

// 1. Offline HTML must contain ZERO external network URLs and escape XSS safely
const html = buildOfflineHtml(book)
assert.ok(html.includes('冬枝的 2026 纪念册'))
assert.ok(!html.includes('<script>alert(1)</script>'), 'raw script tag must be escaped')
assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'))
assert.ok(!/https?:\/\//i.test(html), 'offline HTML must not depend on external URLs or CDNs')

// 2. Store-mode ZIP binary validity
const zip = buildZipBlob([
  { name: 'index.html', content: html },
  { name: 'README-offline.txt', content: 'Everpine Offline Keepsake' },
])
const zipBuf = new Uint8Array(await zip.arrayBuffer())
assert.equal(zipBuf[0], 0x50) // 'P'
assert.equal(zipBuf[1], 0x4b) // 'K'
assert.equal(zipBuf[2], 0x03)
assert.equal(zipBuf[3], 0x04)
assert.ok(new TextDecoder().decode(zipBuf).includes('index.html'))

// 3. Password-protected Encrypted Offline HTML round-trip (PBKDF2-SHA-256 + AES-256-GCM)
const pass = 'Winter2026!Secret'
const encHtml = await buildEncryptedOfflineHtml(book, pass)
assert.ok(!encHtml.includes(pass), 'passphrase must NEVER appear in exported encrypted HTML')
assert.ok(!encHtml.includes('愿你平安喜乐'), 'plaintext wish must NEVER appear in encrypted HTML')
const match = encHtml.match(/<script id="ep-payload" type="application\/json">([\s\S]*?)<\/script>/)
assert.ok(match, 'encrypted payload tag present')
const payload = JSON.parse(match[1])
const fromB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0))
const baseKey = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey'])
const aesKey = await crypto.subtle.deriveKey(
  { name: 'PBKDF2', salt: fromB64(payload.salt), iterations: payload.iterations, hash: 'SHA-256' },
  baseKey,
  { name: 'AES-GCM', length: 256 },
  false,
  ['decrypt']
)
const decrypted = new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(payload.iv) }, aesKey, fromB64(payload.ct)))
assert.equal(decrypted, html)

// 4. Client-side E2EE Media Blob & Reply Encryption round-trip + tamper detection
const treeKp = await generate()
const sampleBin = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3, 4, 5, 6, 7, 8])
const { cipherBlob, meta } = await encryptMediaBlob(treeKp.publicKey, 'tree-test-1', sampleBin.buffer, 'image/png', 'photo.png')
const cipherArr = await cipherBlob.arrayBuffer()
const plainBlob = await decryptMediaBlob(treeKp.secret, 'tree-test-1', cipherArr, meta)
assert.deepEqual(new Uint8Array(await plainBlob.arrayBuffer()), sampleBin)

// Tampered ciphertext must fail AEAD auth tag
const tampered = new Uint8Array(cipherArr.slice(0))
tampered[0] ^= 0xff
await assert.rejects(() => decryptMediaBlob(treeKp.secret, 'tree-test-1', tampered.buffer, meta))

// Anonymous E2EE reply round-trip
const replyKp = await generateReplyKeypair()
const replyBox = await sealToPublicKey(replyKp.publicKey, 'reply:w1', '谢谢你的冬日祝福！')
const replyPlain = await unsealWithSecret(replyKp.secret, replyKp.publicKey, 'reply:w1', replyBox)
assert.equal(replyPlain, '谢谢你的冬日祝福！')

// 5. Rich text AST 300,000-char performance check
const t0 = performance.now()
const huge = parseRichDocument('冬日快乐。'.repeat(60000)) // 300,000 chars
const elapsed = performance.now() - t0
assert.equal(huge.blocks.length, 1)
assert.ok(elapsed < 100, `300k rich text parse took ${elapsed}ms`)

console.log(`keepsake & media E2EE verification PASS (300k parse: ${elapsed.toFixed(2)}ms)`)
