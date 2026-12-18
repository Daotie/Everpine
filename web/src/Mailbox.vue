<script setup lang="ts">
import {computed,ref} from 'vue'
import {Search,ArrowUpDown,Star,Eye,EyeOff,Share2,Settings2,X,Mail,MailOpen,LockKeyhole} from 'lucide-vue-next'
import {authorOf,dateText,type Tree,type Wish} from './api'
import {names,ornament} from './art'
import {pageOf,pageIds} from './pages'
import type {Marks} from './mailbox'
import {zone,remaining} from './dates'

const props=defineProps<{tree:Tree,marks:Marks,busy:boolean,locked:boolean,now:number}>()
const emit=defineEmits<{read:[wish:Wish,queue:Wish[]],star:[id:string],hide:[wish:Wish],invite:[],clear:[],persist:[]}>()
const choices=['全部','未读','星标','私密','公开','已隐藏'] as const
const filter=ref<typeof choices[number]>('全部'),query=ref(''),recent=ref(true),options=ref(false)
const pages=computed(()=>new Map(pageIds(props.tree.wishes).map((page,i)=>[page,i+1])))
const unread=computed(()=>props.tree.wishes.filter(w=>!props.marks.read.has(w.id)).length)
const list=computed(()=>{
  const term=query.value.trim().toLocaleLowerCase()
  const found=props.tree.wishes.filter(w=>{
    if(term&&!authorOf(w).toLocaleLowerCase().includes(term)&&!names[w.ornament].toLocaleLowerCase().includes(term))return false
    switch(filter.value){
      case '全部':return true
      case '未读':return !props.marks.read.has(w.id)
      case '星标':return props.marks.starred.has(w.id)
      case '私密':return !!w.private
      case '公开':return !w.private
      case '已隐藏':return w.slot===null
    }
  })
  return recent.value?found.reverse():found
})
function reset(){filter.value='全部';query.value=''}
</script>
<template>
  <section class="mailbox simple">
    <header>
      <small>WINTER MAILBOX</small>
      <h2>我的信箱 <span>{{tree.wishes.length}} 封 · {{unread}} 未读</span></h2>
      <button class="prefs" aria-label="阅读记录设置" title="阅读记录设置" :aria-expanded="options" @click="options=!options"><Settings2/></button>
    </header>
    <details v-if="tree.wishStats && tree.wishStats.total" class="wish-keepsake">
      <summary>来信小记 · 今日新增 {{ tree.wishStats.today }} 封</summary>
      <dl>
        <div><dt>收到</dt><dd>{{ tree.wishStats.total }} 封</dd></div>
        <div><dt>未拆封</dt><dd>{{ tree.wishStats.unopened }} 封</dd></div>
        <div><dt>已拆封</dt><dd>{{ tree.wishStats.opened }} 封</dd></div>
        <div><dt>累计可见字数</dt><dd>{{ tree.wishStats.exactLetters ? tree.wishStats.totalChars.toLocaleString() + ' 字' : '—' }}</dd></div>
        <div><dt>最长一封</dt><dd>{{ tree.wishStats.exactLetters ? tree.wishStats.longest.toLocaleString() + ' 字' : '—' }}</dd></div>
      </dl>
      <p>树主和已授权的阅读设备可查看。按北京时间统计，字数只计入显示准确字数的 {{ tree.wishStats.exactLetters }} 封信。私密信的字数由寄信人的设备提供。</p>
      <p>拆信状态随树同步，旧信再次打开后记为已拆封。已读和星标由本机单独记录。</p>
    </details>
    <div v-if="options" class="mark-settings">
      <label class="check"><input type="checkbox" :checked="marks.save" @change="emit('persist');($event.target as HTMLInputElement).checked=marks.save">在本机保留已读和星标</label>
      <p>仅在这个浏览器保存树和信件的编号。关闭后移除本机保存的标记，当前页面仍可使用。</p>
      <button class="link" @click="emit('clear')">清空此树的本机记录</button>
    </div>
    <p v-if="marks.warning" class="mark-notice" role="alert">{{marks.warning}}</p>
    <p v-if="locked&&tree.opensAt" class="clock-note">
      <LockKeyhole/> {{dateText(tree.opensAt)}}（{{zone(tree.opensAt)}}）拆信
      <time>{{remaining(tree.opensAt,now)}}</time>
    </p>
    <div v-if="!tree.wishes.length" class="inbox-empty">
      <Mail/><h3>还在等第一封信</h3>
      <p>{{tree.accepting?'把这棵树分享给朋友，让新来的祝福挂上枝头。':'这棵树已暂停收信，可以去邀请页恢复。'}}</p>
      <button v-if="!tree.deviceAccess" class="primary block" @click="emit('invite')"><Share2/>邀请朋友</button>
    </div>
    <template v-else>
      <div class="inbox-tools">
        <div class="find-art">
          <Search/><input type="search" v-model="query" aria-label="搜索署名或挂件" placeholder="搜索署名或挂件">
          <button v-if="query" aria-label="清除搜索" @click="query=''"><X/></button>
        </div>
        <button class="order" @click="recent=!recent" :aria-label="recent?'最新优先':'最早优先'"><ArrowUpDown/>{{recent?'最新优先':'最早优先'}}</button>
      </div>
      <div class="mail-tabs" role="group" aria-label="筛选祝福">
        <button v-for="item in choices" :key="item" :aria-pressed="filter===item" @click="filter=item">{{item}}</button>
      </div>
      <div class="mail-list">
        <div class="mail-entry" :class="{unread:!marks.read.has(w.id)}" v-for="w in list" :key="w.id">
          <button class="mail-main" @click="emit('read',w,list)" :disabled="busy">
            <i v-html="ornament(w.ornament)"/>
            <span>
              <strong><bdi>{{authorOf(w)}}</bdi><component :is="marks.read.has(w.id)?MailOpen:Mail" :aria-label="marks.read.has(w.id)?'已读':'未读'"/></strong>
              <sub>{{w.private?'私密':'公开'}} · {{names[w.ornament]}} · {{w.slot===null?'已隐藏':'第 '+pages.get(pageOf(w.slot))+' 页'}}</sub>
            </span>
          </button>
          <button class="mail-star" :aria-label="marks.starred.has(w.id)?'取消星标':'标为星标'" :aria-pressed="marks.starred.has(w.id)" @click="emit('star',w.id)"><Star/></button>
          <button v-if="!tree.deviceAccess" class="link visibility" :disabled="busy" @click="emit('hide',w)"><component :is="w.slot===null?Eye:EyeOff"/>{{w.slot===null?'恢复':'隐藏'}}</button>
        </div>
        <div v-if="!list.length" class="inbox-empty"><MailOpen/><p>这里暂时没有信。</p><button class="link" @click="reset">查看全部祝福</button></div>
      </div>
      <footer>
        <span>{{list.length}} 封 · {{marks.save?'已读和星标保存在本机':'已读和星标仅本次有效，可在设置中保留'}}</span>
        <button class="link" @click="options=!options">{{options?'收起':'设置'}}</button>
      </footer>
    </template>
  </section>
</template>
<style scoped>
.mailbox.simple:has(.wish-keepsake[open]){overflow-y:auto}
.wish-keepsake{flex:none;margin:0 0 12px;border-radius:20px;background:#d6e5e84a;border:1px solid #557b7b28;color:#23455a}
.wish-keepsake summary{cursor:pointer;padding:9px 14px;font-size:13px;font-weight:600;transition:background .22s;border-radius:20px}
.wish-keepsake summary:hover{background:#ffffff70}
.wish-keepsake dl{display:flex;flex-wrap:wrap;gap:8px 18px;margin:2px 14px 10px}
.wish-keepsake dt,.wish-keepsake p{font-size:12px}
.wish-keepsake dd{font:600 16px/1.6 var(--serif);margin:0;font-variant-numeric:tabular-nums}
.wish-keepsake p{margin:4px 14px 8px;line-height:1.55}
.wish-keepsake[open] dl,.wish-keepsake[open] p{animation:open-note .3s ease-out}
@media(prefers-reduced-motion:reduce){.wish-keepsake[open] dl,.wish-keepsake[open] p{animation:none}}
</style>
