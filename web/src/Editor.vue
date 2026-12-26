<script setup lang="ts">
import { useAutoDraft } from './autoDraft'
import { confirmAction } from './confirmAction'
import { persona } from './persona'
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { warnOnLeave } from './leave'
import { Check, ArrowRight, ArrowLeft, Clock3, ChevronLeft, ChevronRight, Music2, Move } from 'lucide-vue-next'
import { trees, scenes, lamps, treeArt, asImage } from './tree'
import { dateText, serverNow, type Tree, type Profile, type Wish, type Visibility } from './api'
import { treeScale, progress, growthStage, GROWTH_STAGES } from './growth'
import { localOff, reduced } from './scene'
import { checkContent } from './contentFilter'
import Pine from './Pine.vue'
import WinterSky from './WinterSky.vue'
import SceneDetails from './SceneDetails.vue'
import tracks from './tracks.json'
import { opening, zone, isBeijingTimezone, beijingDateText, times, type ClockChoice } from './dates'

const p = defineProps<{
  tree: Tree | null
  start: number
  busy: boolean
  gallery: boolean
  sample: Wish[]
  page: number
  startSection: 'look'|'profile'|'access'
}>()

const emit = defineEmits<{
  save: [data: Profile, opensAt: number | null, remember: boolean]
  select: [style: number]
  layout: []
}>()

const section = ref(p.startSection)
const info = computed(()=>section.value!=='look')
const scroller = ref<HTMLElement>()
const access = ref<HTMLElement>()
function goToSection(name:'look'|'profile'|'access'){
  section.value = name
  void nextTick(()=>{
    if(!scroller.value)return
    if(name==='access' && access.value) {
      access.value.focus({preventScroll:true})
      scroller.value.scrollTop+=access.value.getBoundingClientRect().top-scroller.value.getBoundingClientRect().top-6
    } else scroller.value.scrollTop=0
  })
}
function followScroll(){
  if(!p.tree || !access.value || !scroller.value)return
  const top = scroller.value.getBoundingClientRect().top
  const accessTop = access.value.getBoundingClientRect().top-top
  const end = accessEnd.value?.getBoundingClientRect().top ?? top
  // The profile and access anchors share one form. Follow manual scroll and keyboard focus.
  if(scroller.value.scrollHeight>scroller.value.clientHeight){
    section.value = scroller.value.scrollTop>0 && accessTop<=60 && end>top+12 ? 'access' : 'profile'
  }
}
const accessEnd = ref<HTMLElement>()
onMounted(()=>{if(p.startSection==='access')goToSection('access')})
const snow = ref(p.tree?.snow ?? true)
const sway = ref(p.tree?.sway ?? true)
const growth = ref<Profile['growth']>(p.tree?.growth ?? 'off')
const initialVisibility = p.tree?.visibility ?? 'unlisted'
const initialCollective = Boolean(p.tree?.collectiveOptIn)
const visibility = ref<Visibility>(initialVisibility)
// Only owners who choose to join should appear in the public forest.
const collectiveOptIn = ref(initialCollective)
watch(visibility, next => {
  if (next !== 'public') collectiveOptIn.value = false
})
const demoGrowthStage = ref<0 | 1 | 2 | 3 | 4 | null>(null)
watch(growth, next => {
  if (next === 'off') demoGrowthStage.value = null
})
const style = ref(p.tree?.style ?? p.start)
const scene = ref(p.tree?.scene ?? 0)
const lights = ref(p.tree?.lights ?? 0)
const topper = ref<number | null>(p.tree?.topper ?? null)
const foreground = ref(p.tree?.foreground ?? 0)
const track = ref<string | null>(p.tree?.track ?? null)
const nickname = ref(p.tree?.nickname ?? '')
const greeting = ref(p.tree?.greeting ?? '')
const remember = ref(false)
// Default opening time: upcoming Christmas Eve 20:00 Beijing Time (UTC+8), dynamically calculated.
const clock = ref<ClockChoice>('平安夜')
const custom = ref('')

