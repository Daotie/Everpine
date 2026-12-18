<script setup lang="ts">
import {computed, nextTick, onBeforeUnmount, onMounted, ref, watch} from 'vue'
import {Camera, ImagePlus, MonitorSmartphone, QrCode} from 'lucide-vue-next'
import {manage, request, RequestError, type Keys} from './api'
import {makeReader, makeWriter, readOffer, sealOwner, sealDevice, openDevice, type PairChannel} from './devicePairCrypto'

const props = defineProps<{owner?:Keys, migrate?:boolean, busy?:boolean}>()
const emit = defineEmits<{restore:[Keys], changed:[]}>()
type Stage='closed'|'scan'|'show'|'compare'|'approved'|'ready'|'sent'
type Access={room:string;proof:string}
type Check={offer?:string;confirmation?:string;packet?:string}
const stage=ref<Stage>('closed')
const qr=ref(''), temp=ref(''), digits=ref(''), label=ref('新设备')
const time=ref(0), working=ref(false), message=ref(''), offline=ref(false)
const blocked=computed(()=>working.value||props.busy)
const video=ref<HTMLVideoElement>(), file=ref<HTMLInputElement>()
let reader:Awaited<ReturnType<typeof makeReader>>|undefined, channel:PairChannel|undefined
let access:Access|undefined, deadline=0, timer:number|undefined, revision=0
let stream:MediaStream|undefined, frame:number|undefined
const camera=ref(false),full=ref(false),consent=ref(false)
const photo=ref<HTMLInputElement>()
// Respect the host Permissions-Policy. A user-selected photo needs no live camera stream.
type Policy={allowsFeature:(feature:string)=>boolean}
const policyDoc=document as Document & {permissionsPolicy?:Policy;featurePolicy?:Policy}
const cameraPolicy=policyDoc.permissionsPolicy??policyDoc.featurePolicy
const liveCamera=!!navigator.mediaDevices?.getUserMedia && (cameraPolicy?.allowsFeature('camera')??true)
const canPhotograph='capture' in document.createElement('input') && navigator.maxTouchPoints>0
const post=<T=unknown>(path:string,body:unknown)=>request<T>('pair/'+path,'POST',body)
const cancel=(proof:Access)=>void post('cancel',proof).catch(()=>{})
const expired='二维码已过期，请在新设备上重新生成。'
const bad='本次配对未完成，请重新扫码。'
const reason=(e:unknown)=>e instanceof Error && /[一-龥]/.test(e.message)?e.message:bad

