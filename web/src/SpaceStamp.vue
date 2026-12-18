<script setup lang="ts">
import { useId } from 'vue'

defineProps<{ path: string }>()
const id = useId()
const paint = (name: string) => 'url(#' + id + '-' + name + ')'
</script>

<template>
  <svg class="space-stamp" width="64" height="64" viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke-linecap="round" stroke-linejoin="round">
    <defs>
      <linearGradient :id="id+'-gold'" x2=".4" y2="1">
        <stop stop-color="#fff9ca"/><stop offset=".48" stop-color="#ffcf6c"/><stop offset="1" stop-color="#cb7536"/>
      </linearGradient>
      <linearGradient :id="id+'-red'" x2=".6" y2="1">
        <stop stop-color="#ff9270"/><stop offset=".46" stop-color="#e94836"/><stop offset="1" stop-color="#92233b"/>
      </linearGradient>
      <linearGradient :id="id+'-ice'" x2=".8" y2="1">
        <stop stop-color="#fffceb"/><stop offset=".5" stop-color="#e0f3fc"/><stop offset="1" stop-color="#76afd9"/>
      </linearGradient>
      <linearGradient :id="id+'-blue'" x2=".75" y2="1">
        <stop stop-color="#4ba7ad"/><stop offset=".44" stop-color="#206483"/><stop offset="1" stop-color="#14294f"/>
      </linearGradient>
      <radialGradient :id="id+'-shine'">
        <stop stop-color="#fff9d8"/><stop offset=".28" stop-color="#ffca66" stop-opacity=".76"/><stop offset="1" stop-color="#ffad46" stop-opacity="0"/>
      </radialGradient>
      <path :id="id+'-spark'" d="M0-6Q1-1 5 0Q1 1 0 6Q-1 1-5 0Q-1-1 0-6Z" fill="#ffe7a0"/>
    </defs>
    <ellipse cx="32" cy="56" rx="23" ry="3.5" fill="#06132c" opacity=".48"/>
    <use :href="'#'+id+'-spark'" transform="translate(9 21) scale(.7)"/>
    <use :href="'#'+id+'-spark'" transform="translate(51 10) scale(.5)"/>
    <circle cx="15" cy="10" r="1" fill="#fff6ce"/>
    <circle cx="55" cy="30" r="1.3" fill="#ffcf73"/>
    <g v-if="path==='/collective'">
      <path d="M29 44H35V57H29Z" fill="#c57947"/>
      <path d="M12 57Q20 53 28 55Q38 52 52 57Q32 61 12 57" :fill="paint('ice')"/>
      <path d="M32 13L48 33L43 34L52 43L46 44L56 52Q44 56 32 52Q19 56 8 52L18 42L12 43L21 33L16 33Z" :fill="paint('blue')" stroke="#82c6b7"/>
      <path d="M32 12L45 29Q39 32 32 29Q25 33 19 29ZM25 29L15 41Q24 44 32 40Q40 44 49 41L40 30" fill="#298375"/>
      <path d="M32 14L20 28M26 27Q32 30 37 26M20 35L14 41L21 40M30 39Q36 43 40 41M45 42L54 51L48 52M16 46L10 51L17 52" stroke="#e5f8fa" stroke-width="3"/>
      <path d="M21 30Q32 39 45 35M17 42Q31 51 49 45" stroke="#ffdc87" stroke-width="1.4"/>
      <g fill="#ee5140" stroke="#ffbd80"><circle cx="32" cy="35" r="3"/><circle cx="24" cy="46" r="2.6"/><circle cx="43" cy="47" r="2.6"/></g>
      <circle cx="32" cy="11" r="11" :fill="paint('shine')"/>
      <path d="M32 3L34 9L41 9L36 14L37 20L32 16L27 20L28 14L23 9H30Z" :fill="paint('gold')" stroke="#fff6ba"/>
    </g>
    <g v-else-if="path==='/village'">
      <path d="M9 55V43L19 33L26 44L45 31L56 43V55Z" :fill="paint('red')"/>
      <path d="M7 44L18 33L25 40M43 33L47 31L58 42" stroke="#e8f6ff" stroke-width="4"/>
      <path d="M21 23H43V56H21Z" :fill="paint('gold')"/>
      <path d="M38 24H43V55H38Z" fill="#995032"/>
      <path d="M31 6V15" stroke="#ffd982" stroke-width="2"/>
      <path d="M32 5L43 8L32 11Z" fill="#ff6b48"/>
      <path d="M31 10L48 26H15Z" :fill="paint('red')" stroke="#ffad77"/>
      <path d="M15 25L31 10L39 18" stroke="#fff3df" stroke-width="3.5"/>
      <circle cx="31" cy="31" r="9" fill="#1e3658" stroke="#ffe497" stroke-width="2"/>
      <circle cx="31" cy="31" r="6.5" fill="#fff2be"/>
      <path d="M31 26V31L35 33" stroke="#743b30" stroke-width="2"/>
      <path d="M27 56V49A4 4 0 1 1 35 49V56" fill="#273956"/>
      <path d="M14 45H18V50H14ZM47 44H51V49H47Z" fill="#ffe994"/>
      <path d="M5 56Q14 51 26 55L39 55Q48 51 59 56Q38 61 5 56" :fill="paint('ice')"/>
    </g>
    <g v-else-if="path==='/capsules'" transform="rotate(12 32 32)">
      <path d="M25 6H39L38 15H26Z" :fill="paint('gold')" stroke="#d89750"/>
      <path d="M24 14H40V22C58 32 56 58 43 58H21C8 58 6 32 24 22Z" :fill="paint('blue')" stroke="#cceeff" stroke-width="2"/>
      <path d="M14 44Q24 48 35 43Q45 39 50 42Q50 55 40 55H22Q15 54 14 44" fill="#6ccada" opacity=".5"/>
      <circle cx="32" cy="38" r="18" :fill="paint('shine')"/>
      <path d="M32 26L35 34L44 35L37 41L39 49L32 44L25 49L27 41L20 35L29 34Z" :fill="paint('gold')" stroke="#ffffd7" stroke-width="1.6"/>
      <path d="M17 36Q18 30 24 27M20 51L24 53" stroke="#fff" stroke-width="2.6" opacity=".75"/>
      <path d="M23 15H41M24 20H41" stroke="#ffe1ac" stroke-width="3"/>
      <path d="M38 19Q52 7 51 17Q50 22 38 19Q46 28 53 25L49 31Q42 29 38 19Q30 24 18 22L21 17Z" :fill="paint('red')" stroke="#ff9171"/>
      <use :href="'#'+id+'-spark'" transform="translate(43 29) scale(.6)"/>
    </g>
    <g v-else-if="path==='/memories'">
      <path d="M5 19Q19 16 32 23Q45 16 59 19V54Q46 51 32 57Q18 51 5 54Z" :fill="paint('red')" stroke="#ffb165" stroke-width="1.5"/>
      <path d="M8 17Q19 14 32 21Q43 13 56 16V50Q44 47 32 54Q20 48 8 50Z" :fill="paint('gold')"/>
      <path d="M10 13Q24 11 32 19Q43 11 54 13V46Q42 44 32 51Q22 44 10 46Z" :fill="paint('ice')" stroke="#fff1ce"/>
      <path d="M32 19V51L27 48V16Z" fill="#815841" opacity=".2"/>
      <path d="M14 20Q21 19 26 23M14 24Q21 23 26 27M14 28Q21 27 23 30M37 39Q43 36 50 36M37 43Q42 40 47 40" stroke="#9c6a47" stroke-width="1.6"/>
      <path d="M44 18L37 28H40L35 34L51 32L47 27H50Z" :fill="paint('blue')"/>
      <path d="M17 33H22V56L19 53L16 56Z" :fill="paint('red')"/>
      <use :href="'#'+id+'-spark'" transform="translate(31 9) scale(.88)"/>
    </g>
    <g v-else-if="path==='/privacy'">
      <path d="M19 29V19A13 13 0 0 1 45 19V29" stroke="#8f5c42" stroke-width="8"/>
      <path d="M19 29V19A13 13 0 0 1 45 19V29" :stroke="paint('gold')" stroke-width="6"/>
      <path d="M18 22V18Q18 10 28 7" stroke="#fff4c9" stroke-width="1.8"/>
      <path d="M17 22Q22 17 30 20Q39 16 44 21Q54 21 53 32Q59 39 52 47Q51 57 41 56Q35 62 26 57Q15 60 13 50Q6 46 10 36Q7 25 17 22Z" :fill="paint('red')" stroke="#ff9871" stroke-width="1.6"/>
      <circle cx="32" cy="39" r="16" fill="#991e33" stroke="#ffa278" stroke-width="2"/>
      <circle cx="32" cy="39" r="13" stroke="#ffd690" stroke-dasharray="1 3"/>
      <path d="M29 39A5 5 0 1 1 35 39L37 47H27Z" :fill="paint('gold')"/>
      <path d="M13 32Q13 26 19 25M39 54L44 52" stroke="#ffc098" stroke-width="2.5"/>
    </g>
    <g v-else>
      <path d="M29 23L3 14V31ZM36 23L61 14V31Z" fill="#ffcb68" opacity=".28"/>
      <circle cx="32" cy="23" r="20" :fill="paint('shine')"/>
      <path d="M32 5V11" stroke="#ffd268" stroke-width="2"/>
      <path d="M20 17L32 9L44 17Z" :fill="paint('red')" stroke="#ffe6bb"/>
      <path d="M24 17H40V28H24Z" :fill="paint('gold')" stroke="#ffe8ae"/>
      <path d="M28 18V27M36 18V27" stroke="#8d5133" stroke-width="1.5"/>
      <path d="M24 29H40L46 55H18Z" :fill="paint('ice')"/>
      <path d="M22 38L41 32L43 40L20 47Z" :fill="paint('red')"/>
      <path d="M20 29H44" stroke="#ffc875" stroke-width="3"/>
      <path d="M29 55V51A3 3 0 0 1 35 51V55" fill="#142950"/>
      <path d="M4 53Q10 49 18 54T33 55Q42 51 48 54Q54 57 60 52L53 59H12Z" :fill="paint('blue')"/>
      <path d="M5 53Q11 50 17 54T32 55M38 54Q43 52 49 55T59 53" stroke="#d6edff" stroke-width="2.5"/>
    </g>
  </svg>
</template>

<style scoped>
.space-stamp { display:block; flex:none; filter:drop-shadow(0 2px 2px #06162c42); }
</style>
