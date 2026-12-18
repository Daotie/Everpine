<script setup lang="ts">
import { confirmAction } from './confirmAction'
import { computed, onMounted, ref, watch, nextTick } from 'vue'
import {
  ArrowLeft, ChevronLeft, ChevronRight, Star, Download, FileArchive, LockKeyhole, Printer, Sparkles, TreePine, RefreshCw,
} from 'lucide-vue-next'
import { manage, request, RequestError, type Keys, type Letter, type Wish, type Tree } from './api'
import Pine from './Pine.vue'
import { albumCover } from './keepsakes/cover'
import { readSaved, labels, type Saved } from './keepsakes/capsules'
import { pageIds } from './pages'
import { cue } from './audioEngine'
import { unsealEnvelope, generate } from './keys'
import { names } from './art'
import {
  buildOfflineHtml, buildEncryptedOfflineHtml, buildZipBlob, openPrintPdfKeepsake, triggerDownload,
  type KeepsakeBook, type KeepsakeWish,
} from './keepsakeExport'

const props = defineProps<{
  keyring: Array<{ key: Keys; name: string; saved: boolean }>
}>()
const emit = defineEmits<{
  home: []
  navigate:[path:string]
  openTree: [key: Keys]
  inherited: [tree: Tree, key: Keys]
}>()

interface LoadedTree {
  key: Keys
  tree: Tree
}

const loaded = ref<LoadedTree[]>([])
const busy = ref(false)
const exporting = ref(false)
const error = ref('')
const notice = ref('')
const encPassphrase = ref('')
const showEncBox = ref(false)
const year=ref(0), index=ref(0), page=ref(0)
const chapters=['封面','祝福时间轴','信件收藏','同行的冬枝','时间胶囊','年度回顾']
const stars=ref<string[]>([])
const caps=ref<Pick<Saved,'year'|'opensAt'|'kind'|'opened'|'review'>[]>([])
const villages=ref<string[]>([])
const villageError=ref(false)
const storedStars='everpine.memories.stars.v1'
const years=computed(()=>Array.from(new Set([...loaded.value.map(e=>e.tree.year!),...caps.value.map(c=>c.year)])).sort((a,b)=>b-a))
const entries=computed(()=>loaded.value.filter(e=>e.tree.year===year.value))
const entry=computed(()=>entries.value[index.value])
const annualCaps=computed(()=>caps.value.filter(c=>c.year===year.value))
const wishes=computed(()=>entry.value?.tree.wishes||[])
const annualWishes=computed(()=>entries.value.reduce((sum,e)=>sum+e.tree.wishes.length,0))
const received=(w:Wish)=>w.receivedAt?new Date(w.receivedAt*1000).toLocaleString('zh-CN',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}):'早期来信'
const lines=computed(()=>wishes.value.filter(w=>page.value!==2 || stars.value.includes(w.id)))
const perPage=8, sheet=ref(0)
const letter=ref(''), reading=ref(''), loadingLetter=ref(false)
let seq=0, villageSeq=0
function clearLetter(){
  seq++
  reading.value=letter.value=''
  loadingLetter.value=false
}
function resetChapter(){
  sheet.value=0
  clearLetter()
  encPassphrase.value=''
  showEncBox.value=false
  notice.value=''
}
watch(year,()=>{ index.value=page.value=0; resetChapter() })
watch([page,index],resetChapter)
watch(entry,async e=>{
  clearLetter()
  const id=++villageSeq
  villages.value=[]
  villageError.value=false
  if(!e)return
  try{
    const result=await request<{villages:Array<{name:string;year:number}>}>('villages?mine=1','GET',undefined,e.key)
    if(id===villageSeq) villages.value=result.villages.filter(v=>v.year===e.tree.year).map(v=>v.name)
  }catch{ if(id===villageSeq) villageError.value=true }
})
function turn(n:number){
  if(page.value===n)return
  cue('page')
  page.value=n
}
function toggle(w:Wish){
  const updated=stars.value.includes(w.id)?stars.value.filter(id=>id!==w.id):[...stars.value,w.id]
  try{
    localStorage.setItem(storedStars,JSON.stringify(updated))
    stars.value=updated
    if(sheet.value*perPage>=lines.value.length)sheet.value=Math.max(sheet.value-1,0)
    if(page.value===2)clearLetter()
  }catch{error.value='本机无法保存收藏。'}
}
async function read(w:Wish){
  const e=entry.value
  if(!e)return
  const same=reading.value===w.id
  clearLetter()
  if(same)return
  const id=seq
  reading.value=w.id
  loadingLetter.value=true
  try{
    const data=await manage<Letter>(e.key,'/wishes/'+w.id)
    const body=data.box?(await unsealEnvelope(e.key,e.tree,!w.revealMode||w.revealMode==='immediate'?w.author:null,w.ornament,data.box)).content:data.content
    if(id===seq){
      letter.value=body || '请打开这棵树查看附件。'
      if(body && w.opened === false) void manage(e.key,'/wishes/'+w.id+'/seen','POST').then(()=>{w.opened=true}).catch(()=>{error.value='拆信状态暂未同步，请稍后重新打开这封信。'})
    }
  }catch(err){
    if(id===seq)letter.value=err instanceof RequestError && err.status===423?'还没到拆信时间。':'未能读取来信，请检查网络和树主密钥。'
  }finally{ if(id===seq)loadingLetter.value=false }
}
async function loadMemories(){
  busy.value=true
  error.value=''
  resetChapter()
  try {
    const saved=JSON.parse(localStorage.getItem(storedStars)||'[]')
    if(Array.isArray(saved))stars.value=saved.filter(v=>typeof v==='string')
    caps.value=readSaved().map(({year,createdAt,opensAt,kind,opened,review})=>({year:year||new Date((createdAt||opensAt)*1000).getFullYear(),opensAt,kind,opened,review}))
  }catch{error.value='部分本机记录无法读取，原记录已保留。'}
  const out:LoadedTree[]=[]
  for(const item of props.keyring){
    try{
      const tree=await manage(item.key)
      tree.year ||= new Date(tree.createdAt*1000).getFullYear()
      out.push({key:item.key,tree})
    }catch{error.value='部分树木未能载入，请检查网络和本机密钥后刷新。'}
  }
  loaded.value=out.filter(e=>props.keyring.some(c=>c.key.tree===e.tree.id))
  if(!years.value.includes(year.value))year.value=years.value[0]||0
  index.value=0
  busy.value=false
}
async function saveCover(e:LoadedTree){
  exporting.value=true
  try{
    const url=await albumCover(e.tree)
    const a=document.createElement('a')
    a.href=url
    a.download='Everpine-'+e.tree.year+'.jpg'
    a.click()
  }catch{error.value='高清封面生成失败，请重试。'}
  finally{exporting.value=false}
}

