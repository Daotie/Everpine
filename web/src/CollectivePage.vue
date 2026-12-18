<script setup lang="ts">
import "./map-motion.css"
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import {
  ArrowLeft, ZoomIn, ZoomOut, Compass, Sparkles, Maximize2, Minimize2,
  ChevronDown, Share2, Download, Search, X, ExternalLink, Sprout, LocateFixed,
} from 'lucide-vue-next'
import { cue } from './audioEngine'
import { request } from './api'
import { trees as TREE_SPECS, treeArt, asImage } from './tree'
import { GROWTH_STAGES } from './growth'
import { reduced, lowPower, localOff } from './scene'
import { lighting } from './ceremony'
import {
  buildCollectiveLayout,
  type CollectiveTreeItem,
  type PlacedNode,
  type SpatialGrid,
  type TreeBounds,
} from './collectiveLayout'
import { renderCollectiveCanvas, renderCollectivePoster } from './collectiveRenderer'
import { detectShareCapabilities, dataUrlToPngFile, sharePosterNative, shareLinkNative } from './share'
import CeremonyBanner from './CeremonyBanner.vue'
import './collective.css'

const props = defineProps<{ myShares?: string[] }>()
const emit = defineEmits<{ home: []; plant: []; visitTree: [path: string] }>()

interface CollectiveStage {
  index: number
  key: string
  name: string
  tagline: string
  capacity: number | null
  previousCapacity: number
  progress: number
  neededForNext: number
  nextStageName: string | null
  outlineRows: number
  outlineSlots: number
}

interface CollectiveSnapshot {
  stats: { totalTrees: number; participants: number; totalPublicWishes: number }
  stage: CollectiveStage
  cursor: string
  serverTime: number
  trees: CollectiveTreeItem[]
  years?: number[]
}

const rootEl = ref<HTMLElement>()
const canvasEl = ref<HTMLCanvasElement>()
const loading = ref(true)
const error = ref('')
const toast = ref('')
const stats = ref({ totalTrees: 0, participants: 0, totalPublicWishes: 0 })
const stage = ref<CollectiveStage>({
  index: 0,
  key: 'sprout',
  name: '初生',
  tagline: '第一批冬枝点亮寒夜轮廓',
  capacity: 15,
  previousCapacity: 0,
  progress: 0,
  neededForNext: 15,
  nextStageName: '萌芽',
  outlineRows: 5,
  outlineSlots: 15,
})

const treeList = shallowRef<CollectiveTreeItem[]>([])
const years = ref<number[]>([])
const requestedYear = Number(new URLSearchParams(location.search).get('year'))
const year = ref(Number.isInteger(requestedYear) && requestedYear >= 2000 && requestedYear <= 9999 ? requestedYear : 0)
const endpoint = () => year.value ? 'collective?year=' + year.value : 'collective'
const collapsed = ref(false)
const still = computed(() => reduced.value || localOff.motion)
let requestVersion = 0
let polling = false
let overview = true
let polls = 0

watch(year, () => {
  history.replaceState(history.state,'','/' + endpoint())
  selected.value = null
  arrivals.clear()
  void fetchInitial()
})
watch(collapsed, () => nextTick(() => { if (overview) fitToScreen() }))
watch(() => [still.value, localOff.snow], () => { dirty = true })
watch(lighting, value => { if (value) triggerLightWave() })
let cursor = ''
let grid: SpatialGrid | null = null
let bounds: TreeBounds | null = null
let bySlot = new Map<number, PlacedNode>()
const mySlots = ref<Set<number>>(new Set())
const arrivals = new Map<number, number>()
let lightWaveStart: number | null = null

const selected = ref<CollectiveTreeItem | null>(null)
watch(selected, () => { dirty = true })
const hoveredSlot = ref<number | null>(null)
const searchOpen = ref(false)
const searchTerm = ref('')
const isFullscreen = ref(false)
const posterOpen = ref(false)
const posterDataUrl = ref('')
const posterFile = ref<File | null>(null)
const posterBusy = ref(false)
const caps = detectShareCapabilities()

