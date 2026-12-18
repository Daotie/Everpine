<script setup lang="ts">
import { confirmAction } from './confirmAction'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import QRCode from 'qrcode'
import { ArrowLeft, Bell, ShieldCheck, Fingerprint, Trash2, Printer, Download, RefreshCw, KeyRound, HardDrive } from 'lucide-vue-next'
import { manage, request, titleOf, type Keys, type Tree } from './api'
import { checkKeys, fingerprint, keyText, parseFingerprint } from './keys'
import { clearAllLocalDrafts, clearSentReceipts, listDrafts, listSentReceipts } from './drafts'
import { countAutoDrafts } from './autoDraft'
import { clearPwaSensitiveCaches } from './pwa'
import { lowPower, weakNetMode } from './scene'
import './utility.css'

type Card = { key: Keys; name: string; saved: boolean }
type Checked = { tree: Tree; fp: string; fpQr: string }
const props = defineProps<{ initialTab?: 'privacy' | 'security'; keyring: Card[] }>()
const emit = defineEmits<{home: []; navigate: [path:string]; forgetKey:[key:Keys]; treeDeleted:[treeId:string] }>()
const security = computed(() => props.initialTab === 'security')
const checked = ref<Record<string, Checked>>({})
const owned = computed(() => props.keyring.flatMap(card => checked.value[card.key.tree] ? [{ ...card, ...checked.value[card.key.tree] }] : []))
const pending = ref(false)
const busy = ref(false)
const verifyInput = ref('')
const result = ref('')
const verifyError = ref('')
const verifying = ref(false)
const notice = ref('')
const error = ref('')
const drafts = ref<number|string>('…')
void listDrafts().then(countAutoDrafts).then(n=>{drafts.value=n}).catch(()=>{drafts.value='未知'})
const sent = ref(listSentReceipts().length)
const visibility = {public:'公开',private:'私密 · 分享链接不可访问',unlisted:'链接访问 · 可转发，同镇居民也可拜访'}
const format = (fp: string) => fp.match(/.{4}/g)?.join(' ').toUpperCase()
let revision = 0
let verification = 0
async function loadOwned() {
  const local = ++revision
  pending.value = true
  checked.value = {}
  for (const card of props.keyring) {
    if (local !== revision) return
    try {
      const tree = await manage(card.key)
      await checkKeys(card.key, tree)
      const fp = await fingerprint(tree.publicKey)
      const fpQr = tree.deviceAccess ? '' : await QRCode.toDataURL('everpine-fp:' + tree.share + ':' + fp, {width:180, margin:4}).catch(()=>'')
      if (local === revision) checked.value[card.key.tree] = { tree, fp, fpQr }
    } catch { /* Keep unavailable cards visible for retry and local removal. */ }
  }
  if (local === revision) pending.value = false
}
function resetVerification() {
  verification++
  result.value = verifyError.value = ''
  verifying.value = false
}
watch(() => props.keyring.map(r => r.key), () => { resetVerification(); void loadOwned() }, {immediate:true})
watch(verifyInput, resetVerification)
onBeforeUnmount(() => { revision++; verification++ })

async function verify() {
  resetVerification()
  const check = verification
  verifying.value = true
  try {
    const {digest,share} = parseFingerprint(verifyInput.value, location.origin)
    let match = owned.value.find(c => (!share || c.tree.share === share) && c.fp === digest)?.tree
    if (share && !match) {
      // Only a validated public share code is sent. The fingerprint stays on this device.
      const tree = await request('t/' + share)
      if (tree.share !== share || await fingerprint(tree.publicKey) !== digest) {
        throw new Error('公钥与指纹不一致，请停止发送并联系树主。')
      }
      match = tree
    }
    if (!match) throw new Error('本机没有匹配的公钥。核验好友的树时，请粘贴完整分享链接。')
    if (check === verification) result.value = '与「' + titleOf(match) + '」的完整公钥指纹一致。请另向树主确认这枚指纹。'
  } catch(e) {
    if (check === verification) verifyError.value = e instanceof Error ? e.message : '核验失败，请重试。'
  } finally { if (check === verification) verifying.value=false }
}

