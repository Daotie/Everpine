import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {keyText,generate} from '../src/keys.ts'
import {fromCloudCode,newCloudCode,cloudSeal,cloudOpen,fromPasskey,passkeySupported} from '../src/cloudVault.ts'

const key=await generate()
const card=keyText({...key,tree:randomUUID()})
const code=newCloudCode()
const pass='one testing pass '+randomUUID()
const keys=await fromCloudCode(code,pass)
const other=await fromCloudCode(code,pass+'2')
assert.notEqual(keys.locator,other.locator)
const payload=await cloudSeal(keys,card,'mail')
assert.equal(payload.envelope.length,550)
assert.match(payload.envelope,/^[a-zA-Z0-9_-]{549}[AQgw]$/)
for(const val of [card,pass,code,key.secret,key.token,keys.locator])assert(!JSON.stringify(payload).includes(val))
const restored=await fromCloudCode(code.toLowerCase(),pass)
assert.equal(await cloudOpen(restored,payload),card)
await assert.rejects(cloudOpen(other,payload))
await assert.rejects(cloudOpen(restored,{...payload,revision:'a'.repeat(32)}))
await assert.rejects(cloudOpen(restored,{...payload,gate:null}))
await assert.rejects(cloudOpen(restored,{...payload,envelope:payload.envelope.slice(1)}))
await assert.rejects(cloudOpen(restored,{...payload,envelope:'A'.repeat(550)}))
assert.equal((await cloudSeal(keys,card,'mail')).envelope===payload.envelope,false)
assert.equal(await cloudOpen(keys,await cloudSeal(keys,card,null)),card)
console.log('Cloud vault encryption, independent lookup proof, fixed-length encoding and authenticated metadata passed')

// Contract tests for browsers reporting WebAuthn PRF. A real authenticator still
// needs separate device testing. No production WebAuthn state is read or written.
const bytes=crypto.getRandomValues(new Uint8Array(32))
let support=true
class Credential {
  id='fixture-only'
  rawId=Uint8Array.of(42).buffer
  static async getClientCapabilities(){return {'extension:prf':support}}
  getClientExtensionResults(){
    return {prf:{enabled:support,results:support?{first:bytes.slice().buffer}:undefined}}
  }
}
globalThis.PublicKeyCredential=Credential
globalThis.window={isSecureContext:true,PublicKeyCredential:Credential}
globalThis.location={hostname:'localhost'}
Object.defineProperty(navigator,'credentials',{value:{
  async create({publicKey}){
    assert.equal(publicKey.authenticatorSelection.userVerification,'required')
    assert.equal(publicKey.authenticatorSelection.residentKey,'required')
    return new Credential()
  },
  async get({publicKey}){
    assert.equal(publicKey.userVerification,'required')
    assert(publicKey.extensions.prf.eval.first.byteLength>0)
    return new Credential()
  },
}})
const signal=new AbortController().signal
assert(await passkeySupported())
const prf=await fromPasskey(true,signal)
const box=await cloudSeal(prf,card,'wechat')
assert.equal(await cloudOpen(await fromPasskey(false,signal),box),card)
bytes[0]^=255
await assert.rejects(cloudOpen(await fromPasskey(false,signal),box))
support=false
assert.equal(await passkeySupported(),false)
await assert.rejects(fromPasskey(true,signal))
await assert.rejects(fromPasskey(false,signal))
console.log('WebAuthn PRF contract, wrong credential and unsupported-browser handling passed (test double)')
