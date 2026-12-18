<script setup lang="ts">
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { Bell, CalendarDays, SlidersHorizontal, Trash2 } from 'lucide-vue-next'
import { manage, type Keys } from './api'
import AnnouncementBody from './AnnouncementBody.vue'
import type { NewsAction } from './notices'
import { bulletin, reminders, markRead, temporaryRead } from './notices'
import { applySwUpdate } from './pwa'
import { cue } from './audioEngine'
import { chooseCalendar, rememberEvent, eventNames } from './reminders'
const NotificationSettings = defineAsyncComponent(() => import('./NotificationSettings.vue'))
const props = defineProps<{cards:{key:Keys;name:string;paired?:boolean}[];now:number;ownerId?:string;showSettings?:boolean;manager?:boolean}>()
const settings = ref(!!props.showSettings)
const emit = defineEmits<{read:[id:string,remaining:number]; keys:[]; route:[path:string]; settingsOpened:[];action:[name:NewsAction]}>()
watch(()=>props.showSettings, value=>{
  if(value){settings.value=true;emit('settingsOpened')}
},{immediate:true,flush:'post'})
type Notice = { id:string; title:string; summary:string; read:boolean; created_at:string }
const tree=ref(props.ownerId || props.cards[0]?.key.tree || '')
const active = computed(()=>props.cards.find(c=>c.key.tree===tree.value))
watch(active, value => {if(!value)tree.value=props.cards[0]?.key.tree || ''},{immediate:true})
const notes=ref<Notice[]>([]), loading=ref(false), error=ref('')
const due=computed(()=>reminders.value.filter(r=>r.startEpoch<=props.now).reverse())
const unread=ref(0), onlyUnread=ref(false), nextPage=ref<string|null>(null)
let seq=0
async function refresh(mark:boolean|string=false, more=false) {
  const id=++seq, card=active.value
  error.value=''
  if(!mark && !more) {notes.value=[];nextPage.value=null;unread.value=0}
  if(!card){loading.value=false;return}
  loading.value=true
  try {
    if(mark) {
      await manage(card.key,'/notifications/read','POST',typeof mark==='string'?{id:mark}:{})
    }
    if(id!==seq)return
    if(mark) {
      notes.value=notes.value.map(n=>mark===true || n.id===mark?{...n,read:true}:n)
      if(onlyUnread.value) notes.value=notes.value.filter(n=>!n.read)
    }
    const query=new URLSearchParams()
    if(onlyUnread.value) query.set('unread','1')
    if(more && nextPage.value)query.set('before',nextPage.value)
    const result=await manage<{notifications:Notice[],unread:number,next:string|null}>(card.key,'/notifications'+(query.size?'?'+query:''))
    if(id!==seq)return
    unread.value=result.unread
    if(!mark || !notes.value.length || mark===true) {
      notes.value=more?[...notes.value,...result.notifications]:result.notifications
      nextPage.value=result.next
    }
    emit("read",card.key.tree,result.unread)
    if(!mark && !more && !onlyUnread.value && notes.value.some(n=>!n.read))cue('receive')
  }catch{if(id===seq)error.value='暂时无法读取通知，请检查连接和树主密钥。'}
  finally{if(id===seq) loading.value=false}
}
watch([active,settings,onlyUnread],()=>{if(!settings.value)void refresh();else seq++},{immediate:true})
function forget(kind:Parameters<typeof rememberEvent>[0], at:number) {
  try {
    if(at>props.now && localStorage.getItem('everpine.push.'+at)) {
      error.value='请先点开这条提醒，取消浏览器推送。'
      return
    }
  } catch { /* let rememberEvent handle storage errors */ }
  error.value=''
  if(!rememberEvent(kind,at,true)) error.value='无法更新本机提醒。'
}
</script>
<template>
  <div class="simple notices" tabindex="0" role="region" aria-label="通知内容">
    <h2>通知中心</h2>
    <div v-if="cards.length" class="notice-switch" role="group" aria-label="通知视图">
      <button type="button" :aria-pressed="!settings" @click="settings=false"><Bell/>消息</button>
      <button type="button" :aria-pressed="settings" @click="settings=true"><SlidersHorizontal/>通知偏好</button>
    </div>
    <template v-if="settings && cards.length">
      <label class="picker">为哪棵树设置
        <select v-model="tree" aria-label="选择设置所属的树">
          <option v-for="c in cards" :value="c.key.tree" :key="c.key.tree">{{c.name}} · {{c.key.tree.slice(0,6)}}</option>
        </select>
      </label>
      <p v-if="active?.paired">这台设备可阅读站内通知。请在持有原始树主密钥的设备上更改通知偏好。</p>
      <NotificationSettings v-else-if="active" :key="active.key.tree" :owner="active.key"/>
    </template>
    <template v-else>
    <section v-if="bulletin.length">
      <h3>冬枝消息</h3>
      <article v-for="item of bulletin" :key="item.id" class="notice-row" :class="{unread:!item.read}">
        <AnnouncementBody v-if="!item.update && item.body.length>120" :text="item.body" :manager="manager" :has-keys="!!cards.length" @action="emit('action',$event)"/>
        <span v-else>{{ item.title }}<sub>{{ item.body }}</sub></span>
        <button v-if="item.update" class="minor" @click="applySwUpdate">立即更新</button>
        <button v-if="!item.read" class="link" @click="markRead(item.id)">标为已读</button><small v-else>已读</small>
      </article>
    </section>
    <p v-if="temporaryRead" role="status">已读记录仅保留在本页。请允许本站保存数据。</p>
    <h3>本机提醒</h3>
    <button v-if="due.some(r=>!r.read)" class="link" @click="markRead(...due.map(r=>r.id))">将到期提醒标为已读</button>
    <p v-if="!reminders.length">添加日历时，可在这里保留一份提醒。</p>
    <div v-for="r in [...due,...reminders.filter(r=>r.startEpoch>now)]" :key="r.id" class="notice-row" :class="{unread:r.startEpoch<=now && !r.read}">
      <CalendarDays/>
      <button @click="chooseCalendar(r.kind,r.startEpoch)">
        <span>{{ eventNames[r.kind] }} {{ r.startEpoch<=now?(r.read?' · 已读':' · 已到时间'):'' }}<sub>{{ new Date(r.startEpoch*1000).toLocaleString() }}</sub></span>
      </button>
      <button v-if="!['letter','ceremony'].includes(r.kind)" class="link" @click="emit('route','/capsules')">查看</button>
      <button aria-label="移除本机提醒" @click="forget(r.kind,r.startEpoch)"><Trash2/></button>
    </div>
    <h3>我的树</h3>
    <div v-if="!cards.length"><p>种下树或恢复树主密钥后，可查看来信通知。</p><button class="minor" @click="emit('keys')">我的树与密钥</button></div>
    <template v-else>
      <select aria-label="选择通知所属的树" v-model="tree">
        <option v-for="c in cards" :value="c.key.tree" :key="c.key.tree">{{c.name}} · {{c.key.tree.slice(0,6)}}</option>
      </select>
      <div class="notice-actions">
        <button class="minor" :aria-pressed="onlyUnread" :disabled="loading" @click="onlyUnread=!onlyUnread">{{onlyUnread?'查看全部':'只看未读'}} · {{unread}} 条未读</button>
        <button v-if="unread" :disabled="loading" class="link" @click="refresh(true)">全部标为已读</button>
      </div>
      <p v-if="!loading && !notes.length && !error">{{onlyUnread?'没有未读通知。':'还没有新通知。'}}</p>
      <div v-for="n in notes" :key="n.id" class="notice-row" :class="{unread:!n.read}">
        <Bell/><span>{{n.title}}<sub>{{n.summary}} · {{n.created_at.slice(0,10)}}</sub></span>
        <button v-if="!n.read" class="link" :disabled="loading" @click="refresh(n.id)">标为已读</button>
      </div>
      <p v-if="loading" role="status">正在读取…</p>
      <button v-else-if="nextPage" class="minor" @click="refresh(false,true)">查看更早的通知</button>
    </template>
    <p v-if="error" role="alert">{{error}} <button v-if="active" class="link" @click="refresh()">重试</button></p>
    </template>
  </div>
