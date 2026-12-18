<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { ImagePlus, Mic, Square, Pause, Play, PenTool, Sparkles, Trash2, Upload } from 'lucide-vue-next'
import HandwritingPad from './HandwritingPad.vue'
import { compressAndStripExif } from './mediaCrypto'

export interface StagedAttachment {
  localId: string
  kind: 'image' | 'handwriting' | 'audio' | 'custom_ornament'
  blob: Blob
  mime: string
  filename: string
  previewUrl: string
  durationSec?: number
  label?: string
  meta?: Record<string, any>
}

const props = defineProps<{
  items: StagedAttachment[]
  secret: boolean
  maxItems?: number
  maxAudioSec?: number
}>()

const emit = defineEmits<{
  'update:items': [items: StagedAttachment[]]
}>()

const tab = ref<'image' | 'handwriting' | 'audio' | 'ornament'>('image')
const localError = ref('')
const cropRatio = ref<'original' | '4:3' | '1:1'>('original')

// Voice recorder state
const recording = ref(false)
const paused = ref(false)
const elapsedSec = ref(0)
const recorderSupported = typeof window !== 'undefined' && typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia
const waveCanvas = ref<HTMLCanvasElement>()
let mediaRecorder: MediaRecorder | null = null
let stream: MediaStream | null = null
let audioCtx: AudioContext | null = null
let analyser: AnalyserNode | null = null
let rafId = 0
let timerId = 0
let chunks: BlobPart[] = []

// Custom ornament state
const ornShape = ref<'circle' | 'star' | 'badge'>('circle')
const ornTint = ref('#c93b2b')

function pushItem(item: StagedAttachment) {
  const limit = props.maxItems ?? 10
  if (props.items.length >= limit) {
    localError.value = `单条祝福最多附带 ${limit} 个附件`
    return
  }
  localError.value = ''
  emit('update:items', [...props.items, item])
}

function removeItem(localId: string) {
  const target = props.items.find(i => i.localId === localId)
  if (target) URL.revokeObjectURL(target.previewUrl)
  emit('update:items', props.items.filter(i => i.localId !== localId))
}

async function onPickImages(e: Event) {
  const input = e.target as HTMLInputElement
  const files = Array.from(input.files || [])
  input.value = ''
  localError.value = ''
  for (const f of files) {
    try {
      const processed = await compressAndStripExif(f, 1600, 0.85)
      let finalBlob = processed.blob
      if (cropRatio.value !== 'original') {
        finalBlob = await applyCrop(processed.blob, cropRatio.value, processed.mime)
      }
      if (finalBlob.size > 10 * 1048576) {
        localError.value = '单张图片超过 10MB 限制'
        continue
      }
      pushItem({
        localId: 'img-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
        kind: 'image',
        blob: finalBlob,
        mime: processed.mime,
        filename: 'photo.' + (processed.mime === 'image/png' ? 'png' : 'jpg'),
        previewUrl: URL.createObjectURL(finalBlob),
        label: f.name.slice(0, 32),
        meta: { exifStripped: true, crop: cropRatio.value },
      })
    } catch (err) {
      localError.value = err instanceof Error ? err.message : '图片处理失败'
    }
  }
}

async function applyCrop(blob: Blob, ratio: '4:3' | '1:1', mime: string): Promise<Blob> {
  const url = URL.createObjectURL(blob)
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const el = new Image()
      el.onload = () => res(el)
      el.onerror = rej
      el.src = url
    })
    const targetRatio = ratio === '1:1' ? 1 : 4 / 3
    let sx = 0, sy = 0, sw = img.naturalWidth, sh = img.naturalHeight
    const cur = sw / sh
    if (cur > targetRatio) {
      sw = Math.round(sh * targetRatio)
      sx = Math.round((img.naturalWidth - sw) / 2)
    } else {
      sh = Math.round(sw / targetRatio)
      sy = Math.round((img.naturalHeight - sh) / 2)
    }
    const c = document.createElement('canvas')
    c.width = Math.min(1200, sw)
    c.height = Math.round(c.width / targetRatio)
    c.getContext('2d')!.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height)
    return await new Promise<Blob>((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('裁剪失败'))), mime, 0.86))
  } finally {
    URL.revokeObjectURL(url)
  }
}