function stopCamera(){
  clearTimeout(frame)
  stream?.getTracks().forEach(t=>t.stop())
  if(video.value)video.value.srcObject=null
  stream=undefined
  camera.value=false
}
function reset(notify=true){
  ++revision
  stopCamera()
  clearInterval(timer)
  if(access && notify)cancel(access)
  reader=channel=access=undefined
  working.value=offline.value=false
  deadline=time.value=0
  temp.value=qr.value=digits.value=message.value=''
  label.value='新设备'
  consent.value=full.value=false
  stage.value='closed'
}
const pauseCamera=()=>{if(document.hidden)stopCamera()}
const leave=()=>reset()
watch([()=>props.owner?.tree,()=>props.owner?.token,()=>props.migrate],()=>reset())
onMounted(()=>{
  void start()
  document.addEventListener('visibilitychange',pauseCamera)
  window.addEventListener('pagehide',leave)
})
onBeforeUnmount(()=>{
  document.removeEventListener('visibilitychange',pauseCamera)
  window.removeEventListener('pagehide',leave)
  reset()
})
function fail(error:unknown){
  reset()
  message.value=reason(error)
}
function countdown(seconds:number,start:number){
  deadline=start+Math.min(180,seconds)*1000
  time.value=Math.max(0,Math.ceil((deadline-performance.now())/1000))
  const id=revision
  let next=0,polling=false
  timer=window.setInterval(async()=>{
    time.value=Math.max(0,Math.ceil((deadline-performance.now())/1000))
    if(!time.value){fail(Error(expired));return}
    const needPoll=reader?['show','approved'].includes(stage.value):stage.value==='compare'
    if(!needPoll||!access||document.hidden||blocked.value||polling||performance.now()<next)return
    polling=true
    next=performance.now()+2000
    try{
      const data=await post<Check>('check',access)
      if(id!==revision)return
      offline.value=false
      if(reader && data.offer && stage.value==='show'){
        const bound=await readOffer(reader,data.offer)
        if(id!==revision)return
        channel=bound
        digits.value=bound.digits
        stage.value='compare'
        qr.value=''
      }else if(!reader && data.confirmation){
        if(!channel||data.confirmation!==channel.confirmation)throw Error('确认信息不一致，请取消并重新配对。')
        stage.value='ready'
      }else if(reader && data.packet && channel && stage.value==='approved'){
        const key=await openDevice(channel,data.packet)
        if(id!==revision)return
        reset(false)
        emit('restore',key)
      }
    }catch(error){
      if(id!==revision)return
      if(error instanceof TypeError || error instanceof RequestError && error.status>=500){
        offline.value=true
        next=performance.now()+4500
      }else fail(error)
    }finally{polling=false}
  },500)
}
async function start(){
  if(blocked.value)return
  reset()
  if(!crypto.subtle){message.value='请在支持安全连接的浏览器中配对。';return}
  if(props.owner){stage.value='scan';return}
  full.value=!!props.migrate
  working.value=true
  const id=revision
  try{
    const [{default:QRCode},generated]=await Promise.all([import('qrcode'),makeReader(full.value)])
    const image=await QRCode.toDataURL(generated.qr,{width:384,margin:4,errorCorrectionLevel:'M'})
    if(id!==revision)return
    const t=performance.now()
    const {seconds}=await post<{seconds:number}>('create',generated.create)
    if(id!==revision){cancel(generated.access);return}
    access=generated.access
    reader=generated
    qr.value=image
    stage.value='show'
    countdown(seconds,t)
  }catch(error){if(id===revision)fail(error)}
  finally{if(id===revision)working.value=false}
}
async function join(raw:string){
  if(blocked.value||stage.value!=='scan')return
  const id=revision
  working.value=true
  stopCamera()
  message.value=temp.value=''
  try{
    const bound=await makeWriter(raw.trim())
    if(id!==revision)return
    const start=performance.now()
    const {seconds}=await post<{seconds:number}>('join',bound.join)
    if(id!==revision){cancel(bound.access);return}
    access=bound.access
    channel=bound.channel
    full.value=channel.owner
    digits.value=channel.digits
    stage.value='compare'
    countdown(seconds,start)
  }catch(error){if(id===revision)message.value=reason(error)}
  finally{if(id===revision)working.value=false}
}
async function approve(){
  if(blocked.value||!reader||!channel||!access||stage.value!=='compare')return
  const id=revision
  working.value=true
  try{
    await post('confirm',{...access,confirmation:channel.confirmation})
    if(id===revision)stage.value='approved'
  }catch(error){if(id===revision)fail(error)}
  finally{if(id===revision)working.value=false}
}
async function send(){
  if(blocked.value||stage.value!=='ready'||!channel||!access||!props.owner||!label.value.trim())return
  const id=revision, owner=props.owner, proof=access
  working.value=true
  let device='',publishingOwner=false
  try{
    let packet:string
    if(channel.owner){
      if(!consent.value||!full.value)return
      packet=await sealOwner(channel,owner)
      if(id!==revision)return
      if(deadline-performance.now()<8000)throw Error(expired)
      await manage(owner,'/devices/transfer','POST',{})
    }else{
      const data=await sealDevice(channel,owner.tree,owner.secret)
      if(id!==revision)return
      if(deadline-performance.now()<8000)throw Error(expired)
      packet=data.packet
      const result=await manage<{id:string}>(owner,'/devices','POST',{hash:data.hash,name:label.value.trim()})
      device=result.id
    }
    if(id!==revision)throw Error(expired)
    publishingOwner=channel.owner
    await post('publish',{...proof,packet})
    if(id!==revision)throw Error(expired)
    const copied=channel.owner
    reset(false)
    full.value=copied
    stage.value='sent'
    emit('changed')
  }catch(error){
    let undoFailed=false
    if(device){
      try{await manage(owner,'/devices/'+encodeURIComponent(device),'DELETE')}
      catch(e){undoFailed=!(e instanceof RequestError&&e.status===404)}
      emit('changed')
    }
    if(id===revision)fail(publishingOwner?Error('请检查新设备是否已收到身份。已发出的完整密钥无法远程收回。'):undoFailed?Error('未能确认授权是否已撤销，请检查已授权设备。'):error)
  }finally{if(id===revision)working.value=false}
}