</template>
<style scoped>
.notice-actions{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;margin-bottom:8px}.notice-actions button{min-height:40px;font-size:13px}
.notices h3{margin:18px 0 8px;font:600 15px var(--sans)}
.notice-row{display:flex;align-items:center;gap:8px;padding:12px 0;border-bottom:1px solid var(--line);font-size:14px;overflow-wrap:anywhere}
.notice-row:has(.news-letter){display:block}
.simple.notices{padding-top:0;scroll-padding-top:68px;scrollbar-width:none;overscroll-behavior:contain;overflow-wrap:anywhere}
.notices>h2{position:sticky;top:0;z-index:2;display:flex;align-items:center;min-height:66px;background:var(--paper,#fcfaf3);padding-right:44px;margin:0 0 10px;border-bottom:1px solid var(--line)}
.notices::-webkit-scrollbar{display:none}
.notices:focus-visible{outline:2px solid var(--ink);outline-offset:-4px}
.notice-row .news-letter{margin-bottom:8px}
.notice-row:has(.news-letter)>.link{display:block}
.notice-row button{text-align:left;min-height:40px}
.notice-row button:last-child{margin-left:auto;min-width:36px}
.notice-row.unread{font-weight:600;color:#8f4917}
.notice-row sub{display:block;color:#546472;font-weight:400;font-size:12px}
select{max-width:100%;margin-bottom:12px}
.notice-row>span,.notice-row>button:first-of-type:not(.link,.minor){min-width:0;flex:1}
.notice-row :is(button.link,small,svg){flex:none}
.notice-row small{color:#516577}
.notice-row sub{white-space:pre-line}
.notice-switch{display:flex;gap:4px;padding:4px;border-radius:28px;background:#1736500d;margin-bottom:16px}
.notice-switch button{border-radius:24px;min-height:40px;flex:1;font-size:14px;gap:6px;color:var(--ink)}
.notice-switch button[aria-pressed=true]{background:#123250ed;color:var(--ep-cream)}
.notice-switch svg{width:17px}
.picker{display:flex;align-items:center;gap:10px;font-size:13px;font-weight:500;white-space:nowrap;margin:0 0 12px}
.picker select,select{min-width:0;min-height:40px;border:1px solid var(--line);border-radius:22px;background:#ffffff8c;color:var(--ink);font:14px var(--sans);padding:4px 10px}
.picker select{margin:0;flex:1}
@media(prefers-reduced-motion:no-preference){.notice-row,.picker{animation:ep-arrive .25s var(--swift)}}
</style>