async function printCard(key: Keys, item: Checked) {
  if (!await confirmAction('打印恢复卡', '恢复卡含明文私钥，打印机可能保留副本。确认使用可信设备打印？')) return
  const w = window.open('', '_blank')
  if (!w) { error.value = '请允许弹出打印窗口，或从树主页面下载恢复卡。'; return }
  w.opener = null
  const doc = w.document
  doc.title = '冬枝 · 私人恢复卡'
  doc.documentElement.lang = 'zh-CN'
  doc.body.style.cssText = 'font:16px/1.6 sans-serif;padding:32px;max-width:680px;margin:auto;overflow-wrap:anywhere'
  for (const [tag, value] of [
    ['h1', '冬枝 · ' + titleOf(item.tree)], ['p', '公钥指纹'], ['code',format(item.fp) || item.fp],
    ['p','以下密钥可管理这棵树并解密私密祝福。请离线保存，切勿分享。'], ['code',keyText(key)],
  ]) {
    const el = doc.createElement(tag)
    el.textContent = value
    doc.body.append(el)
  }
  w.addEventListener('afterprint', () => w.close(), {once:true})
  w.print()
}

async function deleteTree(card: Card, item: Checked) {
  if (!await confirmAction('永久删除', '永久删除「' + titleOf(item.tree) + '」和树上的祝福？此操作无法撤销，已下载的副本仍会保留。')) return
  busy.value = true
  notice.value = error.value = ''
  try {
    await manage(card.key, '', 'DELETE')
    delete checked.value[card.key.tree]
    emit('treeDeleted', card.key.tree)
    notice.value = '已删除这棵树。'
  } catch(e) { error.value = e instanceof Error ? e.message : '删除失败' }
  finally { busy.value = false }
}

async function clearLocal(receipts = false) {
  if (!await confirmAction('确认清除', receipts ? '清除全部寄信凭证后将无法修改或撤回这些祝福，也可能无法读取感谢回信。确认清除？' : '清除草稿、胶囊编辑副本与静态缓存？已封存的信仍会按时开放。清除后将无法在这台设备上续写原文。树主密钥和寄信凭证会保留。')) return
  notice.value = error.value = ''
  const ok = receipts ? clearSentReceipts() : (await clearAllLocalDrafts() && await clearPwaSensitiveCaches())
  drafts.value = await countAutoDrafts().catch(()=>'未知')
  sent.value = listSentReceipts().length
  if (ok) notice.value = receipts ? '已清除本机寄信凭证。' : '已清除本机草稿与冬枝缓存。'
  else error.value = '未能完成清理，请检查浏览器站点数据权限。'
}

function inventory() {
  const data = {
    exportedAt: new Date().toISOString(),
    trees: owned.value.map(({tree,fp}) => ({id:tree.id,nickname:tree.nickname,visibility:tree.visibility,
      collectiveOptIn:tree.collectiveOptIn,year:tree.year,wishCount:tree.wishes.length,publicKeyFingerprint:fp})),
    unavailable: props.keyring.length - owned.value.length,
  }
  const link = document.createElement('a')
  link.download = '冬枝-数据清单.json'
  link.href = URL.createObjectURL(new Blob([JSON.stringify(data,null,2)], {type:'application/json'}))
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href),3000)
}
</script>

