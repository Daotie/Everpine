<script setup lang="ts">
defineProps<{name:string}>()
</script>
<template>
 <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
  <g stroke="#633221" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
   <g v-if="name==='dough-0'">
    <path fill="#d67027" d="M4 36C4 21 16 10 32 10s28 10 28 26c0 12-11 19-28 19S4 49 4 36Z"/>
    <path fill="#ffb238" stroke="none" d="M6 34C7 20 18 12 32 12q17 0 23 14c2 15-14 19-26 19Q9 45 6 34Z"/>
    <path fill="#ffe698" stroke="none" d="M10 31q2-12 15-15-9 5-11 15Zm10 3Q19 19 34 14 24 24 25 36Zm13-1q0-12 10-16-5 7-5 16Z"/>
    <path fill="none" stroke="#fff1bc" d="m44 25 2 2m-5 10 2-1M17 38l2 1m10-15 1-1"/>
   </g>
   <g v-else-if="name==='dough-1'" fill="#ed8a24">
    <path d="M15 27Q1 30 4 44q1 7 11 11l1-9 6-7Zm34 0q14 3 11 17-1 7-11 11l-1-9-6-7Z"/>
    <path d="M21 15Q10 16 6 29q9 2 12 13 4 0 10-7Zm22 0q11 1 15 14-9 2-12 13-4 0-10-7Z"/>
    <path fill="#ffb531" d="M17 14q15-9 30 0l-7 22q-9-3-16 0Z"/>
    <path fill="none" stroke="#ffe890" stroke-width="4" d="M25 17q6-3 14-1M13 26l3-4m33 0 3 4M9 38v3m46-3v3"/>
    <path fill="#c85a1f" stroke="none" d="m23 28 18-4-2 10q-7-3-14 0Z"/>
   </g>
   <g v-else-if="name==='dough-2'" transform="rotate(-26 32 32)">
    <path fill="#874323" stroke="#49231e" d="M1 34Q4 14 33 14t30 21Q62 50 32 50T1 34Z"/>
    <path fill="#af6639" stroke="none" d="M3 32q6-16 30-16t26 15c-10 14-48 13-56 1Z"/>
    <path fill="#ffce87" stroke="none" d="M15 21q9 0 11 15-7-1-11-15Zm11-3q10 0 12 17-8-3-12-17Zm12 0q9 0 12 15-7-1-12-15Z"/>
    <path fill="none" stroke="#f4b869" stroke-width="2" d="m12 32 1 1m4 5 1-1m28 1 2-1m6-10 1 1"/>
   </g>
   <g v-else-if="name==='jam-0'">
    <path fill="#c42545" d="M15 21h34q6 4 6 13l-2 18q-1 6-21 7t-21-7L9 34q0-9 6-13Z"/>
    <path fill="#f35a5c" stroke="none" d="M17 25h14l-2 30-14-3-3-20Z"/>
    <path fill="#fb4359" d="M11 20C12 12 51 9 53 20s-44 10-42 0Z"/>
    <path fill="#ffdac0" stroke-width="2" d="M10 32q22 5 44 0l-1 16q-20 5-42 0Z"/>
    <path fill="#ef3347" stroke-width="2" d="M32 34c-16-5-14 12 0 18 14-6 16-23 0-18Z"/>
    <path fill="#24805b" stroke-width="2" d="m22 31 8 1 4-5 1 5 7-1-7 7-4-3-4 2Z"/>
    <path fill="#ed334d" d="M24 13c-4-12 12-11 15-6 12 0 10 13-2 16q-10 1-13-10Z"/>
    <path fill="#348459" stroke-width="2" d="M29 5q6-3 10 2l6-3-1 6 5 4-9-1-5 4v-7Z"/>
    <path fill="none" stroke="#ffdfa1" stroke-width="2" d="M30 13v1m3 4v1m-5 21v1m7 1v1"/>
   </g>
   <g v-else-if="name==='jam-1'">
    <path fill="#ed9822" d="M16 24h32v6q11 7 8 19-3 10-24 10T8 49q-3-12 8-19Z"/>
    <path fill="#ffd139" stroke="none" d="M20 30h18q9 6 7 15c-4 13-32 12-35 3q-2-9 10-18Z"/>
    <ellipse cx="32" cy="24" rx="19" ry="5" fill="#ffcb23"/>
    <path fill="#ffe658" stroke="#9e511d" stroke-width="2" d="M14 25q18 5 36 0-1 5-7 5c0 16-9 12-8 2q-6-3-8 3-4 4-5-3-1-3-8-4Z"/>
    <path stroke-width="7" d="M35 14 56 5"/>
    <path stroke="#ecad54" d="M35 14 56 5"/>
    <g transform="rotate(-24 28 15)">
     <rect x="17" y="6" width="22" height="17" rx="6" fill="#ffa322"/>
     <path stroke-width="2.5" d="M24 6v17m8-17v17"/>
    </g>
    <path fill="none" stroke="#fff3a7" stroke-width="4" d="M16 45q0-4 3-6"/>
   </g>
   <g v-else-if="name==='jam-2'">
    <path fill="#5fb8bf" stroke="#24485d" d="M7 32h50l-6 20q-1 7-19 7t-19-7Z"/>
    <path fill="#aae3db" stroke="none" d="M10 35h31l-4 21-18-1q-4-1-5-7Z"/>
    <path fill="#fffdf3" d="M11 34q-6-8 6-13-1-6 9-9 8-2 6-8 14 2 14 14 8 1 7 9 5 3 1 8-22 8-43-1Z"/>
    <path fill="#eac998" stroke="none" d="M18 22q21 0 26-9v5q-7 7-26 4Zm-1 9q28 1 34-10 3 15-34 10Z"/>
    <path fill="#fff9d6" stroke="#24485d" stroke-width="2.5" d="M7 30q24 8 50 0 4 1 1 7-26 10-52 0-3-6 1-7Z"/>
    <path stroke="#fff9d6" stroke-width="3.5" d="m22 44 1 6m8-5v7m9-7-1 6"/>
   </g>
   <g v-else-if="name==='cup'">
    <path fill="none" stroke-width="4" stroke="#b07c5a" d="M20 13q-4-4 0-9m10 8q-4-4 0-9m10 10q-4-4 0-9"/>
    <path fill="#d63e39" fill-rule="evenodd" d="M42 25C68 12 67 52 43 50Zm4 7v11q14-7 0-11Z"/>
    <path fill="#c42f35" d="M6 24h43l-4 25q-2 9-17 9T10 49Z"/>
    <path fill="#f85744" stroke="none" d="M8 26h29l-2 25q-11 8-22-1Z"/>
    <ellipse fill="#fff2c8" cx="27.5" cy="24" rx="22.5" ry="8"/>
    <ellipse fill="#693320" stroke="none" cx="27.5" cy="25" rx="18" ry="5"/>
    <path fill="#fffbeb" stroke-width="1.5" d="m14 21 10-2 1 8-9 1Zm16-1 9 2-1 7-10-2Z"/>
    <path fill="#ffedaa" stroke="none" d="m27 34 3 6 7 1-5 4 1 7-6-4-6 4 1-7-5-4 7-1Z"/>
   </g>
   <g v-else-if="name==='pot'">
    <path stroke-width="5" d="M46 22C66 12 66 44 47 41" fill="none"/>
    <rect x="16" y="50" width="39" height="10" rx="4" fill="#19665d"/>
    <path fill="#b84e2a" d="M21 15h28q9 8 5 32-1 6-19 6t-19-6q-5-23 5-32Z"/>
    <path fill="#e98744" stroke="none" d="M23 18h14q-4 20 0 33-19 0-19-6-4-22 5-27Z"/>
    <path fill="#f7bb51" d="M11 37h15v-7H8q-5 0-5 5v8h8Z"/>
    <path stroke-width="5" d="M14 27h7m-4 2v3M35 6v5"/>
    <path fill="#d85e2a" d="M15 17q19-19 40 0-20 9-40 0Z"/>
    <path stroke="#faba57" d="M17 20q18 7 36 0"/>
    <rect x="34" y="27" width="9" height="18" rx="4" fill="#6a3523" stroke="#ffcf71"/>
   </g>
   <g v-else-if="name==='oven'" stroke="#223b43">
    <rect x="3" y="9" width="58" height="46" rx="8" fill="#2c796d"/>
    <path fill="none" stroke="#79bf9f" d="M7 22q-1-9 5-9h40"/>
    <rect x="9" y="20" width="35" height="28" rx="4" fill="#47282c" stroke="#ffbd5b"/>
    <path fill="#ff9234" stroke="none" d="M13 43q12-23 26 0Z"/>
    <path stroke="#eee0bf" stroke-width="4" d="M14 24h24"/>
    <circle cx="53" cy="23" r="4" fill="#f4b452" stroke-width="2"/>
    <circle cx="53" cy="39" r="4" fill="#f4b452" stroke-width="2"/>
   </g>
   <g v-else-if="name==='plate'" stroke="#2a5567">
    <ellipse cx="32" cy="35" rx="29" ry="17" fill="#b6dbd5"/>
    <ellipse cx="32" cy="31" rx="29" ry="17" fill="#fffbed"/>
    <ellipse cx="32" cy="31" rx="24" ry="13" fill="none" stroke="#399798" stroke-width="2"/>
    <path fill="#ebdcc5" stroke="none" d="M13 34c0-16 37-16 38-1-7-8-31-9-38 1Z"/>
   </g>
   <g v-else-if="name==='bin'" stroke="#2c444d">
    <path fill="#73979d" d="M10 17h44l-5 37q-1 5-17 5t-17-5Z"/>
    <path fill="#adceca" stroke="none" d="M12 19h26l-1 38-19-2Z"/>
    <ellipse cx="32" cy="17" rx="25" ry="9" fill="#394f53" stroke="#24414b" stroke-width="6"/>
    <ellipse cx="32" cy="17" rx="25" ry="9" fill="none" stroke="#bbd8ce"/>
    <path stroke="#345757" d="m22 32 2 17m8-15v17m10-19-2 17"/>
   </g>
   <g v-else-if="name.startsWith('guest-')">
    <path :fill="name==='guest-2'?'#208575':'#bd344a'" d="M7 60q2-15 25-16 23 0 25 16Z"/>
    <path :fill="name==='guest-0'?'#b68be2':name==='guest-1'?'#fff1c7':'#ce3753'" d="M14 43h36q6 9-1 11l1 7H39l-2-5q-31 2-23-13Z"/>
    <path :fill="name==='guest-1'?'#dc9967':'#ffce98'" d="M11 26q0-16 21-16t21 16v8q0 15-21 15T11 34Z"/>
    <path fill="#67372a" d="M9 35Q1 13 32 12q31 0 23 23L44 24l-4 5-14-6-6 6-2-4Z"/>
    <g v-if="name==='guest-0'" fill="#c18350">
     <circle cx="14" cy="13" r="8"/><circle cx="50" cy="13" r="8"/>
     <path d="M7 26Q8 7 32 7t25 19q-25-10-50 0Z"/>
     <ellipse cx="32" cy="15" rx="6" ry="4" fill="#ffdea4"/>
    </g>
    <g v-else-if="name==='guest-1'">
     <path fill="#ad6b3f" stroke-width="4" d="M24 20Q11 18 14 4M14 13l-8-3m34 10Q53 18 50 4m0 9 8-3"/>
     <path fill="#238564" d="M9 25Q32 0 55 25q-2 5-9 0-6 3-10-2-6 4-11 0-5 5-9 2-7 5-7 0Z"/>
     <circle cx="29" cy="16" r="5" fill="#ef4b44"/>
    </g>
    <g v-else fill="#398a8e">
     <path d="M10 23 14 4l13 8h10l13-8 4 19Z"/>
     <path fill="#95d5cb" d="M7 20q25-9 50 0v8q-25-9-50 0Z"/>
    </g>
    <path fill="none" stroke="#412320" d="M29 41q3 3 6 0"/>
    <path v-if="name==='guest-1'" fill="none" d="M19 36q3-5 6 0m14 0q3-5 6 0"/>
    <path v-else fill="none" stroke-width="4" :d="name==='guest-2'?'M22 33v3m17-2 5 1':'M22 33v3m20-3v3'"/>
    <path stroke="#ef8369" d="M17 39h4m22 0h4"/>
   </g>
  </g>
 </svg>
</template>
