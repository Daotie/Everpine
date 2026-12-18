import {test, expect} from '@playwright/test'
import {createServer} from 'node:net'
import {spawn} from 'node:child_process'
import {randomUUID} from 'node:crypto'
import {generate} from '../src/keys.ts'

// Exercise the real HTTP controller, queue and SMTP adapter without sending any external mail.
test('邮件验证码可独立申请，自动填充、草稿、总开关与确认订阅互不干扰', async ({browser}) => {
  test.skip(process.env.APP_ENV!=='testing' || process.env.DB_HOST!=='127.0.0.1' ||
    !/^everpine_(v3_[a-f0-9]{8}|test[a-z0-9_]*)$/.test(process.env.DB_DATABASE||''))
  const inbox=[]
  const smtp=createServer(socket=>{
    let buffer='',message='',reading=false
    socket.setEncoding('utf8')
    socket.on('error',()=>{})
    socket.write('220 localhost ESMTP\r\n')
    socket.on('data',chunk=>{
      buffer+=chunk
      for(let end;(end=buffer.indexOf('\r\n'))>=0;){
        const line=buffer.slice(0,end)
        buffer=buffer.slice(end+2)
        if(reading && line!=='.'){message+=line+'\n';continue}
        if(reading){
          reading=false
          const code=message.replace(/=\n/g,'').match(/^([0-9]{6})$/m)?.[1]
          if(code)inbox.push(code)
          message=''
          socket.write('250 OK\r\n')
        }else if(line==='DATA'){reading=true;socket.write('354 Start mail input\r\n')}
        else if(line==='QUIT')socket.end('221 bye\r\n')
        else socket.write('250 localhost\r\n')
      }
    })
  })
  await new Promise(resolve=>smtp.listen(0,'127.0.0.1',resolve))
  const port=await new Promise(resolve=>{
    const listener=createServer()
    listener.listen(0,'127.0.0.1',()=>{const p=listener.address().port;listener.close(()=>resolve(p))})
  })
  const origin='http://127.0.0.1:'+port
  const php=spawn('php',['-S','127.0.0.1:'+port,'router.php'],{
    cwd:'..',stdio:'ignore',windowsHide:true,env:{...process.env,APP_URL:origin,
      ALERTS_EXTERNAL:'true',ALERT_MAIL_ENABLED:'true',ALERT_SMTP_ENABLED:'true',MAIL_HOST:'127.0.0.1',
      MAIL_PORT:String(smtp.address().port),MAIL_URL:'null',MAIL_SCHEME:'smtp',MAIL_PASSWORD:'null',MAIL_USERNAME:'null',
      PUSHPLUS_ENABLED:'false',BREVO_API_KEY:'null',RESEND_API_KEY:'null',CACHE_STORE:'file'}
  })
  try{
    for(const width of [390,1179]){
      const context=await browser.newContext({baseURL:origin,viewport:{width,height:844},hasTouch:width===390,
        isMobile:width===390,serviceWorkers:'block',reducedMotion:'reduce'})
      const page=await context.newPage()
      const {request}=context
      const keys=await generate()
      const headers={Authorization:'Bearer '+keys.token}
      await expect.poll(async()=>{
        if(php.exitCode!==null)throw new Error('Loopback PHP server exited with code '+php.exitCode)
        return request.get('/api/health',{timeout:6000}).then(r=>r.status()).catch(()=>'starting')
      },{timeout:90000,message:'Waiting for the local SMTP test app to report ready'}).toBe(200)
      const response=await request.post('/api/trees',{data:{ownerHash:keys.ownerHash,publicKey:keys.publicKey,
        style:1,scene:0,lights:1,nickname:'EP邮件验证',opensAt:Math.floor(Date.now()/1000)+86400}})
      expect(response.ok()).toBeTruthy()
      const tree=await response.json()
      const api='/api/mine/'+tree.id
      try{
        await page.addInitScript(card=>localStorage.setItem('everpine.cards.v1',JSON.stringify([card])),
          {name:tree.nickname,saved:true,key:{tree:tree.id,secret:keys.secret,token:keys.token}})
        await page.goto('/#notifications')
        const button=name=>page.getByRole('button',{name,exact:true})
        await button('通知偏好').click()
        const wish=page.getByRole('checkbox',{name:'新祝福 · 站内'})
        await wish.uncheck()
        const master=page.getByRole('switch',{name:'这棵树的通知'})
        await master.click()
        await expect(master).toHaveAttribute('aria-checked','false')
        await page.locator('summary').filter({hasText:'邮件通知'}).click()
        const ask=button('获取验证码')
        const act=el=>width===390?el.tap():el.click()
        await act(ask)
        await expect(page.getByText('请先填写接收通知的邮箱。')).toBeVisible()
        const address=page.getByLabel('接收通知的邮箱')
        await address.fill('invalid')
        await act(ask)
        await expect(page.getByText(/检查 @ 和域名/)).toBeVisible()
        const email=randomUUID()+'@example.com'
        if(width===390){
          await address.evaluate((el,v)=>{el.value=v},email)
          // Trigger an unrelated render with a silent browser autofill value.
          await wish.check()
          await wish.uncheck()
          await expect(address).toHaveValue(email,{timeout:1500})
        }
        else await address.fill(email)
        const index=inbox.length
        const submitted=page.waitForResponse(r=>r.url().endsWith('/alerts/mail') && r.request().method()==='POST')
        await act(ask)
        expect((await submitted).status()).toBe(200)
        await expect(page.getByLabel('邮件验证码')).toBeVisible()
        await expect(page.getByRole('button',{name:/秒后可重发/})).toBeDisabled()
        await expect.poll(()=>inbox.length,{timeout:15000}).toBe(index+1)
        await expect(wish).not.toBeChecked()
        const verification=page.getByLabel('邮件验证码')
        if(width===390){
          await verification.evaluate((el,v)=>{el.value=v},inbox[index])
          await wish.check()
          await wish.uncheck()
          expect(await verification.evaluate(el=>el.value.length)).toBe(6)
        } else await verification.fill(inbox[index])
        await act(button('确认订阅'))
        await expect(page.getByText('已绑定 · 已暂停')).toBeVisible()
        await expect(wish).not.toBeChecked()
        const state=async()=>await (await request.get(api+'/alerts',{headers})).json()
        expect((await state()).preferences.types.wish).toEqual(['inbox'])
        await button('选中新祝福、回信和拆封提醒').click()
        await button('保存偏好').click()
        await expect(button('保存偏好')).toHaveCount(0)
        await master.click()
        await expect(master).toHaveAttribute('aria-checked','true')
        const saved=await state()
        expect(saved.preferences.types.wish).toEqual(['mail'])
        expect(saved.subscriptions.mail).toBe('active')
        expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy()
        console.log(width,'SMTP confirmation, master switch and draft preservation passed')
      }finally{await request.delete(api,{headers});await context.close()}
    }
  }finally{php.kill();smtp.close()}
})
