import {chromium} from '@playwright/test'
const browser=await chromium.launch({channel:'msedge',headless:true})
const page=await browser.newPage({viewport:{width:1480,height:1200},reducedMotion:'reduce'})
await page.goto('http://127.0.0.1:8787/')
const sheet=async (heading,kicker,items,columns,name)=>{
 const proof=await browser.newPage({viewport:{width:1480,height:1000}})
 await proof.goto('http://127.0.0.1:8787/')
 await proof.setContent(`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><style>
 *{box-sizing:border-box}body{margin:0;background:#10223d;color:#fff5df;font:19px "Microsoft YaHei",sans-serif}
 main{background:linear-gradient(#0b203ba1,#10234099),url('/harbor.png') center 10%/100% 250%;padding:44px 66px 58px}
 header{display:flex;align-items:center;gap:10px;margin-bottom:30px}
 header img{width:52px}b{font:600 42px Georgia;letter-spacing:-1px}em{margin-left:auto;color:#f7d699;font:18px Georgia;letter-spacing:.18em}
 h1{font:600 28px serif;border-left:1px solid #ffffff55;padding-left:24px;margin:0 0 0 16px;letter-spacing:.12em}
 section{display:grid;grid-template-columns:repeat(${columns},1fr);gap:16px}
 article{background:#47648036;border:1px solid #f7e1b82b;border-radius:16px;display:flex;flex-direction:column;align-items:center;padding:14px 4px 17px}
 article img{display:block;width:200px;height:230px}svg{width:83px;height:83px;filter:drop-shadow(0 3px 3px #01152677);margin-bottom:9px}
 span{font-size:${columns===5?20:17}px;letter-spacing:.08em}
 </style><main><header><img src="/pine.svg"><b>Everpine</b><h1>${heading}</h1><em>${kicker}</em></header><section>${items.map(i=>'<article>'+i+'</article>').join('')}</section></main></html>`)
 await proof.evaluate(async()=>{await Promise.all([...document.images].map(i=>i.decode()));await document.fonts.ready})
 await proof.locator('main').screenshot({path:'../docs/'+name+'.png'})
 await proof.close()
}
await page.locator('button.tree-label').click()
const trees=await page.locator('.collection button').evaluateAll(nodes=>nodes.map(node=>node.innerHTML))
if(trees.length!==20)throw new Error('Tree count')
await sheet('冬枝 · 树木图鉴','20 WINTER TREES',trees,5,'trees')
await page.keyboard.press('Escape')
await page.getByText('试挂祝福',{exact:true}).click()
const ornaments=[]
for(const category of ['圣诞','森林','甜点','星空','日常','饮品','小吃','萌宠','花园','旅行']){
 await page.getByRole('button',{name:category,exact:true}).click()
 ornaments.push(...await page.locator('.stickers button').evaluateAll(nodes=>nodes.map(node=>node.innerHTML)))
}
if(ornaments.length!==100)throw new Error('Ornament count')
await sheet('冬枝 · 挂件图鉴','100 ORNAMENTS',ornaments,10,'ornaments')
await browser.close()
