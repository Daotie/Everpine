<script setup lang="ts">
import { onMounted, ref } from 'vue'
import NewYearObservatory from './NewYearObservatory.vue'
import { request, RequestError } from '../api'
import type { FireworkDesign, FireworkEffect, FireworkShape } from './fireworks'
import { t, locale } from '../i18n'
import { downloadNewYearReview } from './review'

type StoredFirework = { id:string; design: { color:string; shape:string; type?:string; size:number; effect:string; x:number; y:number; z?:number; seed:number; text?:string|null }; content?:string|null; author?:string|null; private?:boolean; messageUnlocked?:boolean; createdAt?:number; launched?:boolean }
const props = defineProps<{ share: string }>()
const emit = defineEmits<{ home: []; create: [] }>()
const fireworks = ref<FireworkDesign[]>([])
const reviewRows = ref<StoredFirework[]>([])
const loading = ref(true)
const error = ref('')
const saving = ref(false)
const savedCount = ref(0)
const notice = ref('')
const reportDialog = ref<HTMLDialogElement>()
const selectedReportId = ref('')
const reportCategory = ref('other')
const reportNote = ref('')
const includeReportText = ref(false)
const reporting = ref(false)
const reportStatus = ref('')
const reportCategories = ['spam', 'harassment', 'abusive', 'privacy', 'explicit_porn', 'gambling', 'drugs', 'scam_fraud', 'external_link', 'other']
const reportableRows = () => reviewRows.value.filter(row => row.launched !== false)
const canAttachReportText = () => {
  const row = reportRows.value.find(item => item.id === selectedReportId.value)
  return !!row && !row.private && row.messageUnlocked !== false && !!row.content
}
const statusCopy: Record<number, string> = {
  403: 'newYearErrorForbidden', 404: 'newYearErrorNotFound', 409: 'newYearErrorConflict',
  413: 'newYearErrorTooLarge', 422: 'newYearErrorInvalid', 423: 'newYearErrorLocked',
  429: 'newYearErrorRateLimited',
}
function localizedError(e: unknown): string {
  if (e instanceof RequestError) {
    const key = statusCopy[e.status]
    if (key) return t(key as any)
    return t(e.status >= 500 ? 'saveFireworkFailed' : 'newYearErrorNetwork')
  }
  return t('newYearErrorNetwork')
}
const hasShare = () => Boolean(props.share)
const shapeToClient: Record<string, FireworkShape> = { weeping: 'willow', digits: 'number', chrysanthemum: 'chrysanthemum', ring: 'ring', heart: 'heart', star: 'star', text: 'text' }
const effectToClient: Record<string, FireworkEffect> = { glow: 'glitter', trail: 'gold-tail', shimmer: 'crackle', smoke: 'glitter' }
function fromStored(row: StoredFirework): FireworkDesign {
  const d = row.design
  return { id: row.id, seed: Number(d.seed), shape: shapeToClient[d.shape] || 'chrysanthemum', glyph: d.text || undefined, color: d.color, size: Math.max(.6, Math.min(1.6, Number(d.size) / 2)), effect: effectToClient[d.effect] || 'glitter', x: (Number(d.x) + 1) / 2, y: Number(d.y) }
}
function toStored(design: FireworkDesign) {
  const shape: Record<FireworkShape, string> = { chrysanthemum: 'chrysanthemum', willow: 'weeping', ring: 'ring', heart: 'heart', star: 'star', number: 'digits', text: 'text' }
  const effect: Record<FireworkEffect, string> = { glitter: 'glow', 'gold-tail': 'trail', crackle: 'shimmer' }
  return { color: design.color, shape: shape[design.shape], type: 'burst', size: Math.max(1, Math.min(3, Math.round(design.size * 2))), effect: effect[design.effect], x: design.x * 2 - 1, y: design.y, z: 0, seed: design.seed, text: design.glyph || null }
}
function exportReview() {
  downloadNewYearReview(reviewRows.value.map(row => ({ id: row.id, author: row.author, content: row.content, design: row.design, createdAt: row.createdAt })), locale.value)
}
const reportRows = ref<StoredFirework[]>([])
function openReport() {
  reportRows.value = reportableRows()
  if (!reportRows.value.length) return
  selectedReportId.value = reportRows.value[0].id
  reportCategory.value = 'other'
  reportNote.value = ''
  includeReportText.value = false
  reportStatus.value = ''
  reportDialog.value?.showModal()
}
async function submitReport() {
  if (reporting.value || !selectedReportId.value) return
  reporting.value = true
  reportStatus.value = ''
  try {
    await request('new-year/2027/space/' + props.share + '/fireworks/' + selectedReportId.value + '/report', 'POST', {
      category: reportCategory.value,
      note: reportNote.value.trim() || null,
      includePlaintext: includeReportText.value && canAttachReportText(),
    })
    reportStatus.value = t('newYearReportSubmitted')
  } catch (e) {
    reportStatus.value = localizedError(e)
  } finally {
    reporting.value = false
  }
}
async function load() {
  loading.value = true
  error.value = ''
  try {
    const allRows: StoredFirework[] = []
    let page = 1
    while (page <= 20) {
      const data = await request<{ fireworks: StoredFirework[]; hasMore?: boolean; page?: number }>('new-year/2027/space/' + props.share + '?page=' + page)
      allRows.push(...data.fireworks)
      if (!data.hasMore) break
      page++
    }
    reviewRows.value = allRows.filter(row => row.launched !== false)
    fireworks.value = reviewRows.value.map(fromStored)
  } catch (e) { error.value = localizedError(e) }
  finally { loading.value = false }
}
async function place(design: FireworkDesign, message: string) {
  if (saving.value) return
  saving.value = true
  notice.value = ''
  try {
    const created = await request<StoredFirework>('new-year/2027/space/' + props.share + '/fireworks', 'POST', { design: toStored(design), author: null, private: false, content: message, mode: 'formal' })
    savedCount.value++
    reviewRows.value = [...reviewRows.value, created]
    fireworks.value = [...fireworks.value, fromStored(created)]
  } catch (e) {
    notice.value = localizedError(e)
  }
  finally { saving.value = false }
}
onMounted(() => { if (props.share) void load(); else loading.value = false })
</script>

