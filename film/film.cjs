// Everpine • A first snow. Offline, deterministic animation at 30 fps.
'use strict'
const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process')
process.chdir(__dirname)
const {createCanvas,Path2D,loadImage,GlobalFonts}=require('../.runtime/film/node_modules/@napi-rs/canvas')
const publicDir='../web/public/',tmp='../.runtime/film/'
const W=1920,H=1080,FPS=30,pi=Math.PI,tau=2*pi
const {sin,cos,exp,pow,abs,sqrt}=Math
const clip=x=>Math.max(0,Math.min(x,1)),lerp=(x,y,t)=>x+(y-x)*t,unit=(a,b,t)=>clip((t-a)/(b-a)),ss=u=>u*u*(3-2*u),e=(a,b,t)=>ss(unit(a,b,t)),smo=(a,b,t)=>{let u=unit(a,b,t);return u*u*u*(10+u*(6*u-15))},out=(a,b,t)=>1-pow(1-unit(a,b,t),3),pulse=(t,p,w)=>exp(-(((t-p)/w)**2)),mod=(x,m)=>(x%m+m)%m
let seed=24122026
function rnd(){return (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296}
const range=(a,b)=>a+(b-a)*rnd(),list=(n,fn)=>Array.from({length:n},(_,i)=>fn(i))
const cov=createCanvas(W,H),ink='#07162b',milky='#fff6df',gold='#ffd589'
let g=cov.getContext('2d'),img={},time=0
function layer(w,h,draw){let c=createCanvas(w,h),prev=g; g=c.getContext('2d');draw(c);g=prev;return c}
function wrap(fn){g.save();fn();g.restore()}
function alpha(a,fn){if(a<=.0001)return;g.save();g.globalAlpha*=clip(a);fn();g.restore()}
function pose(x,y,s,r,fn){g.save();g.translate(x,y);if(r)g.rotate(r);if(s!==1)g.scale(s,s);fn();g.restore()}
function grad(x,y,u,v,st){const a=g.createLinearGradient(x,y,u,v);st.forEach((v,i)=>Array.isArray(v)?a.addColorStop(...v):a.addColorStop(i/(st.length-1),v));return a}
function fill(c,x=0,y=0,w=W,h=H){g.fillStyle=c;g.fillRect(x,y,w,h)}
function dot(x,y,r,c){if(r<=0)return;g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,tau);g.fill()}
function path2(points,c,sw=0){g.beginPath();g.moveTo(...points[0]);for(const pt of points.slice(1))g.lineTo(...pt);if(sw){g.strokeStyle=c;g.lineWidth=sw;g.stroke()}else{g.closePath();g.fillStyle=c;g.fill()}}
function ring(x,y,r,c,w=1,start=0,end=tau){g.beginPath();g.arc(x,y,r,start,end);g.strokeStyle=c;g.lineWidth=w;g.stroke()}
function buildGlow(col){return layer(192,192,()=>{let b=g.createRadialGradient(96,96,0,96,96,96);for(const [x,a] of [[0,1],[.05,.87],[.16,.5],[.32,.23],[.55,.09],[.8,.025],[1,0]])b.addColorStop(x,'rgba('+col+','+a+')');fill(b,0,0,192,192)})}
const lights=[buildGlow('255,165,45'),buildGlow('255,240,172'),buildGlow('131,205,255'),buildGlow('255,108,32')]
function glow(x,y,r,a=1,i=0,h=r){if(a<=0||r<=0)return;const old=g.globalAlpha;g.globalAlpha=old*clip(a);g.drawImage(lights[i],x-r,y-h,r*2,h*2);g.globalAlpha=old}
const starP=new Path2D('M0 -1 C.07 -.18 .11 -.1 .79 0 C.11 .1 .07 .18 0 1 C-.07 .18 -.11 .1 -.79 0 C-.11 -.1 -.07 -.18 0 -1Z')
function star(x,y,r,a=1,angle=0){if(a<=0||r<.2)return;alpha(a,()=>{glow(x,y,r*3.4,.74);pose(x,y,r,angle,()=>{g.fillStyle='#ffdc8c';g.fill(starP);g.rotate(pi/4);g.scale(.52,.52);g.fillStyle='#ffedae';g.fill(starP)});glow(x,y,r*.7,1,1);dot(x,y,r*.087,'#fffff3')})}
function print(s,x,y,size,face='SimSun',color=milky,spacing=0,center=true){
 g.font=size+'px "'+face+'"';g.textAlign='left';g.textBaseline='middle';g.fillStyle=color
 const ch=[...s],widths=ch.map(c=>g.measureText(c).width)
 let pos=x-(center?(widths.reduce((a,b)=>a+b,0)+(ch.length-1)*spacing)*.5:0)
 ch.forEach((c,i)=>{g.fillText(c,pos,y);pos+=widths[i]+spacing})
}
function type(s,x,y,size,face,color,spacing,start,lag=.082,d=.68){
 g.font=size+'px "'+face+'"';g.textAlign='center';g.textBaseline='middle'
 let chars=[...s],w=chars.map(c=>g.measureText(c).width),left=x-(w.reduce((a,b)=>a+b,0)+(w.length-1)*spacing)/2
 chars.forEach((c,i)=>{const a=out(start+lag*i,start+lag*i+d,time);alpha(a,()=>{g.fillStyle=color;g.fillText(c,left+w[i]*.5,y+(1-a)*size*.36)});left+=w[i]+spacing})
}
function shade(strength=1){alpha(strength,()=>g.drawImage(img.vig,0,0,W,H))}
function bg(k,scale=1,dx=0,dy=0){
 const a=img[k],s=Math.max(W/a.width,H/a.height)*scale
 g.drawImage(a,(W-a.width*s)/2+dx,(H-a.height*s)/2+dy,a.width*s,a.height*s)
}
const stars=list(224,()=>[rnd()*W,rnd()*H*.67,range(.7,2.4),range(0,tau)])
function sky(t,y=0){for(let [x,v,r,p] of stars){let a=(.6+.38*sin(p+t*1.76))*clip((690-v)/260);alpha(a,()=>{dot(x,v+y,r,'#faf4df');if(r>1.91)glow(x,v+y,20,.36,2)})}}
const flakes=list(605,()=>({x:range(-120,W+120),y:range(-120,H+120),z:pow(rnd(),2)*1.25+.1,p:range(0,tau),drift:range(17,45)}))
function snow(t,strength=1,yShift=0){
 let step=0
 for(const f of flakes){const {p,z}=f
 const x=mod(f.x+t*(19+z*28)+f.drift*sin(t*(.4+z*.18)+p),W+240)-120,y=mod(f.y+t*(17+62*z)+sin(p+t)*4+yShift*z,H+240)-120
 if(x< -26||x>W+26||y< -26||y>H+26)continue
 let a=strength*(.54+.19*cos(2*t+p))*(.44+.5*z)
 if(z>1.14)glow(x,y,9+19*(z-1.14)*5,.56*a,2)
 else{g.fillStyle='rgba(236,246,255,'+a+')';g.beginPath();g.arc(x,y,.4+z*2.35,0,tau);g.fill()}
 if(step++%39===0)glow(x,y,12,.34,2)
 }}
