<script setup lang="ts">
import { computed, ref, onMounted, onBeforeUnmount, nextTick } from 'vue'
import {
  Compass, Bell, KeyRound, Music2, SlidersHorizontal, X, Snowflake, Wind, Sprout, Sparkles, WandSparkles, PencilLine,
  WifiOff, Globe, Download, Home, Hourglass, BookHeart, ShieldCheck, Activity,
} from 'lucide-vue-next'
import CeremonyBanner from './CeremonyBanner.vue'
import SpaceStamp from './SpaceStamp.vue'
import { modes, stageInfo } from './growth'
import { autoWeakNet, localOff, lowPower, reduced, volatile } from './scene'
import { locale, type Locale } from './i18n'
import { canInstallPwa, triggerInstallPwa } from './pwa'
import type { Tree } from './api'
import MusicPlayer from './MusicPlayer.vue'

const props = defineProps<{ due: number; tree: Tree; owner: boolean; progress: number }>()
const emit = defineEmits<{ notifications: []; keys: []; edit: []; preview: [fraction: number]; navigate: [path: string] }>()
const open = ref('')
const playing = ref(false)
const root = ref<HTMLElement>()
const demo = computed(() => props.tree.id === 'demo')

const settings = [
  { id: 'snow', name: '飘雪', icon: Snowflake },
  { id: 'sway', name: '挂件摇摆', icon: Wind },
  { id: 'lights', name: '灯光与星辉', icon: Sparkles },
  { id: 'growth', name: '树木成长', icon: Sprout },
  { id: 'motion', name: '页面过渡动画', icon: WandSparkles },
  { id: 'weakNet', name: '弱网省流模式', icon: WifiOff },
] as const

const spaces = [
  { path: '/collective', label: '共生之树', sub: '汇聚每一棵冬枝', icon: Sparkles },
  { path: '/village', label: '冬日小镇', sub: '和朋友点亮小镇', icon: Home },
  { path: '/capsules', label: '时间胶囊', sub: '写给未来的信', icon: Hourglass },
  { path: '/memories', label: '冬日纪念馆', sub: '重温历年的祝福', icon: BookHeart },
] as const