async function decryptTreeBook(entry: LoadedTree): Promise<KeepsakeBook> {
  const { tree, key } = entry
  const wishes: KeepsakeWish[] = []
  for (const w of tree.wishes) {
    try {
      const letter = await manage<Letter>(key, '/wishes/' + w.id)
      let body = letter.content || ''
      if (letter.box) {
        const opened = await unsealEnvelope(key, tree, !w.revealMode || w.revealMode === 'immediate' ? w.author : null, w.ornament, letter.box)
        body = opened.content
      }
      wishes.push({
        id: w.id,
        createdLabel: received(w),
        author: w.author || '匿名朋友',
        paper: String(letter.paper || w.paper || 'classic-christmas'),
        private: w.private,
        body,
        ornamentName: names[w.ornament] || '冬日挂件',
      })
    } catch (cause) {
      if (!(cause instanceof RequestError && cause.status === 423)) {
        throw new Error('有一封信未能读取或解密，纪念册导出已暂停。请检查网络和树主密钥后重试。')
      }
      wishes.push({
        id: w.id,
        createdLabel: received(w),
        author: w.author || '匿名朋友',
        paper: String(w.paper || 'classic-christmas'),
        private: w.private,
        body: '（尚未到达拆封时间，暂不可导出正文）',
        ornamentName: names[w.ornament] || '冬日挂件',
      })
    }
  }
  return {
    title: `${tree.nickname || '冬枝'}的 ${tree.year || 2026} 冬日纪念册`,
    year: tree.year || 2026,
    treeNickname: tree.nickname || '冬枝',
    greeting: tree.greeting || '',
    cover: await albumCover(tree),
    exportedAt: new Date().toLocaleString('zh-CN', { hour12: false }),
    wishes,
  }
}

