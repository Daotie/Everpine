<script setup lang="ts">
import { computed, ref, onMounted, onBeforeUnmount, nextTick } from 'vue'
import {
  Compass, Bell, KeyRound, Music2, SlidersHorizontal, X, Snowflake, Wind, Sprout, Sparkles, WandSparkles, PencilLine,
  WifiOff, Globe, Download, ShieldCheck, Activity,
} from 'lucide-vue-next'
import CeremonyBanner from './CeremonyBanner.vue'
import SpaceStamp from './SpaceStamp.vue'
import { modes, stageInfo } from './growth'
import { autoWeakNet, localOff, lowPower, reduced, volatile } from './scene'
import { locale, t, type Locale } from './i18n'
import { canInstallPwa, triggerInstallPwa } from './pwa'
import type { Tree } from './api'
import MusicPlayer from './MusicPlayer.vue'

const props = defineProps<{ due: number; tree: Tree; owner: boolean; progress: number; newYearEnabled?: boolean }>()
const emit = defineEmits<{ notifications: []; keys: []; edit: []; preview: [fraction: number]; navigate: [path: string] }>()
const open = ref('')
const playing = ref(false)
const root = ref<HTMLElement>()
const demo = computed(() => props.tree.id === 'demo')

const settings = [
  { id: 'snow', icon: Snowflake },
  { id: 'sway', icon: Wind },
  { id: 'lights', icon: Sparkles },
  { id: 'growth', icon: Sprout },
  { id: 'motion', icon: WandSparkles },
  { id: 'weakNet', icon: WifiOff },
] as const

const spaces = [
  { path: '/collective', label: 'collective', sub: 'collectiveHint' },
  { path: '/village', label: 'village', sub: 'villageHint' },
  { path: '/capsules', label: 'capsules', sub: 'capsulesHint' },
  { path: '/memories', label: 'memories', sub: 'memoriesHint' },
] as const
const newYearPath = computed(() => props.tree.year === 2027 && props.tree.share ? '/newyear/' + props.tree.share : '/newyear')

function statusText(id: typeof settings[number]['id']): string {
  if (id === 'growth' && demo.value) return t('growthHint')
  if (id === 'growth') return modes[props.tree.growth] + (props.tree.growth !== 'off' ? ' · ' + Math.floor(props.progress * 100) + '%' : '')
  if (id === 'snow' || id === 'sway') return props.tree[id] ? t('ownerOn') : t('ownerOff')
  if (id === 'lights') return props.tree.lights !== 3 ? t('defaultOn') : t('unlit')
  if (id === 'weakNet') return autoWeakNet.value ? t('slow') : t('economy')
  return t('defaultOn')
}

