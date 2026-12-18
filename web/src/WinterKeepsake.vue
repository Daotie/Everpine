<script setup lang="ts">
import { useId } from 'vue'

defineProps<{ motif: 'globe' | 'bottle' | 'post' }>()
const id = useId()
</script>

<template>
  <svg class="keepsake" :viewBox="motif === 'post' ? '0 0 280 84' : '0 0 280 172'" fill="none" aria-hidden="true">
    <defs>
      <radialGradient :id="id + 'a'">
        <stop stop-color="#ffce76" stop-opacity=".38" />
        <stop offset="1" stop-color="#679cef" stop-opacity="0" />
      </radialGradient>
      <radialGradient :id="id + 'glass'" cx=".44" cy=".52" r=".57">
        <stop stop-color="#356b8d" />
        <stop offset=".76" stop-color="#21426c" />
        <stop offset="1" stop-color="#84c6d7" />
      </radialGradient>
      <linearGradient :id="id + 'brass'">
        <stop stop-color="#b66531" /><stop offset=".32" stop-color="#ffe3a4" />
        <stop offset=".75" stop-color="#ebaa55" /><stop offset="1" stop-color="#9a4932" />
      </linearGradient>
      <g :id="id + 'mail'">
        <rect x="-31" y="-20" width="62" height="40" rx="4" fill="#ffefcd" />
        <path d="M-30 18L0-6L30 18M-30-19L0 8L30-19" stroke="#cf8d54" stroke-width="1.8" fill="#ffe6ae" />
        <circle cy="4" r="7" fill="#bf392e" stroke="#f48c56" stroke-width="2" />
        <path d="M0 0L1 3L4 4L1 5L0 8L-1 5L-4 4L-1 3Z" fill="#ffe9a5" />
      </g>
      <g :id="id + 'fir'">
        <path d="M0-52L-11-30L-7-31L-16-14L-10-16L-21 0Q0 5 21 0L10-16L16-14L7-31L11-30Z" fill="#12505a" />
        <path d="M0-52L-11-30L1-37L11-30ZM-8-29L-16-14L-2-20L8-17L1-23L-9-20ZM-12-14L-21 0L-3-7L16-3L3-11L-11-7Z" fill="#d1f2ff" />
      </g>
    </defs>
    <g v-if="motif === 'post'">
      <path d="M6 52Q40 74 73 47C131-8 75-3 84 35S156 73 196 42" stroke="#ffdc98" stroke-width="1.5" stroke-dasharray="4 6" />
      <ellipse cx="222" cy="38" rx="58" ry="42" :fill="'url(#'+id+'a)'" />
      <use :href="'#'+id+'mail'" transform="translate(224 38) rotate(-17)" />
    </g>
    <g v-else>
      <ellipse cx="140" cy="82" rx="134" ry="82" :fill="'url(#'+id+'a)'" />
      <path d="M12 149Q57 132 85 139Q129 115 177 135Q220 131 259 149Q220 165 126 161T12 149" fill="#a3c6e3" />
      <path d="M12 149Q40 131 86 136Q144 106 206 136Q247 132 259 149Q171 158 12 149" fill="#eaf9ff" />
      <use :href="'#'+id+'fir'" transform="translate(67 136) scale(.81)" />
      <use :href="'#'+id+'fir'" transform="translate(210 137) scale(1.18)" />
      <use :href="'#'+id+'fir'" transform="translate(231 141) scale(.65)" />
      <ellipse cx="140" cy="149" rx="69" ry="5" fill="#4464a4" opacity=".5" />
      <g v-if="motif === 'globe'">
        <circle cx="140" cy="75" r="63" :fill="'url(#'+id+'glass)'" stroke="#d6fcff" stroke-width="2" />
        <path d="M155 35A14 14 0 1 0 172 55A18 18 0 0 1 155 35" fill="#ffe4a4" />
        <use :href="'#'+id+'fir'" transform="translate(103 102) scale(.82)" />
        <use :href="'#'+id+'fir'" transform="translate(179 105) scale(.95)" />
        <path d="M122 111V77L142 57L164 77V111" fill="#b04433" />
        <path d="M115 80L142 53L170 80" stroke="#fff6e2" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" />
        <path d="M128 86H139V99H128ZM146 86H157V99H146ZM139 71H146V78H139Z" fill="#ffdc77" />
        <path d="M84 101Q111 90 153 105Q180 112 199 94Q190 139 140 138Q101 136 84 101" fill="#e8f7ff" />
        <path d="M89 61Q94 41 110 34" stroke="white" stroke-opacity=".8" stroke-linecap="round" stroke-width="5" />
        <path d="M95 131H185L193 144Q140 155 87 144Z" fill="#8a4431" stroke="#d38452" stroke-width="2" />
        <rect x="93" y="126" width="94" height="9" rx="4" :fill="'url(#'+id+'brass)'" />
        <path d="M122 141H158" stroke="#ffcc7b" stroke-width="4" stroke-linecap="round" />
      </g>
      <g v-else>
        <path d="M110 13H170L166 39H114Z" :fill="'url(#'+id+'brass)'" />
        <path d="M105 32H175V43Q193 51 193 71V129Q193 147 175 147H105Q87 147 87 129V71Q87 51 105 43Z" :fill="'url(#'+id+'glass)'" stroke="#ccecfb" stroke-width="2" />
        <path d="M100 121Q135 113 184 125Q184 138 167 138H111Q99 138 100 121" fill="#b7def3" />
        <use :href="'#'+id+'mail'" transform="translate(142 97) rotate(-13) scale(1.08)" />
        <path d="M98 91V72Q98 61 105 58" stroke="#ecfdff" stroke-width="5" stroke-linecap="round" opacity=".85" />
        <path d="M104 38H177M150 38Q124 9 121 32Q120 45 150 38Q182 11 181 32Q180 45 150 38L133 60M150 38L168 57" stroke="#f3624b" stroke-linecap="round" stroke-width="5" />
        <circle cx="150" cy="38" r="6" fill="#ffe29c" />
      </g>
      <circle v-for="i in 22" :key="i" :cx="30+(i*37)%225" :cy="17+(i*43)%103" :r=".8+(i%3)*.33" fill="#fffbf2" />
    </g>
    <path v-for="x in [42,166,247]" :key="x" :transform="'translate('+x+' '+(x===166?14:x===42?32:63)+')'" d="M0-9Q1-1 7 0Q1 1 0 9Q-1 1-7 0Q-1-1 0-9" fill="#ffda89" />
  </svg>
</template>

<style scoped>
.keepsake { display: block; width: min(100%, 262px); margin: 0 auto 18px; pointer-events: none }
</style>
