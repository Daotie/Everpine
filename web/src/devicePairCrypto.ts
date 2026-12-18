import type {Keys} from './api'

// QR contains a one-use physical pairing nonce and an ephemeral *public* key.
// All proofs, transcript keys, and capability hashes are domain separated.
const curve = {name:'ECDH', namedCurve:'P-256'}
const utf = (s:string) => new TextEncoder().encode(s)
const rand = (size:number) => crypto.getRandomValues(new Uint8Array(size))
const hex = (b:Uint8Array) => Array.from(b,n=>n.toString(16).padStart(2,'0')).join('')
const b64 = (bytes:Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/g,'')
function unb64(value:string){
  const decoded = Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')),s=>s.charCodeAt(0))
  if(b64(decoded)!==value)throw Error('配对信息不完整。')
  return decoded
}
export const randomDeviceToken = () => hex(rand(32))
export const hashPairValue = async (value:string) => hex(new Uint8Array(await crypto.subtle.digest('SHA-256',utf(value))))
async function ephemeral(){
  const pair=await crypto.subtle.generateKey(curve,false,['deriveBits'])
  const pub=b64(new Uint8Array(await crypto.subtle.exportKey('raw',pair.publicKey)))
  return {pub,secret:pair.privateKey}
}
async function roomFor(qr:string){
  const owner=qr.startsWith('EPHOME1.')
  const parsed=/^(?:EPPAIR1|EPHOME1)\.([A-Za-z0-9_-]{43})\.([A-Za-z0-9_-]{87})$/.exec(qr)
  if(!parsed || unb64(parsed[1]).length!==32 || unb64(parsed[2])[0]!==4)
    throw Error('请扫描新设备显示的冬枝配对码。')
  const invite=await hashPairValue('Everpine/device/invite/'+qr)
  return {owner,room:await hashPairValue(invite),invite,peer:parsed[2],salt:unb64(parsed[1])}
}
export async function makeReader(owner=false){
  const {pub,secret}=await ephemeral()
  const qr=(owner?'EPHOME1.':'EPPAIR1.')+b64(rand(32))+'.'+pub
  const {room}=await roomFor(qr)
  const proof=randomDeviceToken()
  return {qr,secret,access:{room,proof},create:{room,readerHash:await hashPairValue(proof)}}
}

async function derive(qr:string,secret:CryptoKey,writer:string,isReader:boolean){
  const {owner,room,peer,salt}=await roomFor(qr)
  const other=await crypto.subtle.importKey('raw',unb64(isReader?writer:peer),curve,false,[])
  const shared=await crypto.subtle.deriveBits({name:'ECDH',public:other},secret,256)
  const base=await crypto.subtle.importKey('raw',shared,'HKDF',false,['deriveKey','deriveBits'])
  new Uint8Array(shared).fill(0)
  const aad=(owner?'Everpine/owner-transfer/v1/':'Everpine/device/v1/')+room+'/'+peer+'/'+writer
  const kdf=(label:string)=>({name:'HKDF',hash:'SHA-256',salt,info:utf(aad+'/'+label)})
  const bits=async (label:string)=>new Uint8Array(await crypto.subtle.deriveBits(kdf(label),base,256))
  const key=await crypto.subtle.deriveKey(kdf('payload'),base,{name:'AES-GCM',length:256},false,[isReader?'decrypt':'encrypt'])
  const num=new DataView((await bits('display')).buffer).getUint32(0)
  return {owner,key,aad,digits:String(num%100000000).padStart(8,'0'),offer:hex(await bits('writer')),confirmation:hex(await bits('reader'))}
}
export type PairChannel=Awaited<ReturnType<typeof derive>>
export async function makeWriter(qr:string){
  const {pub,secret}=await ephemeral()
  const {room,invite}=await roomFor(qr)
  const channel=await derive(qr,secret,pub,false)
  const proof=randomDeviceToken()
  return {channel,access:{room,proof},join:{invite,writerHash:await hashPairValue(proof),offer:pub+'.'+channel.offer}}
}

export async function readOffer(reader:Awaited<ReturnType<typeof makeReader>>,offer:string){
  if(!/^[A-Za-z0-9_-]{87}\.[a-f0-9]{64}$/.test(offer))throw Error('配对信息不完整。')
  const [writer,proof]=offer.split('.')
  const channel=await derive(reader.qr,reader.secret,writer,true)
  if(channel.offer!==proof)throw Error('两台设备的配对信息不一致，请重新扫码。')
  return channel
}

export async function sealDevice(channel:PairChannel,tree:string,secret:string){
  if(channel.owner)throw Error('请重新申请阅读授权。')
  const token=randomDeviceToken()
  return {hash:await hashPairValue(token),packet:await encryptPacket(channel,{tree,secret,token})}
}

export async function sealOwner(channel:PairChannel,keys:Keys){
  if(!channel.owner)throw Error('请在新设备上选择迁移树主身份。')
  return encryptPacket(channel,keys)
}

async function encryptPacket(channel:PairChannel,{tree,secret,token}:Keys){
  const iv=rand(12)
  const clear=utf(JSON.stringify([tree,secret,token]))
  try{
    const body=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:utf(channel.aad)},channel.key,clear)
    return b64(iv)+'.'+b64(new Uint8Array(body))
  }finally{clear.fill(0)}
}

export async function openDevice(channel:PairChannel,packet:string):Promise<Keys>{
  if(!/^[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]{360,960}$/.test(packet))throw Error('授权信息不完整。')
  const [iv,body]=packet.split('.')
  const clear=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(iv),additionalData:utf(channel.aad)},channel.key,unb64(body)))
  try{
    const [tree,secret,token]=JSON.parse(new TextDecoder().decode(clear))
    if(typeof tree!=='string'||typeof secret!=='string'||typeof token!=='string'||
      !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(tree)||
      !/^[A-Za-z0-9+/=]{120,256}$/.test(secret)||!/^[a-f0-9]{64}$/.test(token))throw Error('授权信息不完整。')
    return {tree,secret,token}
  }finally{clear.fill(0)}
}
