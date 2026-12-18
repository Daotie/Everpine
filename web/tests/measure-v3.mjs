// Use both local preview servers. No production requests and no writes to the API.
import { chromium } from '@playwright/test'
import { writeFile, mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
const dir=resolve(import.meta.dirname,'../../docs/v3')
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({channel:'msedge',headless:true})
const samples=[]
const median=arr=>[...arr].sort((a,b)=>a-b)[Math.floor(arr.length/2)]
try{
  for(const [width,height] of [[390,844],[1440,900]]){
    for(let i=0;i<5;i++){
      for(const version of i%2?['after','before']:['before','after']){
        const origin='http://127.0.0.1:'+(version==='before'?8789:8791)
        const context=await browser.newContext({viewport:{width,height},locale:'zh-CN',serviceWorkers:'block',reducedMotion:'reduce'})
        const page=await context.newPage()
        await page.addInitScript(()=>{
          window.lcp=0
          window.cls=0
          new PerformanceObserver(list=>{for(const e of list.getEntries())window.lcp=e.startTime}).observe({type:'largest-contentful-paint',buffered:true})
          new PerformanceObserver(list=>{for(const e of list.getEntries())if(!e.hadRecentInput)window.cls+=e.value}).observe({type:'layout-shift',buffered:true})
        })
        await page.route('**/*',r=>{
          const u=new URL(r.request().url())
          if(u.origin!==origin||r.request().method()!=='GET')return r.abort()
          if(!u.pathname.startsWith('/api/'))return r.continue()
          return r.fulfill({json:u.pathname==='/api/ceremony'?{enabled:false}:{announcement:''}})
        })
        await page.goto(origin)
        await page.locator('.pine img').first().waitFor()
        await page.waitForFunction(()=>performance.getEntriesByName('first-contentful-paint').length>0)
        await page.waitForTimeout(1200)
        const data=await page.evaluate(()=>({
          script:document.querySelector('script[type=module]').getAttribute('src'),
          fcp:performance.getEntriesByName('first-contentful-paint')[0].startTime,
          lcp:window.lcp,cls:window.cls,bytes:performance.getEntriesByType('resource').reduce((n,r)=>n+r.transferSize,0),
          dom:document.querySelectorAll('*').length
        }))
        assert(data.lcp>0)
        samples.push({version,width,...data})
        await context.close()
      }
    }
  }
  const summary=[]
  for(const width of [390,1440]) for(const version of ['before','after']){
    const set=samples.filter(r=>r.version===version && r.width===width)
    assert.equal(new Set(set.map(r=>r.script)).size,1)
    summary.push({version,width,...Object.fromEntries(['fcp','lcp','cls','bytes','dom'].map(k=>[k,median(set.map(r=>r[k]))]))})
  }
  console.table(summary)
  await writeFile(resolve(dir,'performance.json'),JSON.stringify({engine:browser.version(),summary,samples},null,2))
} finally { await browser.close() }
