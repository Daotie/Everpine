<script setup lang="ts">
import { computed, useId } from 'vue'
import { resolveWrap, type WrapCustom, type WrapId } from './wrapping'

const props = defineProps<{
  wrapId?: WrapId | string | null
  custom?: WrapCustom | null
  unwrapping?: boolean
  compact?: boolean
}>()

const w = computed(() => resolveWrap(props.wrapId, props.custom))
const uid = useId()
const ink = (type: string) => 'url(#' + uid + '-' + type + ')'
const centre = computed(() => ({box: 94, folio: 81, scroll: 78, satchel: 69, envelope: 87})[w.value.container])
const motifs = {
  plaid: 'M6 0V30M0 6H30M12 0V30M0 12H30',
  stars: 'M15 7l2 6 6 2-6 2-2 6-2-6-6-2 6-2zM3 0v6M0 3h6',
  clean: '',
  damask: 'M15 1Q12 11 1 15Q12 18 15 29Q18 18 29 15Q18 11 15 1ZM15 10l3 5-3 5-3-5Z',
  constellation: 'M0 16L7 8L20 20L30 16M6 8a1 1 0 1 0 2 0a1 1 0 1 0-2 0M20 16v8m-4-4h8',
  botanical: 'M6 24L22 8M11 19l1-8m4 4 2-9m-7 13 10-1m-5-4 9-1',
  airmail: 'M1 16L16 1M16 29L29 16',
  kraft: 'M4 8l5 1m-2 14 3-2m10-8 4-1m-4 11 2 2',
  crystal: 'M15 5v20M6 10l18 10M6 20l18-10M12 8l3 3 3-3M12 22l3-3 3 3',
  wood: 'M0 2q10 5 30 0M0 9Q11 16 30 9M0 22q15-7 30 0M6 16Q14 11 22 16Q14 21 6 16Z',
  lunar: 'M17 6A9 9 0 1 0 24 18Q11 20 17 6ZM23 6v6m-3-3h6',
  dots: 'M7 5a2 2 0 1 0 0 4a2 2 0 1 0 0-4M22 20a2 2 0 1 0 0 4a2 2 0 1 0 0-4',
}
const seals = {
  'wax-star': 'M0-11L3-4 11-3 5 2 7 10 0 6-7 10-5 2-11-3-3-4Z',
  'wax-pine': 'M0-12L-6-3H-3L-9 3H-5L-11 8H-1V11H1V8H11L5 3H9L3-3H6Z',
  'wax-moon': 'M4-10A11 11 0 1 0 10 4Q-5 6 4-10ZM7-7l1 3 3 1-3 1-1 3-1-3-3-1 3-1Z',
  'wax-heart': 'M0-6C-8-15-18-3 0 10C18-3 8-15 0-6Z',
  'tag-knot': 'M0-9L11-1 0 10-11-1ZM-1-4v7h2v-7Z',
  sticker: '',
}
</script>

