import {chromium} from '@playwright/test'
import fs from 'node:fs'
const browser=await chromium.launch({channel:'msedge',headless:true})
const dir='../.runtime/screens'
fs.mkdirSync(dir,{recursive:true})
const sizes=process.argv.slice(2).map(s=>s.split('x').map(Number))
try{for(const [width,height] of sizes.length?sizes:[[1440,900],[390,844],[1280,720],[768,1024]]){
 const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'})
 page.setDefaultTimeout(60000)
 page.on('console',msg=>{if(msg.type()==='error')console.error(msg.text().slice(0,180))})
 page.on('pageerror',err=>console.error(err.message))
 const shot=async name=>{
   await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(im=>im.decode()))})
   await page.screenshot({path:dir+'/'+width+'-'+name+'.png',fullPage:true})
 }
 await page.goto('http://127.0.0.1:8787/')
 await page.locator('.pine').waitFor()
 await shot('home')
 await page.getByText('种下我的树',{exact:true}).click()
 await shot('editor')
 await page.keyboard.press('Escape')
 await page.getByText('试挂祝福',{exact:true}).click()
 await shot('stickers')
 await page.getByText('写祝福',{exact:true}).click()
 await shot('letter')
 await page.close()
}}finally{await browser.close()}
