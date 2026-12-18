// Render one real Reader for each collection with synthetic, public letters only.
import {chromium} from '@playwright/test'
import {randomBytes,randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
import {generate,fingerprint} from '../src/keys.ts'

const notes=[
  [1,'冬青','外婆把铃铛挂回了老地方。\n今年过节，还是你来敲第一下吧。'],
  [13,'山雀','你说过想看一次林子里的雪。\n我把周六空出来啦。'],
  [22,'小满','今天也值得庆祝。\n蛋糕上那颗樱桃，特意留给你。'],
  [31,'晚星','我们约好，八点一起抬头。\n隔着两个城市，也能看同一弯月亮。'],
  [48,'南风','还记得教室最后一排的纸飞机吗？\n那封没写完的信，今天总算寄到了。'],
  [50,'阿茶','下次下雪，给我留个靠窗的位置。\n我带两杯热奶茶，还是半糖。'],
  [65,'小麦','深夜那家面馆还开着。\n等你回来，一起去吃碗热腾腾的面。'],
  [71,'团子','小狗已经学会握手了。\n它最想给你看看。'],
  [81,'向阳','你送我的向日葵，长到窗台那么高了。\n明年春天，分你一半种子。'],
  [93,'江南','从前总是你送我上车。\n这一次，换我站在出站口等你。']
]
const {publicKey}=await generate()
const share=randomBytes(16).toString('hex'),root='/api/t/'+share
const now=Math.floor(Date.now()/1000)
const wishes=notes.map(([ornament,author],slot)=>({id:randomUUID(),slot,ornament,author,private:false}))
const tree={id:randomUUID(),share,publicKey,now,createdAt:now,opensAt:null,nickname:'冬枝',greeting:null,
  scene:0,style:0,lights:0,growth:'off',snow:false,sway:false,accepting:true,track:null,foreground:0,topper:null,wishes}
const browser=await chromium.launch({channel:'msedge',headless:true})
try{
  const page=await browser.newPage({viewport:{width:1140,height:900},reducedMotion:'reduce'})
  page.setDefaultTimeout(65000)
  const errors=[],reads=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/api/**',route=>{
    const path=new URL(route.request().url()).pathname
    if(path===root)return route.fulfill({json:tree})
    const n=wishes.findIndex(w=>path===root+'/wishes/'+w.id)
    if(n<0||route.request().method()!=='GET')return route.abort()
    reads.push(n)
    return route.fulfill({json:{content:notes[n][2]}})
  })
  await page.goto('http://127.0.0.1:8787/t/'+share+'#'+await fingerprint(publicKey))
  const papers=[]
  for(const [slot,[,author,text]] of notes.entries()){
    await page.locator('button.pendent:has(.swing[data-slot="'+slot+'"])').click()
    const paper=page.locator('.reader .stationery')
    await paper.waitFor()
    assert.equal(await paper.locator('.prose').textContent(),text)
    assert((await paper.locator('h3').innerText()).includes(author))
    const result=await paper.evaluate(el=>({
      html:el.outerHTML,mark:el.querySelector('.postmark').outerHTML,ink:el.style.getPropertyValue('--ep-ink'),
      fits:el.scrollWidth<=el.clientWidth+1&&el.querySelector('.prose').scrollHeight<=el.querySelector('.prose').clientHeight+1
    }))
    assert(result.fits,author)
    papers.push(result)
    await page.getByRole('button',{name:'关闭',exact:true}).click()
  }
  assert.equal(new Set(papers.map(p=>p.mark)).size,10)
  assert.equal(new Set(papers.map(p=>p.ink)).size,10)
  assert.deepEqual(reads,[0,1,2,3,4,5,6,7,8,9])
  assert.deepEqual(errors,[])
  await page.addStyleTag({content:`
    #app{display:none}
    #mail-proof{background:linear-gradient(#0b203ba6,#10234099),url('/harbor.png') center 10%/100% 250%;padding:42px 52px 56px;color:#fff6de}
    #mail-proof>header{display:flex;align-items:center;gap:10px;margin:0 0 32px}
    #mail-proof>header img{width:50px}
    #mail-proof>header b{font:600 40px Georgia;letter-spacing:-1px}
    #mail-proof>header em{margin-left:auto;color:#f7d699;font:17px Georgia;letter-spacing:.17em}
    #mail-proof>header h1{font:600 27px serif;border-left:1px solid #ffffff55;padding-left:22px;margin:0 0 0 16px;letter-spacing:.12em}
    #mail-proof>div{display:grid;grid-template-columns:1fr 1fr;gap:20px}
  `})
  await page.evaluate(async items=>{
    const proof=document.createElement('section')
    proof.id='mail-proof'
    proof.innerHTML='<header><img src="/pine.svg" alt=""><b>Everpine</b><h1>冬枝 · 信纸图鉴</h1><em>10 WINTER LETTERS</em></header><div>'+items.join('')+'</div>'
    document.body.prepend(proof)
    await proof.querySelector('img').decode()
    await document.fonts.ready
  },papers.map(p=>p.html))
  await page.locator('#mail-proof').screenshot({path:'../docs/letters.png'})
  console.log('10 letter themes, distinct cancellation marks, sender names, text and on-demand loading passed.')
}finally{await browser.close()}