async function exportPdf(entry: LoadedTree) {
  if (!await confirmAction('打印纪念册', '打印时会在本机解密私密祝福。拿到纸质副本或打印文件的人都能阅读。继续吗？')) return
  exporting.value = true
  try {
    const book = await decryptTreeBook(entry)
    openPrintPdfKeepsake(book)
    notice.value = '在打印窗口中选择「另存为 PDF」。若弹窗被拦截，请打开下载的 HTML 后打印。'
  } catch (e) {
    error.value = e instanceof Error ? e.message : '导出失败'
  } finally {
    exporting.value = false
  }
}

async function exportZip(entry: LoadedTree) {
  if (!await confirmAction('导出纪念册', '离线 HTML 纪念册包含明文祝福（本机解密），不再受端到端加密保护。请妥善保管导出的 ZIP 文件。继续吗？')) return
  exporting.value = true
  try {
    const book = await decryptTreeBook(entry)
    const html = buildOfflineHtml(book)
    const zip = buildZipBlob([
      { name: 'index.html', content: html },
      { name: 'everpine-archive.json', content: JSON.stringify(book, null, 2) },
      {
        name: 'README-offline.txt',
        content: `Everpine（冬枝）离线纪念册\n年份：${book.year}\n说明：双击 index.html 即可在任意现代浏览器中完全离线阅读，不依赖 Everpine 服务器或外部 CDN。\n隐私提示：本文件为明文导出，请勿随意分享给他人。\n`,
      },
    ])
    triggerDownload(zip, `Everpine-离线纪念册-${book.year}-${entry.tree.id.slice(0, 6)}.zip`)
    notice.value = '已打包下载完全离线可用的纪念册 ZIP（含 index.html 与 JSON 归档）'
  } catch (e) {
    error.value = e instanceof Error ? e.message : '打包失败'
  } finally {
    exporting.value = false
  }
}

async function exportEncrypted(entry: LoadedTree) {
  if (encPassphrase.value.length < 12) {
    error.value = '请设置至少 12 位的纪念册加密密码'
    return
  }
  exporting.value = true
  error.value = ''
  try {
    const book = await decryptTreeBook(entry)
    const html = await buildEncryptedOfflineHtml(book, encPassphrase.value)
    triggerDownload(
      new Blob([html], { type: 'text/html;charset=utf-8' }),
      `Everpine-加密纪念册-${book.year}-${entry.tree.id.slice(0, 6)}.html`
    )
    encPassphrase.value = ''
    showEncBox.value = false
    notice.value = '已导出 PBKDF2 + AES-256-GCM 加密离线纪念册，密码未写入文件，请牢记密码！'
  } catch (e) {
    error.value = e instanceof Error ? e.message : '加密导出失败'
  } finally {
    exporting.value = false
  }
}

/** Inherit previous year's visual style ONLY — never copies private wishes! */
async function inheritYear(entry: LoadedTree) {
  const nextYear = Math.max(new Date().getFullYear(), (entry.tree.year || 2026) + 1)
  const access = entry.tree.visibility === 'public' ? '公开' : entry.tree.visibility === 'unlisted' ? '链接访问，链接可转发' : '私密，分享链接不可访问'
  if (!await confirmAction('创建新树', `基于「${entry.tree.nickname || '冬枝'}」的外观、动效和配乐创建 ${nextYear} 年新树？\n沿用访问范围（${access}），12 月 24 日 20:00（UTC+8）拆信。不复制昵称、欢迎语和祝福，不加入共生之树。请单独备份新密钥。`)) return
  busy.value = true
  error.value = ''
  try {
    const kp = await generate()
    const opensAt = Math.floor(Date.UTC(nextYear, 11, 24, 12, 0, 0) / 1000)
    const created = await request<Tree>('trees', 'POST', {
      nickname: null,
      greeting: null,
      style: entry.tree.style,
      scene: entry.tree.scene,
      lights: entry.tree.lights,
      topper: entry.tree.topper,
      foreground: entry.tree.foreground,
      snow: entry.tree.snow,
      sway: entry.tree.sway,
      growth: entry.tree.growth,
      track: entry.tree.track,
      visibility: entry.tree.visibility ?? 'private',
      collectiveOptIn: false,
      year: nextYear,
      inheritedFrom: entry.tree.id,
      opensAt,
      publicKey: kp.publicKey,
      ownerHash: kp.ownerHash,
    })
    emit('inherited', created, { tree: created.id, token: kp.token, secret: kp.secret })
  } catch (e) {
    error.value = e instanceof Error ? e.message : '继承风格创建失败'
  } finally {
    busy.value = false
  }
}