function statusText(id: typeof settings[number]['id']): string {
  if (id === 'growth' && demo.value) return '拖动滑块查看五个阶段'
  if (id === 'growth') return modes[props.tree.growth] + (props.tree.growth !== 'off' ? ' · ' + Math.floor(props.progress * 100) + '%' : '')
  if (id === 'snow' || id === 'sway') return props.tree[id] ? '树主已开启' : '树主已关闭'
  if (id === 'lights') return props.tree.lights !== 3 ? '默认开启' : '此树未亮灯'
  if (id === 'weakNet') return autoWeakNet.value ? '已自动侦测弱网' : '精简动效与资源'
  return '默认开启'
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
    <button class="round" title="音乐播放器" data-toggle="music" :aria-expanded="open === 'music'" aria-controls="radio" @click="toggle('music')">
      <span v-if="playing" class="equalizer" aria-hidden="true"><i /><i /><i /><i /></span><Music2 v-else />
    </button>
    <button class="round" title="场景动效" data-toggle="scene" :aria-expanded="open === 'scene'" aria-controls="effects" @click="toggle('scene')"><SlidersHorizontal /></button>
    <button class="nav-card collective-nav" title="冬枝空间" aria-label="冬枝空间" aria-controls="spaces" data-toggle="spaces" :aria-expanded="open === 'spaces'" @click="toggle('spaces')"><Compass /><span>冬枝空间</span><i v-if="due" class="notice-dot" aria-label="有未读通知"/></button>
    <CeremonyBanner ambient />
    <section v-if="open === 'spaces'" id="spaces" class="mini-panel">
      <header><h3>冬枝空间</h3><button title="收起冬枝空间" @click="close"><X /></button></header>

      <div class="space-links">
        <button v-for="sp in spaces" :key="sp.path" type="button" class="space-row" @click="go(sp.path)">
          <SpaceStamp :path="sp.path" />
          <div><b>{{ sp.label }}</b><sub>{{ sp.sub }}</sub></div>
        </button>
      </div>
      <div class="space-tools">
        <button @click="open=''; emit('notifications')"><Bell/>通知中心 <b v-if="due">{{ due }}</b></button>
        <button @click="open=''; emit('keys')"><KeyRound/>查询密钥</button>
        <button @click="go('/privacy')"><ShieldCheck/>隐私与安全</button>
        <button @click="go('/status')"><Activity/>服务状态</button>
      </div>
      <div class="space-aux"><button @click="go('/status#feedback')">意见反馈</button><button @click="go('/status#changelog')">更新日志</button></div>
      <CeremonyBanner compact />
    </section>
    <MusicPlayer v-show="open === 'music'" id="radio" :recommendation="tree.track" @playing="playing = $event" @close="close" />

    <section id="effects" class="mini-panel effects" aria-label="场景动效" v-if="open === 'scene'">
      <header><h3>场景与偏好</h3><button title="收起动效设置" @click="close"><X /></button></header>
      <label v-if="demo" class="growth-range">
        <span>生长预览 <b>{{ stageInfo(progress).name }} · {{ Math.round(progress*100) }}%</b></span>
        <input aria-label="生长预览" type="range" min="0" max="100" step="1" :value="Math.round(progress*100)" :disabled="localOff.growth" :aria-valuetext="stageInfo(progress).name + Math.round(progress*100) + '%'" @input="emit('preview', ($event.target as HTMLInputElement).valueAsNumber / 100)">
        <span><small>幼苗</small><small>{{ localOff.growth ? '本机已关闭成长' : '满枝' }}</small></span>
      </label>
      <p>{{ demo ? '示例树默认开启动效，开关只影响本机显示。' : '默认跟随树主。关闭只影响这台设备。' }}</p>
      <div class="setting" v-for="item in settings" :key="item.id">
        <component :is="item.icon" />
        <div>{{ item.name }}<sub>{{ statusText(item.id) }}</sub></div>
        <button
          type="button"
          role="switch"
          :aria-label="item.name"
          :aria-checked="item.id === 'weakNet' ? localOff.weakNet : !localOff[item.id]"
          @click="localOff[item.id] = !localOff[item.id]"
        >
          <template v-if="item.id === 'weakNet'">{{ localOff.weakNet ? '已开启' : '未开启' }}</template>
          <template v-else>{{ localOff[item.id] ? '本机关闭' : (item.id === 'snow' || item.id === 'sway' || item.id === 'growth' ? '跟随树主' : '已开启') }}</template>
          <i />
        </button>
      </div>
      <p v-if="reduced">系统已要求减少动态效果，飘雪、摇摆与过渡动画已暂停。</p>
      <p v-else-if="lowPower">已根据当前设备性能自动精简雪花与星光数量，以保持流畅体验。</p>
      <p v-if="volatile">此浏览器无法保存，设置只在本次有效。</p>
      <button v-if="owner" class="minor block" @click="open = ''; emit('edit')"><PencilLine />修改树主设置</button>

      <div class="lang-row">
        <Globe />
        <span>界面语言</span>
        <select :value="locale" aria-label="切换语言" @change="onLocale">
          <option value="zh-CN">简体中文</option>
          <option value="zh-TW">繁體中文</option>
          <option value="en">English</option>
        </select>
      </div>
      <button v-if="canInstallPwa" type="button" class="minor block" @click="triggerInstallPwa"><Download />安装冬枝到桌面 (PWA)</button>
    </section>
  </div>
</template>

<style scoped>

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
.lang-row select { margin-left: auto; width: auto; background: #fff; border: 1px solid rgba(120,96,70,.32); color: #1d2d3d; border-radius: 7px; padding: 4px 8px; font-size: 12px; }
</style>
