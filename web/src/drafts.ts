/**
 * Local multi-draft auto-save & anonymous sender receipt management.
 * Privacy invariant:
 * - Private wish drafts are NEVER synced in plaintext to the server.
 * - Sender receipts store unguessable client-generated tokens allowing pre-unseal
 *   edit/withdraw and viewing thank-you replies without registration.
 */

import { clearAutoDrafts, eraseDraft, wishCopies, writeDraft } from './autoDraft'
export interface WishDraft {
  encryptPaper?: boolean
  wrapCustom?: import('./wrapping').WrapCustom
  countMode?: import('./wishPreview').CountMode
  revealDateLocal?: string
  id: string
  treeShare: string
  treeName: string
  ornament: number
  paper: string
  wrap: string
  format: 'plain' | 'rich'
  author: string
  revealMode: 'anonymous' | 'immediate' | 'on_open' | 'scheduled'
  secret: boolean
  text: string
  updatedAt: number
}

export interface SentReceipt {
  edits?: number[]
  withdrawnAt?: number
  replies?: number
  treeId?: string
  fingerprint?: string
  hiddenPaper?: import('./stationery').StationeryId
  countMode?: import('./wishPreview').CountMode
  format?: 'plain' | 'rich'
  wishId: string
  treeShare: string
  treeName: string
  senderToken: string
  replySecret?: string
  replyPublicKey?: string
  private: boolean
  opensAt: number | null
  createdAt: number
}

const DRAFTS_KEY = 'everpine.drafts.v1'
const SENT_KEY = 'everpine.sent.v1'

// Keep the newest known state without reviving a withdrawn sender capability.
export function mergeReceipts(local:SentReceipt[],remote:SentReceipt[]){
  const rows=new Map<string,SentReceipt>()
  for(const rec of [...local,...remote]){
    if(!rec || !/^[a-f0-9-]{36}$/i.test(rec.wishId)||typeof rec.treeName!=='string'||
      !/^[a-f0-9]{32}$/i.test(rec.treeShare)||(!rec.withdrawnAt&&!/^[a-f0-9]{64}$/.test(rec.senderToken)))throw Error('寄信记录格式不完整。')
    const old=rows.get(rec.wishId)
    if(old && !old.withdrawnAt && !rec.withdrawnAt && old.senderToken!==rec.senderToken)throw Error('同一封信的凭证不一致，请保留原设备。')
    const next={...rec,...old,edits:[...new Set([...(old?.edits??[]),...(rec.edits??[])])].sort((a,b)=>a-b)}
    if(old?.replies!==undefined||rec.replies!==undefined)next.replies=Math.max(old?.replies??0,rec.replies??0)
    if(old?.withdrawnAt||rec.withdrawnAt){
      next.withdrawnAt=old?.withdrawnAt||rec.withdrawnAt
      next.senderToken=''
      delete next.replySecret
      delete next.replyPublicKey
    }
    rows.set(rec.wishId,next)
  }
  if(rows.size>60)throw Error('合并后超过 60 条寄信记录，请先整理本机记录。')
  return [...rows.values()].sort((a,b)=>b.createdAt-a.createdAt)
}

export function importReceipts(receipts:SentReceipt[]){
  const local=JSON.parse(localStorage.getItem(SENT_KEY)||'[]')
  if(!Array.isArray(local))throw Error('无法读取本机寄信记录。')
  localStorage.setItem(SENT_KEY,JSON.stringify(mergeReceipts(local,receipts)))
}

async function migrateLegacy() {
  const raw = localStorage.getItem(DRAFTS_KEY)
  if (!raw) return
  const items = JSON.parse(raw)
  if (!Array.isArray(items) || items.some(d=>typeof d?.text!=='string'||typeof d.id!=='string')) throw Error('无法读取旧草稿')
  // Never remove the only copy when IndexedDB is blocked or storage is full.
  for (const draft of items) await writeDraft('wish-copy:'+draft.id,draft)
  if (localStorage.getItem(DRAFTS_KEY)===raw) localStorage.removeItem(DRAFTS_KEY)
}
let migrating:Promise<void>|undefined
async function migrate() {
  await (migrating ??= migrateLegacy().finally(()=>{migrating=undefined}))
}
export async function listDrafts(treeShare?: string): Promise<WishDraft[]> {
  try {
    await migrate()
    const items = (await wishCopies<WishDraft>()).sort((a,b)=>b.updatedAt-a.updatedAt)
    return treeShare ? items.filter(d => d.treeShare === treeShare) : items
  } catch {
    return []
  }
}

export async function saveDraft(draft: WishDraft): Promise<boolean> {
  try {
    await migrate()
    await writeDraft('wish-copy:'+draft.id, draft)
    return true
  } catch {
    return false
  }
}

export async function deleteDraft(id: string) {
  try {
    await migrate()
    await eraseDraft('wish-copy:'+id)
    return true
  } catch { return false }
}

export function listSentReceipts(): SentReceipt[] {
  try {
    const raw = JSON.parse(localStorage.getItem(SENT_KEY) || '[]')
    return Array.isArray(raw) ? raw : []
  } catch {
    return []
  }
}

export function saveSentReceipt(receipt: SentReceipt) {
  try {
    const rows = listSentReceipts()
    const existing = rows.find(r => r.wishId === receipt.wishId)
    const all = rows.filter(r => r.wishId !== receipt.wishId)
    all.unshift(existing ? mergeReceipts([receipt],[existing])[0]! : receipt)
    localStorage.setItem(SENT_KEY, JSON.stringify(all.slice(0, 60)))
  } catch { /* ignore */ }
}

export function removeSentReceipt(wishId: string) {
  try {
    const all = listSentReceipts().filter(r => r.wishId !== wishId)
    localStorage.setItem(SENT_KEY, JSON.stringify(all))
  } catch { /* ignore */ }
}

export async function clearAllLocalDrafts() {
  try {
    await migrating?.catch(()=>{})
    localStorage.removeItem(DRAFTS_KEY)
    return await clearAutoDrafts()
  } catch { return false }
}

export function clearSentReceipts() {
  try {
    localStorage.removeItem(SENT_KEY)
    return true
  } catch { return false }
}

export async function generateSenderToken(): Promise<{ token: string; hash: string }> {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  const token = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  const hash = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('')
  return { token, hash }
}