<template>
  <div class="utility-page ps-shell" :class="{ 'ps-lite': lowPower || weakNetMode() }">
    <header>
      <button @click="emit('home')"><ArrowLeft />返回冬枝</button>
      <nav aria-label="隐私与安全">
        <a href="/privacy" :aria-current="!security ? 'page' : undefined" @click.prevent="emit('navigate','/privacy')">隐私</a>
        <a href="/security" :aria-current="security ? 'page' : undefined" @click.prevent="emit('navigate','/security')">安全</a>
      </nav>
    </header>
    <main v-if="!security">
      <h1>隐私与数据</h1>
      <p>无需注册。请将加密恢复卡与口令分开保管，换设备时需要同时使用。私钥在设备上生成，开启云备份后服务器仅保存加密副本。</p>
      <p v-if="notice" role="status">{{ notice }}</p><p v-if="error" role="alert">{{ error }}</p>
      <section>
        <div class="line"><h2><KeyRound/>本机的树 · {{ keyring.length }}</h2>
          <div class="actions">
            <button v-if="keyring.length" :disabled="pending || busy" :aria-busy="pending" @click="loadOwned"><RefreshCw />重新核验</button>
            <button v-if="owned.length" :disabled="pending || busy" @click="inventory"><Download />导出数据清单</button>
          </div>
        </div>
        <p v-if="!keyring.length">这里还没有树。可在首页「我的树」用密钥或加密恢复卡找回。</p>
        <article class="line" v-for="card in keyring" :key="card.key.tree">
          <div><h3>{{ card.name }}</h3>
            <small :key="checked[card.key.tree] ? 'ready' : pending ? 'checking' : 'unavailable'">{{ card.saved ? '此浏览器已保存' : '仅当前页面' }} ·
              <template v-if="checked[card.key.tree]">{{ visibility[checked[card.key.tree].tree.visibility] }} · {{ checked[card.key.tree].tree.wishes.length }} 封祝福 · {{ checked[card.key.tree].tree.collectiveOptIn ? '已参与共生之树' : '未参与共生之树' }}</template>
              <template v-else>{{ pending ? '核验中…' : '暂时无法核验，请检查网络或恢复卡' }}</template>
            </small>
          </div>
          <div class="actions">
            <button v-if="checked[card.key.tree] && !checked[card.key.tree]?.tree.deviceAccess" :disabled="busy" @click="printCard(card.key,checked[card.key.tree])"><Printer />打印恢复卡</button>
            <button :disabled="busy" @click="emit('forgetKey',card.key)">从本机忘记</button>
            <button v-if="checked[card.key.tree] && !checked[card.key.tree]?.tree.deviceAccess" class="danger" :disabled="busy || pending" @click="deleteTree(card,checked[card.key.tree])">永久删除此树</button>
          </div>
        </article>
        <small v-if="keyring.length">清单仅包含已核验的树，不含私钥和信件正文。忘记密钥只影响此浏览器。</small>
      </section>
      <section>
        <h2><HardDrive />本机数据</h2>
        <p>新草稿在此浏览器加密保存，通常保留 30 天。胶囊的编辑副本保留至约定的拆封时间。共用同一浏览器的人也能恢复草稿，离开前可在这里清除。</p>
        <p>寄信凭证、胶囊凭据和主动保存的树主密钥以明文存放在此浏览器。请只在自己的设备上保存。</p>
        <div class="actions">
          <button @click="clearLocal()"><Trash2 />清理草稿（{{ drafts }}）与缓存</button>
          <button class="danger" :disabled="!sent" @click="clearLocal(true)">清除寄信凭证（{{ sent }}）</button>
        </div>
      </section>
      <section>
        <h2>冬枝会保存哪些信息？</h2>
        <div class="columns">
          <p>服务器保存树的设置、公钥和公开祝福。公开祝福的正文以明文保存，访客须在拆信时间到达后才能从树上阅读。私密祝福的正文和附件会加密后保存，服务器仍能看到署名、挂件、时间、文件大小和你选择展示的字数或区间。</p>
          <p>不署名只影响名字展示，访问记录中可能包含 IP 地址。请勿在公开署名、反馈或分享链接中写入私密内容。</p>
        </div>
      </section>
      <section>
        <h2>云备份与设备授权</h2>
        <div class="columns">
          <p>云备份默认关闭。启用后，这棵树的管理凭据和解密私钥在本机加密。服务器保存密文、查找凭据摘要、备份类型、版本、时间及你选定的验证渠道关联，可在「我的树」中删除。</p>
          <p>恢复需要云恢复码和独立口令，或创建备份时使用的通行密钥。通行密钥可能由系统密码管理器同步。请另存一份恢复卡，保管好口令。寄件凭证、胶囊和草稿不在树的备份里。</p>
          <p>你可以另外选择「同步寄信记录与草稿」。所选类别涵盖此浏览器中所有树的记录，包括相应的寄信凭证和回信密钥。完整树主密钥在本机加密这些资料。仅有阅读授权的设备无法取回。</p>
          <p>每棵树只保留一份同步资料。服务器保存密文、树编号、版本和时间。每次同步后整份资料保留 30 天。清除本机记录或删除树主备份不会删除同步资料，可在同步页面单独删除。已封存的胶囊、编辑副本和附件不会同步。</p>
          <p>配对码 3 分钟有效，图片在本机识别。两台设备核对数字后，服务器中转一次性密文。选择阅读授权时，新设备获得解密私钥和 90 天阅读凭据。服务器记录设备别名、授权和到期时间、最近使用的小时。</p>
          <p>选择「迁移树主身份」会复制完整树主密钥和解密私钥。两台设备都能管理树和住宅，完整副本无法远程撤销。请只向自己的私人设备迁移。</p>
          <p>撤销授权会阻止该凭据继续在线取信。已下载的内容、私钥和其他设备持有的原始恢复卡仍会保留。只在自己信任的设备上配对。</p>
        </div>
      </section>
      <section>
        <h2>小镇同屏</h2>
        <p>参加多人活动时，同镇成员可看到活动中的游戏角色。服务器临时保存座位与本轮接力进度，活动闲置约一分钟后进度清空。纪念册和装扮保存在当前设备。</p>
        <p>Android 版使用独立的本机存储。每日回访提醒由手机安排，默认关闭。卸载前请先保存恢复凭据。</p>
        <p>每次进镇默认隐身。选择同屏后，服务器临时处理游戏中的位置、朝向、动作和装扮。附近符合条件的居民还能看到你的宅地编号和允许展示的昵称。仅好友模式要求双方互相收藏宅地。</p>
        <p>进入室内或切到后台会暂停共享，返回时按本次选择恢复。离线后同屏信息约 10 秒失效。冬枝不需要手机定位，也不保存移动轨迹。</p>
      </section>
      <section>
        <h2><Bell/>通知与日历</h2>
        <p>站内通知默认开启，站外提醒需另行订阅。邮箱和微信仅用于你选择的提醒、解除绑定和自愿开启的云备份额外验证。验证码 10 分钟内有效，不能单独恢复树主身份。解绑前请先备份，原验证方式在解绑后失效。外部提醒不含私密正文、附件或密钥。</p>
        <div class="columns">
          <p>申请邮件订阅时，冬枝会通过本站选用的邮件服务商（Brevo、Resend 或其他邮件服务器）发送验证码。确认后才发送日常提醒。服务商会处理收件地址和邮件内容。冬枝会记录退信，并停止向无效地址发送邮件。</p>
          <p>微信通知由 PushPlus 提供。扫码后，PushPlus 会核验好友关系并处理通知。冬枝只关联好友令牌，不保存你的微信昵称、头像和性别。</p>
          <p>启用浏览器推送后，浏览器的推送服务会处理订阅地址和推送请求。你可在「通知中心」取消订阅。取消某个日历推送，请在「本机提醒」中点开对应日程。</p>
          <p>选择 Google 或 Outlook 日历时，对方会收到通用事件名称和时间。导入后如需变更，请在所用日历中编辑或删除。清除本机记录不会取消已订阅的外部通知。</p>
        </div>
      </section>
    </main>
    <main v-else>
      <h1>安全与加密</h1>
      <p>私密祝福在浏览器加密。发送前，建议通过另一个可信渠道与树主核对完整指纹。</p>
      <section>
        <h2><Fingerprint />核验公钥指纹</h2>
        <form @submit.prevent="verify">
          <label>好友的完整分享链接，或本机树的 64 位指纹
            <input v-model="verifyInput" autocomplete="off" autocapitalize="off" :spellcheck="false" maxlength="512" placeholder="请勿输入 EP1 密钥">
          </label>
          <div class="actions"><button class="accent" :aria-busy="verifying" :disabled="!verifyInput.trim() || verifying">{{ verifying ? '核验中…' : '核验指纹' }}</button></div>
          <p v-if="result" role="status">{{ result }}</p><p v-if="verifyError" role="alert">{{ verifyError }}</p>
        </form>
        <p v-if="pending">正在核验本机恢复卡…</p>
        <p v-else-if="owned.length<keyring.length">部分恢复卡无法核验，请检查网络或恢复卡。</p>
        <article v-for="item in owned" :key="item.tree.id" class="fp-row">
          <img v-if="item.fpQr" :src="item.fpQr" alt="含分享码和公钥指纹的二维码" width="116" height="116">
          <div><h3>{{ titleOf(item.tree) }}</h3><code>{{ format(item.fp) }}</code><p>二维码含分享码和公钥指纹，请仅向受邀好友展示。</p></div>
        </article>
      </section>
      <section>
        <h2><ShieldCheck />私密来信如何投递</h2>
        <p>私密信件的正文和附件在浏览器中加密后上传。到拆信时间，服务器才向树主和已授权的阅读设备提供密文，由设备用私钥解密。这个时间由服务器控制，密文本身没有时间锁。寄信人仍可保留原稿。</p>
        <p>寄出新的私密祝福时，如果选择隐藏字数或只显示区间，浏览器会先填充正文再加密。服务器仍能看到大致的大小范围、附件类型和大小，以及你选择公开的信息。</p>
        <p>请在可信设备上打开冬枝。网页或设备被篡改时，输入的内容和本机密钥可能泄露。核对指纹可以确认公钥是否一致。要确认收件人身份，请通过熟悉的联系方式向对方核实。</p>
        <details><summary>查看加密协议与验证范围</summary>
          <ul>
            <li>接收公钥使用 P-256。指纹是未压缩公钥字节的 SHA-256 摘要，完整长度为 64 位十六进制字符。</li>
            <li>密信正文通过临时 ECDH 和 HKDF-SHA-256 派生密钥，以 AES-256-KW 包裹一次性内容密钥。</li>
            <li>AES-256-GCM 认证数据绑定协议版本、树 ID、公钥、加密时的署名字段、挂件和拆封时间。随机盐为 16 字节，随机 IV 为 12 字节。</li>
          </ul>
        </details>
      </section>
    </main>
  </div>