const readProfile=()=>({
  style:style.value, scene:scene.value, lights:lights.value, topper:topper.value, foreground:foreground.value,
  track:track.value, growth:growth.value, sway:sway.value, snow:snow.value, nickname:nickname.value,
  greeting:greeting.value, clock:clock.value, custom:custom.value,
  visibility:visibility.value, collectiveOptIn:collectiveOptIn.value, initialVisibility, initialCollective,
})
const initial=readProfile()
const base=JSON.stringify(initial)
const dirty=computed(()=>!p.gallery && JSON.stringify(readProfile())!==base)
const permissionChanged=computed(()=>visibility.value!==initialVisibility || collectiveOptIn.value!==initialCollective)
function applyProfile(d:typeof initial){
  style.value=d.style
  scene.value=d.scene
  lights.value=d.lights
  topper.value=d.topper
  foreground.value=d.foreground
  track.value=d.track
  growth.value=d.growth
  sway.value=d.sway
  snow.value=d.snow
  nickname.value=d.nickname
  greeting.value=d.greeting
  clock.value=d.clock
  custom.value=d.custom
  // Keep the server's permissions when an older draft has no baseline or another device changed it.
  if (d.initialVisibility === initialVisibility && d.initialCollective === initialCollective) {
    visibility.value = d.visibility
    collectiveOptIn.value = d.visibility === 'public' && d.collectiveOptIn
  }
}
const {status:draftStatus,clear:clearDraft,flush:flushDraft}=useAutoDraft(
  p.gallery?'':'profile:'+(p.tree?.id || 'new'), readProfile, applyProfile, {empty:d=>JSON.stringify(d)===base}
)
const draftWarning=computed(()=>draftStatus.value.startsWith('未能'))
warnOnLeave(()=>dirty.value && (draftWarning.value || draftStatus.value==='正在保存…'))
async function allowLeave(){
  if(!dirty.value || await flushDraft())return true
  return confirmAction('放弃修改','无法在本机保存草稿。离开后会丢失这次修改，已保存到树上的内容不受影响。')
}
async function discard(){
  if(p.busy || !await confirmAction('撤销修改', p.tree
    ? '清除这次装扮和设置草稿，恢复打开编辑器时的内容。已单独保存的挂件位置不会改变。'
    : '清除这份建树草稿，恢复开始时的装扮和设置。'))return
  applyProfile(initial)
  demoGrowthStage.value=null
  remember.value=false
  reference.value=checkedTime.value
  await clearDraft()
}
defineExpose({clearDraft,allowLeave})
const checkedTime = ref(serverNow())
const tick = window.setInterval(()=>{checkedTime.value = serverNow()},1000)
onBeforeUnmount(()=>clearInterval(tick))
// A preset must not jump to the following year while someone is reviewing a locked choice.
const reference = ref(checkedTime.value)
watch(checkedTime, now => { if (!reference.value && now) reference.value = now })
function chooseTime(choice:ClockChoice) {
  reference.value = checkedTime.value
  clock.value = choice
}
const opens = computed(() => opening(clock.value, custom.value, new Date(reference.value * 1000 || Date.now())))
const validTime = computed(() => !!p.tree || opens.value === null || (!!checkedTime.value && opens.value > checkedTime.value && opens.value < 4102444800))
const profileSafety = computed(() => {
  const n = checkContent(nickname.value)
  if (!n.ok) return n
  const g = checkContent(greeting.value)
  if (!g.ok) return g
  return null
})
const valid = computed(() => validTime.value && !profileSafety.value)
const canGrowWithTime = computed(() => (p.tree ? !!p.tree.opensAt : !!opens.value && validTime.value))
watch(canGrowWithTime, ok => {
  if (!ok && growth.value === 'time') growth.value = 'off'
})

const previewFraction = computed(() =>
  progress(
    growth.value,
    p.tree?.wishes.filter(w => w.slot !== null).length ?? 0,
    p.tree?.createdAt ?? checkedTime.value,
    p.tree?.opensAt ?? opens.value,
    p.tree?.now ?? checkedTime.value
  )
)
const previewStage = computed<0 | 1 | 2 | 3 | 4>(() =>
  growth.value === 'off' ? 4 : (demoGrowthStage.value ?? growthStage(previewFraction.value))
)
const previewScale = computed(() =>
  treeScale(demoGrowthStage.value !== null ? demoGrowthStage.value / 4 : previewFraction.value)
)

const thumbs = trees.map((_, i) => asImage(treeArt(i, 3, true)))

