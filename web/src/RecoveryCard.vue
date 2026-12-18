<script setup lang="ts">
import {nextTick, onBeforeUnmount, ref} from 'vue'
import {Download, FileUp, LockKeyhole} from 'lucide-vue-next'
import {lockCard, readCard, unlockCard} from './recoveryFile'
import {keyText, parseKey} from './keys'
import type {Keys} from './api'

const props = defineProps<{owner?: Keys, busy: boolean}>()
const emit = defineEmits<{import: [key: Keys], download: [encrypted: string]}>()
const input = ref<HTMLInputElement>()
const passInput = ref<HTMLInputElement>()
const password = ref('')
const repeat = ref('')
const open = ref(false)
const working = ref(false)
const message = ref('')
const result = ref('')
const encrypted = ref(false)
let source = ''
let active = true

function reset() {
  open.value = false
  password.value = repeat.value = message.value = result.value = source = ''
  encrypted.value = false
}
onBeforeUnmount(() => {active = false; reset()})

async function selectFile() {
  const file = input.value?.files?.[0]
  if (!file || working.value || props.busy) return
  input.value!.value = ''
  reset()
  working.value = true
  try {
    const card = await readCard(file)
    if (!active) return
    if (!card.encrypted) parseKey(card.text)
    source = card.text
    encrypted.value = card.encrypted
    open.value = true
    await nextTick()
    passInput.value?.focus()
  } catch {
    message.value = '请选择完整的冬枝恢复卡文件（.everpine 或 .txt）。'
  } finally {working.value = false}
}

async function submit() {
  if (working.value || props.busy) return
  message.value = ''
  working.value = true
  try {
    if (props.owner) {
      if (password.value !== repeat.value) throw new Error('两次输入的口令不同，请重新确认。')
      const card = await lockCard(keyText(props.owner), password.value)
      if (active) result.value = card
    } else {
      const key = parseKey(encrypted.value ? await unlockCard(source, password.value) : source)
      if (active && !props.busy) emit('import', key)
    }
    password.value = repeat.value = ''
  } catch (e) {
    message.value = e instanceof Error && /[一-龥]/.test(e.message) ? e.message : '无法处理这张恢复卡，请换用支持加密的浏览器。'
    if (!props.owner) password.value = ''
    passInput.value?.focus()
  } finally {working.value = false}
}
</script>

<template>
  <div class="backup-file">
    <input v-if="!owner" ref="input" type="file" hidden accept=".everpine,.txt,text/plain" aria-label="恢复卡文件" @change="selectFile">
    <button v-if="!open && owner" class="primary block" type="button" :disabled="busy" @click="open = true"><LockKeyhole/>制作加密恢复卡</button>
    <button v-if="!owner" class="minor block" type="button" :disabled="working || busy" @click="input?.click()"><FileUp/>{{ open ? '换一张恢复卡' : '导入恢复卡' }}</button>
    <form v-if="open" autocomplete="off" class="backup-open" @submit.prevent="submit">
      <template v-if="result">
        <p class="hint" role="status">加密完成。请下载并确认文件已保存，将口令和文件分开保管。</p>
        <button type="button" class="primary block" :disabled="busy" @click="emit('download', result)"><Download/>下载加密恢复卡</button>
      </template>
      <template v-else>
        <p class="hint" v-if="owner">口令至少 12 个字符，建议用一句难猜的话。冬枝无法重置口令，请单独保存。</p>
        <p class="hint" v-else>{{ encrypted ? '请输入制作恢复卡时设置的口令。文件只在本机解密。' : '已选择明文恢复卡。请确认这张卡来自你自己的备份。' }}</p>
        <label v-if="owner || encrypted">{{ owner ? '设置恢复卡口令' : '恢复卡口令' }}
          <input ref="passInput" v-model="password" maxlength="128" type="password" autocomplete="new-password" required :disabled="busy || working">
        </label>
        <label v-if="owner">确认恢复卡口令
          <input v-model="repeat" maxlength="128" type="password" autocomplete="new-password" required :disabled="busy || working">
        </label>
        <button type="submit" class="primary block" :disabled="working || busy">{{ working ? '正在处理…' : owner ? '生成加密文件' : '用这张卡恢复' }}</button>
      </template>
      <button type="button" class="link" :disabled="working || busy" @click="reset">{{ result ? '收起' : '取消' }}</button>
    </form>
    <p v-if="message" class="notice" role="alert">{{ message }}</p>
  </div>
</template>

<style scoped>
.backup-file{margin:12px 0}
.backup-file input[hidden]{display:none}
.backup-open{padding:14px 16px;margin-top:8px;background:#d9e7dc59;border-radius:20px;border:1px solid #39645738}
.backup-open .hint{margin:0 0 8px}
.backup-open .link{display:block;margin:10px auto 0}
@media(prefers-reduced-motion:no-preference){.backup-open{animation:ep-reminders .28s ease both}}
</style>
