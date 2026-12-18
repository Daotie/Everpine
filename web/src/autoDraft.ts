import { serverNow } from './api'
import { computed, onBeforeUnmount, ref, watch } from 'vue'

// Local, origin-bound drafts. A non-extractable device key protects against
// plaintext exports, not against other users of an unlocked browser or same-origin scripts.
const DB_NAME = 'everpine.local-drafts.v2'
const enc = new TextEncoder()
const dec = new TextDecoder()
const month = 30 * 86400_000
type RecordBox = { iv: Uint8Array<ArrayBuffer>; data: ArrayBuffer; expires: number }
let connection: Promise<IDBDatabase> | undefined
const open = () => connection ??= new Promise<IDBDatabase>((resolve, reject) => {
  const request = indexedDB.open(DB_NAME, 1)
  request.onupgradeneeded = () => {
    request.result.createObjectStore('device')
    request.result.createObjectStore('drafts').createIndex('expires', 'expires')
  }
  request.onsuccess = () => {
    const db = request.result
    db.onversionchange = () => { db.close(); connection = undefined }
    db.onclose = () => { connection = undefined }
    resolve(db)
  }
  request.onerror = () => reject(request.error)
}).catch(e => { connection = undefined; throw e })

async function transaction<T>(store: string, mode: IDBTransactionMode, fn: (s:IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  return new Promise((resolve,reject) => {
    const tx = db.transaction(store, mode)
    const req = fn(tx.objectStore(store))
    tx.oncomplete = () => resolve(req.result)
    tx.onabort = () => reject(tx.error)
  })
}

async function deviceKey(): Promise<CryptoKey> {
  const found = await transaction('device', 'readonly', s => s.get('key'))
  if (found) return found
  const fresh = await crypto.subtle.generateKey({ name:'AES-GCM', length:256 }, false, ['encrypt','decrypt'])
  // Recheck in a serialized transaction for simultaneous first visits in two tabs.
  const db = await open()
  return new Promise((resolve,reject) => {
    const tx = db.transaction('device','readwrite')
    const store = tx.objectStore('device')
    const read = store.get('key')
    read.onsuccess = () => { if (!read.result) store.put(fresh,'key') }
    tx.oncomplete = () => resolve(read.result || fresh)
    tx.onabort = () => reject(tx.error)
  })
}

let tail = Promise.resolve()
function serialize<T>(task:()=>Promise<T>) {
  const result = tail.then(task)
  tail = result.then(()=>{},()=>{})
  return result
}
async function address(key:string) {
  const digest = await crypto.subtle.digest('SHA-256', enc.encode('Everpine/draft/v2/' + key))
  return (key.startsWith('wish-copy:')?'wish:':'')+Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')
}
const aad = (id:string, expires:number) => enc.encode(id + '/' + expires)

async function prune() {
  const checkedAt = serverNow()*1000
  if(!checkedAt) return
  const db = await open()
  return new Promise<void>((resolve,reject) => {
    const tx = db.transaction('drafts','readwrite')
    const req = tx.objectStore('drafts').index('expires').openCursor(IDBKeyRange.upperBound(checkedAt))
    req.onsuccess = () => {
      const cursor = req.result
      if (cursor) { cursor.delete(); cursor.continue() }
    }
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error)
  })
}
async function load<T>(id:string):Promise<T|undefined> {
    const box:RecordBox|undefined = await transaction('drafts','readonly',s=>s.get(id))
    if (!box || box.expires <= serverNow()*1000) return
    const plain = await crypto.subtle.decrypt({name:'AES-GCM',iv:box.iv,additionalData:aad(id,box.expires)},await deviceKey(),box.data)
    return JSON.parse(dec.decode(plain)) as T
}
export function readDraft<T>(key:string) {
  return serialize(async () => key ? load<T>(await address(key)) : undefined)
}
export function wishCopies<T>() {
  return serialize(async () => {
    const keys = await transaction('drafts','readonly',s=>s.getAllKeys(IDBKeyRange.bound('wish:', 'wish:~')))
    const result = await Promise.all(keys.map(id=>load<T>(String(id))))
    return result.filter((d): d is NonNullable<typeof d> => d!=null)
  })
}
function saveEncrypted<T>(key:string,value:T,onlyIfAbsent:boolean,expires=(serverNow()*1000 || Date.now())+month) {
  const json = JSON.stringify(value)
  return serialize(async () => {
    if (!key || !json || !Number.isFinite(expires)) throw new Error('草稿无法保存')
    const id = await address(key)
    const iv = crypto.getRandomValues(new Uint8Array(12))
    const data = await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(id,expires)},await deviceKey(),enc.encode(json))
    const box={iv,data,expires}
    if(!onlyIfAbsent){
      await transaction('drafts','readwrite',s=>s.put(box,id))
      return true
    }
    // Another tab may have typed into the target during encryption or upload.
    // Check and insert inside one IndexedDB write transaction across tabs.
    const db=await open()
    return new Promise<boolean>((resolve,reject)=>{
      const tx=db.transaction('drafts','readwrite')
      const store=tx.objectStore('drafts')
      const check=store.get(id)
      let inserted=false
      check.onsuccess=()=>{
        if(check.result&&check.result.expires>serverNow()*1000)return
        store.put(box,id)
        inserted=true
      }
      tx.oncomplete=()=>resolve(inserted)
      tx.onabort=()=>reject(tx.error)
    })
  })
}
export function writeDraft<T>(key:string,value:T,expires?:number){
  return saveEncrypted(key,value,false,expires).then(()=>{})
}
export function insertDraft<T>(key:string,value:T){
  return saveEncrypted(key,value,true)
}
export function eraseDraft(key:string) {
  return serialize(async () => {
    if (!key) return
    const id = await address(key)
    await transaction('drafts','readwrite',s=>s.delete(id))
  })
}
export function countAutoDrafts() {
  return serialize(async () => {
    await prune()
    return transaction('drafts','readonly',s=>s.count())
  })
}
export function clearAutoDrafts() {
  window.dispatchEvent(new Event('everpine:clear-drafts'))
  return serialize(async () => {
    const db = await open()
    await new Promise<void>((resolve,reject)=>{
      const tx = db.transaction(['drafts','device'],'readwrite')
      tx.objectStore('drafts').clear()
      tx.objectStore('device').clear()
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error)
    })
    return true
  }).catch(()=>false)
}

