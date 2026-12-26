// Everpine • A letter for Christmas Eve. Offline, deterministic animation at 30 fps.
'use strict'
const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process')
process.chdir(__dirname)
const {createCanvas,Path2D,loadImage,GlobalFonts}=require('../.runtime/film/node_modules/@napi-rs/canvas')
const publicDir='../web/public/',assets='../.runtime/film/'
const eve=process.argv.includes('--eve')
const tmp=eve?'../.runtime/film-transition/':assets
fs.mkdirSync(tmp,{recursive:true})
const release=eve?'Everpine-Eve':'Everpine-Launch'
const inkFace=eve?'Everpine Brush':'KaiTi'
let frame3D
async function renderAt(t){
 const f=Math.round(t*FPS)
 if(eve && (f<=97 || (f>=312&&f<=366) || (f>=819&&f<=960))){
  frame3D=await loadImage(fs.readFileSync(assets+'eve/'+f+'.png'))
 }else frame3D=undefined
 return shot(t)
}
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
function burst(x,y,t,r,a){if(t<0||t>1.85)return;for(let [p,q,z,k] of emb){let u=t/(1+z*.8),f=1-(1-clip(u))**3,X=x+cos(k)*f*p*r,Y=y+sin(k)*f*p*r+t*t*33
 alpha(a*(1-e(.09,1,u)),()=>{dot(X,Y,(1+q*2.3)*(1-.6*clip(u)),'#fff0b8');if(z>.44)glow(X,Y,23,.87)})}}

// The baubles have individual hinges and a moving specular highlight.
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
  type('在冬日小镇碰面',960,131,81,'SimSun',milky,8,24.45,.097,1)
  type('一起逛小屋，围炉添柴',960,234,43,'KaiTi','#ffe6ba',4,25.19,.065)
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
 alpha(a,()=>{for(const z of [-1,1])path2([[960+z*104,636],[960+z*(114+224*a),636]],grad(960,636,960+z*342,636,['#ffdf9a','#ffdf9a00']),1.7);print('冬枝',960,635,eve?97:72,eve?inkFace:'Brush',gold,9)})
 type('把祝福挂在冬枝上',960,758,eve?61:49,eve?'STXingkai':'SimSun','#fff6e2',8,31.34,.086,.81)
 alpha(e(31.94,32.94,t),()=>print('everpine.daott.com',960,854,38,'Georgia','#ffdeac',2))
 alpha(e(32.12,33.1,t),()=>{
 print('daotie & Codex',960,965,29,'Georgia','#e2e8ec',1.4)
 })
 shade(.55)
}