async function decode(source:CanvasImageSource,w:number,h:number){
  const {default:jsQR}=await import('jsqr')
  const canvas=document.createElement('canvas')
  const scale=Math.min(1,1440/Math.max(w,h))
  canvas.width=Math.max(1,Math.floor(w*scale))
  canvas.height=Math.max(1,Math.floor(h*scale))
  const ctx=canvas.getContext('2d',{willReadFrequently:true})!
  ctx.drawImage(source,0,0,canvas.width,canvas.height)
  const {data,width,height}=ctx.getImageData(0,0,canvas.width,canvas.height)
  return jsQR(data,width,height,{inversionAttempts:'dontInvert'})?.data
}
async function fromFile(event:Event){
  const source=event.target as HTMLInputElement
  const image=source.files?.[0]
  if(!image||blocked.value)return
  source.value=''
  stopCamera()
  const id=revision
  message.value=''
  working.value=true
  let qrText=''
  try{
    if(!/^image\/(?:png|jpeg|webp)$/.test(image.type)||image.size>8*1024*1024)
      throw Error('请选择不超过 8 MB 的 PNG、JPG 或 WebP 截图。')
    const bitmap=await createImageBitmap(image)
    try{qrText=await decode(bitmap,bitmap.width,bitmap.height)||''}finally{bitmap.close()}
    if(!qrText)throw Error('没找到二维码，请选择完整清晰的截图。')
  }catch(error){if(id===revision)message.value=reason(error)}
  finally{if(id===revision)working.value=false}
  if(qrText && id===revision)await join(qrText)
}
async function scan(){
  if(camera.value){stopCamera();return}
  if(blocked.value)return
  const id=revision
  message.value=''
  camera.value=true
  try{
    const live=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:960}},audio:false})
    if(id!==revision||!camera.value||stage.value!=='scan'||stream){live.getTracks().forEach(t=>t.stop());return}
    stream=live
    await nextTick()
    const target=video.value!
    target.srcObject=live
    await target.play()
    const inspect=async()=>{
      if(stream!==live)return
      try{
        const data=target.videoWidth?await decode(target,target.videoWidth,target.videoHeight):null
        if(stream!==live)return
        if(data){await join(data);return}
        frame=window.setTimeout(inspect,280)
      }catch{if(stream===live){stopCamera();message.value='无法识别画面，可选择二维码截图。'}}
    }
    void inspect()
  }catch{
    if(id===revision&&camera.value){stopCamera();message.value='无法打开相机，可选择截图或粘贴配对文字。'}
  }
}
</script>