let pruned = false
type Options<T> = { empty?:(v:T)=>boolean; enabled?:()=>boolean; expires?:()=>number|undefined }
export function useAutoDraft<T>(key:string|(()=>string), read:()=>T, apply:(v:T)=>void, options:Options<T>={}) {
  const status = ref('')
  const id = computed(()=>options.enabled && !options.enabled() ? '' : typeof key==='function'?key():key)
  let current = '', rev = 0, timer = 0, applying = false
  let pending:{id:string;value:T;rev:number;expires?:number}|undefined
  let writing:Promise<boolean> = Promise.resolve(true)
  function stop() {
    rev++
    clearTimeout(timer)
    pending = undefined
    status.value = ''
    writing = Promise.resolve(true)
  }
  function flush() {
    clearTimeout(timer)
    if (!pending) return writing
    const job = pending
    pending = undefined
    const remove = options.empty?.(job.value)
    const task = remove ? eraseDraft(job.id) : writeDraft(job.id,job.value,job.expires)
    return writing = task.then(()=>{
      if (job.rev===rev) status.value = remove ? '' : '已自动保存到本机'
      return true
    },()=>{
      if (job.rev===rev) status.value = '未能保存草稿，请先备份'
      return false
    })
  }
  async function clear() {
    stop()
    const seq = rev
    const target = id.value || current
    if (target) try { await eraseDraft(target) } catch {
      if (seq===rev) status.value = '未能删除本机草稿'
    }
  }
  watch(id,async next=>{
    void flush()
    stop()
    current = next
    if (!next) return
    if (!pruned) { pruned = true; void serialize(prune).catch(()=>{}) }
    const seq = rev
    try {
      const saved = await readDraft<T>(next)
      if (seq!==rev || next!==id.value || saved===undefined) return
      applying = true
      apply(saved)
      status.value = '已恢复本机草稿'
    } catch { if (seq===rev) status.value = '未能读取本机草稿' }
    finally { applying = false }
  },{immediate:true})
  watch(read, value=>{
    if (applying || !current || current!==id.value) return
    pending = { id:current, value:JSON.parse(JSON.stringify(value)), rev:++rev,expires:options.expires?.() }
    status.value = '正在保存…'
    clearTimeout(timer)
    timer = window.setTimeout(flush,300)
  },{deep:true,flush:'sync'})
  const hide = () => { if(document.hidden) void flush() }
  window.addEventListener('pagehide',flush)
  document.addEventListener('visibilitychange',hide)
  window.addEventListener('everpine:clear-drafts',stop)
  onBeforeUnmount(()=>{
    void flush()
    stop()
    window.removeEventListener('pagehide',flush)
    document.removeEventListener('visibilitychange',hide)
    window.removeEventListener('everpine:clear-drafts',stop)
  })
  return {status,flush,clear}
}