// Camera state
let panX = 0
let panY = 0
let zoom = 1
let targetPanX = 0
let targetPanY = 0
let targetZoom = 1
let rafId = 0
let pollTimer = 0
let toastTimer = 0
let dirty = true

function notify(msg: string) {
  toast.value = msg
  clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => (toast.value = ''), 3500)
}

function rebuildLayout(fitCamera = false) {
  const built = buildCollectiveLayout(treeList.value, stage.value.outlineRows)
  grid = built.grid
  bounds = built.bounds
  bySlot = built.bySlot

  syncMyTrees()
  if (fitCamera) fitToScreen(true)
}

watch(() => props.myShares, syncMyTrees)
function syncMyTrees() {
  const shareSet = new Set((props.myShares ?? []).filter(Boolean))
  const mine = new Set<number>()
  for (const t of treeList.value) {
    if (shareSet.has(t.share)) mine.add(t.slot)
  }
  mySlots.value = mine
  dirty = true
}

let minZoom = 0.1
function fitToScreen(instant = false) {
  const canvas = canvasEl.value
  if (!canvas || !bounds) return
  overview = true
  const w = canvas.clientWidth || window.innerWidth
  const h = canvas.clientHeight || window.innerHeight
  const panel = canvas.parentElement?.querySelector('.collective-hud')
  const reserved = w < 980 ? Math.min(h * .48, (panel?.clientHeight ?? 170) + 24) : 0
  const fitZ = Math.min(1.65, (w * (w < 700 ? .93 : .8)) / bounds.width, Math.max(120, h - reserved - 102) / bounds.height)
  minZoom = Math.min(.1, fitZ * .9)
  targetZoom = fitZ
  targetPanX = -bounds.centerX * fitZ
  targetPanY = -bounds.centerY * fitZ + (60 - reserved) / 2
  if (instant) {
    zoom = targetZoom
    panX = targetPanX
    panY = targetPanY
  }
  dirty = true
}

function focusSlot(slot: number) {
  const node = bySlot.get(slot)
  if (!node) return
  overview = false
  targetZoom = Math.max(2.15, targetZoom)
  targetPanX = -node.x * targetZoom
  targetPanY = -node.y * targetZoom - (window.innerWidth < 720 ? 76 : 0)
  if (node.tree) selected.value = node.tree
  dirty = true
}

function findMyTree() {
  const firstMine = Array.from(mySlots.value)[0]
  if (firstMine !== undefined) {
    focusSlot(firstMine)
    notify('已定位到你的冬枝')
    return
  }
  notify('你在这个浏览器保存的树暂未加入共生之树，可在「空间设置 → 下一步」中开启参与')
}

const searchResults = computed(() => {
  const q = searchTerm.value.trim().toLocaleLowerCase()
  if (!q) return treeList.value.slice(0, 12)
  return treeList.value
    .filter(t => {
      const name = (t.nickname || '匿名朋友').toLocaleLowerCase()
      const species = (TREE_SPECS[t.style]?.[0] || '').toLocaleLowerCase()
      return name.includes(q) || species.includes(q)
    })
    .slice(0, 16)
})

function triggerLightWave() {
  cue('light')
  lightWaveStart = performance.now()
  dirty = true
  notify(treeList.value.length ? '共生之树已点亮' : '等待第一棵冬枝加入')
}