watch(()=>props.keyring.map(c=>c.key.tree).join(','),()=>{
  const ids=new Set(props.keyring.map(c=>c.key.tree))
  loaded.value=loaded.value.filter(e=>ids.has(e.tree.id))
  index.value=0
  resetChapter()
})
onMounted(loadMemories)
</script>

<template>
  <div class="album">
    <header>
      <button @click="emit('home')"><ArrowLeft/>返回冬枝</button>
      <h1>冬日纪念馆</h1>
      <button @click="loadMemories" :disabled="busy || exporting"><RefreshCw/>刷新</button>
    </header>
    <main>
      <p v-if="error" role="alert">{{error}}</p>
      <p v-if="busy" role="status">正在整理来信…</p>
      <template v-else-if="years.length">
        <nav aria-label="选择年度与圣诞树">
          <select v-model="year" aria-label="纪念年份" :disabled="exporting"><option v-for="y in years" :key="y" :value="y">{{y}} 年</option></select>
          <select v-if="entries.length>1" v-model="index" aria-label="本年度的树" :disabled="exporting"><option v-for="(e,i) in entries" :value="i" :key="e.tree.id">{{e.tree.nickname || '匿名朋友'}}的树 · {{i+1}}</option></select>
        </nav>
        <div class="book">
          <section class="canvas">
            <small>{{year}} · 冬日纪念册</small>
            <h2>{{entry ? (entry.tree.nickname || '匿名朋友')+'的树' : '这一年的胶囊'}}</h2>
            <Pine v-if="entry" :key="entry.tree.id" :style-id="entry.tree.style" :lights="entry.tree.lights" :topper="entry.tree.topper" :wishes="entry.tree.wishes" :page="pageIds(wishes)[0]||0" :sway="entry.tree.sway" @open="w=>{turn(1);nextTick(()=>read(w))}"/>
            <button v-if="entry" @click="emit('openTree',entry.key)"><TreePine/>打开这棵树</button>
          </section>
          <div class="paper">
            <nav aria-label="纪念册章节"><button v-for="(ch,i) in chapters" :key="ch" :aria-pressed="page===i" @click="turn(i)">{{ch}}</button></nav>
            <section :key="year+'-'+index+'-'+page" class="leaf">
              <small>第 {{page+1}} 页 / {{chapters.length}}</small>
              <h2>{{page===0?year+' 冬日纪念册':chapters[page]}}</h2>
              <template v-if="page===0">
                <p class="dedication">{{entry?.tree.greeting || '把这一年的温暖，留在这几页里。'}}</p>
                <p v-if="entry">{{new Date(entry.tree.createdAt*1000).toLocaleDateString('zh-CN')}} 种下 · 收到 {{wishes.length}} 封来信</p>
                <p v-else>本机保存着 {{annualCaps.length}} 枚这一年的胶囊。</p>
                <button class="primary" @click="turn(entry?1:4)">翻开纪念册 <ChevronRight/></button>
              </template>
              <template v-else-if="page===1 || page===2">
                <p v-if="!lines.length">{{page===2?'在时间轴上点星标，收藏的信会留在本机。':'这棵树还没有来信。'}}</p>
                <p v-if="reading && !lines.slice(sheet*perPage,(sheet+1)*perPage).some(w=>w.id===reading)" class="body">{{loadingLetter?'正在拆信…':letter}}</p>
                <article v-for="w in lines.slice(sheet*perPage,(sheet+1)*perPage)" :key="w.id">
                  <div class="row"><button @click="read(w)" :aria-expanded="reading===w.id"><span>{{received(w)}} · {{w.author || '匿名朋友'}}<small>{{names[w.ornament]}} · {{w.private?'私密':'公开'}}</small></span></button>
                  <button :aria-label="stars.includes(w.id)?'取消收藏':'收藏信件'" :aria-pressed="stars.includes(w.id)" @click="toggle(w)"><Star :fill="stars.includes(w.id)?'currentColor':'none'"/></button></div>
                  <p v-if="reading===w.id" class="body">{{loadingLetter?'正在拆信…':letter}}</p>
                </article>
                <div v-if="lines.length>perPage" class="row"><button :disabled="!sheet" @click="clearLetter();sheet--">上一组</button>{{sheet+1}} / {{Math.ceil(lines.length/perPage)}}<button :disabled="(sheet+1)*perPage>=lines.length" @click="clearLetter();sheet++">下一组</button></div>
              </template>
              <template v-else-if="page===3">
                <p>{{entry?.tree.collectiveOptIn?'这棵树点亮了 '+year+' 年的共生之树。':'这棵树未参与共生之树。'}}</p>
                <button v-if="entry?.tree.collectiveOptIn" @click="emit('navigate','/collective?year='+year)">重访共生之树 <ChevronRight/></button>
                <p>{{villageError?'暂时无法读取小镇。':villages.length?'这一年的落脚处':'本年度暂无可见的小镇记录。'}}</p>
                <p v-for="(v,i) in villages" :key="i">{{v}}</p>
                <button @click="emit('navigate','/village')">前往冬日小镇 <ChevronRight/></button>
              </template>
              <template v-else-if="page===4">
                <p v-if="!annualCaps.length">本机没有这一年的胶囊。</p>
                <article v-for="(c,i) in annualCaps" :key="i"><p>{{labels[c.kind]}} · {{c.review==='done'?'心愿已实现':c.opened?'已开启':'约定开启'}}</p><small>{{new Date(c.opensAt*1000).toLocaleString('zh-CN')}}</small></article>
                <button @click="emit('navigate','/capsules')">查看时间胶囊 <ChevronRight/></button>
              </template>
              <template v-else>
                <p class="dedication">{{year}} 年，{{entries.length}} 棵冬枝，{{annualWishes}} 封来信。</p>
                <p>其中有 {{entries.filter(e=>e.tree.collectiveOptIn).length}} 棵加入了共生之树。本机还保存着 {{annualCaps.length}} 枚胶囊。</p>
                <button v-if="entry" @click="inheritYear(entry)" :disabled="exporting"><Sparkles/>继承此树风格到新一年</button>
              </template>
            </section>
            <footer class="row"><button :disabled="!page" @click="turn(page-1)"><ChevronLeft/>上一页</button><button :disabled="page===chapters.length-1" @click="turn(page+1)">下一页<ChevronRight/></button></footer>
          </div>
        </div>
        <details v-if="entry" class="exports">
          <summary>保存这棵树的纪念册</summary>
          <p>高清封面展示树、昵称、寄语及第一页挂件。其余格式含封面与可拆信件的文字，不含附件。私密来信仅在本机解密。</p>
          <nav><button @click="saveCover(entry)" :disabled="exporting"><Download/>高清封面</button>
          <button @click="exportPdf(entry)" :disabled="exporting"><Printer/>打印 / PDF</button>
          <button @click="exportZip(entry)" :disabled="exporting"><FileArchive/>离线 HTML + ZIP</button>
          <button @click="showEncBox=!showEncBox" :disabled="exporting"><LockKeyhole/>加密纪念册</button></nav>
          <nav v-if="showEncBox"><input v-model="encPassphrase" type="password" placeholder="保护密码，至少 12 位" autocomplete="new-password" aria-label="纪念册保护密码"><button :disabled="exporting||encPassphrase.length<12" @click="exportEncrypted(entry)">生成加密离线 HTML</button></nav>
          <p role="status">{{exporting?'正在本机生成纪念册…':notice}}</p>
        </details>
      </template>
      <section v-else class="empty">
        <small>Everpine · {{new Date().getFullYear()}}</small>
        <h2>第一场雪，等你来收藏</h2>
        <p>种下第一棵树，或在首页用树主密钥恢复旧树，就能翻开你的年度纪念册。</p>
        <button @click="emit('home')"><TreePine/>回到冬枝首页</button>
      </section>
    </main>
  </div>
