import {test, expect} from '@playwright/test'
import {randomUUID} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {generate} from '../src/keys.ts'

const button=(page,name)=>page.getByRole('button',{name,exact:true})
const localDB=/^everpine_(v3_[a-f0-9]{8}|test[a-z0-9_]*)$/
const php=fileURLToPath(new URL('../../.runtime/php/php.exe',import.meta.url))
const apiDir=fileURLToPath(new URL('../../api/',import.meta.url))

// Villages survive a tree deletion. Remove only the two fixtures created by this run.
function cleanup(treeId,villageName){
  execFileSync(php,['-r',String.raw`
    require 'vendor/autoload.php';
    $app=require 'bootstrap/app.php';
    $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
    $db=Illuminate\Support\Facades\DB::connection();
    if (!$app->environment('testing') || $db->getConfig('host')!=='127.0.0.1' ||
        $db->getDatabaseName()!==getenv('DB_DATABASE') ||
        !preg_match('/^EPmove[0-9a-f]{12}$/D',getenv('TEST_TOWN'))) exit(1);
    $db->transaction(function() use ($db) {
      $db->table('villages')->where('name',getenv('TEST_TOWN'))->delete();
      $db->table('trees')->where('id',getenv('TEST_TREE'))->where('nickname','EPmoveTree')->delete();
    });
  `],{cwd:apiDir,stdio:'ignore',env:{...process.env,TEST_TREE:treeId,TEST_TOWN:villageName}})
}

