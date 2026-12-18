'use strict'
// node film/score.cjs && node film/feature-models.cjs && node film/features.cjs render
const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process'),{once}=require('node:events')
process.chdir(__dirname)
const tmp='../.runtime/film/', web='../web/src/', pub='../web/public/'
const {createCanvas,Path2D,loadImage}=require(tmp+'node_modules/@napi-rs/canvas')
const build=require('../web/node_modules/esbuild').buildSync
const input=['tree','art','forests','stationery','wrapping','growth','dates','town/wardrobe','town/home','town/life','town/places','town/musicBox']
build({stdin:{contents:input.map(name=>"export * from './"+name+"'").join('\n'),resolveDir:path.resolve(web),loader:'ts'},bundle:true,format:'cjs',platform:'node',outfile:tmp+'options.cjs'})
const d=require(tmp+'options.cjs'),tracks=require(web+'tracks.json')
const W=1600,H=900,FPS=24,canvas=createCanvas(W,H),g=canvas.getContext('2d')
const cream='#fff8e2',gold='#ffd48b',teal='#a4f1d8',dark='#0b1c34'
const ease=v=>1-(1-Math.max(0,Math.min(1,v)))**3,clamp=x=>Math.max(0,Math.min(1,x))
const {sin,cos,PI}=Math
function label(text,x,y,size,fill=cream,align='center',face='Microsoft YaHei',width=W,bold=false){
 g.font=(bold?'bold ':'')+size+'px "'+face+'"'; g.fillStyle=fill;g.textAlign=align;g.textBaseline='middle'
 g.fillText(text,x,y,width)
}
function box(x,y,w,h,r,c,line){
 g.beginPath();g.roundRect(x,y,w,h,r);g.fillStyle=c;g.fill()
 if(line){g.strokeStyle=line;g.lineWidth=1.6;g.stroke()}
}
function dot(x,y,r,c){g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,2*PI);g.fill()}
function layer(x,y,scale,rotate,alpha,draw){
 if(alpha<=.001)return
 g.save();g.translate(x,y);g.scale(scale,scale);g.rotate(rotate);g.globalAlpha*=clamp(alpha);draw();g.restore()
}
const pool={}
function picture(key,x,y,w,h=w){
 const p=pool[key];if(!p)throw Error('Missing image '+key)
 const s=Math.min(w/p.width,h/p.height)
 g.drawImage(p,x-p.width*s/2,y-p.height*s/2,p.width*s,p.height*s)
}
async function load(key,file){
 const image=await loadImage(file)
 if(!image.width)throw Error('Empty image '+key)
 pool[key]=image
}
async function svg(key,raw,size=360){
 const ratio=raw.match(/viewBox="[^"]*?([\d.]+) ([\d.]+)"/)
 const height=Math.round(size*Number(ratio[2])/Number(ratio[1]))
 raw=raw.replace(/<svg\b([^>]*)>/,(all,attrs)=>'<svg '+attrs.replace(/ (width|height)="[^"]*"/g,'')+' width="'+size+'" height="'+height+'">')
 await load(key,await require('../web/node_modules/sharp')(Buffer.from(raw)).png().toBuffer())
}
function paper(p){
 const c=createCanvas(520,590),ctx=c.getContext('2d')
 ctx.fillStyle=p.paper;ctx.fillRect(0,0,520,590);ctx.lineWidth=3
 ctx.strokeStyle=p.trim;ctx.strokeRect(17,17,486,556)
 ctx.save();ctx.translate(362,56);ctx.scale(3.35,3.35);ctx.strokeStyle=p.ink;ctx.lineWidth=1.4;ctx.stroke(new Path2D(p.mark));ctx.restore()
 ctx.fillStyle=p.ink;ctx.font='bold 34px "Georgia"';ctx.fillText('DEC   24',52,101)
 ctx.font='23px "Georgia"';ctx.fillText('E V E R P I N E',52,135)
 ctx.fillStyle=p.bodyColor;ctx.font='34px "KaiTi"'
 ;['给远方的朋友，','今天，第一场雪到了。','想和你一起堆个雪人！','圣诞快乐。'].forEach((s,i)=>ctx.fillText(s,51,222+i*66))
 ctx.strokeStyle=p.trim;ctx.lineWidth=1;for(let i=0;i<4;i++){ctx.beginPath();ctx.moveTo(50,237+i*66);ctx.lineTo(464,237+i*66);ctx.stroke()}
 ctx.fillStyle=p.sealOuter;ctx.beginPath();ctx.arc(424,497,38,0,2*PI);ctx.fill()
 ctx.fillStyle=p.sealAccent;ctx.font='bold 35px "Georgia"';ctx.fillText('E',411,511)
 return c
}
const bgNames=['harbor','aurora','dusk','post']
async function prepare(){
 for(const [i,name] of bgNames.entries()){
  const im=await loadImage(pub+name+'.webp'),c=createCanvas(W,H),ctx=c.getContext('2d'),s=Math.max(W/im.width,H/im.height)
  ctx.drawImage(im,(W-im.width*s)/2,(H-im.height*s)*.56,im.width*s,im.height*s)
  const dusk=ctx.createLinearGradient(0,0,W,0)
  dusk.addColorStop(0,'#05152bec');dusk.addColorStop(.4,'#0a1c36ae');dusk.addColorStop(.76,'#0c223d28');dusk.addColorStop(1,'#0c223d63')
  ctx.fillStyle=dusk;ctx.fillRect(0,0,W,H)
  const shadow=ctx.createLinearGradient(0,620,0,H);shadow.addColorStop(0,'#06162b00');shadow.addColorStop(1,'#06162bfa')
  ctx.fillStyle=shadow;ctx.fillRect(0,620,W,H-620)
  pool['bg'+i]=c
 }
 await load('logo',pub+'pine-512.png')
 for(const [i] of d.trees.entries())await svg('tree'+i,d.treeArt(i,0),650)
 for(const [i] of d.names.entries())await svg('orn'+i,d.ornament(i),250)
 for(const [i] of d.lamps.entries())await svg('lamp'+i,d.treeArt(0,i),650)
 for(const [i] of d.topperNames.entries())await svg('top'+i,d.topperIcon(i),300)
 for(const [i] of d.foregroundNames.entries()){
  await svg('fore'+i,d.foregroundIcon(i),300)
  if(i)await svg('scene'+i,d.foregroundArt(i,W,H),W)
 }
 for(const [i] of d.GROWTH_STAGES.entries())await svg('grow'+i,d.treeArt(0,0,false,null,i),650)
 d.STATIONERY_THEMES.forEach((p,i)=>{pool['paper'+i]=paper(p)})
 for(const file of fs.readdirSync(tmp).filter(f=>/^[a-zA-Z0-9]+\.png$/.test(f)))await load(file.slice(0,-4),tmp+file)
}
const timeline=[]
function group(duration,title,detail,items,kind='choice',background=0){
 const start=timeline.at(-1)?.end||0
 timeline.push({start,end:start+duration,title,detail,items:items.map(x=>typeof x==='string'?{name:x}:x),kind,background})
}
const variants=(names,key,start=0)=>names.map((name,i)=>({name,key:key+(i+start)}))
group(2,'Everpine 冬枝','种一棵树，收一封信',['冬枝空间','冬日小镇'],'intro')
group(5,'挑一棵圣诞树','从初雪冷杉到松露金叶',variants(d.trees.map(x=>x[0]),'tree'),'model')
group(2,'变换冬日天空','切换整片背景',variants(d.scenes,'bg'),'background')
group(2,'点亮树灯','灯光随选择实时变化',variants(d.lamps,'lamp'),'model',1)
group(2,'换一颗树顶星','金色罗盘、月牙铃，还有更多',variants(d.topperNames,'top'),'top',1)
group(1.5,'加一点前景','星图、飞灯和雪地小客',variants(d.foregroundNames,'fore'),'foreground',1)
group(2,'看树慢慢长大',Object.values(d.modes).join('  /  '),variants(d.GROWTH_STAGES.map(x=>x.name),'grow'),'model',2)
group(1.5,'定好拆信时间','建树后，拆信时间锁定',d.times,'choice',2)
group(2,'谁能来看树？','公开树可以选择加入共生之树',['公开圣诞树 · 可在小镇被发现','链接访问 · 同镇成员也可见','私密圣诞树 · 访客不可见'],'choice',2)
group(1.5,'设置自己的空间','按需选择，也可以再调整',['树主昵称','欢迎语','挂件摇摆','飘雪','接收祝福','浏览器记住树主密钥'],'choice',2)
group(2,'选一首推荐曲','由访客决定是否播放',[{name:'不推荐',key:'logo'},...tracks.map(t=>({name:t.title,key:'orn'+t.icon,sub:t.tone}))],'music',3)
group(2,'邀请朋友','海报可选昵称、挂件和总数',['复制链接','系统分享','二维码','冬港夜色','奶油邮票','极光雪夜','松林印画'],'choice',3)
group(10,'挂上你的祝福','选一个挂件，再挑一处树枝',variants(d.names,'orn'),'ornaments',1)
group(3,'换一张信纸','用喜欢的纸写封信',variants(d.STATIONERY_THEMES.map(x=>x.name),'paper'),'model',2)
group(2,'写字，也能录音','在信里留下自己的声音',['标题','粗体','斜体','引用','无序列表','有序列表','手写','图片','语音'],'choice',2)
group(3,'包好这封信','选择礼物外观',variants(d.WRAP_PRESETS.map(x=>x.name),'gift'),'model',0)
group(1.5,'换个包装','从礼盒到手作礼袋',variants(Object.values(d.CONTAINER_LABELS),'gift',16),'model',0)
group(1.5,'系上丝带','选择系法或不加丝带',variants(Object.values(d.RIBBON_LABELS),'gift',21),'model',0)
group(2,'挑一种拆礼方式','选好动作，再预览寄出',variants(Object.values(d.ANIMATION_LABELS),'gift',26),'model',0)
group(2,'谁能读这封信？','到拆信时间后按权限开放',['私密信 · 端到端加密','公开信 · 能看树的人都可读','私密信可一并加密信纸样式'],'choice',0)
group(2,'何时显示署名？','头像可随立即显示的署名公开',['始终匿名','立即显示署名','到拆信时间显示署名','指定时间揭晓'],'choice',0)
group(1.5,'拆信前的字数','决定是否提供字数预览',['隐藏字数','只显示范围','显示准确字数'],'choice',0)
group(2,'选择提醒渠道','外部渠道需先绑定并选择消息',['站内','邮件','浏览器','微信试用','日历提醒','测试通知'],'choice',1)
group(2,'选择消息类型','可暂停提醒，或设置免打扰',['新祝福','感谢回信','修改或撤回','对方已拆封','拆封倒计时与开放','时间胶囊到期','小镇活动','集体点亮','系统公告','安全提醒'],'choice',1)
group(1.5,'决定提醒频率','免打扰时段使用北京时间',['逐条提醒','每小时汇总','每天汇总','允许寄信人知道我已拆封'],'choice',1)
group(2,'保存与换设备','保管好密钥和恢复凭据',['加密恢复卡','加密云备份','授权阅读','迁移完整树主身份','年度纪念馆','时间胶囊'],'choice',3)
group(2,'入住冬日小镇','挑一间起始小屋',variants(d.starterStyles.map(x=>x.name),'house'),'model',3)
group(4,'换上冬衣','发型、冬衣、围巾和表情自由组合',d.choices.hair.slice(1).map((name,i)=>({name,key:'look'+i,sub:[d.choices.coat[i+1],d.choices.scarf[i+1],d.choices.face[i+1]].join('  /  ')})),'model',3)
group(1.5,'拜访与装修','可选择公开、仅成员或私密',Object.values(d.zones),'choice',3)
group(4,'布置房间','移动、复制、旋转或成组摆放',Object.entries(d.catalogue).map(([key,[name]])=>({key,name})),'model',3)
group(2,'搭配房屋颜色','外观和每个房间都可以调整',Object.values(d.palette).map(([name,...colors],i)=>({name,colors,key:'house'+(i%5)})),'colors',3)
group(1.5,'调整家具质感',d.finishes.join('  /  '),d.dyeNames.map((name,i)=>({name,colors:[d.dyes[i]||'#fff5e0'],key:'sofa'})),'colors',3)
group(3,'探索七处地点','从篝火旁到钟楼工坊',Object.values(d.book).map(([place,name,,souvenir])=>({name,sub:d.places[place]+'   /   '+souvenir,key:({fire:'fireplace',bakery:'cocoa',music:'piano',forest:'fox',lake:'sleigh',hall:'clock',ridge:'telescope'})[place]})),'model',3)
group(1.5,'约朋友碰面','主动开启同屏后再互动',[...Object.values(d.coop).map(a=>a[0]),...Object.values(d.actions).slice(1)],'choice',3)
group(1.5,'冬日音乐盒','录谱、改节拍，再回放',d.noteNames.map((name,i)=>({name,key:'piano',sub:d.beatNames[i]})),'music',1)
group(2,'Everpine 冬枝','everpine.daott.com',['daotie & Codex'],'outro',1)
const total=timeline.at(-1).end
console.log('Duration',total)
const snow=Array.from({length:144},(_,i)=>[i*373%W,i*593%H,(i%7+1)*.43])
function scene(t){
 const slot=timeline.findIndex(a=>a.end>t), s=timeline[slot], {kind,items,title,detail,background}=s
 const elapsed=t-s.start,u=elapsed/(s.end-s.start),N=items.length,k=u*N,index=Math.min(N-1,Math.floor(k)),item=items[index],p=k-index
 const slide=ease(elapsed*5),ex=ease((s.end-t)*6),alpha=slide*ex
 const back=kind==='background'?index:background
 g.drawImage(pool['bg'+back],0,0)
 if(kind==='background'&&index>0)layer(0,0,1,0,1-ease(p*1.6),()=>picture('bg'+(index-1),800,450,W,H))
 for(const [x,y,z] of snow)dot((x+180+sin(t*.6+y)*28+t*9)%W,(y+z*28*t)%H,z,'#ffffff8c')
 const special=kind==='intro'||kind==='outro'
 if(special){
  layer(1080,465,1+.04*sin(t*3),0,1,()=>{
   picture('tree0',0,0,693,800)
   d.slots.slice(0,15).forEach(({x,y},i)=>{
    const f=ease((elapsed-i*.054)*4)
    layer((x-280)*1.23+565*(1-f),(y-325)*1.23-220*(1-f),f,.08*sin(i+t*2),1,()=>picture('orn'+i,0,0,72))
   })
  })
  layer(94,360+(1-slide)*55,1,0,slide,()=>{
   picture('logo',57,-133,112)
   label('Everpine',0,0,125,cream,'left','Georgia')
   label('冬   枝',4,112,68,gold,'left','SimSun')
   label(detail,4,213,40,cream,'left',kind==='intro'?'Microsoft YaHei':'Georgia')
   if(kind==='outro')label('daotie & Codex',5,302,24,teal,'left','Georgia')
  })
  if(kind==='outro')box(0,0,W,H,0,'rgba(3,12,25,'+(1-clamp((s.end-t)*2))+')')
  return canvas
 }
 picture('logo',116,95,58);label('Everpine',162,94,37,cream,'left','Georgia')
 label('冬 枝   /   '+String(slot).padStart(2,'0'),351,96,23,gold,'left')
 if(kind==='foreground'&&index>0){g.save();g.beginPath();g.rect(810,0,790,724);g.clip();picture('scene'+index,800,450,W,H);g.restore()}
 layer(88-75*(1-slide),0,1,0,.4+.6*alpha,()=>{
  label(title,0,224,62,cream,'left','Microsoft YaHei',685,true)
  label(detail,1,303,29,'#c7e4f6','left','Microsoft YaHei',680)
  box(1,357,64,5,3,gold)
 })
 if(kind==='choice'){
  const cols=N>5?2:1,rows=Math.ceil(N/cols),width=cols===1?640:342
  const side=slot<12?'tree2':slot<20?'paper1':slot<26?'gift4':slot<33?'house2':'piano'
  layer(1157,430+sin(t*3)*11,1,.022*sin(t*2),1,()=>picture(side,0,0,558,624))
  items.forEach(({name},i)=>{
   const a=ease((elapsed-.04*i)*6),on=i===index
   const x=89+(i%cols)*(width+14),y=411+Math.floor(i/cols)*76
   layer(x-170*(1-a),y,1,0,a,()=>{
    box(0,0,width,62,31,on?gold:'#0b233dda',on?cream:'#b6e3ff60')
    dot(34,31,9,on?dark:'#b6e3ff80')
    label(name,64,30,27,on?dark:cream,'left','Microsoft YaHei',width-84,on)
   })
  })
 }else if(kind==='ornaments'){
  const row=Math.floor(index/10),m=k-row*10
  label(d.groups[row],93,464,55,gold,'left')
  label('第 '+(row+1)+' 组   /   '+N+' 款挂件',94,535,27,cream,'left')
  label(item.name,94,633,39,teal,'left')
  picture('tree1',1110,407,646,703)
  for(let i=0;i<10;i++){
   const pos=d.slots[i],id=row*10+i
   const x=1110+(pos.x-280)*1.07,y=407+(pos.y-325)*1.07
   const startX=128+i*148
   layer(startX,802,1,0,.85,()=>picture('orn'+id,0,0,80))
   if(m>=i){
    const flight=clamp((m-i)*.98)
    layer(startX+(x-startX)*ease(flight),802+(y-802)*ease(flight)-92*sin(PI*flight),1+1.4*sin(PI*flight),.06*sin(t*5+i),1,()=>picture('orn'+id,0,0,86))
   }
  }
 }else{
  const still=['background','top','foreground','music','colors'].includes(kind)
  if(still)picture(kind==='music'?'tree5':kind==='colors'?item.key:'tree0',1110,438,622,655)
  if(kind==='top')picture(item.key,1110,164,203)
  if(kind==='foreground')picture(item.key,1358,536,272,216)
  if(kind==='music'){
   dot(1113,439,117,'#0e2032df');picture(item.key,1113,436,158)
   for(let i=0;i<35;i++){const height=22+55*Math.abs(sin(i*1.24+t*9));box(855+i*15,661-height/2,8,height,4,gold)}
  }
  if(!still){
   const dur=Math.min(.38,N*.18/(s.end-s.start)),f=ease(p/dur)
   if(index>0&&f<1)layer(1127-175*f,428,.97-.13*f,-f*.15,.7*(1-f),()=>picture(items[index-1].key,0,0,620,622))
   layer(1127+249*(1-f),423+sin(t*3)*6,.96+.04*f,.13*(1-f),.62+.38*f,()=>picture(item.key,0,0,650,630))
  }
  label(item.name,90,475,51,gold,'left','Microsoft YaHei',660,true)
  if(item.sub)label(item.sub,92,551,30,teal,'left','Microsoft YaHei',642)
  label(String(index+1).padStart(2,'0')+'   /   '+String(N).padStart(2,'0'),93,634,31,cream,'left','Georgia')
  if(item.colors)item.colors.forEach((v,i)=>{dot(117+i*73,556,28,cream);dot(117+i*73,556,25,v)})
  const spacing=Math.min(203,1340/Math.min(N,9))
  const center=clamp((k-.5-Math.min(4,(N-1)/2))/Math.max(.5,N-9))*Math.max(0,N-9)
  items.forEach((opt,i)=>{
   const x=W/2+(i-center-(Math.min(N,9)-1)/2)*spacing
   if(x<90||x>W-90)return
   const near=i===index
   layer(x,794+(near?-15:0),near?1.13:.88,0,near?1:.76,()=>{
    if(near)box(-spacing*.43,-58,spacing*.86,116,22,'#fff6dd24',gold)
    picture(opt.key,0,0,spacing*.79,104)
   })
  })
 }
 box(88,873,1424,3,1,'#ffffff48');box(88,873,1424*t/total,3,1,gold)
 return canvas
}
async function render(){
 await prepare()
 const proof=createCanvas(1600,Math.ceil(timeline.length/4)*225),c=proof.getContext('2d')
 const seen=new Set()
 for(let f=0;f<total*FPS;f++){
  const t=f/FPS,s=timeline.find(a=>t<a.end)
  seen.add(s.items[Math.floor((t-s.start)*s.items.length/(s.end-s.start))])
 }
 const count=timeline.reduce((n,s)=>n+s.items.length,0)
 if(seen.size!==count)throw Error('Insufficient frames for choices '+seen.size+'/'+count)
 timeline.forEach((s,i)=>c.drawImage(scene(s.start+(s.end-s.start)*.63),400*(i%4),Math.floor(i/4)*225,400,225))
 fs.writeFileSync('Everpine-Features.jpg',proof.toBuffer('image/jpeg',96))
 fs.writeFileSync('Everpine-Features.md','# 冬枝功能展示分镜\n\n'+timeline.map(s=>'## '+s.start+'–'+s.end+' 秒　'+s.title+'\n\n'+s.detail+'\n\n'+s.items.map(a=>[a.name,a.sub,a.colors?.join(' ')].filter(Boolean).join(' · ')).join('、')).join('\n\n')+'\n\n本片采用站内图形、礼物组件、三维模型和演示文字。独立剪辑展示外观和选择，不是操作录屏。换装按相同序号组合展示，配色为色样，拆礼方式展示动作名称与包装。设置项按功能分组，未展示全部组合或管理员选项。\n')
 console.log('Selected items',seen.size)
 if(process.argv[2]!=='render')return
 const encoder=spawn(process.env.FFMPEG||'ffmpeg',['-hide_banner','-v','error','-y','-f','rawvideo','-pix_fmt','rgba','-s',W+'x'+H,'-r',String(FPS),'-i','pipe:0','-i','score.wav','-i',pub+'lantern-walk.mp3','-filter_complex','[0:v]scale=out_color_matrix=bt709:out_range=tv,format=yuv420p[v];[1:a]aresample=48000,volume=0.82[a];[2:a]aresample=48000,volume=0.83[b];[a][b]acrossfade=d=1.5:c1=tri:c2=tri,atrim=duration='+total+',afade=t=out:st='+(total-2.5)+':d=2.5[audio]','-map','[v]','-map','[audio]','-c:v','libx264','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-preset','veryfast','-crf','17','-threads','4','-g','48','-c:a','aac','-b:a','224k','-movflags','+faststart','-metadata','title=Everpine 冬枝 · 功能展示','-metadata','artist=daotie & Codex',tmp+'features.mp4'],{stdio:['pipe','ignore','inherit'],windowsHide:true})
 const done=once(encoder,'exit')
 for(let f=0;f<total*FPS;f++){
  const data=Buffer.from(scene(f/FPS).data())
  if(!encoder.stdin.write(data))await once(encoder.stdin,'drain')
  if(f%120===0)console.log(f,'frames')
 }
 encoder.stdin.end()
 const [code]=await done
 if(code!==0)throw Error('ffmpeg exit '+code)
 fs.copyFileSync(tmp+'features.mp4','Everpine-Features.mp4')
 console.log('Finished',total*FPS)
}
render().catch(e=>{console.error(e);process.exitCode=1})
