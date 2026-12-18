import type {Keys} from './api'
const enc=new TextEncoder()
const limit=384*4096
function encode(bytes:Uint8Array){
  let raw=''
  for(let offset=0;offset<bytes.length;offset+=8192)raw+=String.fromCharCode(...bytes.subarray(offset,offset+8192))
  return btoa(raw).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
}
function decode(text:string){
  if(text.length>2097200||!/^[a-zA-Z0-9_-]+$/.test(text))throw Error('资料格式不完整。')
  const raw=Uint8Array.from(atob(text.replaceAll('-','+').replaceAll('_','/')),s=>s.charCodeAt(0))
  if(raw.length<4124||(raw.length-28)%4096||raw.length>limit+28||encode(raw)!==text)throw Error('资料格式不完整。')
  return raw
}
async function boxKey(k:Keys,rev:string){
  if(!/^[a-f0-9]{32}$/.test(rev))throw Error('资料版本不完整。')
  if(!/^[a-f0-9-]{36}$/.test(k.tree)||!/^[a-f0-9]{64}$/.test(k.token)||!/^[A-Za-z0-9+/=]{120,256}$/.test(k.secret))
    throw Error('请先找回完整的树主密钥。')
  // An owner capability alone, or a reader's separate token and private key, is insufficient.
  const raw=enc.encode(JSON.stringify([k.secret,k.token]))
  try{
    const material=await crypto.subtle.importKey('raw',raw,'HKDF',false,['deriveKey'])
    const additionalData=enc.encode('Everpine/owner-memory/v1/'+k.tree+'/'+rev)
    const key=await crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:enc.encode(rev),info:additionalData},
      material,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
    return {key,additionalData}
  }finally{raw.fill(0)}
}
export async function sealMemory(k:Keys,value:unknown){
  const revision=crypto.randomUUID().replaceAll('-','')
  const {key,additionalData}=await boxKey(k,revision)
  const text=enc.encode(JSON.stringify(value))
  if(text.length>limit-4){text.fill(0);throw Error('资料超过 1.5 MB。请减少草稿后再同步。')}
  const plain=new Uint8Array(Math.ceil((text.length+4)/4096)*4096)
  try{
    new DataView(plain.buffer).setUint32(0,text.length)
    plain.set(text,4)
    const iv=crypto.getRandomValues(new Uint8Array(12))
    const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData},key,plain)
    const box=new Uint8Array(cipher.byteLength+12)
    box.set(iv);box.set(new Uint8Array(cipher),12)
    return {revision,envelope:encode(box)}
  }finally{plain.fill(0);text.fill(0)}
}
export async function openMemory<T>(k:Keys,revision:string,envelope:string):Promise<T>{
  const {key,additionalData}=await boxKey(k,revision)
  const box=decode(envelope)
  const plain=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:box.slice(0,12),additionalData},key,box.slice(12)))
  try{
    const n=new DataView(plain.buffer).getUint32(0)
    if(n>plain.length-4)throw Error('无法核对这份资料。')
    return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(plain.subarray(4,4+n)))
  }finally{plain.fill(0)}
}
