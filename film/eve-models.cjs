// Render to a private cache on this machine. No HTTP, page data or website account.
'use strict'
const fs=require('node:fs'),path=require('node:path')
const {chromium}=require('../web/node_modules/playwright')
const {buildSync}=require('../web/node_modules/esbuild')
const cache=path.resolve(__dirname,'../.runtime/film/eve')
const web=path.resolve(__dirname,'../web/src')
fs.mkdirSync(cache,{recursive:true})
// Omit the full plot's boundary fence on this circular tabletop set.
const imported=fs.readFileSync(path.join(web,'town/models.ts'),'utf8')
const models=imported.replace('yard(b,look.garden,low)','')
if(imported===models)throw Error('Check house model before rendering')
const source=fs.readFileSync(path.resolve(__dirname,'eve-scene.mjs'),'utf8')
const script=buildSync({stdin:{contents:models+'\n'+source.replace("import {civic,house,pine,prop} from './town/models'","").replaceAll("'./town/","'./"),resolveDir:path.join(web,'town'),loader:'ts'},bundle:true,format:'iife',platform:'browser',define:{'process.env.NODE_ENV':'"production"', 'import.meta.url':'"https://offline.invalid/"'},write:false}).outputFiles[0].text
const all=[[0,97],[312,366],[819,960]].flatMap(([a,b])=>Array.from({length:b-a+1},(_,i)=>a+i))
const ids=process.argv.includes('render')?all:[0,59,96,321,344,360,832,861,908,946]
async function main(){
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
 try{
  const page=await browser.newPage({offline:true})
  const start=Date.now()
  await page.route('**/*',route=>route.abort())
  let index=0
  await page.exposeFunction('capture',(n,url)=>{
   if(!ids.includes(n)||!url.startsWith('data:image/png;base64,'))throw Error('Missing frame '+n)
   fs.writeFileSync(path.join(cache,n+'.png'),Buffer.from(url.split(',')[1],'base64'))
   if((++index)%15===0||ids.length<12)console.log(index,n,(Date.now()-start)/1000)
  })
  page.on('pageerror',err=>console.error(err))
  await page.addScriptTag({content:script})
  await page.evaluate(ids=>window.direct(ids),ids)
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})