<script setup lang="ts">
import { computed, ref } from 'vue'
import { usePendulums } from './pendulum'
import { localOff, lowPower, reduced, weakNetMode } from './scene'
import { treeArt, asImage, slots } from './tree'
import { ornament, names } from './art'
import type { Wish } from './api'
import { pageSize, onPage } from './pages'
import { Plus } from 'lucide-vue-next'
import './pine-detail.css'

const p = defineProps<{
  styleId: number
  lights: number
  topper?: number | null
  wishes: Wish[]
  page?: number
  freshId?: string
  activeWishId?: string
  preview?: boolean
  choose?: boolean
  selected?: number
  pick?: number
  scale?: number
  stage?: 0 | 1 | 2 | 3 | 4
  sway?: boolean
}>()

const layer = ref<HTMLElement>()
const kick = usePendulums(layer, () => !!p.sway && !localOff.sway && !localOff.motion && !reduced.value)
defineEmits<{ open: [wish: Wish]; place: [slot: number] }>()

const bg = computed(() => asImage(treeArt(p.styleId, p.lights, lowPower.value || weakNetMode(), p.topper, p.stage ?? 4)))
const visible = computed(() => onPage(p.wishes, p.page ?? 0))
const empty = computed(() => slots.map((_, i) => (p.page ?? 0) * pageSize + i).filter(i => !visible.value.some(w => w.slot === i)))
const showGlints = computed(() => p.lights !== 3 && !localOff.lights && !localOff.motion && !reduced.value)
const glintCount = computed(() => (lowPower.value ? 9 : 18))

const pos = (i: number) => {
  const point = slots[i % pageSize]
  const scale = p.scale ?? 1
  return { left: 50 + (point.x / 5.6 - 50) * scale + '%', top: 94 + (point.y / 6.5 - 94) * scale + '%' }
}
</script>
<template>
  <div class="pine" :class="{ 'pine-lite': lowPower }" :style="{ '--growth': scale ?? 1 }">
    <div class="grown">
      <img :key="styleId + '-' + (stage ?? 4)" :src="bg" class="canopy" alt="" draggable="false">
      <div v-if="showGlints" class="glints" :data-light="lights" aria-hidden="true">
        <i
          v-for="n in glintCount"
          :key="n"
          :style="{
            left: 50 + Math.sin(n * 12.8) * (10 + n * (18 / glintCount) * 1.55) + '%',
            top: 17 + n * (68 / glintCount) + '%',
            animationDelay: -(n % 7) * 0.59 + 's',
          }"
        />
      </div>
    </div>
    <Transition name="branches">
      <div :key="page ?? 0" ref="layer" class="ornament-layer">
        <component
          :is="preview ? 'span' : 'button'"
          v-for="wish in visible"
          :key="wish.id"
          class="pendent"
          :class="{ justHung: wish.id === freshId }"
          :aria-pressed="activeWishId === undefined ? undefined : activeWishId === wish.id"
          :style="pos(wish.slot!)"
          :aria-label="(wish.author || '匿名朋友') + '的' + names[wish.ornament]"
          :title="(wish.author || '匿名朋友') + ' · ' + names[wish.ornament]"
          @pointerenter="kick"
          @pointerdown="kick"
          @click="!preview && $emit('open', wish)"
        >
          <span class="swing" :data-slot="wish.slot"><i v-html="ornament(wish.ornament)" /></span>
          <span v-if="wish.id === freshId" class="burst" aria-hidden="true"><b v-for="n in 10" :key="n" :style="{ rotate: n * 36 + 'deg' }" /></span>
        </component>
      </div>
    </Transition>
    <template v-if="choose">
      <button
        v-for="i in empty"
        :key="'s' + i"
        class="spot"
        :class="{ chosen: i === selected }"
        :style="pos(i)"
        :aria-label="'枝位 ' + ((i % pageSize) + 1)"
        :aria-pressed="i === selected"
        @click="$emit('place', i)"
      >
        <i v-if="i === selected" :key="pick" v-html="ornament(pick!)" /><Plus v-else :size="15" />
      </button>
    </template>
  </div>
</template>