const emb=list(143,()=>[rnd(),rnd(),rnd(),rnd()*tau])
function dust(t,x,y,r,w,opacity=1){for(const [p,q,h,k] of emb){let u=mod(q+t*(.1+.05*h),1),a=sin(pi*u)*opacity*(.55+.45*sin(k+t*3)),dx=x+(p-.5)*r+cos(k+t+u)*35,dy=y-(u-.5)*w;alpha(a,()=>{dot(dx,dy,1+2*h,'#ffeaaa');if(h>.55)glow(dx,dy,19,.78)})}}
function trail(fn,f,span,width=1,fade=1){
 if(f<=0||fade<=0)return
 alpha(fade,()=>{g.lineCap='round'
 for(let i=0;i<64;i++){let u=i/64,d=span/64,start=f-span+i*d;if(start<0)continue;let [x,y]=fn(start),[xx,yy]=fn(start+d)
 path2([[x,y],[xx,yy]],'rgba(255,215,132,'+(.085+u*.88)+')',(.45+u*2.6)*width)
 if(i%2==0)glow(x,y,(16+29*u)*width,u*.46)
 }
 for(const [p,q,h,k] of emb){let u=f-span*p;if(u<0)continue;let [x,y]=fn(u),r=(3+p*47)*width*(h-.5)
 alpha((1-p)*(.6+.4*sin(k+time*5)),()=>{dot(x+r*cos(k),y+r*sin(k),(.75+q*2.35)*width,'#fff0bb');if(q>.81)glow(x+r*cos(k),y+r*sin(k),18,.77)})}
 let [x,y]=fn(f);star(x,y,width*29,1,.17*sin(time));glow(x,y,94*width,.68);glow(x,y,135*width,.49,1,9)})}
function rule(x,y,f,width=140){alpha(f,()=>{for(const z of [-1,1])path2([[x+z*16,y],[x+z*(18+width*f),y]],grad(x,y,x+z*width,y,['#ffd594','#e6b57000']),1.65);star(x,y,14,1,time*.14)})}
function caption(x,y,headline,line,from,to,size=81){
 alpha(1-e(to-.65,to,time),()=>{
 rule(x,y-105,e(from,from+.96,time),177)
 type(headline,x,y,size,'SimSun',milky,7,from+.08,.087,.82)
 alpha(e(from+.68,from+1.57,time),()=>print(line,x,y+105+(1-e(from+.68,from+1.57,time))*16,46,'KaiTi','#ffdfaa',3))
 })}