function toggle(name: string) {
  open.value = open.value === name ? '' : name
}
function close() {
  const previous = open.value
  open.value = ''
  void nextTick(() => root.value?.querySelector<HTMLButtonElement>('[data-toggle="' + previous + '"]')?.focus({ preventScroll: true }))
}
function go(path: string) {
  open.value = ''
  emit('navigate', path)
}
function onLocale(e: Event) {
  locale.value = (e.target as HTMLSelectElement).value as Locale
}
function outside(e: Event) {
  if (e.target instanceof Node && !root.value?.contains(e.target)) open.value = ''
}
function keys(e: KeyboardEvent) {
  if (open.value && e.key === 'Escape') {
    e.preventDefault()
    close()
  }
}
onMounted(() => {
  document.addEventListener('pointerdown', outside)
  document.addEventListener('focusin', outside)
  document.addEventListener('keydown', keys)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', outside)
  document.removeEventListener('focusin', outside)
  document.removeEventListener('keydown', keys)
})
</script>
<template>
  <div class="nav-controls" ref="root">
    <button class="round" :title="t('music')" data-toggle="music" :aria-expanded="open === 'music'" aria-controls="radio" @click="toggle('music')">
      <span v-if="playing" class="equalizer" aria-hidden="true"><i /><i /><i /><i /></span><Music2 v-else />
    </button>
    <button class="round" :title="t('scene')" data-toggle="scene" :aria-expanded="open === 'scene'" aria-controls="effects" @click="toggle('scene')"><SlidersHorizontal /></button>
    <button class="nav-card collective-nav" :title="t('space')" :aria-label="t('space')" aria-controls="spaces" data-toggle="spaces" :aria-expanded="open === 'spaces'" @click="toggle('spaces')"><Compass /><span>{{ t('space') }}</span><i v-if="due" class="notice-dot" :aria-label="t('unread')"/></button>
    <CeremonyBanner ambient />
    <section v-if="open === 'spaces'" id="spaces" class="mini-panel">
      <header><h3>{{ t('space') }}</h3><button :title="t('closeSpace')" @click="close"><X /></button></header>

      <div class="space-links">
        <button v-if="newYearEnabled" type="button" class="space-row newyear-row" @click="go(newYearPath)">
          <Sparkles />
          <div><b>{{ t('newYear') }}</b><sub>{{ t('newYearHint') }}</sub></div>
        </button>
        <button v-for="sp in spaces" :key="sp.path" type="button" class="space-row" @click="go(sp.path)">
          <SpaceStamp :path="sp.path" />
          <div><b>{{ t(sp.label) }}</b><sub>{{ t(sp.sub) }}</sub></div>
        </button>
      </div>
      <div class="space-tools">
        <button @click="open=''; emit('notifications')"><Bell/>{{ t('notifications') }} <b v-if="due">{{ due }}</b></button>
        <button @click="open=''; emit('keys')"><KeyRound/>{{ t('keys') }}</button>
        <button @click="go('/privacy')"><ShieldCheck/>{{ t('privacy') }}</button>
        <button @click="go('/status')"><Activity/>{{ t('status') }}</button>
      </div>
      <div class="space-aux"><button @click="go('/status#feedback')">{{ t('feedback') }}</button><button @click="go('/status#changelog')">{{ t('changes') }}</button></div>
      <CeremonyBanner compact />
    </section>
    <MusicPlayer v-show="open === 'music'" id="radio" :recommendation="tree.track" @playing="playing = $event" @close="close" />

    <section id="effects" class="mini-panel effects" :aria-label="t('scene')" v-if="open === 'scene'">
      <header><h3>{{ t('preferences') }}</h3><button :title="t('closePreferences')" @click="close"><X /></button></header>
      <label v-if="demo" class="growth-range">
        <span>{{ t('growthPreview') }} <b>{{ stageInfo(progress).name }} · {{ Math.round(progress*100) }}%</b></span>
        <input :aria-label="t('growthPreview')" type="range" min="0" max="100" step="1" :value="Math.round(progress*100)" :disabled="localOff.growth" :aria-valuetext="stageInfo(progress).name + Math.round(progress*100) + '%'" @input="emit('preview', ($event.target as HTMLInputElement).valueAsNumber / 100)">
        <span><small>{{ t('seedling') }}</small><small>{{ localOff.growth ? t('noGrowth') : t('fullGrown') }}</small></span>
      </label>
      <p>{{ demo ? t('demoEffects') : t('treeEffects') }}</p>
      <div class="setting" v-for="item in settings" :key="item.id">
        <component :is="item.icon" />
        <div>{{ t(item.id) }}<sub>{{ statusText(item.id) }}</sub></div>
        <button
          type="button"
          role="switch"
          :aria-label="t(item.id)"
          :aria-checked="item.id === 'weakNet' ? localOff.weakNet : !localOff[item.id]"
          @click="localOff[item.id] = !localOff[item.id]"
        >
          <template v-if="item.id === 'weakNet'">{{ localOff.weakNet ? t('on') : t('off') }}</template>
          <template v-else>{{ localOff[item.id] ? t('localOff') : (item.id === 'snow' || item.id === 'sway' || item.id === 'growth' ? t('follow') : t('on')) }}</template>
          <i />
        </button>
      </div>
      <p v-if="reduced">{{ t('reduce') }}</p>
      <p v-else-if="lowPower">{{ t('lowPower') }}</p>
      <p v-if="volatile">{{ t('volatile') }}</p>
      <button v-if="owner" class="minor block" @click="open = ''; emit('edit')"><PencilLine />{{ t('editTree') }}</button>

      <div class="lang-row">
        <Globe />
        <span>{{ t('language') }}</span>
        <select aria-describedby="language-hint" :value="locale" :aria-label="t('changeLanguage')" @change="onLocale">
          <option value="zh-CN">简体中文</option>
          <option value="zh-TW">繁體中文</option>
          <option value="en">English</option>
        </select>
      </div>
      <p id="language-hint">{{ t('languageHint') }}</p>
      <button v-if="canInstallPwa" type="button" class="minor block" @click="triggerInstallPwa"><Download />{{ t('installApp') }}</button>
    </section>
  </div>