</template>
<style scoped>
.fp-row { display:flex; gap:18px; align-items:center; flex-wrap:wrap; }
.fp-row div { flex:1 1 270px; }
.fp-row code { display:block; max-width:42ch; margin:4px 0; }
.fp-row p { font-size:13px; }
.ps-shell input { font-family:Consolas,Menlo,monospace; }
.ps-shell nav a { position:relative; }
.ps-shell nav a[aria-current]::after {
  content:""; position:absolute; inset:auto 12px 2px; height:2px; background:currentColor; border-radius:2px;
}
.ps-shell summary { list-style:none; display:flex; align-items:center; gap:9px; }
.ps-shell summary::-webkit-details-marker { display:none; }
.ps-shell summary::before {
  content:""; width:7px; height:7px; margin-left:2px;
  border:solid currentColor; border-width:0 1.5px 1.5px 0; rotate:-45deg;
}
.ps-shell details[open] summary::before { rotate:45deg; }
@media (prefers-reduced-motion:no-preference) {
  .ps-shell nav a { transition:color .18s, background-color .18s; }
  .ps-shell nav a[aria-current]::after { animation:ps-mark .26s ease-out backwards; }
  .ps-shell summary::before { transition:rotate .2s ease-out; }
  .ps-shell :is([role=status],[role=alert],article small,details[open] ul) { animation:ps-feedback .2s ease-out; }
  .ps-shell:not(.ps-lite) :is(header,main>h1,main>section,article.fp-row) {
    animation:ps-reveal .32s cubic-bezier(.2,.8,.25,1) backwards;
  }
  .ps-shell:not(.ps-lite) main>section:nth-of-type(2) { animation-delay:45ms; }
  .ps-shell:not(.ps-lite) main>section:nth-of-type(3) { animation-delay:85ms; }
  .ps-shell:not(.ps-lite) button[aria-busy=true] svg { animation:ps-spin .95s linear infinite; }
  .ps-shell:not(.ps-lite) button.accent[aria-busy=true] {
    background-image:linear-gradient(110deg, transparent 35%, #fff8 50%, transparent 65%);
    background-size:260% 100%; animation:ps-check 1.1s linear infinite;
  }
  .ps-shell.ps-lite main { animation:ps-feedback .14s ease-out; }
}
@keyframes ps-mark { from { scale:0 1 } }
@keyframes ps-reveal { from { opacity:.15; translate:0 7px } }
@keyframes ps-feedback { from { opacity:.4 } }
@keyframes ps-spin { to { rotate:360deg } }
@keyframes ps-check { from { background-position:100% 0 } to { background-position:0 0 } }
</style>