function opening(t){
 bg('aurora',1.125-t*.013,47-t*7,4*t-23)
 fill(grad(0,40,0,H,['#020f23a6','#08183248','#04152834']));sky(t)
 const pn=u=>[lerp(-85,960,1-(1-u)**1.85)+280*sin(u*pi*1.55)*sin(pi*u),58+219*u+sin(pi*u)*105-128*sin(2*pi*u)]
 let f=smo(-.38,2.74,t)
 trail(pn,f,.32,1.34,1-e(2.46,3.55,t))
 alpha(e(1.76,2.77,t),()=>{star(960,277,46+6*sin(3*t),1,.25*sin(t));glow(960,277,205,.24);dust(t,960,295,448,315,.65)})
 alpha(1-e(4.82,5.63,t),()=>{
 type('下雪了。',1002,454,119,'KaiTi',milky,15,.78,.26,1)
 type('你最想告诉谁？',979,613,66,'SimSun','#ffe8bb',9,2.23,.097,.87)
 alpha(e(.35,1.45,t),()=>print('EVERPINE',960,817,39,'Georgia','#fff0c8',14))
 })
 shade(.72)
}
function fir(x,y,h,opacity=1){
 alpha(opacity,()=>g.drawImage(img.bough,x-h/2,y-h,h,h))
}
function seal(x,y,size){
 pose(x,y,size/100,0,()=>g.drawImage(img.wax,-111,-110,222,222))
}
function waxArt(){
 return layer(444,444,()=>{
 pose(222,221,2,0,()=>{
 let rim=list(96,i=>{let u=i*tau/96,r=94+3*sin(u*8)+2*sin(u*5)+1.2*cos(u*13);return [r*cos(u),r*sin(u)]})
 pose(0,6,1,0,()=>path2(rim,'#70221b'));path2(rim,grad(-54,-92,67,84,['#ff9676','#aa1f1b','#831510','#ec6440']))
 dot(0,0,84,grad(-56,-86,51,78,['#8b160d','#cb3121','#b42218','#e54b2b']))
 ring(0,0,84,'#ffb075',2);ring(0,0,76,'#7c1c18',3);ring(0,0,69,'#fdac5c',1.4)
 for(let i=0;i<40;i++)dot(cos(i*pi/20)*73,sin(i*pi/20)*73,1.4,'#ffcb78')
 const tree=new Path2D('M0 -40 Q-12 -20 -24 -15 L-13 -15 Q-20 -2 -32 4 L-19 4 Q-27 17 -43 24 Q-25 30 -5 24 L-5 41 L5 41 L5 24 Q25 30 43 24 Q27 17 19 4 L32 4 Q20 -2 13 -15 L24 -15 Q12 -20 0 -40Z')
 g.fillStyle=grad(-36,-55,25,40,['#ffe8aa','#fff2c2','#f9ae56','#ffe39b']);g.fill(tree);star(0,-46,13)
 })})
}
function envelope(t,fold,insert,stamp,note=true){
 const w=337,b=202,project=(x,y,z=0)=>{let a=.16*cos(t*.85)+.32*(1-e(5.3,6.83,t))+.4*e(11.04,12,t),d=.11+.06*sin(t)
 let X=x*cos(a)+z*sin(a),Z=z*cos(a)-x*sin(a),Y=y*cos(d)-Z*sin(d),s=2050/(2050-y*sin(d)-Z*cos(d));return [X*s,Y*s]}
 let poly=(pts,fill,sw=0)=>path2(pts.map(q=>project(...q)),fill,sw)
 let A=[-w,-b],B=[w,-b],C=[w,b],D=[-w,b]
 const tip=(q=1)=>[0,-b-244*q*cos(pi*fold),244*q*sin(pi*fold)]
 const flap=()=>{poly([A,B,tip()],grad(0,-b,0,tip()[1],fold<.50?['#a86337','#e0aa63','#f7cc85']:['#fff8dd','#ffeabd','#ffda98']));poly([[-319,-b+5],[0,tip(.944)[1],tip(.944)[2]],[319,-b+5]],'#b78444',2)}
 if(fold<.5)flap()
 poly([A,B,C,D],grad(0,-b,0,b,['#c49157','#814e32']))
 if(note&&insert<.99){
  g.save();g.beginPath();g.rect(-360,-490,720,663);g.clip()
  let yy=lerp(-426,-38,insert),xx=-294
  pose(0,yy,1,0,()=>{
   fill(grad(-300,0,280,300,['#ffedc5','#fff9de','#fbe6b9']),xx,0,588,350)
   g.strokeStyle='#cfa861';g.lineWidth=1.5;g.strokeRect(-279,14,558,321)
   path2([[-240,126],[240,126]],'#a3733138',1.5);path2([[-240,207],[240,207]],'#a3733138',1.5)
   for(let [i,line] of ['下一场雪，','一起去小镇看吧。'].entries()){
    wrap(()=>{g.beginPath();g.rect(-243,45+82*i,520*unit(6.16+i*.68,6.98+i*.90,time),90);g.clip();print(line,-223,92+82*i,52,'KaiTi','#473124',5,false)})}
   star(225,66,21)
  });g.restore()
 }
 poly([A,[15,45],D],grad(-w,-b,-29,112,['#fff0c9','#f2ca89']))
 poly([B,[-15,45],C],grad(w,-b,29,112,['#ffe8b9','#d7995c']))
 poly([D,[-16,-47],[16,-47],C], '#bd864b')
 poly([D,[-16,-42],[16,-42],C],grad(0,-40,0,b,['#f9d595','#ffedc7']))
 poly([A,B,C,D,A],'#ffe7ae',2)
 if(fold>=.5){poly([A,B,[0,tip()[1]+10,tip()[2]]],'#67391b33');flap()}
 if(note){alpha(.22,()=>{g.drawImage(img.grain,-309,-179,618,358)})}
 if(stamp>0){let s=74*stamp,[x,y]=project(0,33,8);glow(x,y,s*2,.24,3);seal(x,y,s)}
}
function post(t){
 bg('post',1.31,-40+7*t,116)
 fill(grad(0,0,W,H,['#04101bea','#07172a9c','#061327e8']))
 sky(t);glow(956,531,768,.28,2);dust(t,960,483,1640,820)
 for(let i=0;i<13;i++){let k=i*1.77;glow(985+871*cos(k+t*.076),530+421*sin(k+t*.082),118+60*sin(k),.20+.13*cos(k+t),i%3)}
 shade()
}
function fly(t){
 let at=out(5.02,6.72,t),push=smo(10.73,13.07,t)
 let fold=smo(9.6,10.51,t),ins=smo(8.87,9.82,t)
 let stamp=(out(10.49,10.73,t)+.12*sin(14*(t-10.74))*pulse(t,10.82,.15))
 let s=(.63+.37*at+.14*e(6.3,10.61,t))*(1-push)+.104*push
 let xx=960+(1-at)*393+push*315+sin(pi*push)*325,yy=lerp(933,651,at)-100*ins+sin(t*1.92)*8*(1-push)+push*14-119*sin(pi*push)
 let r=lerp(.42,-.07,at)+.045*sin(t*1.25)-.48*sin(push*pi)+.041*push
 alpha(e(5.13,5.97,t),()=>{glow(xx,yy,s*527,.19);pose(xx,yy,s,r,()=>envelope(t,fold,ins,clip(stamp),true));glow(xx,yy+22,415*s,.62*pulse(t,10.73,.19),1)})
 if(t>10.7&&t<12.54)burst(960,581,t-10.7,358,1)
}
function burst(x,y,t,r,a){if(t<0||t>1.85)return;for(let [p,q,z,k] of emb){let u=t/(1+z*.8),f=1-(1-clip(u))**3,X=x+cos(k)*f*p*r,Y=y+sin(k)*f*p*r+t*t*33
 alpha(a*(1-e(.09,1,u)),()=>{dot(X,Y,(1+q*2.3)*(1-.6*clip(u)),'#fff0b8');if(z>.44)glow(X,Y,23,.87)})}}

