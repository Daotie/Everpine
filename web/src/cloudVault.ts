// The server indexes SHA-256(locator). Neither locator nor the WebAuthn credential ID
// can decrypt an envelope. The PRF is a local key source, not a server-side login.
const utf = (value:string) => new TextEncoder().encode(value)
const random = (length:number) => crypto.getRandomValues(new Uint8Array(length))
const hex = (b:Uint8Array) => Array.from(b, n=>n.toString(16).padStart(2,'0')).join('')
const pack = (b:Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=/g,'')
const ns='Everpine/anonymous-cloud/v1/'
const empty = new Uint8Array(32)
const invalid='恢复材料不匹配，或备份已损坏。请改用其他恢复方式。'
const ep1=/^EP1\.[a-f0-9-]{36}\.[a-f0-9]{64}\.[A-Za-z0-9+/=]{120,256}$/
export type CloudKind='code'|'passkey'
export type CloudGate='mail'|'wechat'|null
export type VaultKeys={kind:CloudKind;locator:string;locatorHash:string;key:CryptoKey}
export type CloudBox={revision:string;gate:CloudGate;envelope:string}

async function derive(kind:CloudKind, source:Uint8Array<ArrayBuffer>):Promise<VaultKeys>{
  try {
    const base=await crypto.subtle.importKey('raw',source,'HKDF',false,['deriveKey','deriveBits'])
    const params=(name:string)=>({name:'HKDF',hash:'SHA-256',salt:empty,info:utf(ns+kind+'/'+name)})
    const locator=hex(new Uint8Array(await crypto.subtle.deriveBits(params('lookup'),base,256)))
    const locatorHash=hex(new Uint8Array(await crypto.subtle.digest('SHA-256',utf(locator))))
    const key=await crypto.subtle.deriveKey(params('encryption'),base,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
    return {kind,locator,locatorHash,key}
  }finally{source.fill(0)}
}

export function newCloudCode(){
  return 'EPC3-'+hex(random(24)).toUpperCase().match(/.{8}/g)!.join('-')
}

export async function fromCloudCode(code:string,password:string){
  const match=/^EPC3([A-F0-9]{48})$/.exec(code.replace(/[\s-]/g,'').toUpperCase())
  if(!match)throw Error('请填写以 EPC3 开头的完整云恢复码。')
  if(password.length>128 || !password.trim())throw Error('请输入备份时设置的独立口令。')
  // The random 192-bit recovery code is never uploaded, even as the KDF salt.
  const salt=utf(ns+'password/'+match[1])
  const bytes=utf(password)
  try {
    const base=await crypto.subtle.importKey('raw',bytes,'PBKDF2',false,['deriveBits'])
    const root=await crypto.subtle.deriveBits({name:'PBKDF2',salt,hash:'SHA-256',iterations:600000},base,256)
    return await derive('code',new Uint8Array(root))
  }finally{bytes.fill(0);salt.fill(0)}
}

const context=(keys:VaultKeys,revision:string,gate:CloudGate)=>
  utf(JSON.stringify([ns,keys.kind,keys.locatorHash,revision,gate]))

export async function cloudSeal(keys:VaultKeys,text:string,gate:CloudGate){
  if(!ep1.test(text))throw Error('请在保存原树主密钥的设备上备份。')
  const revision=hex(random(16))
  const iv=random(12)
  const data=new Uint8Array(384)
  data.set(utf(text))
  try{
    const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:context(keys,revision,gate)},keys.key,data)
    return {kind:keys.kind,revision,gate,locatorHash:keys.locatorHash,envelope:pack(new Uint8Array([...iv,...new Uint8Array(cipher)]))}
  }finally{data.fill(0)}
}

export async function cloudOpen(keys:VaultKeys,{revision,gate,envelope}:CloudBox){
  if(!/^[a-f0-9]{32}$/.test(revision)||!/^[a-zA-Z0-9_-]{549}[AQgw]$/.test(envelope)
      || (gate!==null&&gate!=='mail'&&gate!=='wechat'))throw Error(invalid)
  try{
    const cipher=Uint8Array.from(atob(envelope.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))
    const data=new Uint8Array(await crypto.subtle.decrypt({
      name:'AES-GCM',iv:cipher.subarray(0,12),additionalData:context(keys,revision,gate),
    },keys.key,cipher.subarray(12)))
    try{
      const text=new TextDecoder('utf-8',{fatal:true}).decode(data).replace(/\0+$/,'')
      if(!ep1.test(text))throw Error(invalid)
      return text
    }finally{data.fill(0)}
  }catch{throw Error(invalid)}
}

export async function passkeySupported(){
  if(!window.isSecureContext || !window.PublicKeyCredential || !navigator.credentials?.create ||
     !navigator.credentials.get || window.top!==window.self)return false
  try {
    const caps=await PublicKeyCredential.getClientCapabilities?.()
    return caps?.['extension:prf']===true
  }catch{return false}
}

const unavailable='此通行密钥不支持加密恢复。请改用恢复码或本机恢复卡。'
export async function fromPasskey(register:boolean,signal:AbortSignal){
  let created:PublicKeyCredential|undefined
  if(register){
    // Use a fresh, pseudonymous, discoverable credential per slot. The OS may sync it.
    const label='冬枝备份 '+hex(random(4))
    const credential=await navigator.credentials.create({signal,publicKey:{
      rp:{name:'冬枝 Everpine',id:location.hostname},
      user:{id:random(32),name:label,displayName:label},
      challenge:random(32),timeout:90000,attestation:'none',
      pubKeyCredParams:[{type:'public-key',alg:-7},{type:'public-key',alg:-257}],
      authenticatorSelection:{residentKey:'required',requireResidentKey:true,userVerification:'required'},
      extensions:{prf:{}},
    }})
    if(!(credential instanceof PublicKeyCredential) || credential.getClientExtensionResults().prf?.enabled!==true)
      throw Error(unavailable)
    created=credential
  }
  // Confirm that the same key can be used before replacing any existing cloud slot.
  const result=await navigator.credentials.get({signal,publicKey:{
    challenge:random(32),rpId:location.hostname,timeout:90000,userVerification:'required',
    ...(created?{allowCredentials:[{type:'public-key' as const,id:created.rawId}]}:{}),
    extensions:{prf:{eval:{first:utf(ns+'local-prf')}}},
  }})
  if(!(result instanceof PublicKeyCredential) || (created && result.id!==created.id))throw Error(unavailable)
  const first=result.getClientExtensionResults().prf?.results?.first
  if(!first || first.byteLength!==32)throw Error(unavailable)
  const data=ArrayBuffer.isView(first)
    ? new Uint8Array(first.buffer,first.byteOffset,first.byteLength) : new Uint8Array(first)
  try{return await derive('passkey',new Uint8Array(data))}
  finally{data.fill(0)}
}
