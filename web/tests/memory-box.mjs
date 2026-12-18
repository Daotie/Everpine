import {strict as assert} from 'node:assert'
import {generate} from '../src/keys.ts'
import {sealMemory,openMemory} from '../src/memoryBox.ts'
import {combineDrafts,sameDraft} from '../src/memoryDrafts.ts'

const owner={tree:crypto.randomUUID(),...await generate()}
const other=await generate()
const data={receipts:[{senderToken:other.token}],drafts:[{text:'冬天的第一场雪 ⛄️ 🌲'}]}
const {revision,envelope}=await sealMemory(owner,data)
assert(!envelope.includes(other.token))
assert.equal(Buffer.from(envelope,'base64url').length,4096+28)
assert.deepEqual(await openMemory(owner,revision,envelope),data)
assert.notEqual((await sealMemory(owner,data)).revision,revision)
for(const changed of [{token:other.token},{secret:other.secret},{tree:crypto.randomUUID()}])
  await assert.rejects(openMemory({...owner,...changed},revision,envelope))
await assert.rejects(sealMemory({...owner,secret:''},data))
await assert.rejects(openMemory(owner,'a'.repeat(32),envelope))
await assert.rejects(openMemory(owner,revision,envelope.slice(0,30)+(envelope[30]==='B'?'A':'B')+envelope.slice(31)))
await assert.rejects(openMemory(owner,revision,envelope.slice(0,-2)))
await assert.rejects(openMemory(owner,revision,envelope+'='))
for(const n of [4090,4091,384*4096-6]){
  const x='x'.repeat(n)
  const stored=await sealMemory(owner,x)
  assert.equal(await openMemory(owner,stored.revision,stored.envelope),x)
  assert(stored.envelope.length<=2097190)
}
await assert.rejects(sealMemory(owner,'x'.repeat(384*4096-5)))
const a={id:'draft-a',treeShare:'a'.repeat(32),text:'窗外下雪了',updatedAt:123}
const b={...a,text:'湖边结冰了',updatedAt:124}
const first=await combineDrafts([a],[b])
assert.equal(first.copies,1)
assert.deepEqual(first.drafts.map(d=>d.text),[a.text,b.text])
let box=first.drafts
for(let i=0;i<8;i++){
  const merged=await combineDrafts([i%2?a:b],box)
  assert.deepEqual(merged.drafts.map(d=>d.text).sort(),[a.text,b.text].sort())
  box=merged.drafts
}
assert.equal((await combineDrafts(first.drafts,box)).additions.length,0)
assert(sameDraft({a:1,b:[2,3]},{b:[2,3],a:1}))
assert(!sameDraft({body:'a'},{body:'b'}))
console.log('Memory encryption, size boundaries, owner isolation and repeated cross-device merges passed.')