// The baubles have individual hinges and a moving specular highlight.
const beads=[[.45,.21,24,1],[.585,.239,28,2],[.367,.351,31,0],[.675,.354,33,1],[.475,.416,29,2],[.273,.478,36,1],[.605,.513,35,0],[.755,.54,31,2],[.304,.65,36,0],[.516,.687,37,1],[.708,.69,33,0],[.165,.754,34,2],[.354,.81,33,2],[.62,.851,32,1],[.826,.802,39,1]]
const materials=[['#fff8dd','#ff8965','#d4271a','#71112a','#ffc46b'],['#fffceb','#ffe5a0','#d98931','#904224','#ffc764'],['#d5fffc','#64cece','#147c8c','#0c344b','#b6cba3']]
function bauble(x,y,r,u,id,t){
 let k=out(0,.41,t);if(k<=0)return
 pose(x,y-r*.61,k,.6*sin(t*5.7+u*.37)*exp(-t*1.35)+.06*sin(time*2.5+u),()=>{
  path2([[0,0],[0,r]],'#efd38c',1.8)
  fill(grad(-8,0,9,0,['#965422','#fff599','#aa6622']),-r*.25,r*.78,r*.5,r*.31)
  g.translate(0,r*2)
  const light=g.createRadialGradient(-r*(.32+.15*sin(t)),.38*-r,0,0,0,r)
  materials[id].forEach((col,j)=>light.addColorStop([0,.23,.55,.89,1][j],col))
  dot(0,0,r,light);ring(0,0,r,'#ffd688',1.5)
  ring(0,0,r*.84,'#fff9c9b0',1.7,.34,1.8)
  star(-r*.34,-r*.4,9+4*sin(4*t),.96)
  glow(0,0,r*4,.51*pulse(t,.32,.27))
 })
}
function pine(t){
 let k=1-e(11.25,15.46,t)
 bg('solstice',1.09+.16*k,-52-100*k,-45)
 fill(grad(0,0,1900,400,['#05142eeb','#051632b5','#02153132']))
 sky(t)
 let h=893+222*k+9*cos(t),x=1361-75*k,y=982+103*k
 glow(x,y,905,.86,2,122);glow(x,y-406,738,.18)
 fir(x,y,h)
 for(let i=0;i<beads.length;i++){
  const [u,v,r,material]=beads[i],q=t-12.13-(14-i)*.103
  bauble(x+(u-.5)*h,y-h+h*v,r*h/932,i,material,q)
 }
 const pts=u=>[x+(.396-.32*u)*h*sin(2.82*tau*u-2.14),y-h*(.134+.828*u)+31*cos(2.82*tau*u-2.14)]
 let p=smo(12.13,15.09,t)
 for(let i=0;i<74;i++){let u=i/74,[X,Y]=pts(u);if(p<u)break
 const a=e(u,u+.06,p)
 glow(X,Y,47,a*(.55+.33*cos(t*3+i)))
 dot(X,Y,4.35*a,'#fff9b7')
 }
 trail(pts,p,.134,1.22,e(12.13,12.76,t)*(1-e(14.79,15.22,t)))
 let sy=y-h+19
 star(x,sy,62+26*pulse(t,15,.29)+3*sin(5*t),e(14.27,14.95,t),.22*sin(2*t))
 glow(x,sy,260,.59*e(14.14,15,t))
 if(t>14.48)burst(x,sy,t-14.48,298,.92)
 dust(t,x,y-h*.51,h,h,.5);shade(.59)
 caption(518,495,'把祝福挂上树','等约好的那天，一起拆开',12.15,17.87,87)
 if(t>13.07){
  const k=t-13.07,a=.23*sin(k*5.4)*exp(-k*1.03)+.042*sin(2*k)
  const xx=1275+(x-1361)*.84*e(13.07,15,t),yy=565+(y-982)*.44*e(13.07,15,t)
  pose(xx,yy-67,1,a,()=>{path2([[0,0],[0,59]],'#fbeaa7',2);pose(0,67,.104,-.009,()=>envelope(13.07,1,1,1,false))})
 }
}
function clock(t){
 bg('capsule',1.072-.039*unit(17.2,24.3,t),-85+3*(t-18),0)
 fill(grad(0,0,W,0,['#050f2196','#06142884','#0b1c320c']))
 sky(t)
 const r=277+18*cos((t-18)*.53),X=533,Y=466
 const turn=out(17.6,20.5,t),reveal=e(17.63,18.96,t)
 alpha(reveal,()=>pose(X,Y,1,0,()=>{
  glow(0,0,520,.17,2)
  for(let k=0;k<3;k++)ring(0,0,r-10*k,'#ffdc9cca',k===0?2.7:1.55,-pi/2,-pi/2+(tau-.0001)*turn)
  for(let i=0;i<60;i++){
   let ang=i*pi/30
   alpha(e(i/60,i/60+.07,turn*1.1),()=>pose(0,0,1,ang,()=>{
    const py=-r+22
    path2([[0,py],[0,py+(i%5===0?19:7)]],i%5?'#ffcd79aa':'#ffdfaa',i%5?1.7:3)
    if(i%15===0)star(0,py+33,12,.85)
   }))
  }
  for(const [ang,len] of [[-1.11+smo(18.08,21.85,t)*1.11,r*.55],[-.65+smo(18.18,21.85,t)*(.65+tau),r*.73]]){
    pose(0,0,1,ang,()=>{path2([[-4,27],[-6,-len*.66],[0,-len],[6,-len*.66],[4,27]],'#ffdd94');star(0,-len,11)})
  }
  dot(0,0,13,'#eca951');dot(0,0,7,'#fff9d1')
  let u=(t-18)*.92
  for(let j=0;j<3;j++){let a=u+tau*j/3;star((r-5)*cos(a),(r-5)*sin(a),21+6*sin(3*u+j),1,a)}
  glow(0,-r*.57,346,.67*pulse(t,21.94,.37));star(0,-r*.66,78,pulse(t,21.98,.37))
 }))
 const bx=1568-4*(t-18)
 for(const [x,y,z] of [[-75,481,0],[22,409,1],[74,731,2]]){glow(bx+x,y,132,.46+.32*sin(t*3+z));star(bx+x,y,24+13*cos(t*3+z),.91,.2*sin(t))}
 glow(1822,627,226,.57+.14*sin(t*4));dust(t,1566,558,557,914,.65)
 const f=unit(21.3,23.98,t)
 trail(v=>[506+1051*v,288-(156*sin(pi*v))+213*v+50*sin(tau*v)],ss(f),.33,1.08,e(21.56,22.07,t)*(1-e(23.36,23.98,t)))
 shade(.71)
 alpha(1-e(23.02,23.89,t),()=>{
 type('时间胶囊',X,855,73,'SimSun',milky,10,18.49)
 type('给未来的自己，留一封信',X,952,47,'KaiTi','#ffdeb1',3,19.1,.07)})
}
const hamlet=[
 {i:3,x:254,y:845,h:343,win:[[.46,.60],[.72,.59]],chim:[.665,.135]},
 {i:1,x:792,y:785,h:429,win:[[.52,.42],[.34,.77],[.69,.77]],chim:null},
 {i:2,x:1322,y:847,h:388,win:[[.26,.66],[.63,.65],[.74,.71]],chim:[.356,.126]},
 {i:0,x:1020,y:933,h:459,win:[[.253,.72],[.48,.5],[.70,.5],[.575,.494],[.735,.728]],chim:[.317,.14]},
 {i:3,x:1665,y:975,h:461,win:[[.43,.625],[.72,.615]],chim:[.666,.13]},
 {i:0,x:510,y:961,h:495,win:[[.26,.72],[.48,.5],[.70,.5],[.59,.48],[.736,.728]],chim:[.315,.138]}
]
function home(a,i,t,par){
 let {h,y}=a,x=a.x+par*(.38+(y-780)/160)
 let light=e(24.07+i*.48,24.86+i*.48,t),flicker=.87+.1*sin(t*3+i)+.05*sin(t*6)
 glow(x,y,h*.64,.6,2,h*.138)
 const X=x-h/2,Y=y-h
 if(a.chim){for(let j=0;j<17;j++){
 let p=mod(t*.424+j/17,1),xp=X+h*a.chim[0]-p*p*101+12*sin(7*p+t)*p,yp=Y+h*a.chim[1]-p*181
 glow(xp,yp,15+79*p,.235*pow(1-p,.52),2,42+p*33)
 }}
 g.drawImage(img.house[a.i],X,Y,h,h)
 alpha((1-light)*.83,()=>g.drawImage(img.night[a.i],X,Y,h,h))
 for(const [u,v] of a.win){const x=X+h*u,y=Y+h*v;glow(x,y,h*.28,light*.65*flicker);glow(x,y,h*.099,light*.47*flicker,1)}
 glow(x,y-21,h*.44,.65*light,0,h*.113)
}
function visitors(t,par){
 const meet=smo(24.28,28.78,t)
 for(const dir of [-1,1]){
  const x=975+dir*(47+(1-meet)*307)+par*1.14,y=999+dir*6-26*meet
  walker(x,y,dir,meet,t)
 }
 glow(975+par*1.14,946,205,e(27.5,28.87,t)*.45)
 star(975+par*1.14,823,24+14*pulse(t,28.52,.16),e(27.81,28.54,t),t*.24)
}
function walker(x,y,dir,f,t){
 const step=f*8*pi
 pose(x,y,1,0,()=>{g.scale(-dir,1)
  g.fillStyle='#06132c69';g.beginPath();g.ellipse(6,0,54,10,.02,0,tau);g.fill()
  const bob=-4*Math.abs(sin(step))
  const jacket=dir===-1?['#751f2b','#be3433','#ff754b']:['#154458','#148582','#5ed6b3']
  const fabric=grad(-19,0,21,0,jacket)
  g.lineCap='round'
  for(let i of [-1,1])path2([[i*8,-29],[i*(9+6*sin(step)),-6],[i*(9+6*sin(step))+6,-6]],'#201a2a',11)
  g.translate(0,bob)
  g.beginPath();g.moveTo(-14,-63);g.quadraticCurveTo(-27,-34,-23,-23);g.quadraticCurveTo(0,-16,23,-23);g.quadraticCurveTo(21,-47,13,-63);g.fillStyle=fabric;g.fill()
  path2([[13,-53],[21,-34-22*e(.83,1,f)],[26,-34-27*e(.83,1,f)]],jacket[2],11)
  dot(26,-34-27*e(.83,1,f),6,'#ffe9b5')
  dot(3,-76,22,'#1c1c2a');dot(11,-74,15,'#f9c988')
  dot(19,-76,2,'#26202b')
  g.beginPath();g.arc(-1,-82,26,pi,2*pi);g.fillStyle=fabric;g.fill()
  path2([[-25,-83],[24,-85]],'#fff0d6',9)
  dot(-5,-110,8,'#fff0d6')
  path2([[-15,-61],[-40,-51+4*sin(5*t)],[-53,-55+3*cos(t*5)]],'#e8ab57',9)
  path2([[-18,-61],[17,-60]],'#fff2cc',11)
  path2([[-15,-54],[-21,-34]],jacket[0],12)
  dot(-21,-32,7,'#ffc177')
 }) }