<template>
  <div
    class="gift-wrap"
    :class="['wrap-' + w.container, 'anim-' + w.animation, { unwrapping, compact }]"
    :style="{
      '--w-p': w.primary,
      '--w-s': w.secondary,
      '--w-a': w.accent,
      '--w-r': w.ribbonColor,
      '--w-seal': w.sealColor,
    }"
    aria-hidden="true"
  >
    <svg viewBox="0 0 220 156" class="wrap-svg">
      <defs>
        <linearGradient :id="uid+'-shade'" x2=".23" y2="1">
          <stop stop-color="#fff" stop-opacity=".3"/><stop offset=".36" stop-color="#fff5db" stop-opacity=".04"/>
          <stop offset=".85" stop-color="#582402" stop-opacity=".08"/><stop offset="1" stop-color="#290e02" stop-opacity=".24"/>
        </linearGradient>
        <linearGradient :id="uid+'-silk'">
          <stop stop-color="#351504" stop-opacity=".29"/><stop offset=".22" stop-color="#fff9df" stop-opacity=".55"/>
          <stop offset=".54" stop-color="white" stop-opacity="0"/><stop offset="1" stop-color="#170802" stop-opacity=".25"/>
        </linearGradient>
        <pattern :id="uid+'-print'" width="30" height="30" patternUnits="userSpaceOnUse">
          <rect width="30" height="30" :fill="w.primary"/>
          <path v-if="w.pattern==='plaid'" d="M3 0V30M0 3H30" :stroke="w.secondary" stroke-width="6"/>
          <path :d="motifs[w.pattern]" :stroke="w.ribbonColor" stroke-width="1" opacity=".46" fill="none"/>
        </pattern>
      </defs>
      <g v-if="w.container==='box'">
        <rect x="24" y="44" width="172" height="98" rx="7" :fill="ink('print')" :stroke="w.secondary" stroke-width="2"/>
        <rect x="24" y="44" width="172" height="98" rx="7" :fill="ink('shade')"/>
        <path d="M24 51h172v7L24 65Z" fill="#190714" opacity=".25"/>
      </g>
      <g v-else-if="w.container==='satchel'">
        <path d="M42 38H178L190 138Q191 145 182 145H38Q29 145 30 138Z" :fill="ink('print')" :stroke="w.accent"/>
        <path d="M42 38H178L190 138Q191 145 182 145H38Q29 145 30 138Z" :fill="ink('shade')"/>
        <path d="M43 58L51 124 30 141M177 58L169 124 190 141" :fill="w.secondary" opacity=".7"/>
        <path d="M40 136H180" :stroke="w.accent" stroke-dasharray="3 2"/>
        <path d="M83 32C84-5 136-5 137 32" :stroke="w.ribbonColor" stroke-width="5" fill="none"/>
      </g>
      <g v-else-if="w.container==='scroll'">
        <rect x="32" y="34" width="156" height="88" :fill="ink('print')" :stroke="w.accent"/>
        <path d="M32 43H188M32 113H188M32 40H188M32 116H188" :stroke="w.accent" opacity=".64"/>
        <rect x="32" y="34" width="156" height="88" :fill="ink('shade')"/>
        <g v-for="(x,i) in [21,177]" :key="x" :class="i?'wrap-scroll-right':'wrap-scroll-left'">
          <rect :x="x+5" y="15" width="12" height="126" rx="6" :fill="w.accent"/>
          <rect :x="x" y="24" width="22" height="108" rx="5" :fill="w.secondary" :stroke="w.accent"/>
          <rect :x="x" y="24" width="22" height="108" rx="5" :fill="ink('silk')"/>
        </g>
      </g>
      <g v-else>
        <rect x="14" y="22" width="192" height="114" rx="7" :fill="ink('print')" :stroke="w.accent"/>
        <path d="M16 132L92 70Q110 58 128 70L204 132Z" :fill="w.secondary" :stroke="w.accent"/>
        <rect x="14" y="22" width="192" height="114" rx="7" :fill="ink('shade')"/>
        <path d="M25 126H195" :stroke="w.accent" stroke-dasharray="3 3" opacity=".6"/>
      </g>
      <g v-if="w.container==='box'" class="wrap-lid">
        <rect x="16" y="28" width="188" height="26" rx="6" :fill="w.accent"/>
        <rect x="16" y="28" width="188" height="26" rx="6" :fill="ink('shade')"/>
        <path d="M20 33H200M20 49H200" stroke="#ffedb9" opacity=".74"/>
      </g>
      <g v-else-if="w.container==='satchel'" class="wrap-lid">
        <path d="M34 45Q110 94 186 45L176 26H44Z" :fill="w.secondary" :stroke="w.accent"/>
        <path d="M41 43Q110 84 179 43" fill="none" :stroke="w.accent" stroke-dasharray="3 2"/>
      </g>
      <g v-else-if="w.container==='folio'" class="wrap-folio-flap">
        <rect x="14" y="22" width="192" height="61" rx="7" :fill="ink('print')" :stroke="w.accent"/>
        <path d="M20 76H200" :stroke="w.accent" stroke-dasharray="2 2"/>
      </g>
      <g v-else-if="w.container==='envelope'" class="wrap-lid">
        <path d="M16 26L98 86Q110 95 122 86L204 26Z" :fill="ink('print')" :stroke="w.accent"/>
        <path d="M16 26L98 86Q110 95 122 86L204 26Z" :fill="ink('shade')"/>
        <path d="M32 30L110 85 188 30" :stroke="w.accent" stroke-dasharray="3 3" fill="none"/>
      </g>
      <g class="wrap-ribbon" v-if="w.ribbon!=='none'" :fill="w.ribbonColor">
        <path v-if="w.ribbon==='twine'" :d="'M34 '+(centre-3)+'h152m-152 6h152'" :stroke="w.ribbonColor" stroke-width="2"/>
        <path v-else-if="w.ribbon==='diagonal'" :d="'M38 '+(centre+35)+'l144-70'" :stroke="w.ribbonColor" stroke-width="12"/>
        <template v-else>
          <rect v-if="w.ribbon==='cross'" x="24" :y="centre-7" width="172" height="14"/>
          <template v-if="w.container==='box'||w.container==='scroll'">
            <rect x="99" :y="w.container==='box'?28:34" width="22" :height="w.container==='box'?114:88"/>
            <rect x="99" :y="w.container==='box'?28:34" width="22" :height="w.container==='box'?114:88" :fill="ink('silk')"/>
          </template>
          <g :transform="'translate(110 '+(w.container==='box'?28:centre)+')'">
            <g v-for="side in [-1,1]" :key="side" :transform="'scale('+side+' 1)'">
              <path d="M0 0Q27-35 39-20Q53 4 0 5L32 19L22 20L19 30Z"/>
              <path d="M0 0Q27-35 39-20Q53 4 0 5L32 19L22 20L19 30Z" :fill="ink('shade')"/>
              <path d="M7 0Q39-18 38-8Q37 1 7 0" fill="#4d1606" opacity=".36"/>
            </g>
            <rect x="-7" y="-7" width="14" height="15" rx="5"/><rect x="-7" y="-7" width="14" height="15" rx="5" :fill="ink('silk')"/>
          </g>
        </template>
      </g>
      <g :transform="'translate(110 '+centre+')'">
        <g class="wrap-seal">
          <circle cy="2" r="21" fill="#290f0645"/>
          <circle r="20" :fill="w.sealColor" stroke="#ffdf97" stroke-width="1.6"/>
          <circle r="19" :fill="ink('shade')"/>
          <circle r="15" fill="none" stroke="#ffedb8" stroke-width=".9" stroke-dasharray="1 2"/>
          <path v-if="seals[w.seal] && !custom?.sticker" :d="seals[w.seal]" fill="#ffedbf" fill-rule="evenodd"/>
          <text v-else y="6" text-anchor="middle" font-size="17">{{ w.sticker }}</text>
        </g>
      </g>
    </svg>
  </div>
