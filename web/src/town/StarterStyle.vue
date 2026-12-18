<script setup lang="ts">
import { Check } from 'lucide-vue-next'
import { starterStyles, palette, themes, type HouseType } from './home'
const chosen=defineModel<HouseType>({required:true})
function colors(name:string){
  const {wall,roof,door}=themes[name]
  return {'--plaster':palette.wall[wall+1],'--tiles':palette.roof[roof+1],'--trim':palette.door[door+1]}
}
</script>

<template>
  <fieldset class="starter">
    <legend>我的小屋</legend>
    <label v-for="s in starterStyles" :key="s.id">
      <input type="radio" name="homeStyle" :value="s.id" v-model="chosen">
      <span :style="colors(s.name)">
        <svg viewBox="0 0 96 65" fill="none" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">
          <ellipse cx="48" cy="57" rx="40" ry="5" fill="#d3e6ee"/>
          <path d="M56 19V9h8v15" fill="#935548"/><path d="M55 9h10" stroke="white" stroke-width="3"/>
          <path d="M20 56V31L48 9l28 22v25Z" fill="var(--plaster)" stroke="#623f3e" stroke-width="2"/>
          <path d="M14 34 48 7l34 27" stroke="var(--tiles)" stroke-width="8"/>
          <path d="M13 30 48 3l35 27" stroke="#fff9ee" stroke-width="4"/>
          <g stroke="#643a3c" stroke-width="2" fill="#ffd47e">
            <path d="M26 48V37h10v11ZM60 48V37h10v11Z"/>
            <path d="M42 56V43q6-11 12 0v13" fill="var(--trim)"/>
            <circle cx="48" cy="25" r="5"/>
            <path d="M31 38v9m34 0v-9M48 20v10"/>
            <path v-if="s.id==='hazel'" d="M35 32h26m-26 5h26m-24 0v-5m6 5v-5m5 5v-5m5 5v-5m6 5v-5" />
            <path v-if="s.id==='dawn'" d="M16 33V21l9-8 9 8v12ZM15 21l10-10 10 10m-10 0v9m-6-4h12" />
            <path v-if="s.id==='harbor'" d="M14 55V22h19v33ZM12 22 24 6l12 16Zm3 12h17m-9-10v9" fill="var(--tiles)" stroke="#f6e8ca"/>
            <path v-if="s.id==='berry'" d="M9 55V40l12-10 13 10v15ZM9 40h25m-13-9v24m-12-8h25" fill="#ffdfa1" stroke="var(--trim)"/>
            <path v-if="s.id==='mist'" d="m9 55 39-50 39 50" stroke="var(--tiles)" stroke-width="6"/>
          </g>
        </svg>
        {{s.name}}<Check v-if="s.id===chosen" aria-hidden="true" class="selected"/>
      </span>
    </label>
    <small role="status" :key="chosen">{{starterStyles.find(s=>s.id===chosen)?.detail}}</small>
    <small>新小屋默认仅同镇居民能进屋看装修和留言。进屋后点「访问权限」可更改。外观仍对进镇的人可见。</small>
  </fieldset>
</template>

<style scoped>
.starter{margin:0;padding:0;min-width:0;border:0;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px;color:#fff4db}
legend{margin-bottom:9px;font:500 14px/1.5 var(--sans)}
label{position:relative;cursor:pointer;min-width:0}
label input{position:absolute;opacity:0;width:1px;height:1px;min-height:0;margin:0}
span{display:grid;justify-items:center;position:relative;gap:4px;padding:7px 1px;border:1px solid #d6e5f22b;border-radius:14px;background:#08234173;font:13px/1.6 var(--sans);color:#d5e0ed;transition:background .22s,transform .28s var(--swift),border-color .22s}
input:checked+span{border-color:#ffdb97;background:#ffdc9819;color:#ffdea3}
input:focus-visible+span{outline:2px solid #fff;outline-offset:3px}
span svg:first-child{width:90%;height:55px}
.selected{position:absolute;right:5px;top:5px;background:#ffdfa9;color:#132b48;border-radius:50%;width:18px;height:18px;padding:3px}
small{grid-column:1/-1;color:#c3d6e9;font:13px/1.55 var(--sans)}
@media(max-width:600px){.starter{grid-template-columns:repeat(3,minmax(0,1fr))}span svg:first-child{height:42px}}
@media(prefers-reduced-motion:no-preference){span:hover{transform:translateY(-2px)}small,.selected{animation:settle .28s ease-out}input:checked+span svg:first-child{animation:settle .36s var(--swift)}}
@keyframes settle{from{opacity:.5;transform:translateY(4px)}}
</style>