const visibilityHint = computed(() => {
  if (visibility.value === 'private') return '访客不能通过链接看树或寄信。树主和已授权的阅读设备仍可查看。重新开放后，原链接仍有效，除非你重置链接。'
  const entry = visibility.value === 'unlisted'
    ? '不在共生之树展示。拿到链接的人都能访问和转发。加入小镇后，同镇成员也能从小镇拜访。'
    : '拿到链接的人都能访问。加入小镇后，能看到这座小镇的访客也能拜访。参加共生之树需要单独勾选。'
  return entry + '访客可见树主昵称、欢迎语和挂件，拆信时间到后可读公开祝福。'
})

async function submit() {
  if (p.busy) return
  if (p.gallery) return emit('select', style.value)
  if (!info.value) {
    goToSection('profile')
    return
  }
  if (valid.value) {
    const current = p.tree?.visibility ?? 'unlisted'
    const joining = collectiveOptIn.value && !p.tree?.collectiveOptIn
    if (joining || (current !== visibility.value && (current === 'private' || visibility.value === 'public'))) {
      const detail = (current==='private'?'原有分享链接将恢复使用。':'') + (joining ? '任何人都能从共生之树找到这棵树。' : '')
      if (!await confirmAction('确认扩大访问范围', detail + visibilityHint.value)) return
    }
    if (!p.tree && opens.value && opens.value - checkedTime.value > 180 * 86400) {
      if (!await confirmAction('确认拆信日期', '距离拆信还有半年以上。你选的是 ' + dateText(opens.value) + '（本地时间），创建后不可更改。')) return
    }
    if (!valid.value || p.busy) return
    emit(
      'save',
      {
        style: style.value,
        scene: scene.value,
        lights: lights.value,
        topper: topper.value,
        foreground: foreground.value,
        track: track.value,
        growth: growth.value,
        sway: sway.value,
        snow: snow.value,
        // Optional fields must not reopen a tree another device just made private.
        ...(!p.tree || initialVisibility!==visibility.value ? {visibility:visibility.value} : {}),
        ...(!p.tree || permissionChanged.value ? {collectiveOptIn:visibility.value==='public' && collectiveOptIn.value} : {}),
        nickname: nickname.value.trim() || null,
        greeting: greeting.value.trim() || null,
      },
      opens.value,
      remember.value
    )
  }
}
</script>