// Product visuals are rendered directly from the site's artwork, not screenshots.
const {buildSync}=require('../web/node_modules/esbuild')
const base=path.resolve('../web/src')
buildSync({stdin:{contents:['tree','art','stationery'].map(s=>"export * from './"+s+"'").join('\n'),resolveDir:base,loader:'ts'},bundle:true,format:'cjs',platform:'node',outfile:tmp+'launch-options.cjs'})
const designs=require(tmp+'launch-options.cjs')
const treeIDs=[3,14,5,9,0]
const ornamentIDs=[0,5,10,15,12,16,19,28,40,44,31,9,1,6,25,11,45,46,23]
const palette=[5,2,7,0]
async function sprites(){
 const sharp=require('../web/node_modules/sharp')
 async function art(name,svg,width){
  img[name]=await loadImage(await sharp(Buffer.from(svg),{density:180}).resize(width).png().toBuffer())
 }
 for(const i of treeIDs)await art('tree'+i,designs.treeArt(i,0),890)
 for(const i of ornamentIDs)await art('orn'+i,designs.ornament(i),374)
}
function sprite(key,x,y,w) {
 const p=img[key],h=w*p.height/p.width
 g.drawImage(p,x-w/2,y-h/2,w,h)
}
function lineText(str,x,y,size,face='Microsoft YaHei',color=milky,center=true){
 g.font=size+'px "'+face+'"';g.textAlign=center?'center':'left';g.textBaseline='middle';g.fillStyle=color;g.fillText(str,x,y)
}
function lead(x,y,title,sub,from,to,key){
 const a=out(from,from+.5,time)*(1-e(to-.4,to,time))
 alpha(a,()=>pose(x,y+(1-a)*33,1,0,()=>{
  print(key,0,-106,28,'Georgia',gold,5)
  rule(0,-59,a,101)
  lineText(title,0,37,eve?98:84,inkFace)
  alpha(e(from+.17,from+.65,time),()=>lineText(sub,0,145,38,'Microsoft YaHei','#ffe7b9'))
 }))
}
function sceneBase(k,t,reverse=false){
 bg(k,1.10+.024*sin(t*.4),-21+39*cos(t*.27),0)
 fill(grad(reverse?W:0,10,reverse?0:W,20,['#041127f2','#031532cd','#06183c44']))
 sky(t);shade(.46)
}
function snowDome(t){
 bg('aurora',1.14-.019*t,8*t-28,0)
 fill(grad(0,0,W,H,['#061125ef','#0511268c','#0a1f3787']))
 sky(t)
 const x=1353,y=547,r=502
 glow(x,892,686,.68,2,146)
 glow(x,y,804,.3,2)
 const rim=g.createRadialGradient(x,y,302,x,y,r)
 for(const [k,col] of [[0,'#def4ff00'],[.65,'#d7f0ff08'],[.95,'#d5eaff38'],[1,'#e1f7ff14']])rim.addColorStop(k,col)
 dot(x,y,r,rim)
 g.drawImage(frame3D,x-r+22,y-r+8,r*2-44,r*2-44)
 ring(x,y,r,'#c9eeff65',1.5)
 ring(x,y,r-12,'#dcf7ff77',4.2,3.54,4.14)
 ring(x,y,r-17,'#dcf7ff55',2.2,3.73,3.99)
 ring(x,y,r-9,'#def6ff88',3.3,5.63,6.09)
 dust(t,x,y,702,735,.31)
 const intro=1-e(2.42,3.04,t)
 alpha(intro,()=>{
  const fn=v=>[89+v*747,326-91*sin(pi*v)+12*sin(tau*v)]
  trail(fn,smo(-.1,1.35,t),.28,.82,1-e(.94,1.55,t))
  type('Everpine',458,472,157,'Baskerville Old Face',milky,3,.04,.05,.79)
  type('冬枝',458,630,117,inkFace,gold,9,.36,.15,.65)
  type('种一棵树，收朋友的来信',458,777,42,'Microsoft YaHei',milky,2,.75,.031,.51)
 })
 shade(.48)
}
function coldOpen(t){
 if(eve)return snowDome(t)
 bg('aurora',1.14-.019*t,8*t-28,0)
 fill(grad(0,0,0,H,['#020f2396','#08183248','#04152834']));sky(t)
 const fn=v=>[960-1050*(1-v)+172*sin(2*pi*v),259-182*sin(2*pi*v)+177*sin(pi*v)]
 trail(fn,smo(-.4,1.47,t),.31,1.18,1-e(1.33,1.8,t))
 star(960,259,43+6*sin(3*t),e(1.17,1.58,t),.18*sin(t))
 type('Everpine',960,450,172,'Baskerville Old Face',milky,3,.04,.05,.83)
 type('冬枝',960,628,84,'Brush',gold,13,.44,.11,.73)
 type('种一棵树，收朋友的来信',960,784,46,'Microsoft YaHei',milky,3,.8,.034,.51)
 shade(.53)
}
function plant(t){
 sceneBase('solstice',t)
 const k=treeIDs.reduce((v,_,i)=>v+(i?e(3.49+.53*(i-1),3.93+.53*(i-1),t):0),0)
 const move=smo(5.96,6.83,t)
 const x=1364-38*move,y=511-49*move
 glow(x,915-91*move,635,.8,2,112)
 treeIDs.forEach((id,i)=>{
  const d=i-k,amp=clip(1-Math.abs(d))
  if(amp<.01)return
  const w=(632+49*amp)*(1-.18*move)
  alpha(amp,()=>pose(x+d*325,y+18*(1-amp),1,.122*d,()=>{
   sprite('tree'+id,0,0,w)
  }))
 })
 alpha(1-move,()=>treeIDs.forEach((id,i)=>{
  const xx=1068+i*147,v=clip(1-abs(i-k))
  dot(xx,961,49+5*v,'#0c2036cf')
  ring(xx,961,49+5*v,v>.5?gold:'#a6c1d068',v>.5?3:1.2)
  sprite('tree'+id,xx,960,69+7*v)
 }))
 lead(505,456,'挑一棵圣诞树','24 款树形，灯光和雪景随你搭',2.93,6.06,'THE TREE')
 lead(505,410,'邀请朋友来写信','分享链接，或送出一张邀请海报',6.06,9.1,'INVITATION')
 alpha(move,()=>{
  print('12 . 24',x,845,60,'Georgia',gold,5)
  lineText('平安夜   20:00   拆信',x,927,37)
  const v=e(7.23,7.53,t)
  pose(505,720,1-.06*pulse(t,7.36,.1),0,()=>{
   g.beginPath();g.roundRect(-153,-49,306,98,49);g.fillStyle=v>.5?'#b7edda':'#ffe1a3';g.fill()
   lineText(v>.5?'已复制链接':'复制链接',0,0,39,'Microsoft YaHei',ink)
  })
  const fly=v=>[644+1364*v,720+54*sin(v*2*pi)-563*v]
  trail(fly,smo(7.27,8.94,t),.23,1.35)
 })
}
function charms(t){
 post(t)
 const u=out(8.7,eve?9.88:9.73,t),lock=smo(10,11.31,t)
 const path=v=>[960+v*250,500+v*v*18]
 const k=lerp(2,18,smo(eve?8.23:8.65,eve?10.82:11.4,t))
 const reveal=eve?e(10.47,10.99,t):0
 for(let i=0;i<ornamentIDs.length;i++){
  const d=i-k;if(abs(d)>5)continue
  let [x,y]=path(d)
  const f=exp(-d*d*2)
  alpha((.67+.33*f)*u*(1-reveal*(i===18?1:.76)),()=>pose(x,y+(1-u)*201,1,.086*sin(t*4+i),()=>{
   glow(0,0,192,.28+.36*f)
   sprite('orn'+ornamentIDs[i],0,0,164+128*f)
  }))
 }
 if(reveal>0&&t<=joins[2].from)alpha(reveal,()=>{
  const size=320+243*reveal
  glow(960,533,388,.44)
  g.drawImage(frame3D,960-size/2,491-size/2,size,size)
 })
 alpha(lock,()=>{
  star(eve?1196:1164,410,40*lock)
  print('热可可',960,eve?827:763,eve?73:57,inkFace,gold,5)
 })
 if(eve){
  lineText('挑一枚挂件',960,128,92,inkFace)
  lineText('100 款挂件可选',960,227,38,'Microsoft YaHei',gold)
 }else{
  print('100',960,134,74,'Georgia',gold,5)
  lineText('款挂件，总有一款像你',960,240,54,'KaiTi')
 }
 rule(960,917,1,155)
}
function stationery(t,i,writing,read){
 const p=designs.STATIONERY_THEMES[i]
 fill(grad(-326,-368,318,336,[p.paper,p.paperAlt]),-326,-368,652,736)
 g.strokeStyle=p.trim;g.lineWidth=2;g.strokeRect(-302,-344,604,688)
 pose(217,-246,2.85,0,()=>{g.strokeStyle=p.ink;g.lineWidth=1.3;g.stroke(new Path2D(p.mark))})
 lineText('DEC  24',-248,-257,43,'Georgia',p.ink,false)
 print('EVERPINE',-245,-200,20,'Georgia',p.ink,5,false)
 let st=['平安夜，','钟楼下见！','给你留了杯热可可。']
 for(let [j,s] of st.entries()){
  let y=-81+j*104
  alpha(.4,()=>path2([[-240,y+40],[239,y+40]],p.trim,1))
  const n=read?s.length:Math.floor(clip((writing-j*.33)*3.34)*(s.length+.1))
  if(eve){
   const u=read?s.length:clip((writing-j*.314)*2.87)*(s.length+.01)
   for(let h=0;h<s.length;h++){
    const a=clip(u-h)
    if(a<=0)continue
    pose(-239+h*54,y+2.6*sin(h*2.15+j),1,.039*cos(h*1.52+j),()=>{
     if(a<1){g.beginPath();g.rect(-5,-41,66*a,82);g.clip()}
     lineText(s[h],0,0,54,'STXingkai',p.bodyColor,false)
    })
   }
  }else lineText(s.slice(0,n),-241,y,49,'KaiTi',p.bodyColor,false)
 }
 if(!eve||read||t>=joins[2].to)sprite('orn23',206,248,112)
}
function writing(t){
 post(t)
 const choice=eve?clip((t-12.14)/1.35)*3:clip((t-11.82)/1.52)*3.99
 const index=Math.floor(choice)
 const i=palette[index]
 const next=eve?e(.16,.88,choice-index):0
 const u=smo(15.15,15.92,t)
 const v=smo(15.7,16.28,t)
 const x=1347-100*u
 lead(505,445,'写给朋友的信','选一张信纸，写字、画画或录音',11.91,16.64,'THE LETTER')
 alpha(e(12.04,12.58,t)*(1-u),()=>palette.forEach((id,j)=>{
  let p=designs.STATIONERY_THEMES[id],cx=316+j*124
  dot(cx,749,38,p.paper);ring(cx,749,38,p.trim,2)
  if(!eve&&id===i)ring(cx,749,50,gold,2.6)
  if(eve&&j===3)ring(316+(index+next)*124,749,50,gold,2.6)
 }))
 const a=e(11.76,12.44,t)
 pose(x,544+83*u+(1-a)*280,1-.42*u,.036*sin(t)+.06,()=>{
  alpha(1-u,()=>{
   const words=unit(eve?13.44:13.13,15.09,t)
   stationery(t,i,words,false)
   if(next>0)alpha(next,()=>stationery(t,palette[index+1],words,false))
  })
 })
 if(!eve||t<=joins[3].from)alpha(u,()=>pose(x,581-45*v,.74+.25*u,-.061,()=>envelope(8.8,v,1,e(16.22,16.43,t),false)))
 burst(x,561,t-16.26,336,.83)
}
function branch(t){
 sceneBase('solstice',t)
 const s=1-.08*e(16.6,20.87,t)
 const x=1342,y=550
 glow(x,972,678,.58,2,113)
 sprite('tree0',x,y,814*s)
 const at=[[0,-195],[-104,-94],[102,-80],[-147,28],[129,21],[-192,160],[42,154],[200,152],[-72,216]]
 const ids=[46,1,5,11,19,15,6,31,10]
 at.forEach(([ax,ay],i)=>{
  let a=out(16.65+i*.096,17.1+i*.096,t)
  pose(x+ax*s,y+ay*s-34,1,.15*sin(t*3+i),()=>alpha(a,()=>{
   path2([[0,0],[0,38]],gold,2)
   sprite('orn'+ids[i],0,47,94*a)
  }))
 })
 const a=smo(eve?16.44:16.75,18.55,t)
 const arc=eve
  ?parcel
  :v=>[32+(x-32)*v,719-193*v-361*sin(pi*v)]
 if(!eve||(t>=joins[3].to&&t<=joins[4].from)){
  trail(arc,a,.22,1.1,1-e(18.45,18.86,t))
  const [xx,yy]=arc(a)
  pose(xx,yy-67,1,.18*sin(5.8*(t-18.5))*exp(-Math.max(t-18.5,0)),()=>{
   alpha(a,()=>path2([[0,0],[0,61]],gold,2))
   glow(0,72,223,.74)
   sprite('orn23',0,72,204-76*a)
  })
 }
 burst(x,526,t-18.55,359,.92)
 lead(486,454,'把祝福挂上树','私密信的正文在本机加密',16.65,20.85,'PRIVATE WISH')
 if(eve){
  const u=e(17.37,18.19,t)*(1-e(20.3,20.86,t))
  alpha(u,()=>pose(486,728+22*(1-u),.95+.05*u,0,()=>{
   g.strokeStyle='#e7c787';g.lineWidth=2;g.beginPath();g.roundRect(-155,-45,310,90,45);g.stroke()
   const locked=e(17.88,18.62,t)
   g.strokeStyle='#ffdc8a';g.lineWidth=5;g.lineCap='round'
   g.beginPath();g.arc(-94,-10-7*(1-locked),14,pi,2*pi);g.lineTo(-80,-5);g.stroke()
   g.beginPath();g.roundRect(-116,-6,44,31,7);g.fillStyle=gold;g.fill()
   dot(-94,7,4,ink);fill(ink,-96,8,4,10)
   lineText('私密信',29,0,37,'Microsoft YaHei',milky)
  }))
 }
}
function waitForIt(t){
 sceneBase('harbor',t)
 const x=1318,y=527
 const a=e(20.65,21.53,t)
 const sec=Math.max(0,Math.ceil(23.39-t))
 lead(478,444,'到了约定的时间','平安夜   ·   12 月 24 日',20.84,24.26,'CHRISTMAS EVE')
 for(let j=0;j<60;j++){
  const angle=tau*j/60
  alpha(e(j/60,j/60+.07,a*1.1),()=>pose(x,y,1,angle,()=>path2([[0,-321],[0,-321+(j%5?11:35)]],gold,j%5?1.7:3.3)))
 }
 ring(x,y,346,gold,2.7,-pi/2,-pi/2+(tau-.0001)*a)
 const sweep=-pi/2+tau*smo(20.65,23.39,t)
 star(x+346*cos(sweep),y+346*sin(sweep),43,.91)
 if(!eve||t>=joins[4].to)sprite('orn23',x,y-133,141)
 alpha(eve?e(20.85,21.27,t):1,()=>{
  lineText(sec?'19:59:5'+(10-sec):'20:00:00',x,y+34,99,'Georgia',milky)
  lineText(sec?'等待拆信':'可以拆信了',x,y+157,42,'Microsoft YaHei',gold)
 })
 burst(x,y,t-23.39,626,.91)
}
function openLetter(t){
 post(t)
 const a=smo(24.1,24.74,t),b=smo(24.54,25.29,t)
 const x=945+97*(1-b)
 if(!eve||t>=joins[5].to)alpha(1-b,()=>pose(x,595+407*b,.96-.11*b,.07,()=>envelope(8.8,1-a,1,1-e(24.1,24.46,t),false)))
 alpha(b,()=>pose(960,541+105*(1-b),.64+.47*b+.012*(t-25),-.038+.009*cos(t),()=>stationery(t,0,1,true)))
 dust(t,960,533,1410,886,.25)
}
function snowTown(t){
 if(eve){
  bg('aurora',1.13,29-18*(t-27.46),0)
  fill(grad(0,0,0,H,['#00152dbf','#00152d61','#072035ce']))
  sky(t)
  glow(960,831,1008,.8,2,168)
  g.drawImage(frame3D,0,0)
  const enter=e(27.86,28.46,t)*(1-e(29.52,30.12,t))
  alpha(enter,()=>{
   fill(grad(0,0,746,0,['#041226ed',[.67,'#05142adc'],'#09173300']),0,0,750,H)
   lineText('冬日小镇',304,414+(1-enter)*25,90,inkFace)
   rule(303,501,enter,144)
   lineText('开启同屏，和朋友碰面',307,577,38,'Microsoft YaHei',gold)
  })
  shade(.45)
  return
 }
 const local=23.79+(t-27.46)*1.48
 time=local;town(local);time=t
}
function signoff(t){
 const local=29.55+(t-31.75)*1.57
 time=local;end(local);time=t
}
const work=createCanvas(W,H)
const shots=[coldOpen,plant,charms,writing,branch,waitForIt,openLetter,snowTown,signoff]
const cuts=[3,9,11.94,16.6,20.83,24.06,27.56,31.76]
// Work in seconds so the score and the 3D camera continue through the edit.
// The 3D plates include handles through frame 97, 366 and 960 respectively.
const joins=[
 {from:2.40,to:3.23,shape:'iris'},
 {from:8.51,to:9.41,shape:'pan'},
 {from:11.43,to:12.48,shape:'cup'},
 {from:16.30,to:17.32,shape:'stamp'},
 {from:20.33,to:21.33,shape:'clock'},
 {from:23.72,to:24.48,shape:'open'},
 {from:27.31,to:28.30,shape:'page'},
 {from:30.98,to:32.0,shape:'snow'}
]
const snowfall=[.7,.58,.35,.21,.65,.36,.19,.91,.39]
const cupFlight=v=>[960+578*v,491+313*v-158*sin(pi*v)]
const parcel=v=>[1247+95*v+300*sin(pi*v),536-10*v-321*sin(pi*v)]
function carry(shape,t,k){
 if(shape==='cup'){
  const [x,y]=cupFlight(k),width=lerp(563,179,k),flat=e(.42,.79,k)
  glow(x,y,lerp(388,105,k),.44)
  if(frame3D&&flat<1)alpha(1-flat,()=>g.drawImage(frame3D,x-width/2,y-width/2,width,width))
  alpha(flat,()=>sprite('orn23',x,y,lerp(174,112,k)))
  star(x+72,y-54,18*sin(pi*k))
 }
 if(shape==='stamp'){
  const v=smo(16.44,18.55,t),[x,y]=parcel(v)
  const seal=e(16.22,16.43,t),fold=e(16.49,17.19,t)
  trail(parcel,v,.22,1.1)
  alpha(1-e(.45,1,fold),()=>pose(x,y,.99-.79*fold,-.061+.47*sin(pi*fold),()=>envelope(8.8,1,1,seal,false)))
  alpha(e(.4,1,fold),()=>pose(x,y-67,1,.18*sin(5.8*(t-18.5)),()=>{
   glow(0,72,223,.74)
   sprite('orn23',0,72,204-76*v)
  }))
 }
 if(shape==='clock'){
  const x=lerp(1342,1318,k),y=lerp(531,394,k)
  glow(x,y,223,.74*(1-k))
  sprite('orn23',x,y,128+13*k)
 }
 if(shape==='open'){
  const rise=e(23.89,24.44,t)
  pose(lerp(1318,1042,rise),lerp(527,595,rise)-85*sin(pi*rise),.96*rise,.07+.22*(1-rise),
   ()=>envelope(8.8,1-smo(24.1,24.74,t),1,1-e(24.1,24.46,t),false))
 }
}
// A soft traveling matte keeps neighbouring titles on separate sides of the cut.
function blend(shape,u){
 const k=ss(u)
 g=work.getContext('2d')
 if(shape==='iris'||shape==='pan'||shape==='page'){
  wrap(()=>{
   g.globalCompositeOperation='destination-in'
   if(shape==='iris'){
    const r=lerp(-490,1530,k)
    const m=g.createRadialGradient(1353,547,0,1353,547,2100)
    m.addColorStop(clip(r/2100),'#ffffff')
    m.addColorStop(clip((r+500)/2100),'#ffffff00')
    if(r<0)g.globalAlpha*=e(-490,0,r)
    fill(m)
   }else{
    const x=lerp(W+690,-650,u)
    const slant=shape==='page'?-120:180
    fill(grad(x-375,540,x+375,540+slant,['#ffffff00','#ffffff']))
   }
  })
 }
 g=cov.getContext('2d')
 if(shape==='iris'||shape==='pan'||shape==='page')g.drawImage(work,0,0)
 else alpha(k,()=>g.drawImage(work,0,0))
 if(shape==='pan'||shape==='page'){
  const x=lerp(W+690,-650,u)
  glow(x,545,815,.31*sin(pi*u),shape==='page'?1:2,1790)
 }
 if(shape==='snow'){
  for(const [p,q,h] of emb.slice(0,32)){
   const x=p*2380-440+510*k,y=q*1490-470+360*k
   glow(x,y,110+h*301,.28*sin(pi*u),2)
  }
 }
}
function eveShot(t){
 const i=joins.findIndex(j=>j.to>t)
 const at=i<0?shots.length-1:i
 const join=joins[at]
 const u=join?unit(join.from,join.to,t):0
 const k=ss(u)
 shots[at](t)
 if(u>0){
  g=work.getContext('2d');g.imageSmoothingQuality='medium'
  fill(ink);shots[at+1](t)
  blend(join.shape,u)
  carry(join.shape,t,k)
 }
 snow(t,lerp(snowfall[at],snowfall[at+1]??snowfall[at],k))
}