async function fetchInitial() {
  const version = ++requestVersion
  searchOpen.value = false
  searchTerm.value = ''
  polls = 0
  loading.value = true
  error.value = ''
  try {
    const data = await request<CollectiveSnapshot>(endpoint())
    if (version !== requestVersion) return
    years.value = [...new Set([...(data.years || []), ...(year.value ? [year.value] : [])])].sort((a,b) => b-a)
    stats.value = data.stats
    stage.value = data.stage
    cursor = data.cursor
    treeList.value = data.trees
    rebuildLayout(true)
    void nextTick(() => fitToScreen(true))
  } catch {
    if (version !== requestVersion) return
    if (year.value) {
      year.value=0
      notify('年度视图加载失败，正在返回全部年份')
      return
    }
    error.value = '暂时无法加载共生之树，请稍后重试。'
  } finally {
    if (version === requestVersion) loading.value = false
  }
}

async function pollDelta() {
  if (document.hidden || loading.value || polling || error.value) return
  const version = requestVersion
  polling = true
  try {
    // Refresh the complete presentation periodically for time-based growth and edits to ornaments.
    const delta = !year.value && cursor && ++polls % 6
    const data = await request<CollectiveSnapshot & {incremental?: boolean;activeSlots?: number[];changed?: CollectiveTreeItem[]}>(
      delta ? 'collective?since=' + encodeURIComponent(cursor) : endpoint()
    )
    if (version !== requestVersion) return
    const previous = bySlot
    const active = new Set(data.activeSlots || [])
    const updates = data.incremental ? data.changed || [] : data.trees
    if (data.incremental && !updates.length && active.size === treeList.value.length && treeList.value.every(t=>active.has(t.slot))) return
    const map = new Map<number, CollectiveTreeItem>()
    if (data.incremental) {
      for (const tree of treeList.value) if (active.has(tree.slot)) map.set(tree.slot,tree)
    }
    const now = performance.now()
    let added = 0
    for (const item of updates) {
      if (previous.get(item.slot)?.tree?.share !== item.share) {
        if (!still.value) arrivals.set(item.slot, now)
        added++
      }
      map.set(item.slot,item)
    }
    if (selected.value) {
      const current = map.get(selected.value.slot)
      selected.value = current?.share === selected.value.share ? current : null
    }
    const grew = stage.value.outlineRows !== data.stage.outlineRows
    stats.value = data.stats
    stage.value = data.stage
    cursor = data.cursor
    years.value = [...new Set([...(data.years || []), ...(year.value ? [year.value] : [])])].sort((a,b)=>b-a)
    treeList.value = Array.from(map.values()).sort((a,b)=>a.slot-b.slot)
    rebuildLayout()
    if (overview && (grew || added)) void nextTick(() => fitToScreen())
    if (added) notify(`刚刚有 ${added} 棵新冬枝加入共生之树`)
  } catch { /* keep the last valid view during a network interruption */ }
  finally { polling = false }
}

// Pointer & Touch gesture handling (drag, wheel zoom, mobile pinch zoom, tap selection)
const pointers = new Map<number, { x: number; y: number }>()
let dragMoved = false
let startX = 0, startY = 0
let lastPinchDist = 0

function screenToWorld(clientX: number, clientY: number) {
  const rect = canvasEl.value!.getBoundingClientRect()
  const sx = clientX - rect.left
  const sy = clientY - rect.top
  return {
    wx: (sx - rect.width / 2 - panX) / zoom,
    wy: (sy - rect.height / 2 - panY) / zoom,
    sx,
    sy,
  }
}

function onPointerDown(e: PointerEvent) {
  const el = canvasEl.value
  if (!el) return
  el.setPointerCapture(e.pointerId)
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  dragMoved = false
  startX = e.clientX
  startY = e.clientY
  if (pointers.size === 2) {
    dragMoved = true
    const [a, b] = Array.from(pointers.values())
    lastPinchDist = Math.hypot(a.x - b.x, a.y - b.y)
  }
}

