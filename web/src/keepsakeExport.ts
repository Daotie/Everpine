/**
 * Offline Keepsake & Data Sovereignty Exporter
 * 1) Print-friendly PDF keepsake (window.print stylesheet)
 * 2) Self-contained Offline HTML Keepsake (zero CDN / zero network)
 * 3) Zero-dependency Store-Mode CRC32 ZIP packager
 * 4) Password-protected Encrypted Offline HTML Keepsake (PBKDF2-SHA-256 + AES-256-GCM)
 */

export interface KeepsakeWish {
  id: string
  author: string
  paper: string
  private: boolean
  body: string
  ornamentName: string
  createdLabel?: string
  attachments?: Array<{ kind: string; label?: string; dataUrl?: string }>
}

export interface KeepsakeBook {
  cover?: string
  title: string
  year: number
  treeNickname: string
  greeting: string
  exportedAt: string
  wishes: KeepsakeWish[]
}

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** Builds a 100% offline, self-contained HTML keepsake with zero external URLs/fonts/CDNs. */
export function buildOfflineHtml(book: KeepsakeBook): string {
  const toc = book.wishes
    .map((w, i) => `<li><a href="#w-${i + 1}">${String(i + 1).padStart(2, '0')} · ${esc(w.createdLabel||'')} · 来自 ${esc(w.author)}（${esc(w.ornamentName)}）</a></li>`)
    .join('\n')

  const cards = book.wishes
    .map((w, i) => {
      const mediaHtml = (w.attachments || [])
        .map(att => {
          if (!att.dataUrl) return ''
          if (att.kind === 'audio') {
            return `<div class="att"><audio controls src="${esc(att.dataUrl)}"></audio><small>${esc(att.label || '语音祝福')}</small></div>`
          }
          return `<figure class="att"><img src="${esc(att.dataUrl)}" alt="${esc(att.label || '附件')}"><figcaption>${esc(att.label || '')}</figcaption></figure>`
        })
        .join('')
      return `
      <article class="letter-card" id="w-${i + 1}">
        <header>
          <span class="badge">#${String(i + 1).padStart(2, '0')} · ${esc(w.ornamentName)}</span>
          <span class="scope">${w.private ? '原为私密祝福（已解密导出）' : '公开祝福'}</span>
        </header>
        <h3>来自 ${esc(w.author)}</h3>
        <div class="prose">${esc(w.body)}</div>
        ${mediaHtml ? `<div class="media">${mediaHtml}</div>` : ''}
      </article>`
    })
    .join('\n')

  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(book.title)} · Everpine 冬枝离线纪念册</title>
