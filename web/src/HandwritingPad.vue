<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { Undo2, Redo2, Eraser, Trash2, Check, PenTool } from 'lucide-vue-next'

interface StrokePoint { x: number; y: number; p: number }
interface Stroke {
  brush: 'fountain' | 'marker' | 'chalk' | 'eraser'
  color: string
  width: number
  points: StrokePoint[]
}

const props = defineProps<{ compact?: boolean }>()
const emit = defineEmits<{ save: [payload: { blob: Blob; previewUrl: string; strokes: Stroke[] }] }>()

const canvas = ref<HTMLCanvasElement>()
const brush = ref<Stroke['brush']>('fountain')
const color = ref('#2b211a')
const width = ref(4)
const strokes = ref<Stroke[]>([])
const undone = ref<Stroke[]>([])
let activeStroke: Stroke | null = null

const COLORS = ['#2b211a', '#8c2320', '#1d4d3a', '#1b355c', '#b47a2b', '#6d3b68']
const W = 900
const H = 500

function drawStroke(ctx: CanvasRenderingContext2D, s: Stroke) {
  if (s.points.length < 1) return
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  if (s.brush === 'eraser') {
    ctx.globalCompositeOperation = 'destination-out'
    ctx.strokeStyle = 'rgba(0,0,0,1)'
  } else {
    ctx.globalCompositeOperation = 'source-over'
    ctx.strokeStyle = s.color
  }
  if (s.brush === 'marker') ctx.globalAlpha = 0.72
  else if (s.brush === 'chalk') ctx.globalAlpha = 0.85

  if (s.points.length === 1) {
    const pt = s.points[0]
    ctx.fillStyle = s.brush === 'eraser' ? '#000' : s.color
    ctx.beginPath()
    ctx.arc(pt.x * W, pt.y * H, Math.max(1.5, s.width * 0.6), 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
    return
  }

  for (let i = 1; i < s.points.length; i++) {
    const a = s.points[i - 1]
    const b = s.points[i]
    const pressure = s.brush === 'fountain' ? (0.45 + b.p * 0.95) : 1
    ctx.lineWidth = Math.max(1.2, s.width * (s.brush === 'marker' ? 2.1 : 1) * pressure)
    ctx.beginPath()
    ctx.moveTo(a.x * W, a.y * H)
    ctx.lineTo(b.x * W, b.y * H)
    ctx.stroke()
  }
  ctx.restore()
}

function redraw() {
  const el = canvas.value
  if (!el) return
  const ctx = el.getContext('2d')!
  ctx.clearRect(0, 0, W, H)
  for (const s of strokes.value) drawStroke(ctx, s)
  if (activeStroke) drawStroke(ctx, activeStroke)
}

function relPoint(e: PointerEvent): StrokePoint {
  const rect = canvas.value!.getBoundingClientRect()
  return {
    x: Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width))),
    y: Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height))),
    p: e.pressure && e.pressure > 0 ? e.pressure : 0.5,
  }
}

function onDown(e: PointerEvent) {
  canvas.value?.setPointerCapture(e.pointerId)
  activeStroke = {
    brush: brush.value,
    color: color.value,
    width: width.value,
    points: [relPoint(e)],
  }
  undone.value = []
  redraw()
}

function onMove(e: PointerEvent) {
  if (!activeStroke) return
  activeStroke.points.push(relPoint(e))
  redraw()
}

function onUp() {
  if (!activeStroke) return
  strokes.value = [...strokes.value, activeStroke]
  activeStroke = null
  redraw()
}

function undo() {
  if (!strokes.value.length) return
  const last = strokes.value[strokes.value.length - 1]
  strokes.value = strokes.value.slice(0, -1)
  undone.value = [...undone.value, last]
  redraw()
}

function redo() {
  if (!undone.value.length) return
  const last = undone.value[undone.value.length - 1]
  undone.value = undone.value.slice(0, -1)
  strokes.value = [...strokes.value, last]
  redraw()
}

function clearAll() {
  strokes.value = []
  undone.value = []
  redraw()
}

async function confirmDrawing() {
  if (!canvas.value || !strokes.value.length) return
  // Render onto warm ivory paper surface for crisp export
  const out = document.createElement('canvas')
  out.width = W
  out.height = H
  const ctx = out.getContext('2d')!
  ctx.fillStyle = '#fcf8f0'
  ctx.fillRect(0, 0, W, H)
  ctx.drawImage(canvas.value, 0, 0)
  const blob = await new Promise<Blob>((resolve, reject) => {
    out.toBlob(b => (b ? resolve(b) : reject(new Error('导出手写画布失败'))), 'image/png')
  })
  const previewUrl = URL.createObjectURL(blob)
  emit('save', { blob, previewUrl, strokes: JSON.parse(JSON.stringify(strokes.value)) })
}