</template>
<style scoped>
.gift-wrap {
  width: min(220px, 64%);
  margin: 0 auto 8px;
  position: relative;
}
.gift-wrap.compact {
  width: 72px;
  margin: 0;
}
.wrap-svg {
  display: block;
  width: 100%;
  height: auto;
  overflow: visible;
  filter: drop-shadow(0 6px 12px #09172a28);
}
.wrap-lid, .wrap-ribbon, .wrap-seal, .wrap-folio-flap, .wrap-scroll-left, .wrap-scroll-right {
  transition: transform .55s cubic-bezier(.22, .85, .32, 1), opacity .45s ease;
  transform-box: fill-box;
  transform-origin: center;
}
.wrap-lid,.wrap-folio-flap {filter:drop-shadow(0 3px 2px #35100638)} .unwrapping .wrap-seal {opacity:0;transform:scale(.7)} .unwrapping.anim-open-box .wrap-lid { transform: translateY(-28px) rotate(-8deg); opacity: .25; }
.unwrapping.anim-open-box .wrap-ribbon { opacity: 0; transform: scaleX(1.3); }
.unwrapping.anim-untying-ribbon .wrap-ribbon { transform: translateY(-20px) scale(1.25); opacity: 0; }
.unwrapping.anim-untying-ribbon .wrap-lid { transform: translateY(-16px); opacity: .4; }
.unwrapping.anim-tear-envelope .wrap-lid { transform: rotateX(150deg) translateY(-18px); opacity: .3; }
.unwrapping.anim-break-wax .wrap-seal { transform: scale(1.45) rotate(22deg); opacity: 0; }
.unwrapping.anim-break-wax .wrap-lid { transform: translateY(-16px); opacity: .35; }
.unwrapping.anim-unfold-paper .wrap-folio-flap { transform: rotateX(-135deg) translateY(-20px); opacity: .25; }
.unwrapping.anim-unroll-scroll .wrap-scroll-left { transform: translateX(-28px); }
.unwrapping.anim-unroll-scroll .wrap-scroll-right { transform: translateX(28px); }
.unwrapping.anim-unroll-scroll .wrap-seal { opacity: 0; transform: scale(.5); }

@media (prefers-reduced-motion: reduce) {
  .wrap-lid, .wrap-ribbon, .wrap-seal, .wrap-folio-flap, .wrap-scroll-left, .wrap-scroll-right {
    transition: none !important;
  }
}
</style>