</template>

<style scoped>
.space-tools button{overflow-wrap:anywhere;line-height:1.2;white-space:normal}
.setting button{flex-shrink:0}

.collective-nav{position:relative}.notice-dot{position:absolute;top:2px;right:2px;box-shadow:0 0 0 2px #0f2445,0 0 6px #ffda9988;width:7px;height:7px;background:#ffca76;border-radius:50%}#spaces{width:min(416px,92vw);padding:18px;background:linear-gradient(155deg,#142f50f7,#091d35fc);color:#fff4d7;border:1px solid #eed09959;box-shadow:inset 0 1px #fff1,0 12px 56px #020c26a6}
#spaces header button{color:#ffe7b6;background:#ffffff15}
.space-tools{border-block:1px solid #ffffff25;display:grid;grid-template-columns:1fr 1fr;padding:6px 0}.space-tools button,.space-aux button{font:14px var(--sans);min-height:40px;border-radius:6px}.space-tools b{color:#ffd28a}.space-tools svg{width:16px;color:#edc588}.space-aux{display:flex;justify-content:space-around;margin:2px 0 10px}.space-aux button{font-size:13px;color:#bbd0e1}.space-links{margin-top:14px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-bottom:12px}
.space-row{display:flex;flex-direction:column;padding:10px 2px 12px;gap:4px;background:#ffffff09;border-radius:9px}
.space-row:hover{transform:translateY(-2px);background-color:#ffdfa11a;border-color:#fed991aa}
.space-row .space-stamp{width:54px;height:54px;filter:drop-shadow(0 3px 5px #020f27aa)}
.space-row b{font:600 15px var(--sans);letter-spacing:.04em}
.space-row sub{color:#bbd0e1;font-size:11px;bottom:0}
.effects{max-height:78dvh}
.growth-range{display:block;margin-top:14px;padding:12px 14px;background:linear-gradient(130deg,#154550,#102442);border-radius:14px;color:#fff4d4;font-size:13px}
.growth-range span{float:none;color:#fff4d4;display:flex;align-items:center;justify-content:space-between}
.growth-range small{color:inherit;font-size:11px}.growth-range b{color:#ffdb93}
.growth-range input{width:100%;padding:0;height:28px;margin:2px 0;accent-color:#f4c26c;cursor:ew-resize}
.effects:has(.growth-range input:active){background:none;box-shadow:none}
.effects:has(.growth-range input:active)>:not(.growth-range){visibility:hidden}
@media(max-width:480px){.space-row sub{font-size:10px}.space-row .space-stamp{width:44px;height:44px}#spaces{padding:14px}}
.lang-row { display: flex; align-items: center; gap: 7px; font-size: 12px; font-weight: 600; color: #243547; padding: 8px 2px 6px; border-top: 1px solid rgba(120,96,70,.2); }
.lang-row svg { width: 14px; height: 14px; color: #8c4820; flex-shrink: 0; }
.lang-row select { flex-shrink:0; margin-left: auto; width: auto; background: #fff; border: 1px solid rgba(120,96,70,.32); color: #1d2d3d; border-radius: 7px; padding: 4px 8px; font-size: 12px; }
</style>