test.use({serviceWorkers:'block'})
test('迁移树主身份 · 双端同意、一次性中转、刷新后继续装修原住宅',async({browser,page,request,baseURL})=>{
  const env=process.env
  if(new URL(baseURL).hostname!=='127.0.0.1'||env.APP_ENV!=='testing'||env.DB_HOST!=='127.0.0.1'||
     env.DB_URL||!localDB.test(env.DB_DATABASE||''))throw Error('Local test database required')
  const keys=await generate()
  const headers={Authorization:'Bearer '+keys.token}
  const name='EPmove'+randomUUID().replaceAll('-','').slice(0,12)
  const created=await request.post('/api/trees',{data:{
    ownerHash:keys.ownerHash,publicKey:keys.publicKey,style:1,scene:0,lights:1,
    nickname:'EPmoveTree',opensAt:Math.floor(Date.now()/1000)+86400,
  }})
  expect(created.ok()).toBe(true)
  const tree=await created.json()
  const mine='/api/mine/'+tree.id
  let fresh
  try{
    const village=await request.post('/api/villages',{headers,data:{
      name,visibility:'private',creatorTreeId:tree.id,homeStyle:'hazel',
    }})
    expect(village.ok()).toBe(true)
    const {village:{slug},mySlot}=await village.json()
    expect(mySlot).toBe(0)
    const home='/api/villages/'+slug+'/homes/'+mySlot
    const {version,look,items}=await (await request.get(home,{headers})).json()
    const saved=await request.put(home,{headers,data:{
      version,privacy:'private',look,rooms:{attic:{paper:4,floor:3,light:1}},
      items:[...items,{kind:'bear',id:'transfer-bear',x:3,z:2,r:0,zone:'attic',tint:1,finish:2}],
    }})
    expect(saved.ok()).toBe(true)
    const previous=await saved.json()
    expect((await request.get(home)).ok()).toBe(false)

    fresh=await browser.newPage({baseURL,viewport:{width:360,height:740},hasTouch:true,isMobile:true,
      serviceWorkers:'block',reducedMotion:'reduce'})
    let leaked=false,published=0,approved=0
    const audit=req=>{
      const {pathname}=new URL(req.url())
      const wire=JSON.stringify([req.url(),req.postData(),req.headers()])
      if([keys.secret,encodeURIComponent(keys.secret),'EPHOME1.'].some(value=>wire.includes(value)))leaked=true
      if(pathname.startsWith('/api/pair/')){
        if([keys.token,tree.id].some(value=>wire.includes(value)))leaked=true
        if(pathname.endsWith('/publish'))published++
      }
      if(pathname===mine+'/devices/transfer'&&req.method()==='POST')approved++
    }
    page.on('request',audit)
    fresh.on('request',audit)
    await page.addInitScript(card=>localStorage.setItem('everpine.cards.v1',JSON.stringify([card])),
      {name:tree.nickname,saved:true,key:{tree:tree.id,secret:keys.secret,token:keys.token}})
    await page.goto('/mine/'+tree.id)
    await button(page,'我的树').click()
    await button(page,'设备管理与授权').click()
    await button(page,'授权新设备').click()
    await fresh.goto('/')
    await button(fresh,'我的树').tap()
    const remember=fresh.getByRole('checkbox',{name:'在此浏览器记住密钥',exact:true})
    await expect(remember).not.toBeChecked()
    await remember.check()
    await button(fresh,'迁移树主身份').tap()
    const img=fresh.getByAltText('临时设备配对码')
    await expect(img).toBeVisible()
    const buffer=Buffer.from((await img.getAttribute('src')).split(',')[1],'base64')
    await page.getByLabel('配对码截图').setInputFiles({name:'pair.png',mimeType:'image/png',buffer})
    await expect(fresh.locator('.ep-pair-digits')).toHaveText(/^\d{4} \d{4}$/)
    await expect(page.locator('.ep-pair-digits')).toHaveText(await fresh.locator('.ep-pair-digits').textContent())
    for(const device of [page,fresh])await expect(device.locator('.ep-pair')).toContainText('无法远程撤销')
    const send=button(page,'数字一致，复制树主密钥')
    await expect(send).toHaveCount(0)
    await button(fresh,'数字一致，确认接收身份').tap()
    await expect(send).toBeDisabled()
    expect([approved,published]).toEqual([0,0])
    const consent=page.getByRole('checkbox',{name:/我同意复制树主密钥/})
    await expect(consent).not.toBeChecked()
    await consent.check()
    await send.click()
    await expect(fresh).toHaveURL(new URL('/mine/'+tree.id,baseURL).href)
    expect([approved,published]).toEqual([1,1])
    expect(leaked).toBe(false)
    await expect.poll(()=>fresh.evaluate(id=>{
      const cards=JSON.parse(localStorage.getItem('everpine.cards.v1')||'[]')
      return cards.some(c=>c.key.tree===id&&c.saved&&!c.paired)
    },tree.id)).toBe(true)

    const resumed=fresh.waitForResponse(r=>new URL(r.url()).pathname===mine&&r.request().method()==='GET'&&r.ok())
    await fresh.reload()
    const owner=await (await resumed).json()
    expect(owner.id).toBe(tree.id)
    expect(owner.deviceAccess).toBeFalsy()
    expect(owner.opensAt).toBe(tree.opensAt)
    await button(fresh,'我的树').tap()
    await expect(button(fresh,'设备管理与授权')).toBeVisible()
    // Only the new context's recovered card is used here. No secret is returned to the runner.
    const result=await fresh.evaluate(async({home,id})=>{
      const card=JSON.parse(localStorage.getItem('everpine.cards.v1')).find(c=>c.key.tree===id)
      const headers={Accept:'application/json','Content-Type':'application/json',Authorization:'Bearer '+card.key.token}
      const res=await fetch(home,{headers,credentials:'omit'})
      if(!res.ok)return {read:res.status}
      const {version,look,rooms,items,privacy,mine}=await res.json()
      const bear=items.find(i=>i.id==='transfer-bear'&&i.zone==='attic')
      if(!bear)return {missing:true}
      const before=bear.x
      bear.x=6
      const updated=await fetch(home,{method:'PUT',headers,credentials:'omit',
        body:JSON.stringify({version,look,rooms,items,privacy})})
      return {mine,before,version,privacy,write:updated.status}
    },{home,id:tree.id})
    expect(result).toEqual({mine:true,before:3,version:previous.version,privacy:'private',write:200})
    const reread=await (await request.get(home,{headers})).json()
    expect(reread.version).toBe(previous.version+1)
    expect(reread.rooms).toEqual(previous.rooms)
    expect(reread.items.find(i=>i.id==='transfer-bear')).toMatchObject({x:6,zone:'attic',tint:1,finish:2})
    expect((await (await request.get(mine+'/devices',{headers})).json()).devices).toHaveLength(0)
    expect(leaked).toBe(false)
  }finally{
    try{await fresh?.close()}finally{cleanup(tree.id,name)}
  }
})
