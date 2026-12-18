// Standalone local browser test. The loopback server supplies a disposable build
// and fixed schedules. Never start the PHP app, write a real tree or reach a third party.
import {chromium} from '@playwright/test'
import {createServer} from 'node:http'
import {resolve,join} from 'node:path'
import {createReadStream,existsSync,mkdirSync,writeFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import sharp from 'sharp'

const root=resolve(import.meta.dirname,'../../.runtime/sound-build')
const output=resolve(import.meta.dirname,'../../docs/audio-v3')
assert(existsSync(join(root,'index.html')),'Build with vite build --configLoader runner --outDir ../.runtime/sound-build')
mkdirSync(output,{recursive:true})
const mime={mp3:'audio/mpeg',js:'text/javascript',css:'text/css',html:'text/html',webp:'image/webp',png:'image/png',woff2:'font/woff2',svg:'image/svg+xml',webmanifest:'application/manifest+json'}
let target=0, clock=0, requests=0
const server=createServer((req,res)=>{
  const path=new URL(req.url,'http://127.0.0.1').pathname
  if(req.method!=='GET'){res.writeHead(405);res.end();return}
  if(path.startsWith('/api/')){
    const fixture={
      '/api/site-status':{announcement:''},
      '/api/ceremony':{enabled:true,ceremonyAt:target,serverTime:clock,active:false,recommendedPollSec:20,peakProtection:false},
      '/api/collective':{trees:[],years:[],cursor:'fixture',serverTime:clock,stats:{totalTrees:0,participants:0,totalPublicWishes:0},
        stage:{index:0,key:'sprout',name:'初生',capacity:15,previousCapacity:0,nextStageName:'萌芽',outlineRows:5,outlineSlots:15,progress:0,neededForNext:15}},
    }
    res.writeHead(200,{'Content-Type':'application/json'})
    res.end(JSON.stringify(fixture[path]||{}))
    return
  }
  const file=/^\/(?:assets\/)?[\w-]+\.(?:png|webp|svg|js|css|mp3|woff2|webmanifest)$/.test(path)?path.slice(1):'index.html'
  if(!existsSync(join(root,file))){res.writeHead(404);res.end();return}
  if(file.endsWith('.mp3'))requests++
  res.writeHead(200,{'Content-Type':mime[file.split('.').at(-1)],'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'"})
  createReadStream(join(root,file)).pipe(res)
})
await new Promise(done=>server.listen(0,'127.0.0.1',done))
const origin='http://127.0.0.1:'+server.address().port
const browser=await chromium.launch({channel:'msedge',headless:true})
const report={browser:browser.version(),tracks:[],beds:[],errors:[]}
const round=v=>Math.round(10000*v)/10000
const frames=[]
async function create(reducedMotion='no-preference',width=390,height=844){
  const page=await browser.newPage({viewport:{width,height},reducedMotion,locale:'zh-CN',serviceWorkers:'block'})
  page.setDefaultTimeout(16000)
  page.on('pageerror',e=>report.errors.push(e.message))
  page.on('console',e=>{if(e.type()==='error')report.errors.push(e.text().slice(0,120))})
  await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort())
  // A parallel, unconnected analyser observes the real compressor output without
  // changing the signal fed to the destination or replacing the audio device.
  await page.addInitScript(()=>{
    window.voices=[]
    const start=AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start=function(...args){
      window.voices.push({seconds:this.buffer.duration,loop:this.loop,at:performance.now()})
      return start.apply(this,args)
    }
    const connect=AudioNode.prototype.connect
    AudioNode.prototype.connect=function(node,...args){
      if(node===this.context.destination){
        const meter=this.context.createAnalyser()
        meter.fftSize=2048
        connect.call(this,meter)
        window.meter=meter
      }
      return connect.call(this,node,...args)
    }
    window.rms=async(ms)=>{
      const meter=window.meter, pcm=new Float32Array(meter.fftSize)
      let count=0,sum=0,peak=0
      const end=performance.now()+ms
      do{
        meter.getFloatTimeDomainData(pcm)
        for(const v of pcm){sum+=v*v;peak=Math.max(peak,Math.abs(v));count++}
        await new Promise(resolve=>setTimeout(resolve,17))
      }while(performance.now()<end)
      return [Math.sqrt(sum/count),peak]
    }
  })
  return page
}
async function signal(page,ms=380,loud=true){
  const measure=await page.evaluate(ms=>window.rms(ms),ms)
  const [rms,peak]=measure
  assert(Number.isFinite(rms)&&peak<1,JSON.stringify(measure))
  if(loud)assert(rms>.00015,'Silent output '+JSON.stringify(measure))
  else assert(rms<.0001,'Expected silence '+JSON.stringify(measure))
  return {rms:round(rms),peak:round(peak)}
}
async function frame(page){
  const input=await sharp(await page.screenshot()).resize(320,640,{fit:'contain',background:'#0a1a2e'}).jpeg().toBuffer()
  frames.push({input,top:0,left:frames.length*320})
}
try{
  clock=Date.UTC(2026,11,16,12)/1000
  target=clock+86400*8
  const p=await create()
  await p.goto(origin)
  await p.getByTitle('音乐播放器').click()
  assert.equal(requests,0)
  assert.equal(await p.evaluate(()=>!!window.meter),false)
  for(let i=0;i<5;i++){
    const choice=p.locator('.playlist button').nth(i)
    await choice.click()
    await p.locator('.play[aria-label="暂停"]').waitFor()
    await p.waitForTimeout(i===0?350:1100)
    const result={id:i+1,...await signal(p)}
    report.tracks.push(result)
    console.log('track',result)
  }
  assert.equal(requests,5)
  await p.getByTitle('列表循环').click()
  await p.getByLabel('播放进度').fill('100.9')
  await p.waitForTimeout(1000)
  assert(Number(await p.getByLabel('播放进度').inputValue())<3)
  await p.locator('.play').click()
  await p.waitForTimeout(300)
  report.paused=await signal(p,240,false)
  await p.locator('.mixer summary').click()
  const select=p.getByLabel('选择环境音')
  for(let i=0;i<7;i++){
    const count=await p.evaluate(()=>window.voices.length)
    if(i===0)await p.getByRole('button',{name:'开启环境音',exact:true}).click()
    else await select.selectOption(String(i))
    await p.waitForFunction(count=>window.voices.length>count,count)
    await p.waitForTimeout(i===0?500:1750)
    const result={id:i,...await signal(p)}
    report.beds.push(result)
    console.log('ambient',result)
  }
  await p.getByLabel('静音全部声音').click()
  await p.waitForTimeout(400)
  report.muted=await signal(p,250,false)
  await p.getByLabel('恢复全部声音').click()
  await p.getByRole('button',{name:'停止环境音'}).click()
  await p.getByRole('button',{name:'开启音效'}).click()
  await p.getByRole('button',{name:'关闭音效'}).waitFor()
  await frame(p)
  await p.getByRole('button',{name:'收起播放器'}).click()
  await p.getByTitle('冬枝空间',{exact:true}).click()
  await p.getByRole('button',{name:/时间胶囊/}).click()
  await p.getByLabel('信件正文').fill('测试纸张')
  await p.waitForTimeout(900)
  const prior=await p.evaluate(()=>window.voices.length)
  await p.getByRole('button',{name:/下一步/}).click()
  await p.waitForFunction(prior=>window.voices.length>prior,prior)
  report.page=await signal(p,220)
  console.log('page',report.page)
  await p.close()
  const demo=await create()
  clock=Date.UTC(2028,11,24,12)/1000-5
  target=clock+5
  await demo.goto(origin)
  await demo.getByLabel('开启仪式声音').click()
  await demo.getByLabel('关闭仪式声音').waitFor()
  await frame(demo)
  await demo.locator('.ignited').waitFor()
  report.chime=await signal(demo,1150)
  await frame(demo)
  console.log('chime',report.chime)
  await demo.getByLabel('跳过仪式').click()
  await demo.waitForTimeout(280)
  report.skipped=await signal(demo,220,false)
  await demo.locator('.winter-light').waitFor({state:'hidden'})
  await frame(demo)
  await demo.close()
  const scene=await create('reduce',768,1024)
  target=clock+4
  await scene.goto(origin+'/collective')
  await scene.getByLabel('收起共生信息').click()
  await scene.locator('.winter-light.ignited.minimal').waitFor()
  assert.equal(await scene.locator('.sky-glow').count(),0)
  await scene.getByText('等待第一棵冬枝加入',{exact:true}).waitFor()
  assert.equal(await scene.evaluate(()=>window.voices.length),0)
  report.collective='Automatically lit once with panel collapsed and reduced motion. No audio.'
  await scene.close()
  assert.deepEqual(report.errors,[])
  await sharp({create:{width:320*frames.length,height:640,channels:3,background:'#0a1a2e'}}).composite(frames).jpeg({quality:90}).toFile(join(output,'sequence.jpg'))
  writeFileSync(join(output,'output.json'),JSON.stringify(report,null,2)+'\n')
  console.log('PASS')
}finally{
  await browser.close()
  server.close()
}