<template>
  <main class="newyear-page">
    <header class="newyear-page-head">
      <button type="button" class="back" @click="emit('home')">← {{ t('goHome') }}</button>
      <div class="page-title"><span>EVERPINE · 2027</span><h1>{{ t('newYear') }}</h1><p>{{ t('newYearPageHint') }}</p></div>
      <div class="page-actions"><button v-if="fireworks.length" type="button" class="review" @click="exportReview">{{ t('festivalReview') }}</button><span class="saved" aria-live="polite">{{ savedCount ? savedCount + ' ' + t('savedThisVisit') : '' }}</span></div>
    </header>
    <section v-if="!hasShare()" class="state empty"><h2>{{ t('newYear') }}</h2><p>{{ t('newYearCreateHint') }}</p><button type="button" class="create" @click="emit('create')">{{ t('plantTree') }}</button></section>
    <p v-else-if="loading" class="state">{{ t('loading') }}</p>
    <section v-else-if="error" class="state error" role="alert"><h2>{{ t('newYearLoadFailed') }}</h2><p>{{ error }}</p><button type="button" class="create" @click="load">{{ t('retry') }}</button></section>
    <template v-else>
      <NewYearObservatory :fireworks="fireworks" :saving="saving" :save-version="savedCount" :notice="notice" @place="place" @close="emit('home')" />
      <div v-if="fireworks.length" class="report-actions"><button type="button" @click="openReport">{{ t('reportFirework') }}</button></div>
      <dialog ref="reportDialog" class="report-dialog" :aria-label="t('reportFirework')">
        <form method="dialog" class="report-close"><button type="submit" :aria-label="t('closeReportDialog')">×</button></form>
        <h2>{{ t('reportFirework') }}</h2>
        <p>{{ t('newYearReportPrivacyHint') }}</p>
        <label>{{ t('reportedFirework') }}<select v-model="selectedReportId" @change="includeReportText=false"><option v-for="(row,index) in reportRows" :key="row.id" :value="row.id">{{ t('fireworkCountLabel') }} {{ index + 1 }}</option></select></label>
        <label>{{ t('reportCategory') }}<select v-model="reportCategory"><option v-for="category in reportCategories" :key="category" :value="category">{{ t(('reportCategory_' + category) as any) }}</option></select></label>
        <label>{{ t('reportNote') }}<textarea v-model="reportNote" maxlength="500" rows="3"></textarea></label>
        <label v-if="canAttachReportText()" class="report-consent"><input v-model="includeReportText" type="checkbox">{{ t('newYearReportIncludeTextConsent') }}</label>
        <p v-if="reportStatus" role="status" class="report-status">{{ reportStatus }}</p>
        <button type="button" class="report-submit" :disabled="reporting" @click="submitReport">{{ reporting ? t('savingFirework') : t('submitReport') }}</button>
      </dialog>
    </template>
  </main>
