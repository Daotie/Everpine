<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { cue } from '../audioEngine'
import { reduced, localOff, lowPower } from '../scene'
import { resolveStationery } from '../stationery'
import GiftWrap from '../GiftWrap.vue'
import type { Capsule } from './capsules'

const props = defineProps<{ cap: Capsule; opening: boolean }>()
const emit = defineEmits<{ done: [] }>()
const phase = ref(0)
const sheet = resolveStationery(props.cap.paper, 0)
const timers: number[] = []
const dialog = ref<HTMLDialogElement>()
const stages = props.opening ? ['拆开包装', '取出信件', '展开信纸'] : ['折叠信纸', '放入包装', '盖上火漆']
// All moving parts share a timeline. Reversing it preserves the folds and the depth order.
const duration = lowPower.value ? 3350 : 4600
const changes = props.opening ? [0, 38, 64] : [0, 36, 80]
const sounds = props.opening ? ['receive', 'ribbon', 'unfold'] as const : ['page', 'envelope', 'wax'] as const
const beats = props.opening ? [7, 41, 66] : [6, 40, 89]
let finished = false
function finish() {
  if (finished) return
  finished = true
  timers.forEach(clearTimeout)
  dialog.value?.close()
  emit('done')
}
onMounted(() => {
  if (reduced.value || localOff.motion || !dialog.value?.showModal) return finish()
  dialog.value.showModal()
  changes.forEach((at, i) => {
    timers.push(window.setTimeout(() => { phase.value = i }, duration * at / 100))
    timers.push(window.setTimeout(() => cue(sounds[i]), duration * beats[i] / 100))
  })
  timers.push(window.setTimeout(finish, duration))
})
watch(() => reduced.value || localOff.motion, stop => { if (stop) finish() })
onBeforeUnmount(() => timers.forEach(clearTimeout))
</script>

<template>
  <dialog ref="dialog" class="ritual" :style="{ '--duration': duration + 'ms' }" aria-label="信件动画" @cancel.prevent="finish">
    <div class="sequence" :class="{ opening, lite: lowPower }" aria-hidden="true"
         :style="{ '--stock': sheet.paper, '--verso': sheet.paperAlt,
                   '--ink': sheet.ink }">
      <div class="floor" />
      <!-- The lid starts behind the letter and passes in front once the paper is inside. -->
      <GiftWrap class="parcel lining" :wrap-id="cap.wrap" />
      <div class="letter">
        <div class="leaf centre">
          <div class="recto">
            <!-- Decorative lines only. The message never enters the illustration. -->
            <svg viewBox="0 0 220 84" fill="none" stroke="currentColor">
              <g stroke-width="1.45" stroke-linecap="round" opacity=".58">
                <path d="M25 14q8-10 5 0t8-2 2 1 11-2 4 2t15-2m5 1q8-7 6 0t9-1 6 1 9-1 9 2l16-3m6 2q6-7 6-1t7 0 9 1 10-2l28 2"/>
                <path d="M25 33q11-10 7-2t6 1 8 0 16-2m7 1q9-8 8 1t9-2 8 0 13 1 8 0l13-1m6 0q7-6 7 0t7 0 4 1 16-2 11 2l12-1"/>
                <path d="M25 50q12-9 10 0t7-2 6 1 10-2 10 0l9 2m9 0q12-10 7-1t8 0 10 0 15-1l16 2"/>
                <path d="M25 68q9-9 9 0t10-2 12 1 8 0 14-1l20 2m6 0q8-7 9-1t10-2 11 2 10 0l21-1"/>
              </g>
            </svg>
          </div>
        </div>
        <div class="leaf bottom-fold">
          <div class="recto">
            <svg viewBox="0 0 220 84" fill="none" stroke="currentColor">
              <path d="M24 13H196M24 30H196M24 47H107" opacity=".18"/>
              <path d="M139 55c34-20 23-26 14-13s10 14 15 4q-5 11 6 0t4 2 12-4m-48 18 42-7" stroke-width="1.6"/>
              <path :d="sheet.corner" transform="translate(214 78) rotate(180)" />
            </svg>
          </div>
          <div class="verso" />
        </div>
        <div class="leaf top-fold">
          <div class="recto">
            <svg viewBox="0 0 220 84" fill="none" stroke="currentColor">
              <path :d="sheet.corner" transform="translate(6 6)" />
              <path :d="sheet.corner" transform="translate(214 6) scale(-1 1)" />
              <path :d="sheet.mark" transform="translate(94 15)" stroke-width="1.6"/>
              <path d="M35 32H82m56 0h47M24 67H196" opacity=".35"/>
              <path d="M26 61q16-14 8-2t9-2 7 0 9 0 10 0l15 1" stroke-width="1.6"/>
            </svg>
          </div>
          <div class="verso">
            <svg viewBox="0 0 220 84" fill="none" stroke="currentColor">
              <path d="M11 8H209V76H11ZM16 13H204V71H16Z" opacity=".45"/>
              <path d="M38 42H78m64 0h40" opacity=".55"/>
              <path :d="sheet.mark" transform="translate(94 26)" stroke-width="1.6"/>
            </svg>
          </div>
        </div>
      </div>
      <GiftWrap class="parcel pocket" :wrap-id="cap.wrap" />
      <svg v-if="!lowPower" class="glints" viewBox="0 0 360 360" fill="currentColor">
        <path v-for="(at,i) in [[26,125],[70,72],[310,76],[332,213],[268,291],[88,293],[47,253]]"
          :key="i" :transform="'translate(' + at.join(' ') + ') scale(' + (i % 2 ? .6 : 1) + ')'"
          d="M0-12Q1-1 8 0Q1 1 0 12Q-1 1-8 0Q-1-1 0-12" />
      </svg>
    </div>
    <p :key="phase" role="status">{{ stages[phase] }}</p>
    <div class="track" aria-hidden="true"><i /></div>
    <button type="button" @click="finish">跳过动画</button>
  </dialog>