<template>
  <div class="ep-pair">
    <button v-if="stage==='closed'" type="button" class="minor block" :disabled="blocked" @click="start">
      <MonitorSmartphone v-if="owner"/><QrCode v-else/>
      {{ working?'正在生成配对码…':owner?'重新配对':'重新生成配对码' }}
    </button>
    <div v-else-if="stage==='sent'" class="ep-pair-box" role="status">
      <p v-if="full">已发出加密副本。请先在新设备保存恢复卡，重新打开冬枝确认能进入自己的树。在此之前请保留旧设备上的密钥。</p>
      <p v-else>授权已发出，请在新设备上查看。若未收到，请在设备列表中撤销这次授权。</p>
      <button class="link" type="button" @click="reset()">完成</button>
    </div>
    <div v-else class="ep-pair-box">
      <p v-if="full" class="notice" role="alert"><b>迁移树主身份</b> · 新设备将拥有完整管理权限，可装修小屋、在到期后拆信或删除这棵树。旧设备仍可使用，无法远程撤销这份副本。</p>
      <template v-if="stage==='scan'">
        <p>在新设备的「我的树」中选择「用旧设备授权阅读」或「迁移树主身份」。只识别自己设备上的配对码。</p>
        <video v-if="camera" ref="video" playsinline muted aria-label="扫描新设备二维码"></video>
        <div class="ep-pair-controls">
          <button v-if="liveCamera" type="button" class="minor" :disabled="blocked" @click="scan"><Camera/>{{camera?'关闭相机':'扫码'}}</button>
          <button v-else-if="canPhotograph" type="button" class="minor" :disabled="blocked" @click="photo?.click()"><Camera/>拍摄配对码</button>
          <button type="button" class="minor" :disabled="blocked" @click="file?.click()"><ImagePlus/>选择截图</button>
        </div>
        <input ref="file" type="file" accept="image/png,image/jpeg,image/webp" hidden aria-label="配对码截图" @change="fromFile">
        <input v-if="!liveCamera&&canPhotograph" ref="photo" type="file" capture="environment" accept="image/*" hidden aria-label="拍摄配对码照片" @change="fromFile">
        <p class="hint">图片仅在本机识别。配对后请删除照片或截图。也可在下方粘贴配对文字。</p>
        <details>
          <summary>粘贴配对文字</summary>
          <label>新设备的配对文字<input v-model="temp" type="password" maxlength="160" autocomplete="off" spellcheck="false"></label>
          <button type="button" class="minor block" :disabled="blocked||!temp.trim()" @click="join(temp)">核对设备</button>
        </details>
      </template>
      <template v-else-if="stage==='show'">
        <p>在旧设备的「我的树」中打开「设备管理与授权」，点「授权新设备」，识别此码或输入配对文字。请勿转发或分享屏幕。</p>
        <img :src="qr" width="228" height="228" alt="临时设备配对码" draggable="false">
        <details>
          <summary>同一台手机上配对</summary>
          <p class="hint">可保存截图供原浏览器识别，或将下方文字粘贴到原浏览器。请勿发给他人。</p>
          <textarea :value="reader?.qr" aria-label="配对文字" rows="3" readonly spellcheck="false" @focus="($event.target as HTMLTextAreaElement).select()"/>
        </details>
      </template>
      <template v-else>
        <p>请当面核对两台设备上的 8 位数字，不一致时立即取消。</p>
        <strong class="ep-pair-digits" aria-label="核对数字">{{digits.slice(0,4)}} {{digits.slice(4)}}</strong>
        <template v-if="owner">
          <p v-if="!full" class="hint">这台设备将获得私密祝福的解密密钥和 90 天访问权。撤销授权可停止联网访问，无法收回已保存的内容和密钥。</p>
          <label v-if="full" class="check"><input type="checkbox" v-model="consent" :disabled="blocked">这是我的私人设备，我同意复制树主密钥</label>
          <label v-else>新设备名称<input v-model="label" maxlength="40" autocomplete="off" :disabled="blocked"></label>
          <button v-if="stage==='ready'" type="button" class="primary block" :disabled="blocked||!label.trim()||(full&&!consent)" @click="send">{{working?'正在授权…':full?'数字一致，复制树主密钥':'数字一致，授权这台设备'}}</button>
          <p v-else role="status">请先在新设备上确认数字一致。</p>
        </template>
        <button v-else-if="stage==='compare'" type="button" class="primary block" :disabled="blocked" @click="approve">{{full?'数字一致，确认接收身份':'数字一致，申请授权'}}</button>
        <p v-else role="status">请在旧设备上确认授权，保持本页打开。</p>
      </template>
      <p v-if="offline" role="status">正在重新连接…</p>
      <div class="ep-pair-controls">
        <small v-if="time">{{Math.floor(time/60)}} 分 {{String(time%60).padStart(2,'0')}} 秒后失效</small>
        <button type="button" class="link" :disabled="blocked" @click="reset()">取消配对</button>
      </div>
    </div>
    <p v-if="message" class="notice" role="alert">{{message}}</p>
  </div>
</template>

<style scoped>
.ep-pair{margin:12px 0}
.ep-pair-box{padding:14px 16px;border:1px solid #39645738;background:#d9e7dc59;border-radius:20px;overflow-wrap:anywhere}
.ep-pair-box p{margin:5px 0 10px;font-size:14px;line-height:1.6}
.ep-pair-box img,.ep-pair-box video{display:block;width:min(100%,228px);height:auto;margin:12px auto;border-radius:13px;background:#fff}
.ep-pair-box video{aspect-ratio:1;object-fit:cover}
.ep-pair-box [hidden]{display:none}
.ep-pair-box summary{cursor:pointer;padding:9px 0}
.ep-pair-box textarea{width:100%;font:13px/1.5 monospace;word-break:break-all;resize:vertical}
.ep-pair-controls{display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:8px;margin:6px auto}
.ep-pair-controls button{min-height:42px}
.ep-pair-digits{display:block;font:600 clamp(20px,6vw,27px)/1.8 ui-monospace,monospace;text-align:center;letter-spacing:.1em;background:#fff7;border-radius:14px;margin:10px auto}
@media(prefers-reduced-motion:no-preference){.ep-pair-box,.ep-pair-digits,.ep-pair-box img{animation:pair-in .3s ease both}}
@keyframes pair-in{from{opacity:0;transform:translateY(5px) scale(.98)}}
</style>