function onHandwritingSave(payload: { blob: Blob; previewUrl: string }) {
  pushItem({
    localId: 'hw-' + Date.now(),
    kind: 'handwriting',
    blob: payload.blob,
    mime: 'image/png',
    filename: 'handwriting.png',
    previewUrl: payload.previewUrl,
    label: '手写祝福',
  })
}

async function onCustomOrnamentFile(e: Event) {
  const input = e.target as HTMLInputElement
  const f = input.files?.[0]
  input.value = ''
  if (!f) return
  localError.value = ''
  try {
    const processed = await compressAndStripExif(f, 384, 0.9, true)
    // Mask into selected ornament shape
    const url = URL.createObjectURL(processed.blob)
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const el = new Image()
      el.onload = () => res(el)
      el.onerror = rej
      el.src = url
    })
    URL.revokeObjectURL(url)
    const c = document.createElement('canvas')
    c.width = 256
    c.height = 256
    const ctx = c.getContext('2d')!
    ctx.save()
    ctx.beginPath()
    if (ornShape.value === 'circle') {
      ctx.arc(128, 136, 102, 0, Math.PI * 2)
    } else if (ornShape.value === 'badge') {
      ctx.roundRect(24, 34, 208, 200, 36)
    } else {
      for (let i = 0; i < 10; i++) {
        const a = (Math.PI / 5) * i - Math.PI / 2
        const r = i % 2 === 0 ? 110 : 52
        const x = 128 + Math.cos(a) * r
        const y = 136 + Math.sin(a) * r
        if (i === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.closePath()
    }
    ctx.clip()
    const side = Math.min(img.naturalWidth, img.naturalHeight)
    ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 20, 28, 216, 216)
    ctx.restore()
    ctx.strokeStyle = ornTint.value
    ctx.lineWidth = 8
    ctx.stroke()
    // Ornament hook cap
    ctx.fillStyle = '#e5be6a'
    ctx.fillRect(114, 14, 28, 18)

    const blob = await new Promise<Blob>((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('挂件生成失败'))), 'image/png'))
    pushItem({
      localId: 'orn-' + Date.now(),
      kind: 'custom_ornament',
      blob,
      mime: 'image/png',
      filename: 'custom-ornament.png',
      previewUrl: URL.createObjectURL(blob),
      label: '自定义挂件',
      meta: { shape: ornShape.value, tint: ornTint.value },
    })
  } catch (err) {
    localError.value = err instanceof Error ? err.message : '自定义挂件失败'
  }
}

function drawWave() {
  if (!analyser || !waveCanvas.value) return
  const ctx = waveCanvas.value.getContext('2d')!
  const data = new Uint8Array(analyser.frequencyBinCount)
  analyser.getByteTimeDomainData(data)
  const w = waveCanvas.value.width
  const h = waveCanvas.value.height
  ctx.clearRect(0, 0, w, h)
  ctx.strokeStyle = '#d98a3c'
  ctx.lineWidth = 2
  ctx.beginPath()
  const slice = w / data.length
  for (let i = 0; i < data.length; i++) {
    const y = (data[i] / 128) * (h / 2)
    if (i === 0) ctx.moveTo(0, y)
    else ctx.lineTo(i * slice, y)
  }
  ctx.stroke()
  if (recording.value) rafId = requestAnimationFrame(drawWave)
}

async function startRecord() {
  localError.value = ''
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
      ? 'audio/webm;codecs=opus'
      : MediaRecorder.isTypeSupported('audio/mp4') ? 'audio/mp4' : ''
    mediaRecorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream)
    chunks = []
    mediaRecorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data) }
    mediaRecorder.onstop = () => {
      const mime = mediaRecorder?.mimeType || 'audio/webm'
      const blob = new Blob(chunks, { type: mime })
      if (blob.size > 0) {
        pushItem({
          localId: 'aud-' + Date.now(),
          kind: 'audio',
          blob,
          mime: mime.split(';')[0],
          filename: mime.includes('mp4') ? 'voice.m4a' : 'voice.webm',
          previewUrl: URL.createObjectURL(blob),
          durationSec: Math.max(1, elapsedSec.value),
          label: `语音祝福 (${Math.max(1, elapsedSec.value)}s)`,
        })
      }
      cleanupAudio()
    }
    mediaRecorder.start(250)
    recording.value = true
    paused.value = false
    elapsedSec.value = 0

    audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)()
    const src = audioCtx.createMediaStreamSource(stream)
    analyser = audioCtx.createAnalyser()
    analyser.fftSize = 256
    src.connect(analyser)
    drawWave()

    const maxSec = props.maxAudioSec ?? 180
    timerId = window.setInterval(() => {
      if (!paused.value) {
        elapsedSec.value++
        if (elapsedSec.value >= maxSec) stopRecord()
      }
    }, 1000)
  } catch {
    localError.value = '无法启动麦克风录音，请检查权限或直接上传音频文件'
    cleanupAudio()
  }
}

