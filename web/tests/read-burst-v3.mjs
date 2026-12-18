// Only the isolated loopback fixture server. Creates and deletes one synthetic test tree.
import { generate } from '../src/keys.ts'
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
if(!/^everpine_v3_[a-f0-9]{8}$/.test(process.env.DB_DATABASE||'') || process.env.DB_HOST!=='127.0.0.1' || process.env.EVERPINE_TEST_PORT!=='8791')throw Error('Use an isolated test database')
const api='http://127.0.0.1:8791/api/'
const kp=await generate()
async function call(path,method='GET',data){
  const res=await fetch(api+path,{method,redirect:'error',headers:{'Content-Type':'application/json',Accept:'application/json',...(method==='DELETE'?{Authorization:'Bearer '+kp.token}:{})},body:data?JSON.stringify(data):undefined})
  assert(res.ok,'Unexpected status '+res.status)
  assert(res.headers.get('cache-control')?.includes('no-store'))
  return res.json()
}
const tree=await call('trees','POST',{ownerHash:kp.ownerHash,publicKey:kp.publicKey,nickname:'EP测试拆封',lights:2,scene:0,style:0,opensAt:null,visibility:'unlisted',collectiveOptIn:false})
try{
  const path='t/'+tree.share+'/wishes'
  const value='祝你平安'
  const wish=await call(path,'POST',{slot:0,ornament:2,private:false,content:value})
  const results=[]
  for(const count of [1,8,24]){
    const start=performance.now()
    const times=await Promise.all(Array.from({length:count},async()=>{
      const res=await call(path+'/'+wish.id)
      assert.equal(res.content,value)
      return Math.round(performance.now()-start)
    }))
    times.sort((a,b)=>a-b)
    results.push({count,verified:times.length,p50Ms:times[Math.ceil(count*.5)-1],p95Ms:times[Math.ceil(count*.95)-1],maxMs:times.at(-1)})
  }
  console.table(results)
  await writeFile(resolve(import.meta.dirname,'../../docs/v3/read-burst.json'),JSON.stringify(results,null,2))
}finally{await call('mine/'+tree.id,'DELETE')}
