<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { foregroundArt } from './forests'
import { asImage } from './tree'
import { localOff, lowPower, reduced, weakNetMode } from './scene'

const p = defineProps<{ scene: number; snow?: boolean; mini?: boolean; foreground?: number }>()
const background = computed(() => {
  const name = ['harbor','aurora','dusk','post'][p.scene] ?? 'harbor'
  const veil = p.scene===2 ? 'linear-gradient(#16072345,transparent 76%),' : ''
  return veil + 'url(/' + name + (weakNetMode() || p.mini ? '-lite' : '') + '.webp)'
})
const sky = ref<HTMLElement>()
const foregroundUrl = ref('')

watch([sky, () => p.foreground, () => p.mini], ([el, id, mini], _, cleanup) => {
  foregroundUrl.value = ''
  if (!el || !id) return
  const phone = window.matchMedia('(max-width:760px),(max-aspect-ratio:9/10)')
  const draw = () => {
    const view = mini ? 'mini' : phone.matches ? 'tall' : 'wide'
    const image = foregroundArt(id, el.clientWidth, el.clientHeight, view)
    foregroundUrl.value = image ? asImage(image) : ''
  }
  const observer = new ResizeObserver(draw)
  observer.observe(el)
  draw()
  cleanup(() => observer.disconnect())
}, { flush: 'post' })

const starCount = computed(() => {
  if (p.mini) return lowPower.value ? 18 : 34
  return lowPower.value ? 46 : 108
})

const stars = computed(() =>
  Array.from({ length: starCount.value }, (_, i) => ({
    left: ((i * 37.75 + 2) % 100) + '%',
    top: ((i * i * 17.3 + i * 4) % 75) + '%',
    width: (i % 7 === 0 ? 9 : 1 + (i % 3)) + 'px',
    opacity: 0.3 + (i % 6) / 11,
    animationDelay: -i * 0.72 + 's',
  }))
)

const twinkleActive = computed(() => !localOff.lights && !localOff.motion && !reduced.value)

const flakes = computed(() => {
  const count = lowPower.value ? 24 : 60
  return Array.from({ length: count }, (_, i) => ({
    left: ((i * (100 / count)) % 100) + '%',
    width: 1 + ((i * 7) % 5)*.6 + 'px',
    animationDuration: (8 + (i % 9)) + 's',
    animationDelay: -(i * 2.37) + 's',
    opacity: 0.24 + (i % 4) * 0.13,
  }))
})
</script>
<template>
  <div class="sky" ref="sky" :class="['sky' + scene, { mini }]" aria-hidden="true">
    <div class="harbor" :style="{backgroundImage:background}"></div>
    <i v-for="(style, i) in stars" :key="i" class="star" :class="{ twinkle: twinkleActive && i % 7 === 0 }" :style="style" />
    <img v-if="foregroundUrl" class="foreground" :src="foregroundUrl" alt="" draggable="false">
    <div v-if="snow" class="flakes"><i v-for="(style, i) in flakes" :key="i" :style="style" /></div>
  </div>
</template>
<style scoped>
.foreground { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; user-select: none }
</style>