function onPointerMove(e: PointerEvent) {
  const prev = pointers.get(e.pointerId)
  if (!prev) {
    if (grid) {
      const { wx, wy } = screenToWorld(e.clientX, e.clientY)
      const hit = grid.hitTest(wx, wy, 48)
      const nextHover = hit?.slot ?? null
      if (nextHover !== hoveredSlot.value) {
        hoveredSlot.value = nextHover
        dirty = true
      }
    }
    return
  }

  const dx = e.clientX - prev.x
  const dy = e.clientY - prev.y
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })

  if (pointers.size === 1) {
    if (Math.hypot(e.clientX-startX, e.clientY-startY) > 5) dragMoved = true
    if (dragMoved) overview = false
    panX += dx
    panY += dy
    targetPanX = panX
    targetPanY = panY
    dirty = true
  } else if (pointers.size === 2) {
    dragMoved = true
    const [a, b] = Array.from(pointers.values())
    const dist = Math.hypot(a.x - b.x, a.y - b.y)
    if (lastPinchDist > 0 && dist > 0) {
      const cx = (a.x + b.x) / 2
      const cy = (a.y + b.y) / 2
      zoomAround(cx, cy, dist / lastPinchDist)
    }
    lastPinchDist = dist
  }
}

function onPointerUp(e: PointerEvent) {
  const wasTap = e.type === 'pointerup' && pointers.size === 1 && !dragMoved
  pointers.delete(e.pointerId)
  lastPinchDist = 0
  if (wasTap && grid) {
    const { wx, wy } = screenToWorld(e.clientX, e.clientY)
    const hit = grid.hitTest(wx, wy, 52)
    if (hit?.tree) focusSlot(hit.slot)
    else selected.value = null
    dirty = true
  }
}

function zoomAround(clientX: number, clientY: number, factor: number) {
  const el = canvasEl.value
  if (!el) return
  const rect = el.getBoundingClientRect()
  const mx = clientX - rect.left - rect.width / 2
  const my = clientY - rect.top - rect.height / 2
  overview = false
  const nextZoom = Math.max(minZoom, Math.min(3.5, zoom * factor))
  const ratio = nextZoom / zoom
  panX = mx - (mx - panX) * ratio
  panY = my - (my - panY) * ratio
  zoom = nextZoom
  targetZoom = zoom
  targetPanX = panX
  targetPanY = panY
  dirty = true
}

function onWheel(e: WheelEvent) {
  e.preventDefault()
  const factor = e.deltaY < 0 ? 1.14 : 1 / 1.14
  zoomAround(e.clientX, e.clientY, factor)
}

function stepZoom(factor: number) {
  const rect = canvasEl.value?.getBoundingClientRect()
  if (!rect) return
  zoomAround(rect.left + rect.width / 2, rect.top + rect.height / 2, factor)
}

function onKey(e: KeyboardEvent) {
  const offset = ({ArrowLeft:[70,0],ArrowRight:[-70,0],ArrowUp:[0,70],ArrowDown:[0,-70]} as Record<string,number[]>)[e.key]
  if (offset) {
    overview = false
    targetPanX += offset[0]
    targetPanY += offset[1]
  } else if (e.key === '+' || e.key === '=') stepZoom(1.28)
  else if (e.key === '-') stepZoom(.78)
  else if (e.key === 'Home') fitToScreen()
  else return
  e.preventDefault()
}

async function toggleFullscreen() {
  try {
    if (!document.fullscreenElement) await rootEl.value?.requestFullscreen()
    else await document.exitFullscreen()
  } catch { notify('此浏览器暂不支持全屏') }
}

function onFullscreenChange() {
  isFullscreen.value = !!document.fullscreenElement
  resizeCanvas()
}

async function openSharePoster() {
  if (!grid || !bounds) return
  posterOpen.value = true
  posterBusy.value = true
  posterDataUrl.value = ''
  posterFile.value = null
  try {
    const shareUrl = location.origin + '/' + endpoint()
    const url = await renderCollectivePoster(
      grid,
      bounds,
      { totalTrees: stats.value.totalTrees, stageName: (year.value ? year.value + ' · ' : '') + stage.value.name, tagline: stage.value.tagline },
      shareUrl
    )
    posterDataUrl.value = url
    posterFile.value = dataUrlToPngFile(url, 'Everpine-冬枝-共生之树.png')
  } catch {
    notify('共生海报生成失败，请重试')
  } finally {
    posterBusy.value = false
  }
}