<template>
  <div class="split">
    <div class="live">
      <WinterSky :scene="scene" :foreground="foreground" mini :snow="snow && !localOff.snow && !localOff.motion && !reduced" />
      <Pine
        :scale="previewScale"
        :stage="previewStage"
        :sway="sway"
        :style-id="style"
        :lights="lights"
        :topper="topper"
        :page="tree || gallery ? page : 0"
        :wishes="tree?.wishes ?? (gallery ? sample : [])"
        preview
      />
      <template v-if="gallery">
        <button class="arrow prev" title="上一棵树" @click="style = (style + trees.length - 1) % trees.length"><ChevronLeft /></button>
        <button class="arrow next" title="下一棵树" @click="style = (style + 1) % trees.length"><ChevronRight /></button>
      </template>
      <div class="live-caption">{{ trees[style][0] }}　·　{{ scenes[scene] }}</div>
    </div>
    <form class="paper space-editor" @submit.prevent="submit">
      <header>
        <div v-if="tree" class="tabs edit-nav" role="group" aria-label="空间设置">
          <button type="button" :aria-pressed="!info" @click="goToSection('look')">装扮</button>
          <button type="button" :aria-pressed="section==='profile'" @click="goToSection('profile')">名片与设置</button>
          <button type="button" :aria-pressed="section==='access'" @click="goToSection('access')">访问权限</button>
        </div>
        <h2 v-else>{{ gallery ? '树木图鉴' : info ? '给树写张名片' : '挑一棵喜欢的树' }}</h2>
        <div v-if="dirty || draftWarning" class="draft-row">
          <span role="status" class="draft-state" :class="{failed:draftWarning}">{{draftStatus}}<template v-if="tree && !draftWarning">{{ draftStatus ? ' · ' : '' }}尚未应用</template></span>
          <button type="button" v-if="dirty" class="link" @click="discard" :disabled="busy">撤销修改</button>
        </div>
      </header>
      <div class="scroll" ref="scroller" v-if="!info">
        <div class="collection">
          <button type="button" v-for="(item, i) in trees" :key="i" :aria-pressed="style === i" @click="style = i">
            <img :src="thumbs[i]" alt="" /><span>{{ item[0] }}</span>
          </button>
        </div>
        <template v-if="!gallery">
          <div class="options look-row">
            <strong>夜景</strong>
            <button type="button" v-for="(s, i) in scenes" :key="s" :aria-pressed="scene === i" @click="scene = i"><i class="swatch" :class="'s' + i" />{{ s }}</button>
          </div>
          <div class="options look-row">
            <strong>灯串</strong>
            <button type="button" v-for="(l, i) in lamps" :key="l" :aria-pressed="lights === i" @click="lights = i">{{ l }}</button>
          </div>
          <SceneDetails v-model:topper="topper" v-model:foreground="foreground" />
        </template>
      </div>
      <div v-else class="scroll" ref="scroller" @scroll.passive="followScroll">
        <label>树主昵称 <span>选填 · 看树的人可见</span><input maxlength="24" v-model="nickname" placeholder="留空显示「匿名朋友」" autocomplete="off"></label>
        <button v-if="persona.name && !nickname" class="link" type="button" @click="nickname=persona.name">填入本机昵称</button>
        <label>欢迎语 <span>选填</span><input maxlength="72" v-model="greeting" placeholder="想收到你的一封冬日来信。" autocomplete="off"></label>
        <div v-if="profileSafety" class="filter-alert" role="alert">
          <strong>{{ profileSafety.label }}</strong>
          {{ profileSafety.message }}
        </div>
        <div class="field-title">拆信时间</div>
        <div v-if="tree" class="notice">
          <Clock3 />{{ dateText(tree.opensAt) }} {{ tree.opensAt ? zone(tree.opensAt) : '' }} · 已锁定
        </div>
        <template v-else>
          <div class="options date-presets">
            <button v-for="s in times" :key="s" type="button" :aria-pressed="clock === s" @click="chooseTime(s)">{{ s }}</button>
          </div>
          <input v-if="clock === '自定义'" aria-label="自定义时间" type="datetime-local" v-model="custom" required max="2099-12-31T23:59" />
          <p class="hint" v-if="clock !== '随时可拆'">
            <template v-if="validTime && opens">
              {{ dateText(opens) }}（{{ zone(opens) }}）<template v-if="!isBeijingTimezone(opens)"> · 北京时间 {{ beijingDateText(opens) }}</template>
            </template>
            <template v-else>{{ !checkedTime ? '正在核对时间…' : clock === '自定义' ? '请选择未来的本地时间。' : '这个时间已过，请重新选择日期。' }}</template>
            <span class="time-rule"> 创建后不可更改。</span>
          </p>
          <p v-else class="hint">收到后即可拆信，创建后不可更改。</p>
        </template>
        <div ref="access" tabindex="-1" role="heading" aria-level="3" class="field-title access-title">谁能访问这棵树<span v-if="tree && permissionChanged">保存后生效</span></div>
        <div class="visibility-options" role="group" aria-label="圣诞树访问权限">
          <button type="button" :aria-pressed="visibility === 'public'" @click="visibility = 'public'">
            公开圣诞树<small>可在小镇被发现</small>
          </button>
          <button type="button" :aria-pressed="visibility === 'unlisted'" @click="visibility = 'unlisted'">
            链接访问<small>同镇成员也可见</small>
          </button>
          <button type="button" :aria-pressed="visibility === 'private'" @click="visibility = 'private'">
            私密圣诞树<small>访客不可见</small>
          </button>
        </div>
        <p class="hint access-hint" aria-live="polite">{{ visibilityHint }}</p>
        <p v-if="tree && !tree.accepting && visibility !== 'private'" class="hint">当前已暂停收信。开放访问后，访客可以看树，仍不能寄信。</p>
        <label class="check">
          <input type="checkbox" v-model="collectiveOptIn" :disabled="visibility !== 'public'">
          <span>参与 Everpine 共生之树</span>
        </label>
        <p class="hint">
          {{ visibility === 'public'
            ? '加入后，大家可以在「共生之树」上看到你的树。私密祝福和未到拆信时间的正文不会公开。你可以随时退出。'
            : '只有公开的树才能加入「共生之树」。' }}
        </p>
        <div ref="accessEnd" class="field-title">树木成长</div>
        <div class="options">
          <button type="button" :aria-pressed="growth === 'off'" @click="growth = 'off'">关闭成长</button>
          <button type="button" :aria-pressed="growth === 'count'" @click="growth = 'count'">按祝福数</button>
          <button type="button" :aria-pressed="growth === 'time'" :disabled="!canGrowWithTime" @click="growth = 'time'">按拆信时间</button>
        </div>
        <div v-if="growth !== 'off'" class="stage-preview-bar" role="group" aria-label="预览不同生长周期树形">
          <button
            v-for="st in GROWTH_STAGES"
            :key="st.stage"
            type="button"
            :aria-pressed="previewStage === st.stage"
            @click="demoGrowthStage = st.stage"
          >{{ st.name }}</button>
        </div>
        <p class="hint">{{ growth === 'count' ? '随可见祝福增多，树不仅长高，还会从幼苗逐阶绽放为满枝星华（收满 100 封盛放）。' : growth === 'time' ? '从建树起随时间逐阶演化树冠、灯串与树顶星辉，在拆信时刻盛放。' : canGrowWithTime ? '当前始终显示完整盛放形态。' : '随时可拆的树无法按时间成长。' }}</p>
        <div class="scene-checks">
          <label class="check"><input type="checkbox" v-model="sway">挂件摇摆</label>
          <label class="check"><input type="checkbox" v-model="snow">飘雪</label>
        </div>
        <p class="hint">视觉动效默认开启，访客可在本机按需关闭，并自动适配系统减少动态效果设置。</p>
        <label class="song-field"><Music2 />树主推荐曲
          <select v-model="track" aria-label="树主推荐曲">
            <option :value="null">不推荐</option>
            <option v-for="song in tracks" :key="song.id" :value="song.id">{{ song.title }} · {{ song.tone }}</option>
          </select>
        </label>
        <p class="hint">电台会标注推荐曲，由访客自己点播放。</p>
        <template v-if="!tree">
          <label class="check"><input type="checkbox" v-model="remember">在此浏览器记住树主密钥</label>
          <p class="hint">勾选后，密钥会以明文保存在此浏览器。仅在私人设备上使用，创建后请单独备份。</p>
        </template>
      </div>
      <footer class="actions">
        <button v-if="tree && !info && tree.wishes.some(w => w.slot !== null)" type="button" class="minor" @click="emit('layout')" :disabled="busy"><Move />调整挂件</button>
        <button v-if="info" type="button" class="minor" @click="goToSection('look')" :disabled="busy"><ArrowLeft />{{ tree ? '返回装扮' : '上一步' }}</button>
        <button class="primary" :disabled="busy || (info && !valid)">
          {{ busy ? '保存中…' : gallery ? '在示例树上预览' : !info ? '下一步' : tree ? '保存更改' : '种下我的树' }}
          <component :is="gallery || info ? Check : ArrowRight" />
        </button>
      </footer>
    </form>
  </div>
