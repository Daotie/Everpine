<script setup lang="ts">
defineProps<{count:number}>()
</script>
<template>
  <div class="wish-sign" role="status" aria-live="polite" aria-atomic="true" :aria-label="'共 '+count+' 封祝福'">
    <svg viewBox="0 0 174 136" aria-hidden="true">
      <defs>
        <linearGradient id="timber" x2="0" y2="1"><stop stop-color="#edac61"/><stop offset=".44" stop-color="#cb743d"/><stop offset="1" stop-color="#a3522b"/></linearGradient>
        <linearGradient id="drift" x2=".15" y2="1"><stop stop-color="#fffef8"/><stop offset=".6" stop-color="#e5f4ff"/><stop offset="1" stop-color="#92b6d8"/></linearGradient>
      </defs>
      <ellipse cx="88" cy="126" rx="69" ry="8" fill="#142748" opacity=".33"/>
      <path d="M75 65H96L94 124H76Z" fill="#703529" stroke="#532a25" stroke-width="3"/>
      <path d="M78 72H90V124H78Z" fill="#dc8b47"/>
      <path d="M77 85L92 90V99L77 93ZM77 104L92 110V118L77 112Z" fill="#fff0c8"/>
      <path d="M77 93L92 99V108L77 102Z" fill="#c14133"/>
      <g transform="rotate(-4 86 56)">
        <rect x="7" y="20" width="160" height="73" rx="11" fill="#512c25"/>
        <rect x="7" y="16" width="160" height="70" rx="10" fill="url(#timber)" stroke="#673721" stroke-width="3"/>
        <path d="M15 33Q61 24 95 32T159 29M13 76Q50 71 90 76T163 76" fill="none" stroke="#ffca79" opacity=".65" stroke-width="2"/>
        <rect x="13" y="29" width="148" height="51" rx="8" fill="#703319" opacity=".85"/>
        <circle cx="20" cy="55" r="3" fill="#e6ad65"/><circle cx="154" cy="55" r="3" fill="#e6ad65"/>
        <text :key="count" x="87" y="65" text-anchor="middle" fill="#ffefd4" font-family="Microsoft YaHei, sans-serif" :font-size="count>999?21:25" font-weight="700">{{count}} 封祝福</text>
        <path d="M5 26Q2 13 16 12Q24 2 39 9Q50 3 68 11Q91 2 100 11Q125 5 135 13Q141 4 154 10Q173 9 169 27Q167 34 158 30Q152 41 145 29Q136 33 127 25Q95 30 85 24Q61 29 50 25Q40 35 31 26Q25 42 17 29Q9 36 5 26Z" fill="url(#drift)"/>
        <g transform="translate(70 4) rotate(7 17 12)">
          <rect width="34" height="24" rx="4" fill="#fff1cf" stroke="#b46734" stroke-width="2"/>
          <path d="M1 2L17 15L33 2" fill="none" stroke="#ca7a46" stroke-width="2"/>
          <path d="M17 20Q6 13 11 9Q14 7 17 11Q21 6 24 10Q27 13 17 20" fill="#da4136"/>
        </g>
      </g>
      <path d="M34 125Q44 114 60 119Q71 110 89 118Q105 114 116 121Q133 118 144 126Q110 134 34 125" fill="url(#drift)"/>
    </svg>
  </div>
</template>