function shot(t){
 time=t;g=cov.getContext('2d');g.imageSmoothingQuality='medium';fill(ink)
 if(eve)eveShot(t)
 else legacyShot(t)
 if(t<.51)alpha(1-e(-.15,.51,t),()=>fill('#030e20'))
 if(t>35.48)alpha(.47*e(35.48,36,t),()=>fill('#030e20'))
 return cov
}
function legacyShot(t){
 let i=0
 while(i<cuts.length && t>cuts[i]+.23)i++
 shots[i](t)
 if(i<cuts.length && t>cuts[i]-.23){
  const k=e(cuts[i]-.23,cuts[i]+.23,t)
  g=work.getContext('2d');g.imageSmoothingQuality='medium';fill(ink);shots[i+1](t)
  g=cov.getContext('2d')
  alpha(k,()=>g.drawImage(work,0,0));glow(lerp(-490,2380,k),555,880,.17*sin(pi*k),2,1268)
 }
 snow(t,snowfall[i])
}

async function prepare(){
 GlobalFonts.registerFromPath(publicDir+'brush.woff2','Brush')
 if(eve){
  const path='../web/node_modules/@fontsource/ma-shan-zheng/files/ma-shan-zheng-chinese-simplified-400-normal.woff'
  if(!GlobalFonts.registerFromPath(path,inkFace)||!GlobalFonts.has('STXingkai'))throw Error('Missing brush or letter font')
 }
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
 await prepare();await sprites()
 if(eve&&process.argv[2]==='edits'){
  const sheet=createCanvas(1440,1296),c=sheet.getContext('2d')
  c.imageSmoothingQuality='high'
  for(const [row,{from,to}] of joins.entries()){
   for(let col=0;col<5;col++)c.drawImage(await renderAt(lerp(from,to,col/4)),col*288,row*162,288,162)
  }
  save(sheet,tmp+'cuts.jpg')
  return
 }
 if(process.argv[2]==='render'){
  const exe=process.env.FFMPEG||'ffmpeg'
  const out=tmp+(eve?'eve.mp4':'launch.mp4')
  const child=spawn(exe,['-v','warning','-hide_banner','-y','-f','rawvideo','-pixel_format','rgba','-video_size','1920x1080','-framerate',String(FPS),'-i','pipe:0','-i','score.wav','-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-c:v','libx264','-preset','veryfast','-threads','4','-crf','16','-profile:v','high','-level','4.1','-g','60','-c:a','aac','-b:a','256k','-ar','48000','-movflags','+faststart','-metadata',eve?'title=Everpine 冬枝 · 钟楼下见':'title=Everpine 冬枝 · 平安夜的来信','-metadata','artist=daotie & Codex','-metadata','comment=everpine.daott.com',out],{stdio:['pipe','ignore','inherit'],windowsHide:true})
  const done=new Promise((res,rej)=>{child.on('error',rej);child.on('close',code=>code===0?res():rej(new Error('Encoder exited '+code)))})
  let start=Date.now()
  for(let f=0;f<36*FPS;f++){
   await renderAt(f/FPS)
   let buf=Buffer.from(cov.data())
   if(!child.stdin.write(buf))await require('node:events').once(child.stdin,'drain')
   if(f%90===0)console.log(f,'frames',(Date.now()-start)/1000,'s',Math.round(process.memoryUsage().rss/1048576),'MB')
  }
  child.stdin.end();await done
  fs.copyFileSync(out,release+'.mp4')
  console.log('Finished',fs.statSync(out).size)
 }else {
  const keys=[1.96,3.46,4.52,5.53,7.02,8.37,9.97,11.48,12.53,14.98,16.37,19.73,23.73,26.39,30.52,34.48]
  let sheet=createCanvas(1920,1080),c=sheet.getContext('2d');c.imageSmoothingQuality='high'
  if(eve)keys.splice(0,keys.length,1.96,3.55,4.52,5.74,7.23,9.97,11.46,12.53,15.08,16.36,19.73,23.73,26.39,28.74,31.35,34.48)
  for(const [i,v] of keys.entries()){
   const pic=await renderAt(v)
   c.drawImage(pic,i%4*480,270*Math.floor(i/4),480,270)
   if(eve)save(pic,tmp+'proof-'+i+'.jpg')
  }
  save(sheet,release+'.jpg')
  console.log('Proofs generated.',process.memoryUsage().rss/1e6)
 }
}
main().catch(e=>{console.error(e);process.exit(1)})