import {chromium} from '@playwright/test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const scores=JSON.parse(fs.readFileSync('./src/tracks.json','utf8'))
const browser=await chromium.launch({channel:'msedge',headless:true})
const dir='../.runtime/screens/'
const shot=async(p,file)=>{await p.evaluate(()=>document.fonts.ready);await p.screenshot({path:file+'.png'})}
try {
 for(const [width,height,name] of [[1440,900,'desktop'],[390,844,'mobile'],[320,568,'short']]){
  const p=await browser.newPage({viewport:{width,height},reducedMotion:'no-preference'})
  p.setDefaultTimeout(75000)
  const errors=[]
  p.on('pageerror',err=>errors.push(err.message))
  await p.addInitScript(()=>{
   const start=AudioBufferSourceNode.prototype.start
   window.startCount=0
   window.musicStats=[]
   const seen=new WeakSet()
   AudioBufferSourceNode.prototype.start=function(...args){
     const b=this.buffer
     window.startCount++
     if(b&&!seen.has(b)){
       seen.add(b)
       let energy=0,peak=0,side=0,samples=0
       const left=b.getChannelData(0),right=b.getChannelData(1)
       for(let i=0;i<b.length;i+=11){
         const a=left[i],c=right[i]
         energy+=a*a+c*c
         peak=Math.max(peak,Math.abs(a),Math.abs(c))
         side+=(a-c)**2
         samples++
       }
       window.musicStats.push({seconds:b.duration,rms:Math.sqrt(energy/(samples*2)),peak,stereo:Math.sqrt(side/samples)})
     }
     return start.apply(this,args)
   }
   // Tap the synthesized music's output gain without altering speaker/system volume.
   const gain=AudioContext.prototype.createGain
   AudioContext.prototype.createGain=function(...args){
     const node=gain.apply(this,args)
     if(!window.probe){
       window.probe=this.createAnalyser()
       node.connect(window.probe)
     }
     return node
   }
   window.level=()=>{
     if(!window.probe)return 0
     const a=new Float32Array(window.probe.fftSize)
     window.probe.getFloatTimeDomainData(a)
     return Math.sqrt(a.reduce((r,v)=>r+v*v,0)/a.length)
   }
  })
  const title=label=>p.getByTitle(label,{exact:true}).click()
  const button=label=>p.getByRole('button',{name:label,exact:true}).click()
  const change=label=>p.getByRole('switch',{name:label,exact:true}).click()
  await p.goto('http://127.0.0.1:8787/')
  await p.locator('img.canopy').evaluate(i=>i.decode())
  await p.waitForFunction(()=>document.querySelector('.swing')?.style.transform)
  assert.equal(await p.locator('.flakes i').count(),60)
  const a=await p.locator('.swing').first().evaluate(el=>el.style.transform)
  await p.locator('button.pendent').first().hover()
  await p.waitForFunction(start=>document.querySelector('.swing').style.transform!==start,a)
  await p.waitForTimeout(700)
  await shot(p,name==='short'?dir+'short':'../docs/'+name)
  await title('场景动效')
  await change('飘雪')
  await change('挂件摇摆')
  assert.equal(await p.locator('.flakes i').count(),0)
  assert.equal(await p.locator('.swing').first().evaluate(el=>el.style.transform),'')
  await change('挂件摇摆')
  await change('飘雪')
  await p.getByRole('slider',{name:'生长预览'}).fill('35')
  await p.waitForTimeout(1400)
  await shot(p,dir+name+'-effects')
  assert(await p.locator('.grown').evaluate(el=>el.getBoundingClientRect().width<el.parentElement.getBoundingClientRect().width*.98))
  await change('树木成长')
  assert.equal(await p.locator('.pine').evaluate(el=>el.style.getPropertyValue('--growth')),'1')
  await change('树木成长')
  await p.getByRole('slider',{name:'生长预览'}).fill('100')
  await title('收起动效设置')
  await title('音乐播放器')
  assert.equal(await p.evaluate(()=>!!window.probe),false)
  await button('播放')
  const progress=p.getByRole('slider',{name:'播放进度'})
  for(let i=0;i<(name==='desktop'?5:1);i++){
   if(i)await title('下一首')
   await p.waitForFunction(()=>document.querySelector('.bar.progress')?.valueAsNumber>.25&&window.level()>.001)
   console.log(name,await p.locator('.now-song strong').innerText(),await progress.getAttribute('max'),await p.evaluate(()=>window.level()))
   if(!i)await shot(p,name==='short'?dir+'short-music':'../docs/player-'+name)
  }
  await title('列表循环')
  await progress.fill('22')
  await p.waitForFunction(()=>document.querySelector('.bar.progress').valueAsNumber>22.1)
  await title('静音')
  await p.waitForFunction(()=>window.level()<.00001)
  await title('恢复音量')
  await p.waitForFunction(()=>window.level()>.001)
  if(name==='desktop'){
    const stats=await p.evaluate(()=>window.musicStats)
    assert.equal(stats.length,scores.length)
    stats.forEach(({seconds,rms,peak,stereo},i)=>{
      console.log(scores[i].title,'seconds',seconds.toFixed(2),'RMS',rms.toFixed(4),'peak',peak.toFixed(3),'L-R',stereo.toFixed(4))
      assert(Math.abs(seconds-scores[i].seconds)<1)
      assert(rms>.06&&rms<.16&&stereo>.001&&peak<1.01)
    })
    // Seek into each ending, then wait for both the seek and the next real buffer start.
    const end=async()=>{
      const starts=await p.evaluate(()=>window.startCount)
      await progress.fill((Number(await progress.getAttribute('max'))-1).toFixed(1))
      await p.waitForFunction(n=>window.startCount>=n+2&&window.level()>.001,starts)
    }
    await end()
    assert.equal(await p.locator('.now-song strong').innerText(),scores.at(-1).title)
    await title('单曲循环')
    await end()
    assert.equal(await p.locator('.now-song strong').innerText(),scores[0].title)
  }
  await button('收起播放器')
  assert.equal(await p.locator('.radio').isVisible(),false)
  assert.equal(await p.locator('.round .equalizer').count(),1)
  await title('音乐播放器')
  await button('暂停')
  await p.waitForFunction(()=>window.level()<.00001)
  await p.keyboard.press('Escape')
  assert(!await p.locator('.radio').isVisible())
  await p.emulateMedia({reducedMotion:'reduce'})
  await p.waitForFunction(()=>!document.querySelector('.flakes')&&!document.querySelector('.swing').style.transform)
  assert.deepEqual(errors,[])
  console.log(name,'pass')
  await p.close()
 }
}finally{await browser.close()}