function town(t){
 let p=unit(23.2,30.7,t),par=119*(.54-p),q=.925+(.071*(1-p))
 bg('harbor',1.09+.05*q,47-97*p,-103+12*p)
 fill(grad(0,0,0,H,['#020f22ac','#08203a2f','#9fcdde40']))
 sky(t,31)
 pose(960,752,q,0,()=>{
  g.translate(-960,-779)
  const trees=[[13,826,562],[228,807,493],[622,791,477],[1210,788,422],[1555,809,493],[1843,819,588],[1803,834,331]]
  for(let [x,y,h] of trees)fir(x+par*.7,y,h,.86)
  home(hamlet[0],0,t,par);home(hamlet[1],1,t,par);home(hamlet[2],2,t,par)
  fir(110+par*1.25,929,573);fir(1446+par*1.36,940,371)
  home(hamlet[3],3,t,par);home(hamlet[4],4,t,par);home(hamlet[5],5,t,par)
  fir(755+par*1.72,981,282);fir(1945+par*2,1111,923);fir(-72+par*2,1162,1027)
  const fn=u=>[84+par+(1799*u),688-177*sin(u*pi)+55*sin(tau*u*2.33)-194*u]
  const f=smo(24.15,28.28,t)
  trail(fn,f,.21,1.24,e(24.09,24.56,t)*(1-e(27.29,28.25,t)))
  for(const z of [-1,1]){const xx=961+z*(920+20*cos(t))+par*1.7;glow(xx,862,300,.39)}
 })
 fill(grad(0,842,0,H,['#07244700','#06193388']))
 visitors(t,par);shade(.81)
 alpha(1-e(29.08,29.89,t),()=>{
  type('冬日小镇的灯亮了',960,131,81,'SimSun',milky,8,24.45,.097,1)
  type('说好一起看雪的你，也到了。',960,234,43,'KaiTi','#ffe6ba',4,25.19,.065)
 })
}
function end(t){
 bg('aurora',1.095-.032*unit(29,36,t),-30+6*(t-30),0)
 fill(grad(0,0,0,H,['#031027a6','#051a32de','#03142be8']))
 sky(t)
 let u=smo(29.44,31.72,t)
 const fn=v=>[960+1046*pow(1-v,1.3)*cos(v*5.3),240+468*pow(1-v,1.47)*(1.12+sin(7*v))]
 trail(fn,u,.19,1.1,1-e(31.19,31.83,t));dust(t,960,511,1643,959,.38)
 alpha(e(30.03,31.32,t),()=>{
 let z=160+25*(1-u)
 glow(960,242,380,.24+.19*pulse(t,31.45,.45));g.drawImage(img.logo,960-z/2,251-z/2,z,z)
 star(960,194,41,.79*pulse(t,31.64,.55))
 })
 type('Everpine',960,462,169,'Baskerville Old Face',milky,4,30.26,.074,1.12)
 const a=e(30.99,32.09,t)
 alpha(a,()=>{for(const z of [-1,1])path2([[960+z*104,636],[960+z*(114+224*a),636]],grad(960,636,960+z*342,636,['#ffdf9a','#ffdf9a00']),1.7);print('冬枝',960,635,72,'Brush',gold,9)})
 type('把祝福挂在冬枝上',960,758,49,'SimSun','#fff6e2',8,31.34,.086,.81)
 alpha(e(31.94,32.94,t),()=>print('everpine.daott.com',960,854,38,'Georgia','#ffdeac',2))
 alpha(e(32.12,33.1,t),()=>{
 print('联合创作',798,965,29,'Microsoft YaHei','#ccdae3',4)
 print('daotie & Codex',1054,965,36,'Georgia','#e2e8ec',1.4)
 })
 shade(.55)
}

