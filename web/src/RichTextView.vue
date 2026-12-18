<script setup lang="ts">
import { computed } from 'vue'
import { parseRichDocument } from './richText'

const props = defineProps<{ text: string }>()
const doc = computed(() => parseRichDocument(props.text))
</script>

<template>
  <div
    class="rich-view"
    :class="[
      doc.meta.align ? 'ra-' + doc.meta.align : '',
      doc.meta.font ? 'rf-' + doc.meta.font : '',
      doc.meta.size ? 'rs-' + doc.meta.size : '',
    ]"
  >
    <template v-for="(blk, idx) in doc.blocks" :key="idx">
      <h1 v-if="blk.type === 'heading' && blk.level === 1">
        <template v-for="(r, ri) in blk.spans" :key="ri">
          <strong v-if="r.type === 'bold'">{{ r.text }}</strong>
          <em v-else-if="r.type === 'italic'">{{ r.text }}</em>
          <template v-else>{{ r.text }}</template>
        </template>
      </h1>
      <h2 v-else-if="blk.type === 'heading' && blk.level === 2">
        <template v-for="(r, ri) in blk.spans" :key="ri">
          <strong v-if="r.type === 'bold'">{{ r.text }}</strong>
          <em v-else-if="r.type === 'italic'">{{ r.text }}</em>
          <template v-else>{{ r.text }}</template>
        </template>
      </h2>
      <blockquote v-else-if="blk.type === 'quote'">
        <template v-for="(r, ri) in blk.spans" :key="ri">
          <strong v-if="r.type === 'bold'">{{ r.text }}</strong>
          <em v-else-if="r.type === 'italic'">{{ r.text }}</em>
          <template v-else>{{ r.text }}</template>
        </template>
      </blockquote>
      <hr v-else-if="blk.type === 'divider'">
      <ul v-else-if="blk.type === 'ul'">
        <li v-for="(item, ii) in blk.items" :key="ii">
          <template v-for="(r, ri) in item" :key="ri">
            <strong v-if="r.type === 'bold'">{{ r.text }}</strong>
            <em v-else-if="r.type === 'italic'">{{ r.text }}</em>
            <template v-else>{{ r.text }}</template>
          </template>
        </li>
      </ul>
      <ol v-else-if="blk.type === 'ol'">
        <li v-for="(item, ii) in blk.items" :key="ii">
          <template v-for="(r, ri) in item" :key="ri">
            <strong v-if="r.type === 'bold'">{{ r.text }}</strong>
            <em v-else-if="r.type === 'italic'">{{ r.text }}</em>
            <template v-else>{{ r.text }}</template>
          </template>
        </li>
      </ol>
      <p v-else>
        <template v-for="(r, ri) in blk.spans" :key="ri">
          <strong v-if="r.type === 'bold'">{{ r.text }}</strong>
          <em v-else-if="r.type === 'italic'">{{ r.text }}</em>
          <template v-else>{{ r.text }}</template>
        </template>
      </p>
    </template>
  </div>
</template>

<style scoped>
.rich-view { white-space: pre-wrap; word-break: break-word; }
.rich-view h1 { font-size: 1.38em; margin: .4em 0 .5em; font-weight: 700; font-family: inherit; line-height: 1.35; }
.rich-view h2 { font-size: 1.18em; margin: .5em 0 .4em; font-weight: 600; font-family: inherit; line-height: 1.4; }
.rich-view p { margin: 0 0 .75em; }
.rich-view p:last-child { margin-bottom: 0; }
.rich-view blockquote { margin: .6em 0; padding: .35em .85em; border-left: 3px solid currentColor; opacity: .88; font-style: italic; }
.rich-view hr { border: none; border-top: 1px dashed currentColor; opacity: .35; margin: 1em 0; }
.rich-view ul, .rich-view ol { margin: .5em 0 .75em 1.3em; padding: 0; }
.rich-view li { margin-bottom: .3em; }
.ra-center { text-align: center; }
.ra-right { text-align: right; }
.rf-sans { font-family: system-ui, -apple-system, 'PingFang SC', 'Microsoft YaHei', sans-serif; }
.rf-kaiti { font-family: 'STKaiti', 'KaiTi', 'Noto Serif SC', Georgia, serif; }
.rs-sm { font-size: .92em; }
.rs-lg { font-size: 1.14em; }
</style>