</template>
<style scoped>
.album{background:#0b1c33 radial-gradient(ellipse at top,#253f5a,transparent 70%);min-height:100dvh;color:#fbf4df;font:15px/1.7 var(--sans);padding:16px clamp(14px,4vw,70px) 60px;overflow-wrap:anywhere}
header,nav,.row,button{display:flex;align-items:center;gap:8px}
header,.row{justify-content:space-between}
main{max-width:1000px;margin:18px auto}
h1{font:600 18px var(--sans);margin:0}
nav{position:static;inset:auto;justify-content:flex-start;flex-wrap:wrap;margin:0 0 16px}
button,summary,select{min-height:42px;font:inherit;color:inherit;cursor:pointer}
select,input{font:14px var(--sans);background:#fffaf1;padding:8px 12px;border-radius:6px;color:#152d46;border:none;max-width:100%}
button{padding:5px 8px;font-size:14px}
button:hover,summary:hover{text-decoration:underline}
button:disabled{opacity:.42;cursor:default}
button svg{width:18px;height:18px;flex-shrink:0}
.book{display:grid;grid-template-columns:45% 55%;box-shadow:0 24px 48px #020e1e70;perspective:1500px}
.canvas,.empty{background:linear-gradient(#071c32aa,#071c3233 65%,#071c32aa),url('/album.webp') center/cover;text-align:center;padding:36px 20px;display:flex;align-items:center;justify-content:center;flex-direction:column;border-radius:12px 0 0 12px;box-shadow:inset 0 0 0 7px #132a42,inset 0 0 0 8px #deb776}
.canvas :deep(.pine){width:min(100%,360px);height:auto;aspect-ratio:560/650;margin:auto;position:relative;inset:auto;transform:none}
.canvas button,.empty button{background:#142c46;border:1px solid #e6c78599;padding:8px 16px;border-radius:8px}
h2{font:600 clamp(22px,3vw,32px)/1.4 Georgia,"Songti SC",serif;margin:8px 0 20px}
.paper{background:linear-gradient(90deg,#d9c9b2,#fbf2df 5%,#fffaf1 32%);color:#29394a;min-height:560px;display:flex;flex-direction:column;padding:24px clamp(22px,3.8vw,56px);border-radius:0 10px 10px 0}
.leaf{flex:1;transform-origin:left center;animation:leaf-turn .45s cubic-bezier(.2,.8,.25,1) both}
@keyframes leaf-turn{from{transform:perspective(1200px) rotateY(-36deg);opacity:0}}
.paper nav{gap:0;justify-content:start;border-bottom:1px solid #c6b598}
.paper nav button{font-size:13px}
button[aria-pressed=true]{color:#983f20;font-weight:650}
button[aria-pressed=true]:not([aria-label]){box-shadow:inset 0 -2px #983f20}
.dedication{font-size:20px;line-height:2;margin:32px 0}
article,.paper footer{border-top:1px solid #dacbb5;padding:6px 0}
article button{text-align:left}
.canvas small,.empty small{color:#ffe1a3}.album small{display:block;letter-spacing:normal;white-space:normal;font:13px/1.8 var(--sans);opacity:.84}
.body{max-height:46vh;overflow:auto;white-space:pre-wrap;line-height:2;padding:12px;background:#fffcf6}
.primary{background:#193953;color:#fff4db;border-radius:7px;padding:8px 18px;margin:24px 0}
.empty{max-width:560px;margin:6vh auto;min-height:min(65vh,600px);border-radius:12px;padding:32px;background-image:linear-gradient(#0b1e33bb,#0b1e3377),url('/album.webp')}
.empty p{max-width:320px;margin:0 auto 28px}
.exports{margin:24px 0}
.exports button{background:#27445f;border-radius:6px;padding:6px 12px}
[role=alert]{color:#ffd4a2}
@media(max-width:740px){.book{display:block}.canvas{border-radius:10px 10px 0 0;padding:20px;min-height:150px;position:relative;align-items:flex-start;text-align:left;padding-right:140px}.canvas :deep(.pine){position:absolute;inset:0 8px 0 auto;width:128px}.canvas h2{font-size:19px;margin:4px 0}.canvas button{padding:4px 8px;font-size:13px}.paper{min-height:400px;border-radius:0 0 10px 10px;padding:12px 18px}.dedication{font-size:17px;margin:12px 0}.album{padding:12px 10px 46px}.paper nav button{padding:4px 6px}header button{padding:4px;font-size:13px}h1{font-size:16px}}
@media(prefers-reduced-motion:reduce){.leaf{animation:none}}
</style>