</template>

<style scoped>
.space-editor .edit-nav{margin:0 28px 14px 0}
.space-editor .edit-nav button{min-height:44px;font-size:14px;padding-block:8px;white-space:nowrap;flex:1}
.space-editor .edit-nav button:nth-child(2){flex:1.55}
.space-editor .edit-nav button:last-child{flex:1.35}
.draft-row,.access-title{display:flex;align-items:center;justify-content:space-between;gap:8px}
.draft-row{margin:-7px 0 5px}
.draft-row .link{min-height:36px;font-size:13px;white-space:nowrap;text-decoration:underline;text-underline-offset:3px}
.draft-state.failed{color:#8f341f}
.access-title span{font-size:12px;font-weight:400;color:var(--pine)}
.space-editor .visibility-options{grid-template-columns:repeat(3,minmax(0,1fr))}
.space-editor .visibility-options button{min-width:0;min-height:54px}
.space-editor .visibility-options small{display:block;white-space:normal;line-height:1.35;overflow-wrap:anywhere}
.space-editor .access-hint{color:#38544f}
@media(max-width:760px) and (orientation:portrait){
  .space-editor .edit-nav{margin-right:0;margin-bottom:8px}
  .space-editor .edit-nav button{font-size:13px}
}
@media(max-height:500px) and (orientation:landscape){
  .space-editor .edit-nav{margin-right:44px;margin-bottom:8px}
  .space-editor .edit-nav button{font-size:13px;min-height:38px}
}
</style>
