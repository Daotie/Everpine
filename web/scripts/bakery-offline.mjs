import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {readFileSync,writeFileSync} from 'node:fs'
const root=resolve(import.meta.dirname,'..')
process.chdir(resolve(root,'..'))
const req=createRequire(resolve(root,'package.json'))
const {build}=await import(pathToFileURL(req.resolve('vite')))
const {default:vue}=await import(pathToFileURL(req.resolve('@vitejs/plugin-vue')))
const entry=resolve(root,'bakery-offline.ts').replaceAll('\\','/')
const result=await build({configFile:false,root,publicDir:false,plugins:[vue(),{
 name:'winter-preview',resolveId(id){if(id===entry)return entry},load(id){
 if(id===entry)return `
import {createApp,h,ref} from 'vue'
import './src/town/game.css'
import Shift from './src/town/BakeryShift.vue'
const bakery=ref()
createApp({setup(){
 return ()=>h(Shift,{ref:bakery,slot:null,slug:'offline-preview'})
}}).mount('#store')
document.addEventListener('keydown',e=>{if(e.key==='Escape')bakery.value?.escape()})
`
 }}],
 define:{'process.env.NODE_ENV':'"production"'},
 build:{write:false,cssCodeSplit:false,rollupOptions:{input:entry,output:{format:'iife',inlineDynamicImports:true}}}
})
const out=result.output
const script=out.find(x=>x.type==='chunk').code
const styles=out.find(x=>x.fileName.endsWith('.css')).source
const sky=readFileSync('web/public/aurora-lite.webp').toString('base64')
const page=`<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; connect-src 'none';">
<link rel="icon" href="data:,"><title>麦香面包店 · Everpine 冬枝</title>
<style>${styles}
body{margin:0;font:14px/1.5 "Microsoft YaHei",sans-serif;background:#0c2436}
.t-game{background:linear-gradient(#0e213b54,#0b203963),url(data:image/webp;base64,${sky}) center/cover}
.t-game .t-sheet{width:min(720px,96vw);max-height:calc(100dvh - var(--edge-top) - var(--edge-bottom));background:#0d283ef5;overscroll-behavior:contain;scrollbar-width:none;box-shadow:0 12px 64px #010f2145}
.t-game .t-sheet::-webkit-scrollbar{display:none}
.t-game header{min-height:40px;padding:0 4px;box-sizing:border-box}
.t-game header small{font:italic 20px/1 Georgia,serif;color:#ffdfa3}
.t-game header span{font-size:12px;color:#c4dbe9}
@media(max-height:760px),(max-width:500px){
.t-game .t-sheet{padding:9px 12px;gap:6px;border-radius:20px}
.t-game h2{font-size:18px}}
@media(max-height:380px){.t-game header{min-height:24px}}
</style></head>
<body><main class="t-game"><section class="t-scrim"><div class="t-sheet t-bakery"><header><small>Everpine</small><h2>麦香面包店</h2><span>离线试玩</span></header><div id="store"></div></div></section></main>
<script>${script.replace(/<\/script/gi,'<\\/script')}</script></body></html>`
writeFileSync(process.argv[2]||'../麦香面包店.html',page)
console.log('offline:',Buffer.byteLength(page))