<style>
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body { margin: 0; background: #f6f1e6; color: #2b211a; font-family: Georgia, "Songti SC", "SimSun", serif; line-height: 1.8; }
  .wrap { max-width: 780px; margin: 0 auto; padding: 36px 20px 64px; }
  .cover { background: linear-gradient(155deg, #16293d, #0f1c2b); color: #fbf3e4; border-radius: 18px; padding: 36px 28px; margin-bottom: 24px; border: 1px solid #d5b270; }
  .cover small { letter-spacing: .18em; color: #f0c981; font-size: 11px; display: block; margin-bottom: 8px; }
  .cover h1 { margin: 0 0 8px; font-size: 30px; }
  .cover p { margin: 4px 0; color: #d5dfea; font-size: 14px; }
  .warn { background: #fff4df; border: 1px solid #d9ab59; color: #6c4610; border-radius: 10px; padding: 12px 14px; font-size: 13px; margin-bottom: 22px; }
  .toc { background: #fffdf7; border: 1px solid #e1d4be; border-radius: 12px; padding: 18px 22px; margin-bottom: 24px; }
  .toc h2 { margin: 0 0 10px; font-size: 16px; }
  .toc ol { margin: 0; padding-left: 20px; }
  .toc a { color: #7e2b24; text-decoration: none; }
  .letter-card { background: #fffdf7; border: 1px solid #ded0b8; border-radius: 14px; padding: 24px; margin-bottom: 18px; page-break-inside: avoid; }
  .letter-card header { display: flex; justify-content: space-between; font-size: 12px; color: #7a6653; margin-bottom: 8px; }
  .letter-card h3 { margin: 0 0 12px; font-size: 19px; color: #362419; }
  .prose { white-space: pre-wrap; word-break: break-word; font-size: 15px; }
  .media { margin-top: 14px; padding-top: 12px; border-top: 1px dashed #d7c7ae; display: flex; flex-wrap: wrap; gap: 12px; }
  .att img { max-width: 100%; max-height: 280px; border-radius: 8px; }
  footer { text-align: center; font-size: 12px; color: #7a6a58; margin-top: 32px; }
  @media print {
    body { background: #fff; }
    .wrap { padding: 0; max-width: none; }
    .cover { -webkit-print-color-adjust: exact; print-color-adjust: exact; page-break-after: always; }
    .letter-card { break-inside: avoid; box-shadow: none; }
  }
</style>
</head>
<body>
<div class="wrap">
  <section class="cover">
    <small>EVERPINE · 冬枝离线纪念册 · ${book.year}</small>
    ${book.cover?.startsWith('data:image/jpeg;base64,') ? '<img alt="冬日封面" style="width:100%;max-height:62vh;object-fit:contain" src="'+esc(book.cover)+'">':''}
    <h1>${esc(book.title)}</h1>
    <p>${esc(book.greeting || 'A little warmth, privately shared.')}</p>
    <p>共收录 ${book.wishes.length} 封冬日祝福 · 导出于 ${esc(book.exportedAt)}</p>
  </section>
  <div class="warn">隐私提醒：本离线纪念册为明文 HTML，不再受原有端到端加密保护，请妥善保存文件。无需联网，不依赖任何外部服务器或字体。</div>
  <nav class="toc"><h2>目录与时间轴</h2><ol>${toc}</ol></nav>
  ${cards || '<p>暂无可导出的祝福。</p>'}
  <footer>Everpine（冬枝）· 这是保存在你设备上的副本，请妥善保管。</footer>
</div>
</body>
</html>`
}

/**
 * Generates a password-protected offline HTML keepsake using PBKDF2-SHA-256 (600,000 iterations)
 * + AES-256-GCM. The passphrase is NEVER written into the exported HTML.
 */
export async function buildEncryptedOfflineHtml(book: KeepsakeBook, passphrase: string): Promise<string> {
  if (!passphrase || passphrase.length < 6) {
    throw new Error('请设置至少 6 位数的保护密码')
  }
  const plainHtml = buildOfflineHtml(book)
  const enc = new TextEncoder()
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const baseKey = await crypto.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveKey'])
  const aesKey = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 600000, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt']
  )
  const cipherBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aesKey, enc.encode(plainHtml))

  const toB64 = (arr: Uint8Array) => {
    let s = ''
    for (let i = 0; i < arr.length; i += 8192) s += String.fromCharCode(...arr.subarray(i, i + 8192))
    return btoa(s)
  }

  const payload = JSON.stringify({
    v: 1,
    kdf: 'PBKDF2-SHA256',
    iterations: 600000,
    cipher: 'AES-256-GCM',
    salt: toB64(salt),
    iv: toB64(iv),
    ct: toB64(new Uint8Array(cipherBuf)),
  })

  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>冬枝 · 加密离线纪念册</title>
<style>
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #0e1929; color: #f6efe2; font-family: system-ui, sans-serif; padding: 20px; }
  .box { width: 100%; max-width: 420px; background: #162438; border: 1px solid rgba(246,206,134,.3); border-radius: 16px; padding: 26px; }
  h1 { font-size: 20px; margin: 0 0 8px; color: #fbe6be; }
  p { font-size: 13px; color: #c4d1e0; line-height: 1.6; }
  input { width: 100%; box-sizing: border-box; padding: 10px 12px; border-radius: 8px; border: 1px solid rgba(255,255,255,.22); background: #0b1422; color: #fff; font-size: 14px; margin: 10px 0; }
  button { width: 100%; padding: 11px; border-radius: 8px; border: none; background: #b83b2f; color: #fff; font-size: 14px; font-weight: 600; cursor: pointer; }
  .err { color: #ff9c92; font-size: 12px; min-height: 18px; margin-top: 8px; }
</style>
</head>
<body>
<div class="box" id="lock">
  <h1>Everpine 加密离线纪念册</h1>
  <p>使用 PBKDF2-SHA-256（600,000 次迭代）+ AES-256-GCM 离线加密。密码未保存在文件中，遗忘后无法找回。</p>
  <input id="pwd" type="password" placeholder="输入纪念册保护密码" autocomplete="off">
  <button id="go" type="button">本地解密并阅读</button>
  <div class="err" id="err"></div>
</div>
<script id="ep-payload" type="application/json">${payload}</script>
<script>
document.getElementById('go').onclick = async function () {
  var err = document.getElementById('err');
  err.textContent = '';
  try {
    var pwd = document.getElementById('pwd').value;
    if (!pwd) { err.textContent = '请输入密码'; return; }
    var data = JSON.parse(document.getElementById('ep-payload').textContent);
    var b64 = function (s) {
      var r = atob(s), a = new Uint8Array(r.length);
      for (var i = 0; i < r.length; i++) a[i] = r.charCodeAt(i);
      return a;
    };
    var base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pwd), 'PBKDF2', false, ['deriveKey']);
    var key = await crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt: b64(data.salt), iterations: data.iterations, hash: 'SHA-256' },
      base,
      { name: 'AES-GCM', length: 256 },
      false,
      ['decrypt']
    );
    var plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(data.iv) }, key, b64(data.ct));
    var html = new TextDecoder().decode(plain);
    document.open();
    document.write(html);
    document.close();
  } catch (e) {
    err.textContent = '密码错误或文件已损坏，无法解密。';
  }
};
</script>
</body>
</html>`
}

/** Zero-dependency Store-Mode CRC32 ZIP creator for packaging offline keepsake bundles. */
export function buildZipBlob(files: Array<{ name: string; content: string | Uint8Array }>): Blob {
  const enc = new TextEncoder()
  const crcTable = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1)
    crcTable[n] = c >>> 0
  }
  const crc32 = (buf: Uint8Array) => {
    let c = 0xffffffff
    for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
    return (c ^ 0xffffffff) >>> 0
  }

  const localParts: Uint8Array[] = []
  const centralParts: Uint8Array[] = []
  let offset = 0

  for (const f of files) {
    const nameBytes = enc.encode(f.name)
    const dataBytes = typeof f.content === 'string' ? enc.encode(f.content) : f.content
    const crc = crc32(dataBytes)

    const lh = new DataView(new ArrayBuffer(30))
    lh.setUint32(0, 0x04034b50, true)
    lh.setUint16(4, 20, true)
    lh.setUint16(6, 0x0800, true) // UTF-8 filename flag
    lh.setUint16(8, 0, true) // STORE
    lh.setUint32(14, crc, true)
    lh.setUint32(18, dataBytes.length, true)
    lh.setUint32(22, dataBytes.length, true)
    lh.setUint16(26, nameBytes.length, true)

    localParts.push(new Uint8Array(lh.buffer), nameBytes, dataBytes)

    const ch = new DataView(new ArrayBuffer(46))
    ch.setUint32(0, 0x02014b50, true)
    ch.setUint16(4, 20, true)
    ch.setUint16(6, 20, true)
    ch.setUint16(8, 0x0800, true)
    ch.setUint16(10, 0, true)
    ch.setUint32(16, crc, true)
    ch.setUint32(20, dataBytes.length, true)
    ch.setUint32(24, dataBytes.length, true)
    ch.setUint16(28, nameBytes.length, true)
    ch.setUint32(42, offset, true)

    centralParts.push(new Uint8Array(ch.buffer), nameBytes)
    offset += 30 + nameBytes.length + dataBytes.length
  }

  const centralSize = centralParts.reduce((s, b) => s + b.length, 0)
  const eocd = new DataView(new ArrayBuffer(22))
  eocd.setUint32(0, 0x06054b50, true)
  eocd.setUint16(8, files.length, true)
  eocd.setUint16(10, files.length, true)
  eocd.setUint32(12, centralSize, true)
  eocd.setUint32(16, offset, true)

  const parts: BlobPart[] = [
    ...localParts.map(u => new Uint8Array(u)),
    ...centralParts.map(u => new Uint8Array(u)),
    new Uint8Array(eocd.buffer),
  ]
  return new Blob(parts, { type: 'application/zip' })
}

export function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 4000)
}

export function openPrintPdfKeepsake(book: KeepsakeBook) {
  const html = buildOfflineHtml(book)
  const w = window.open('', '_blank')
  if (!w) {
    // Fallback download if popup blocked
    triggerDownload(new Blob([html], { type: 'text/html;charset=utf-8' }), `Everpine-打印版纪念册-${book.year}.html`)
    return
  }
  w.document.open()
  w.document.write(html)
  w.document.close()
  w.setTimeout(() => w.print(), 350)
}