</template>

<style scoped>
.ritual {
  margin:auto; padding:6px; background:none; border:0; color:var(--ep-cream,#fffaed);
  text-align:center; box-shadow:none; max-width:100vw; max-height:100dvh; overflow:visible;
}
.ritual::backdrop {
  background:radial-gradient(ellipse at 50% 42%,#25486af5,#091e39f7 50%,#06152afa 100%);
}
.sequence {
  --direction:normal; --ease:cubic-bezier(.42,.05,.22,1);
  position:relative; width:min(88vw,408px,calc(100dvh - 146px)); aspect-ratio:1; margin:auto;
  perspective:900px; perspective-origin:50% 30%; overflow:clip;
}
.opening { --direction:reverse }
.floor {
  position:absolute; inset:84% 10% 3%; border-radius:50%;
  background:radial-gradient(ellipse,#020c21a6,transparent 70%); animation-name:shadow;
}
.letter {
  position:absolute; inset:37% 16.5%; transform-style:preserve-3d; color:var(--ink);
  animation-name:insert;
}
.leaf,.recto,.verso { position:absolute; inset:0; border-radius:2px }
.leaf { transform-style:preserve-3d; box-shadow:0 12px 24px #07132638 }
.top-fold { top:-100%; bottom:100%; transform-origin:bottom; animation-name:top-turn }
.bottom-fold { top:100%; bottom:-100%; transform-origin:top; animation-name:bottom-turn }
.recto,.verso {
  backface-visibility:hidden; background:linear-gradient(112deg,#fff1,transparent 65%,#733a0c08),var(--stock);
  box-shadow:inset 0 0 0 1px #84552d12;
}
.recto svg,.verso svg { display:block; width:100%; height:100% }
.verso { transform:rotateX(180deg); background:linear-gradient(#fff1,transparent 85%,#43291112),var(--verso) }
.centre .recto {
  background:linear-gradient(#24150f13,transparent 9%,transparent 90%,#42210a12),var(--stock);
  animation-name:crease;
}
.top-fold .recto,.bottom-fold .recto { animation-name:shade-top }
.bottom-fold .recto { animation-name:shade-bottom }
.sequence .parcel {
  position:absolute; width:100%; margin:0; left:0; top:14.545%; animation-name:lift;
}
.sequence .parcel :deep(.wrap-svg) { filter:drop-shadow(0 10px 12px #020d203d) }
.lining :deep(.wrap-ribbon),.lining :deep(.wrap-seal) { display:none }
.sequence .parcel.lining { animation-name:lift,hide-lining }
.pocket :deep(.wrap-lid),.pocket :deep(.wrap-folio-flap) { transform-origin:50% 0; animation-name:lid }
.pocket.wrap-box :deep(.wrap-lid) { animation-name:box-lid }
.lining.wrap-box :deep(.wrap-lid) { display:none }
.lining :deep(.wrap-lid),.lining :deep(.wrap-folio-flap) {
  transform-origin:50% 0; transform:rotateX(163deg); filter:brightness(.78);
}
.pocket :deep(.wrap-ribbon) { animation-name:bind }
.pocket :deep(.wrap-scroll-left) { animation-name:roll; --offset:-16px }
.pocket :deep(.wrap-scroll-right) { animation-name:roll; --offset:16px }
.pocket :deep(.wrap-seal) { animation-name:stamp; filter:drop-shadow(0 2px 2px #3e1a0b7a) }
.glints { position:absolute; inset:0; color:var(--ep-gold,#ffda99); width:100%; animation-name:spark }
.sequence :deep(*) {
  animation-duration:var(--duration); animation-timing-function:var(--ease);
  animation-direction:var(--direction); animation-fill-mode:both;
}
.lite .parcel :deep(.wrap-svg) { filter:none }
.lite .leaf { box-shadow:none }
.ritual p { color:inherit; font:600 22px/1.5 var(--serif); letter-spacing:.12em; margin:4px 0 10px; animation:caption .34s ease-out }
.track { width:114px; height:2px; margin:0 auto 20px; background:#fff3; border-radius:4px }
.track i { display:block; height:100%; background:var(--ep-gold,#ffda99); transform-origin:left; animation:progress var(--duration) linear both }
.ritual button {
  padding:0 22px; background:var(--ep-glass,#091b388f); color:var(--ep-cream,#fffaed);
  border:1px solid var(--ep-rim,#fff4da52); border-radius:99px; transition:background .22s,transform .22s;
}
.ritual button:hover { background:#ffffff19; transform:translateY(-2px) }
.ritual button:active { transform:scale(.96) }

@keyframes bottom-turn {
  0%,6% { transform:rotateX(0) }
  21%,100% { transform:rotateX(179.4deg) }
}
@keyframes top-turn {
  0%,19% { transform:rotateX(0) }
  36%,100% { transform:translateZ(2px) rotateX(-179.5deg) }
}
@keyframes shade-bottom { 0%,6% { filter:brightness(1) } 14%,100% { filter:brightness(.7) } }
@keyframes shade-top { 0%,19% { filter:brightness(1) } 28%,100% { filter:brightness(.68) } }
@keyframes crease {
  0%,10% { box-shadow:inset 0 0 0 #46291400 }
  19%,23% { box-shadow:inset 0 -45px 28px #46291440 }
  30%,100% { box-shadow:inset 0 55px 28px #46291438 }
}
@keyframes insert {
  0%,6% { transform:translateY(0) rotateX(7deg) rotateY(-7deg) rotateZ(-5deg) }
  20% { transform:translateY(-12%) rotateX(19deg) rotateY(9deg) rotateZ(2deg) }
  35% { transform:translateY(-35%) rotateX(-14deg) rotateY(-8deg) rotateZ(-3deg) }
  46% { transform:translateY(-94%) rotateX(-7deg) rotateY(3deg) rotateZ(2deg) scale(.93) }
  62%,100% { transform:translateY(8%) rotateX(0) rotateY(0) rotateZ(0) scale(.86) }
}
@keyframes lift {
  0%,32% { transform:translateY(40%) scale(.75); opacity:0 }
  45% { transform:translateY(25%) scale(.96); opacity:1 }
  65%,83% { transform:translateY(0) scale(1); opacity:1 }
  89% { transform:translateY(1%) scale(.97) }
  95%,100% { transform:translateY(0) scale(1.025) }
}
@keyframes hide-lining { 0%,62% { visibility:visible } 62.01%,100% { visibility:hidden } }
@keyframes lid {
  0%,62% { opacity:0; transform:perspective(460px) rotateX(163deg) }
  62.01% { opacity:1; transform:perspective(460px) rotateX(163deg) }
  76%,100% { opacity:1; transform:perspective(460px) rotateX(0) }
}
@keyframes box-lid {
  0%,60% { transform:translateY(-69px) rotate(-13deg); opacity:0 }
  66% { transform:translateY(-30px) rotate(-6deg); opacity:1 }
  75%,100% { transform:translateY(0) rotate(0); opacity:1 }
}
@keyframes roll { 0%,59% { transform:translateX(var(--offset)) } 74%,100% { transform:translateX(0) } }
@keyframes bind {
  0%,71% { transform:scaleX(1.45) scaleY(.1) rotate(-15deg); opacity:0 }
  78% { transform:scaleX(.95) scaleY(1.15); opacity:1 }
  83%,100% { transform:none; opacity:1 }
}
@keyframes stamp {
  0%,80% { opacity:0; transform:translateY(-32px) scale(2.4) rotate(-28deg) }
  84% { opacity:1; transform:translateY(-14px) scale(1.7) rotate(-9deg) }
  89% { opacity:1; transform:scale(.85) }
  93% { transform:scale(1.08) }
  97%,100% { opacity:1; transform:scale(1) }
}
@keyframes spark {
  0%,88% { opacity:0; transform:scale(.55) }
  94% { opacity:1; transform:scale(.98) }
  100% { opacity:0; transform:scale(1.1) }
}
@keyframes shadow {
  0%,20% { opacity:.64; transform:scale(.8) }
  38% { opacity:.17; transform:scale(.52) }
  54%,89% { opacity:.9; transform:scale(1.1) }
  100% { opacity:.7; transform:scale(.97) }
}
@keyframes progress { from { transform:scaleX(0) } to { transform:scaleX(1) } }
@keyframes caption { from { opacity:0; transform:translateY(5px) } }
</style>
