import assert from 'node:assert/strict'
import { generate, seal, unsealEnvelope } from '../src/keys.ts'
const pair=await generate(), tree={id:crypto.randomUUID(),publicKey:pair.publicKey,opensAt:1798113600}
const key={tree:tree.id,secret:pair.secret}
for (const n of [1, 200, 1022, 1023, 300000]) {
  const body='🎄'+'冬'.repeat(n-1)
  const paper=n===200?null:'cobalt-porcelain'
  const box=await seal(tree,null,4,body,paper,true)
  assert.equal(box.v,3)
  assert.equal(atob(box.cipher).length,16+(n<=1022?4096:n===1023?16384:1200008))
  assert.deepEqual(await unsealEnvelope(key,tree,null,4,box),{content:body,paper})
  await assert.rejects(unsealEnvelope(key,{...tree,opensAt:tree.opensAt-1},null,4,box))
  await assert.rejects(unsealEnvelope(key,tree,null,4,{...box,v:2}))
}
for(const paper of [null,'classic-christmas']){
  const box=await seal(tree,'A',1,'旧信',paper)
  assert.equal(box.v,paper?2:1)
  assert.deepEqual(await unsealEnvelope(key,tree,'A',1,box),{content:'旧信',paper})
}
console.log('EP1/2/3, padding boundaries, AAD and 300k round trips OK')
