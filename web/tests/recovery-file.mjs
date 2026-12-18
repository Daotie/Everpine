import assert from 'node:assert/strict'
import {generate, checkKeys, keyText, parseKey} from '../src/keys.ts'
import {lockCard, unlockCard, readCard, maxCardBytes} from '../src/recoveryFile.ts'

const pair = await generate()
const tree = {id:crypto.randomUUID(), publicKey:pair.publicKey}
const credentials = {tree:tree.id, secret:pair.secret, token:pair.token}
const raw = keyText(credentials)
const pass = '一场安静的十二月初雪 ' + crypto.randomUUID()
const card = await lockCard(raw, pass)
const next = await lockCard(raw, pass)
assert.notEqual(card, next)
for (const sensitive of [tree.id, pair.secret, pair.token, pass]) assert.equal(card.includes(sensitive), false)
const file = await readCard(new Blob([card]))
assert.equal(file.encrypted, true)
const restored = parseKey(await unlockCard(file.text, pass))
await checkKeys(restored, tree)
assert.equal(keyText(restored) === raw, true)
await assert.rejects(checkKeys(restored, {...tree,publicKey:(await generate()).publicKey}))
await assert.rejects(unlockCard(card, 'wrong passphrase'), /口令/)
await assert.rejects(lockCard(raw, '太短'), /至少/)
await assert.rejects(lockCard(raw, 'x'.repeat(16)), /至少/)
await assert.rejects(unlockCard(card.replace('EPC1', 'EPC2'), pass), /格式/)
for (const index of [1,2,3]) {
  const parts = card.split('.')
  parts[index] = (parts[index][0] === 'A' ? 'B' : 'A') + parts[index].slice(1)
  await assert.rejects(unlockCard(parts.join('.'), pass), /口令/)
}
for (const legacy of [raw, '冬枝 Everpine · 树主恢复卡\r\n\r\n' + raw + '\r\n']) {
  const read = await readCard(new Blob([legacy]))
  assert.equal(read.encrypted, false)
  await checkKeys(parseKey(read.text), tree)
}
for (const invalid of ['', raw + '\n' + raw, card.slice(0, 100), 'X'.repeat(maxCardBytes+1)]) {
  await assert.rejects(readCard(new Blob([invalid])), /格式/)
}
console.log('Recovery files passed encrypted/legacy round trips, key ownership, password, tampering and size checks.')