function togglePause() {
  if (!mediaRecorder) return
  if (paused.value) {
    mediaRecorder.resume()
    paused.value = false
  } else {
    mediaRecorder.pause()
    paused.value = true
  }
}

function stopRecord() {
  if (mediaRecorder && mediaRecorder.state !== 'inactive') {
    mediaRecorder.stop()
  } else {
    cleanupAudio()
  }
}

function cleanupAudio() {
  recording.value = false
  paused.value = false
  clearInterval(timerId)
  cancelAnimationFrame(rafId)
  stream?.getTracks().forEach(t => t.stop())
  stream = null
  audioCtx?.close().catch(() => {})
  audioCtx = null
  analyser = null
}

function onUploadAudio(e: Event) {
  const input = e.target as HTMLInputElement
  const f = input.files?.[0]
  input.value = ''
  if (!f) return
  if (!/^audio\//.test(f.type)) {
    localError.value = '仅支持 MP3 / M4A / WAV / OGG / WebM 音频文件'
    return
  }
  if (f.size > 12 * 1048576) {
    localError.value = '音频文件不能超过 12MB'
    return
  }
  pushItem({
    localId: 'aud-' + Date.now(),
    kind: 'audio',
    blob: f,
    mime: f.type,
    filename: f.name.slice(0, 40),
    previewUrl: URL.createObjectURL(f),
    label: f.name.slice(0, 28),
  })
}

onBeforeUnmount(cleanupAudio)
</script>

<template>
  <div class="media-box">
    <div class="media-tabs" role="tablist">
      <button type="button" role="tab" :aria-selected="tab === 'image'" @click="tab = 'image'"><ImagePlus />图片</button>
      <button type="button" role="tab" :aria-selected="tab === 'handwriting'" @click="tab = 'handwriting'"><PenTool />手写</button>
      <button type="button" role="tab" :aria-selected="tab === 'audio'" @click="tab = 'audio'"><Mic />语音</button>
      <button type="button" role="tab" :aria-selected="tab === 'ornament'" @click="tab = 'ornament'"><Sparkles />定制挂件</button>
    </div>

    <div v-if="tab === 'image'" class="media-pane">
      <div class="media-row">
        <label class="file-btn">
          <ImagePlus />选择照片（自动清除 EXIF 隐私信息）
          <input type="file" accept="image/png,image/jpeg,image/webp" multiple hidden @change="onPickImages">
        </label>
        <select v-model="cropRatio" aria-label="裁剪比例" class="crop-select">
          <option value="original">原比例</option>
          <option value="4:3">4:3 风景</option>
          <option value="1:1">1:1 方形</option>
        </select>
      </div>
      <p class="media-hint">支持 PNG / JPEG / WebP，单张上限 10MB，禁止 SVG/脚本。{{ secret ? '私密模式下将在本机端到端加密后上传。' : '' }}</p>
    </div>

    <div v-else-if="tab === 'handwriting'" class="media-pane">
      <HandwritingPad compact @save="onHandwritingSave" />
    </div>

    <div v-else-if="tab === 'audio'" class="media-pane">
      <div class="audio-controls">
        <template v-if="recorderSupported">
          <button v-if="!recording" type="button" class="primary sm" @click="startRecord"><Mic />开始录音（最长 {{ maxAudioSec ?? 180 }}s）</button>
          <template v-else>
            <button type="button" class="minor sm" @click="togglePause"><component :is="paused ? Play : Pause" />{{ paused ? '继续' : '暂停' }}</button>
            <button type="button" class="primary sm" @click="stopRecord"><Square />完成录音 ({{ elapsedSec }}s)</button>
          </template>
        </template>
        <label class="file-btn">
          <Upload />上传音频文件
          <input type="file" accept="audio/*" hidden @change="onUploadAudio">
        </label>
      </div>
      <canvas v-if="recording" ref="waveCanvas" width="320" height="44" class="wave-canvas" />
      <p v-if="!recorderSupported" class="media-hint">当前浏览器不支持直接录音，请使用上方「上传音频文件」。</p>
    </div>

    <div v-else class="media-pane">
      <div class="media-row">
        <select v-model="ornShape" aria-label="挂件形状" class="crop-select">
          <option value="circle">圆球挂件</option>
          <option value="star">冬日星章</option>
          <option value="badge">圆角徽章</option>
        </select>
        <input type="color" v-model="ornTint" aria-label="边框颜色" class="tint-pick">
        <label class="file-btn">
          <Sparkles />上传图片生成挂件
          <input type="file" accept="image/png,image/jpeg,image/webp" hidden @change="onCustomOrnamentFile">
        </label>
      </div>
      <p class="media-hint">自动裁切为选定形状并加装金顶挂环（仅 PNG 图像，不含可执行脚本）。</p>
    </div>

    <p v-if="localError" class="media-err" role="alert">{{ localError }}</p>

    <div v-if="items.length" class="staged-list">
      <div v-for="item in items" :key="item.localId" class="staged-chip">
        <img v-if="item.kind !== 'audio'" :src="item.previewUrl" :alt="item.label || item.kind">
        <audio v-else :src="item.previewUrl" controls class="mini-audio" />
        <span class="staged-meta">{{ item.label || item.kind }} · {{ Math.max(1, Math.round(item.blob.size / 1024)) }}KB</span>
        <button type="button" aria-label="移除附件" @click="removeItem(item.localId)"><Trash2 /></button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.media-box { border: 1px solid rgba(139,105,70,.22); border-radius: 10px; padding: 10px; background: rgba(255,250,242,.55); display: flex; flex-direction: column; gap: 8px; }