const work=createCanvas(W,H)
function shot(t){
 time=t;g=cov.getContext('2d');g.imageSmoothingEnabled=true;g.imageSmoothingQuality='medium'
 fill(ink)
 const scenes=[opening,post,pine,clock,town,end],cuts=[[4.79,6.04],[11.03,12.41],[17.31,18.64],[23.36,24.76],[29.24,30.73]]
 let i=0;while(i<5&&t>=cuts[i][1])i++
 scenes[i](t)
 if(i<5&&t>=cuts[i][0]){
  let a=e(...cuts[i],t);g=work.getContext('2d');g.imageSmoothingEnabled=true;g.imageSmoothingQuality='medium'
  fill(ink);scenes[i+1](t);g=cov.getContext('2d')
  alpha(a,()=>g.drawImage(work,0,0))
  const x=lerp(-490,2380,a);glow(x,555,1020,.14*sin(pi*a),2,1268)
 }
 if(t>=5.02&&t<=13.07)fly(t)
 snow(t,1-.8*(e(5,6.3,t)-e(11.04,12.22,t))-.67*(e(17,18.49,t)-e(23.22,24.87,t))-.56*e(29.8,31.12,t))
 if(t<.78)alpha(1-e(-.15,.78,t),()=>fill('#030e20'))
 if(t>35.48)alpha(.39*e(35.48,36,t),()=>fill('#030e20'))
 return cov
}
async function prepare(){
 GlobalFonts.registerFromPath(publicDir+'brush.woff2','Brush')
 for(const k of ['aurora','post','solstice','capsule','harbor','chalet','bough'])img[k]=await loadImage(publicDir+k+'.webp')
 img.logo=await loadImage(Buffer.from(fs.readFileSync(publicDir+'pine.svg','utf8').replace('<svg ','<svg width="512" height="512" ')))
 img.vig=layer(800,450,()=>{
  g.translate(400,225);g.scale(1,.66)
  let a=g.createRadialGradient(0,0,148,0,0,552);a.addColorStop(0,'#00081600');a.addColorStop(.59,'#00071b30');a.addColorStop(1,'#000918af');fill(a,-400,-400,800,800)
 })
 img.wax=waxArt();img.grain=layer(618,358,()=>{for(let i=0;i<16542;i++)fill(i%2?'#ffffff82':'#83512f64',rnd()*618,rnd()*358,rnd()*1.7+.3,.83)})
 img.house=list(4,i=>layer(624,624,()=>{g.drawImage(img.chalet,627*(i%2)+1,627*Math.floor(i/2)+1,624,624,0,0,624,624)}))
 img.night=img.house.map(h=>layer(624,624,()=>{g.drawImage(h,0,0);g.globalCompositeOperation='source-atop';fill('#0a2245bb',0,0,624,624);g.globalCompositeOperation='source-over'}))
}
const save=(pic,name,q=94)=>fs.writeFileSync(name,pic.toBuffer('image/jpeg',q))
async function main(){
 await prepare()
 if(process.argv[2]==='render'){
  const exe=process.env.FFMPEG||tmp+'node_modules/@ffmpeg-installer/win32-x64/ffmpeg.exe'
  const out=tmp+'master.mp4'
  const child=spawn(exe,['-v','warning','-hide_banner','-y','-f','rawvideo','-pixel_format','rgba','-video_size','1920x1080','-framerate',String(FPS),'-i','pipe:0','-i','score.wav','-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-c:v','libx264','-preset','veryfast','-threads','4','-crf','16','-profile:v','high','-level','4.1','-g','60','-c:a','aac','-b:a','256k','-ar','48000','-movflags','+faststart','-metadata','title=Everpine 冬枝 · 下一场雪','-metadata','artist=daotie & Codex','-metadata','comment=everpine.daott.com',out],{stdio:['pipe','ignore','inherit'],windowsHide:true})
  const done=new Promise((res,rej)=>{child.on('error',rej);child.on('close',code=>code===0?res():rej(new Error('Encoder exited '+code)))})
  let start=Date.now()
  for(let f=0;f<36*FPS;f++){
   shot(f/FPS)
   let buf=Buffer.from(cov.data())
   if(!child.stdin.write(buf))await require('node:events').once(child.stdin,'drain')
   if(f%90===0)console.log(f,'frames',(Date.now()-start)/1000,'s',Math.round(process.memoryUsage().rss/1048576),'MB')
  }
  child.stdin.end();await done
  fs.copyFileSync(out,'Everpine-First-Snow.mp4')
  console.log('Finished',fs.statSync(out).size)
 }else if(process.argv[2]==='cover'){
  const t=time=16.14
  const c=caption
  caption=()=>{}
  pine(t)
  caption=c
  snow(t,.84)
  fill(grad(0,0,1000,0,['#0211244a','#06173100']))
  g.drawImage(img.logo,464,189,115,115)
  print('Everpine',520,394,100,'Baskerville Old Face',milky,3.8)
  rule(520,505,1,206)
  print('下一场雪',520,643,131,'KaiTi',milky,12)
  print('冬 枝   ·   官 方 宣 传 片',520,802,35,'SimSun','#ffe0ac',2.4)
  save(cov,'Everpine-Cover.jpg',97)
 }else if(process.argv[2]==='stills'){
  for(const s of process.argv.slice(3))save(shot(+s),tmp+'shot-'+s+'.jpg',96)
 }else{
  const keys=[3.85,7.93,9.56,10.01,10.34,10.85,12.76,13.16,16.3,20.78,22.94,24.97,26.83,28.83,31.1,34.38]
  let sheet=createCanvas(1920,1080),c=sheet.getContext('2d');c.imageSmoothingQuality='high'
  keys.forEach((v,i)=>c.drawImage(shot(v),i%4*480,270*Math.floor(i/4),480,270))
  save(sheet,tmp+'contact.jpg')
  console.log('Proofs generated.',process.memoryUsage().rss/1e6)
 }
}
main().catch(e=>{console.error(e);process.exit(1)})

