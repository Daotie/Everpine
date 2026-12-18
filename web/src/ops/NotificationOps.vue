<script setup lang="ts">
import {ref,onMounted} from 'vue'
import {opsRequest} from './opsApi'
import {confirmAction} from '../confirmAction'
defineProps<{configure:boolean}>()
const labels:Record<string,string>={mail:'邮件',wechat:'微信 · PushPlus',push:'浏览器推送'}
const states:Record<string,string>={pending:'等待中',sending:'提交中',failed:'失败',invalid:'订阅失效',accepted:'平台已受理',delivered:'平台确认送达',cancelled:'已取消',confirmed:'已验证',bounced:'退信'}
const result=ref<any>(), msg=ref(''),busy=ref(false),tree=ref('')
async function request(row?:any,test=false){
  if(busy.value)return
  if(test&&!await confirmAction('发送测试提醒','将向指定测试树已订阅的渠道发送一条提醒。'))return
  busy.value=true
  try{
    const out=await opsRequest('notifications'+(row?'/'+row.channel+(test?'/test':''):''),row?test?'POST':'PATCH':'GET',
      row?test?{tree:tree.value.trim()}:{paused:!!row.paused,daily:row.daily,minute:row.minute,unit_cost:row.unit_cost,budget:row.budget}:undefined)
    if(!test)result.value=out
    msg.value=test?'测试提醒已排队。':row?'已保存。':''
  }catch(e){msg.value=e instanceof Error?e.message:'加载失败，请重试。'}finally{busy.value=false}
}
onMounted(()=>request())
</script>
<template>
<section>
  <div class="ops-topbar"><h2>用户通知</h2><button class="ops-btn" @click="request()" :disabled="busy">刷新</button></div>
  <p role="status">{{msg}}</p>
  <template v-if="result">
    <p class="ops-kpi-sub">外部发送{{ result.external?'已开放':'已关闭' }} · 邮件服务 {{result.mail || '未启用'}} · 额度按本站请求估算，每日北京时间零点重置。费用以分计。</p>
    <label v-if="configure">测试树 ID <input v-model="tree" placeholder="输入已订阅的测试树 ID"></label>
    <div class="ops-two-col">
      <article v-for="c in result.channels" :key="c.channel" class="ops-card">
        <h3>{{labels[c.channel]}} · {{c.enabled?'已启用':c.paused?'已暂停':'未启用'}}</h3>
        <p>{{c.subscribers}} 棵树已订阅 · 今日请求 {{c.day_used}} 次 · 剩余约 {{c.remaining}} 次 · 已用 {{c.spent}} 分</p>
        <p v-if="c.channel==='push'">日历推送与来信共用额度 · 已安排 {{c.calendarPending}} 条，其中 {{c.calendarDue}} 条已到发送时间</p>
        <p><span v-for="(n,k) in c.counts" :key="k">{{states[k]||k}} {{n}}　</span></p>
        <fieldset v-if="configure" :disabled="busy">
          <label>每日次数 <input type="number" min="0" v-model.number="c.daily"></label>
          <label>每分钟次数 <input type="number" min="0" v-model.number="c.minute"></label>
          <label>每次费用 <input type="number" min="0" v-model.number="c.unit_cost"></label>
          <label>每日预算 <input type="number" min="0" v-model.number="c.budget"></label>
          <label><input type="checkbox" v-model="c.paused" :true-value="1" :false-value="0"> 暂停发送</label>
          <button class="ops-btn" @click="request(c)">保存</button>
          <button class="ops-btn" v-if="c.enabled" :disabled="!tree.trim()" @click="request(c,true)">测试发送</button>
        </fieldset>
      </article>
    </div>
    <h3>最近 40 条发送记录 · UTC</h3>
    <p v-if="!result.history.length">暂无发送记录。</p>
    <p v-for="(r,i) in result.history" :key="i">{{r.updated_at}}　{{labels[r.channel]}} · {{states[r.status]||r.status}} · 尝试 {{r.attempts}} 次 {{r.error==='transport'?'连接失败':r.error}}</p>
  </template>
</section>
</template>
<style scoped>
fieldset{display:flex;flex-wrap:wrap;gap:12px;border:0;padding:12px 0;min-width:0}
label{display:flex;align-items:center;gap:8px}input{max-width:100%}input[type=number]{width:88px}p{overflow-wrap:anywhere;line-height:1.65}
</style>
