<script setup lang="ts">
import { computed } from 'vue'
import { ornament } from './art'
import { resolveStationery, type StationeryId } from './stationery'
import RichTextView from './RichTextView.vue'
import './letter-paper.css'

export interface RenderedAttachment {
  id: string
  kind: 'image' | 'handwriting' | 'audio' | 'custom_ornament'
  url: string
  label?: string
  encrypted?: boolean
}

const props = defineProps<{
  ornamentId: number
  paper?: StationeryId | string | null
  author: string
  body: string
  format?: 'plain' | 'rich'
  attachments?: RenderedAttachment[]
  large?: boolean
  dim?: boolean
  preview?: boolean
}>()

const id = computed(() =>
  Number.isInteger(props.ornamentId) && props.ornamentId >= 0 && props.ornamentId < 100 ? props.ornamentId : 0
)
const theme = computed(() => resolveStationery(props.paper, id.value))
const sticker = computed(() => ornament(id.value))
const isLong = computed(() => props.body.length > 12000)

const stamp = 'M0 0' +
  'h2a2 2 0 0 0 4 0h2'.repeat(7) + 'v2a2 2 0 0 0 0 4v2'.repeat(8) +
  'h-2a2 2 0 0 0-4 0h-2'.repeat(7) + 'v-2a2 2 0 0 0 0-4v-2'.repeat(8) + 'Z'
</script>

<template>
  <article
    class="letter stationery"
    :class="[
      'theme-' + theme.id,
      theme.animation,
      {
        'theme-dark': theme.dark,
        'paper-large': large,
        'paper-dim': dim,
        'paper-preview': preview,
      },
    ]"
    :data-theme="theme.id"
    :style="{
      '--ep-ink': theme.ink,
      '--ep-sheet': theme.paper,
      '--ep-sheet-alt': theme.paperAlt,
      '--ep-trim': theme.trim,
      '--ep-body': theme.bodyColor,
      '--ep-muted': theme.mutedColor,
      '--ep-stamp-stock': theme.stampStock,
    }"
  >
    <svg class="corner-ornament tl" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" aria-hidden="true">
      <path :d="theme.corner" />
    </svg>
    <svg class="corner-ornament br" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" aria-hidden="true">
      <path :d="theme.corner" />
    </svg>
    <div class="stationery-head">
      <div class="stationery-sender">
        <h3>
          <span>{{ preview ? '署名' : '来自' }}</span>
          <bdi>{{ author || '匿名朋友' }}</bdi>
        </h3>
        <div class="stationery-badge" aria-hidden="true">{{ theme.name }}</div>
      </div>
      <div class="postage" aria-hidden="true">
        <div class="stamp">
          <svg viewBox="0 0 56 64" fill="none">
            <path :d="stamp" fill="var(--stamp-stock)" />
            <rect x="5" y="5" width="46" height="54" rx="1" fill="currentColor" fill-opacity=".09" stroke="currentColor" stroke-opacity=".55" />
            <path d="M9 54h12m14 0h12" stroke="currentColor" stroke-opacity=".6" />
            <path d="m28 50 1 3 3 1-3 1-1 3-1-3-3-1 3-1Z" fill="currentColor" />
          </svg>
          <i v-html="sticker" />
        </div>
        <svg class="postmark" viewBox="0 0 88 56" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="27" cy="28" r="24" stroke-width="1.6" stroke-dasharray="28 1 4 1 42 .5 61 .5 11 1" />
          <circle cx="27" cy="28" r="20.5" stroke-width=".9" />
          <path d="M53 20q7-4 15 0t16 0M53 26q7-4 15 0t16 0M53 32q7-4 15 0t16 0" stroke-width="1.6" />
          <path :d="theme.mark" transform="translate(11 12)" stroke-width="1.8" />
        </svg>
      </div>
    </div>
    <div
      class="prose"
      :class="{ 'prose-long': isLong }"
      aria-label="祝福正文"
      role="region"
      tabindex="0"
      dir="auto"
    ><RichTextView v-if="format === 'rich'" :text="body" /><template v-else>{{ body }}</template></div>
    <div v-if="attachments?.length" class="letter-attachments" aria-label="祝福附件">
      <figure v-for="att in attachments" :key="att.id" class="letter-att" :class="'att-' + att.kind">
        <audio v-if="att.kind === 'audio'" :src="att.url" controls preload="metadata" />
        <img v-else :src="att.url" :alt="att.label || '祝福附件'" loading="lazy">
        <figcaption v-if="att.label || att.encrypted">
          {{ att.label || (att.kind === 'handwriting' ? '手写笔迹' : att.kind === 'custom_ornament' ? '定制挂件' : '附带照片') }}
          <span v-if="att.encrypted"> · 端到端解密</span>
        </figcaption>
      </figure>
    </div>
    <svg v-if="!preview" class="winter-imprint" viewBox="0 0 210 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
      <g v-for="side in [-1,1]" :key="side" :transform="'translate(105 0) scale('+side+' 1)'">
        <path d="M12 21Q38 24 61 10M60 10l-8 1m5 1 4-7m-10 10 3-9m-8 11 4-10m-8 11 2-10m-7 12 1-8m-7 9-2-7m-5 8-4-6M54 14l12-1m-17 3 11 2m-17 0 10 3m-17-1 9 4m-16-3 8 5m-14-4 6 5"/>
        <path d="M71 16H98M79 13v6M84 15v2" opacity=".64"/>
        <g fill="var(--stripe)" stroke="none">
          <circle cx="26" cy="15" r="2.6"/><circle cx="32" cy="11" r="2"/><circle cx="25" cy="9" r="1.5"/>
        </g>
      </g>
      <path d="M105 3l1 4 4 1-4 1-1 4-1-4-4-1 4-1Z" fill="var(--stripe)" stroke="none"/>
      <path d="M105 13l-5 6h3l-6 6h16l-6-6h3ZM105 25v4"/>
    </svg>
  </article>
</template>

<style scoped>
.winter-imprint {display:block;width:min(62%,210px);margin:18px auto -7px;color:var(--printed);opacity:.7}
.letter-attachments { margin-top: 14px; padding-top: 12px; border-top: 1px dashed rgba(128,110,90,.28); display: flex; flex-wrap: wrap; gap: 10px; }
.letter-att { margin: 0; max-width: 100%; display: flex; flex-direction: column; gap: 4px; }
.letter-att img { max-width: min(100%, 320px); max-height: 260px; border-radius: 8px; object-fit: contain; border: 1px solid rgba(128,110,90,.22); background: rgba(255,255,255,.5); }
.letter-att.att-custom_ornament img { max-width: 110px; max-height: 110px; }
.letter-att audio { max-width: 100%; height: 36px; }
.letter-att figcaption { font-size: 11px; opacity: .75; }
</style>