onMounted(redraw)
</script>

<template>
  <div class="hw-pad" :class="{ compact }">
    <div class="hw-toolbar">
      <div class="hw-brushes" role="group" aria-label="笔刷类型">
        <button type="button" :aria-pressed="brush === 'fountain'" @click="brush = 'fountain'"><PenTool />钢笔</button>
        <button type="button" :aria-pressed="brush === 'marker'" @click="brush = 'marker'">马克笔</button>
        <button type="button" :aria-pressed="brush === 'chalk'" @click="brush = 'chalk'">粉笔</button>
        <button type="button" :aria-pressed="brush === 'eraser'" @click="brush = 'eraser'"><Eraser />橡皮</button>
      </div>
      <div class="hw-colors" role="group" aria-label="笔迹颜色">
        <button
          v-for="c in COLORS"
          :key="c"
          type="button"
          class="hw-dot"
          :style="{ background: c }"
          :aria-pressed="color === c && brush !== 'eraser'"
          :aria-label="'颜色 ' + c"
          @click="color = c; if (brush === 'eraser') brush = 'fountain'"
        />
      </div>
      <label class="hw-size">粗细 <input type="range" min="2" max="14" v-model.number="width"></label>
      <div class="hw-ops">
        <button type="button" :disabled="!strokes.length" @click="undo" title="撤销" aria-label="撤销"><Undo2 /></button>
        <button type="button" :disabled="!undone.length" @click="redo" title="重做" aria-label="重做"><Redo2 /></button>
        <button type="button" :disabled="!strokes.length" @click="clearAll" title="清空" aria-label="清空"><Trash2 /></button>
      </div>
    </div>
    <canvas
      ref="canvas"
      :width="W"
      :height="H"
      class="hw-canvas"
      @pointerdown="onDown"
      @pointermove="onMove"
      @pointerup="onUp"
      @pointercancel="onUp"
    />
    <div class="hw-foot">
      <span>支持手指、鼠标与压感笔书写 · 笔迹按相对比例保存</span>
      <button type="button" class="primary hw-save" :disabled="!strokes.length" @click="confirmDrawing"><Check />添加到祝福</button>
    </div>
  </div>
</template>

<style scoped>
.hw-pad { display: flex; flex-direction: column; gap: 8px; background: rgba(255,250,240,.92); border: 1px solid rgba(139,105,70,.24); border-radius: 10px; padding: 10px; color: #2b211a; }
.hw-toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; font-size: 12px; }
.hw-brushes, .hw-ops { display: flex; gap: 4px; }
.hw-brushes button, .hw-ops button { display: inline-flex; align-items: center; gap: 3px; padding: 4px 8px; border-radius: 6px; border: 1px solid rgba(100,80,60,.22); background: #fff; color: #3a2d22; font-size: 12px; cursor: pointer; }
.hw-brushes button[aria-pressed="true"] { background: #8c2320; color: #fff; border-color: #8c2320; }
.hw-brushes svg, .hw-ops svg { width: 13px; height: 13px; }
.hw-colors { display: flex; gap: 5px; align-items: center; }
.hw-dot { width: 18px; height: 18px; border-radius: 50%; border: 2px solid transparent; cursor: pointer; padding: 0; }
.hw-dot[aria-pressed="true"] { border-color: #d9a03d; transform: scale(1.15); }
.hw-size { display: inline-flex; align-items: center; gap: 4px; margin: 0; font-size: 11px; color: #5b4939; }
.hw-size input { width: 64px; margin: 0; }
.hw-canvas { width: 100%; height: 180px; background: repeating-linear-gradient(to bottom, #fcf8f0 0, #fcf8f0 29px, rgba(160,130,96,.16) 30px); border: 1px dashed rgba(139,105,70,.35); border-radius: 8px; touch-action: none; cursor: crosshair; }
.hw-pad.compact .hw-canvas { height: 130px; }
.hw-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 11px; color: #6e5a49; }
.hw-save { padding: 6px 12px; font-size: 12px; display: inline-flex; align-items: center; gap: 4px; }
.hw-save svg { width: 14px; height: 14px; }
</style>