function downloadCollectivePoster() {
  if (!posterDataUrl.value) return
  const a = document.createElement('a')
  a.download = 'Everpine-冬枝-共生之树' + (year.value || '') + '.png'
  a.href = posterDataUrl.value
  a.click()
}

async function shareCollectiveNative() {
  const shareUrl = location.origin + '/' + endpoint()
  const text = `🌲 冬枝 · 共生之树（The Everpine Collective）：已有 ${stats.value.totalTrees} 棵冬枝汇成巨木，当前阶段「${stage.value.name}」！`
  if (caps.canShareFiles && posterFile.value) {
    const res = await sharePosterNative(posterFile.value, { title: '冬枝 · 共生之树', text, url: shareUrl, allowCombo: caps.canShareCombo })
    if (res.status === 'shared') notify('已调起系统分享')
    else if (res.status === 'error') notify(res.message)
    return
  }
  const res = await shareLinkNative('冬枝 · 共生之树', text, shareUrl)
  if (res.status === 'shared') notify('已调起系统分享')
  else if (res.status === 'error') notify(res.message)
}

function resizeCanvas() {
  const el = canvasEl.value
  if (!el) return
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const w = el.clientWidth || window.innerWidth
  const h = el.clientHeight || window.innerHeight
  if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
    el.width = Math.round(w * dpr)
    el.height = Math.round(h * dpr)
    if (!selected.value) fitToScreen(true)
    dirty = true
  }
}

let lastDraw = 0
function loop(nowMs: number) {
  rafId = requestAnimationFrame(loop)
  const el = canvasEl.value
  if (!el || !grid || !bounds) return

  // Smooth camera glide when focusing a tree or fitting view
  const dx = targetPanX - panX
  const dy = targetPanY - panY
  const dz = targetZoom - zoom
  if (Math.abs(dx) > 0.3 || Math.abs(dy) > 0.3 || Math.abs(dz) > 0.001) {
    const ease = still.value ? 1 : .18
    panX += dx * ease
    panY += dy * ease
    zoom += dz * ease
    dirty = true
  }

  const animating = !still.value || lightWaveStart !== null || arrivals.size > 0
  if (!dirty && (!animating || nowMs - lastDraw < (zoom < .15 ? 128 : lowPower.value ? 78 : 42))) return
  lastDraw = nowMs
  dirty = false

  if (lightWaveStart !== null && nowMs - lightWaveStart > 3700) {
    lightWaveStart = null
  }
  for (const [s, t0] of arrivals.entries()) {
    if (nowMs - t0 > 1150) arrivals.delete(s)
  }

  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const w = el.clientWidth || window.innerWidth
  const h = el.clientHeight || window.innerHeight
  const ctx = el.getContext('2d')
  if (!ctx) return
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  renderCollectiveCanvas(
    ctx,
    grid,
    bounds,
    {
      width: w,
      height: h,
      dpr,
      panX,
      panY,
      zoom,
      time: nowMs,
      selectedSlot: selected.value?.slot ?? null,
      hoveredSlot: hoveredSlot.value,
      mySlots: mySlots.value,
      arrivals,
      lightWaveStart,
      reducedMotion: still.value,
      hideSnow: localOff.snow,
    },
    () => { dirty = true }
  )
}

const selectedThumb = computed(() => {
  if (!selected.value) return ''
  const t = selected.value
  return asImage(treeArt(t.style, t.lights, true, t.topper, t.growthStage))
})

onMounted(() => {
  resizeCanvas()
  window.addEventListener('resize', resizeCanvas)
  document.addEventListener('fullscreenchange', onFullscreenChange)
  void fetchInitial()
  rafId = requestAnimationFrame(loop)
  pollTimer = window.setInterval(pollDelta, 20000)
})