.media-tabs { display: flex; gap: 4px; flex-wrap: wrap; }
.media-tabs button { display: inline-flex; align-items: center; gap: 4px; padding: 5px 10px; font-size: 12px; border-radius: 7px; border: 1px solid rgba(100,80,60,.2); background: rgba(255,255,255,.78); color: #3a2d22; cursor: pointer; }
.media-tabs button[aria-selected="true"] { background: #1e4234; color: #fff; border-color: #1e4234; }
.media-tabs svg { width: 13px; height: 13px; }
.media-pane { display: flex; flex-direction: column; gap: 6px; }
.media-row, .audio-controls { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.file-btn { display: inline-flex; align-items: center; gap: 5px; padding: 6px 10px; border-radius: 7px; background: #fff; border: 1px dashed rgba(139,105,70,.45); color: #3a2d22; font-size: 12px; cursor: pointer; margin: 0; }
.file-btn input[type="file"] { display: none !important; }
.file-btn svg { width: 14px; height: 14px; }
.crop-select { padding: 5px 8px; border-radius: 6px; font-size: 12px; border: 1px solid rgba(100,80,60,.25); background: #fff; color: #2b211a; width: auto; margin: 0; }
.tint-pick { width: 32px; height: 30px; padding: 2px; border-radius: 6px; border: 1px solid rgba(100,80,60,.25); background: #fff; cursor: pointer; }
.sm { padding: 6px 10px; font-size: 12px; display: inline-flex; align-items: center; gap: 4px; }
.sm svg { width: 13px; height: 13px; }
.wave-canvas { width: 100%; height: 44px; border-radius: 6px; background: rgba(20,30,42,.08); }
.media-hint { margin: 0; font-size: 11px; color: #6b5848; line-height: 1.45; }
.media-err { margin: 0; font-size: 12px; color: #b52d24; font-weight: 500; }
.staged-list { display: flex; flex-wrap: wrap; gap: 8px; }
.staged-chip { display: flex; align-items: center; gap: 6px; padding: 4px 8px; border-radius: 8px; background: #fff; border: 1px solid rgba(100,80,60,.2); font-size: 11px; color: #3a2d22; }
.staged-chip img { width: 34px; height: 34px; object-fit: cover; border-radius: 4px; }
.staged-chip button { border: none; background: transparent; color: #a33329; cursor: pointer; padding: 2px; display: flex; }
.staged-chip svg { width: 13px; height: 13px; }
.mini-audio { height: 28px; max-width: 170px; }
</style>