</template>

<style scoped>
.newyear-page{min-height:100dvh;padding:18px clamp(12px,3vw,40px);background:#061124;color:#f8f1df}.newyear-page-head{max-width:1240px;margin:0 auto 14px;display:grid;grid-template-columns:1fr auto 1fr;align-items:start;gap:18px}.newyear-page-head>.page-title{text-align:center}.newyear-page-head span{color:#8fcee9;font-size:11px;letter-spacing:.15em}.newyear-page-head h1{margin:5px 0 2px;font-size:clamp(24px,4vw,40px);font-weight:500}.newyear-page-head p{margin:0;color:#a9bfd2;font-size:13px}.back,.create{justify-self:start;border:1px solid #91bdd644;background:#0c2440;color:#e9f1f5;border-radius:9px;padding:9px 12px;cursor:pointer}.create{justify-self:center;border-color:#ffe4a399;background:#e9ae63;color:#1b2530;font-weight:700}.back:focus-visible,.create:focus-visible{outline:3px solid #ffdb85;outline-offset:3px}.page-actions{justify-self:end;display:flex;align-items:center;gap:8px}.review{border:1px solid #91bdd644;background:#0c2440;color:#e9f1f5;border-radius:9px;padding:8px 10px;cursor:pointer}.review:focus-visible{outline:3px solid #ffdb85;outline-offset:3px}.saved{justify-self:end;color:#a1e2bf;font-size:12px;padding-top:10px}.state{max-width:1240px;margin:20vh auto;text-align:center;color:#b7c9d8}.state.error{color:#ffb2a5}.state h2{font-size:clamp(20px,3vw,30px)}.state p{max-width:52ch;margin:12px auto 18px;line-height:1.7}@media(max-width:680px){.newyear-page-head{grid-template-columns:1fr auto}.newyear-page-head>.page-title{grid-column:1/-1;grid-row:1;order:-1}.newyear-page-head>.back{grid-column:1;grid-row:2}.newyear-page-head>.page-actions{grid-column:2;grid-row:2}.saved{padding-top:9px}}
.report-actions{max-width:1240px;margin:10px auto 0;text-align:right}.report-actions button,.report-submit{border:1px solid #9ac8e566;border-radius:10px;background:#102643;color:#f4f1df;padding:10px 14px;cursor:pointer;min-height:42px}.report-dialog{width:min(480px,calc(100vw - 32px));max-height:calc(100dvh - 32px);overflow:auto;box-sizing:border-box;border:1px solid #9ac8e566;border-radius:18px;background:#071a2e;color:#f8f1df;padding:22px;box-shadow:0 24px 70px #000b}.report-dialog::backdrop{background:#020817bb;backdrop-filter:blur(3px)}.report-dialog h2{margin:0 35px 8px 0}.report-dialog p{color:#b6cada;line-height:1.55}.report-dialog>label{display:grid;gap:7px;margin:14px 0;color:#d3dfeb;font-size:14px}.report-dialog select,.report-dialog textarea{width:100%;box-sizing:border-box;border:1px solid #9ac8e566;border-radius:9px;padding:10px;background:#102643;color:#f8f1df;font:inherit}.report-dialog .report-consent{display:flex;align-items:flex-start;gap:9px;line-height:1.45}.report-consent input{margin-top:3px}.report-close{position:absolute;right:12px;top:12px}.report-close button{width:36px;height:36px;border:0;border-radius:50%;background:#173551;color:#fff;font-size:24px;cursor:pointer}.report-submit{width:100%;background:#dfad67;color:#182330;font-weight:700}.report-submit:disabled{opacity:.6}.report-status{color:#a5e5bf!important}
</style>