onBeforeUnmount(() => {
  requestVersion++
  cancelAnimationFrame(rafId)
  clearInterval(pollTimer)
  clearTimeout(toastTimer)
  window.removeEventListener('resize', resizeCanvas)
  document.removeEventListener('fullscreenchange', onFullscreenChange)
})
</script>

<template>
  <section class="collective-page" ref="rootEl" aria-label="冬枝共生之树" @keydown.esc="posterOpen = searchOpen = false; selected = null">
    <canvas
      ref="canvasEl"
      class="collective-canvas" tabindex="0" @keydown="onKey"
      :class="{ pointer: hoveredSlot !== null }"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerUp"
      aria-label="共生之树，拖动平移，双指缩放，也可用查找定位树木"
      @wheel.prevent="onWheel"
    />

    <header class="collective-bar">
      <button type="button" class="col-back" aria-label="返回冬枝首页" @click="emit('home')">
        <ArrowLeft /><span>返回冬枝</span>
      </button>
      <div class="col-title">
        <h1>共生之树</h1>
      </div>
      <div class="col-actions">
        <button type="button" class="col-pill" @click="findMyTree" title="定位我的树"><LocateFixed /><span>我的树</span></button>
        <button type="button" class="col-pill" @click="searchOpen = !searchOpen" title="搜索树木"><Search /><span>查找</span></button>
        <button type="button" class="col-pill" @click="triggerLightWave" title="节日统一点亮"><Sparkles /><span>点亮</span></button>
        <button type="button" :disabled="loading || !!error" class="col-pill gold" @click="openSharePoster" title="分享共生海报"><Share2 /><span>海报</span></button>
      </div>
    </header>

    <section class="collective-hud" v-show="!selected && !loading && !error" aria-label="共生之树阶段统计" aria-live="polite">
      <div class="hud-stage">
        <span class="stage-pill">阶段 · {{ stage.name }}</span>
        <strong>{{ stats.totalTrees }}</strong>
        <span class="hud-unit">棵冬枝</span>
        <button class="hud-toggle" :aria-expanded="!collapsed" :aria-label="collapsed ? '展开共生信息' : '收起共生信息'" @click="collapsed=!collapsed"><ChevronDown /></button>
      </div>
      <div v-show="!collapsed" class="hud-details">
      <div class="hud-bar" aria-label="阶段进度" role="progressbar" :aria-valuenow="Math.round(stage.progress * 100)" aria-valuemin="0" aria-valuemax="100">
        <i :style="{ width: Math.round(stage.progress * 100) + '%' }" />
      </div>
      <p class="hud-meta">
        <span>公开祝福 {{ stats.totalPublicWishes }}</span>
        <span>·</span>
        <span v-if="stage.nextStageName">距「{{ stage.nextStageName }}」还需 {{ stage.neededForNext }} 棵</span>
        <span v-else>已进入无尽星海，持续生长</span>
      </p>
      <p v-if="!loading && stats.totalTrees === 0 && !year" class="hud-empty">
        点亮第一根枝桠吧。
        <button type="button" class="hud-cta" @click="emit('plant')"><Sprout />种下我的树</button>
      </p>
      <label v-if="years.length" class="annual-select">年度归档
        <select v-model="year" aria-label="年度归档">
          <option :value="0">全部年份</option>
          <option v-for="y of years" :key="y" :value="y">{{ y }} 年</option>
        </select>
      </label>
      <p v-if="year" class="hud-meta">仅展示该年种下、目前仍公开参与的树。</p>
      <div style="margin-top:8px">
        <CeremonyBanner compact title="集体点亮" @illuminate="triggerLightWave" />
      </div>
      </div>
    </section>

    <div v-if="!selected && !loading && stats.totalTrees" class="map-hint">放大看每一棵冬枝 · 轻触拜访</div>
    <div class="collective-zoom" role="group" aria-label="画布缩放控制">
      <button type="button" aria-label="放大" @click="stepZoom(1.28)"><ZoomIn /></button>
      <button type="button" aria-label="缩小" @click="stepZoom(0.78)"><ZoomOut /></button>
      <button type="button" aria-label="全景适配" @click="fitToScreen(false)"><Compass /></button>
      <button type="button" :aria-label="isFullscreen ? '退出全屏' : '全屏展示'" @click="toggleFullscreen">
        <Minimize2 v-if="isFullscreen" /><Maximize2 v-else />
      </button>
    </div>

    <Transition name="map-panel">
      <div v-if="searchOpen" class="collective-search">
        <div class="search-head">
          <Search /><input v-model="searchTerm" type="search" placeholder="按树主昵称或树种查找…" autofocus>
          <button type="button" aria-label="关闭搜索" @click="searchOpen = false"><X /></button>
        </div>
        <div class="search-list">
          <button
            v-for="(item, index) in searchResults" :style="{ '--map-order': Math.min(index, 6) }"
            :key="item.slot"
            type="button"
            @click="focusSlot(item.slot); searchOpen = false"
          >
            <b>{{ item.nickname || '匿名朋友' }}</b>
            <span>{{ TREE_SPECS[item.style]?.[0] || '初雪冷杉' }} · #{{ item.slot + 1 }}</span>
          </button>
          <p v-if="!searchResults.length" class="search-empty">暂无匹配的共生冬枝</p>
        </div>
      </div>
    </Transition>

    <Transition name="map-panel">
      <article v-if="selected" :key="selected.slot" class="collective-card">
        <button type="button" class="card-close" aria-label="关闭卡片" @click="selected = null"><X /></button>
        <div class="card-head">
          <img :src="selectedThumb" alt="" />
          <div>
            <small>共生席位 #{{ selected.slot + 1 }} · {{ TREE_SPECS[selected.style]?.[0] }}</small>
            <h3>{{ (selected.nickname || '匿名朋友') + '的树' }}</h3>
            <p v-if="selected.greeting">{{ selected.greeting }}</p>
          </div>
        </div>
        <div class="card-stats">
          <span>成长形态：{{ GROWTH_STAGES[selected.growthStage]?.name }}</span>
          <span>可见挂件 {{ selected.wishCount }} 件</span>
        </div>
        <button
          type="button"
          class="primary block"
          @click="emit('visitTree', '/t/' + selected.share + '#' + selected.fingerprint)"
        >
          <ExternalLink />访问这棵圣诞树
        </button>
      </article>
    </Transition>

    <Transition name="map-panel">
      <div v-if="posterOpen" class="collective-modal" role="dialog" aria-modal="true" aria-label="共生之树分享海报" @click.self="posterOpen = false">
        <div class="collective-modal-card">
          <button type="button" class="card-close" aria-label="关闭海报" @click="posterOpen = false"><X /></button>
          <h3>共生之树 · 分享海报</h3>
          <div class="col-poster-preview">
            <img v-if="posterDataUrl" :src="posterDataUrl" alt="冬枝共生之树分享海报，可长按保存" />
            <p v-else>{{ posterBusy ? '正在绘制 1200 × 1920 高清海报…' : '海报生成失败' }}</p>
          </div>
          <div class="actions">
            <button v-if="caps.canShare" type="button" class="minor" :disabled="posterBusy" @click="shareCollectiveNative"><Share2 />系统分享</button>
            <button type="button" class="primary" :disabled="!posterDataUrl" @click="downloadCollectivePoster"><Download />保存高清 PNG</button>
          </div>
        </div>
      </div>
    </Transition>

    <div v-if="loading" class="collective-loading">正在汇聚冬夜里的共生之树…</div>
    <div v-else-if="error" class="collective-loading" role="alert">{{ error }} <button @click="fetchInitial">重试</button></div>
    <div v-if="toast" class="toast" role="status">{{ toast }}</div>
  </section>
</template>
