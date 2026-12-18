import {art, path, line, dot, oval, g, bow, sparkle} from './art'
import {topperArt} from './forests'

type TreeSpec=[string,string,string,string,string,number,number,number]
export const trees:TreeSpec[]=[
  // name, silhouette, root shadow, foliage, lit edge, snow, finial, spread
  ['初雪冷杉','fir','#103c44','#247467','#70bf9d',.85,30,1],
  ['薄荷云松','puff','#347675','#7fcaba','#c6f7da',1,31,1.04],
  ['圣诞常青','pine','#0f3234','#176044','#56aa67',.14,50,.98],
  ['冰晶之塔','prism','#1b4073','#4d99c9','#bcefff',.66,9,.95],
  ['莓果奶霜','puff','#7b3e65','#d07b9a','#ffcabc',.77,40,1],
  ['北极星','ribbon','#18325d','#437c9c','#85e5ef',0,30,.94],
  ['金叶颂歌','leaf','#77432e','#c47c36','#ffe196',.05,46,1],
  ['月下蓝杉','fir','#172f5d','#346795','#74c4d4',.52,31,.92],
  ['纸折森林','paper','#274853','#609887','#b5dba5',0,48,1.01],
  ['紫藤星雨','leaf','#483d79','#8676bd','#e2bdf9',.28,38,.97],
  ['糖果旋舞','ribbon','#883658','#e66b79','#ffdcbd',.6,3,1.04],
  ['山野青柏','pine','#203e31','#456739','#a9bb67',.27,16,1.06],
  ['白桦雪影','fir','#365074','#799db5','#e8fbff',1,9,1.04],
  ['琥珀晶簇','prism','#953636','#ec7549','#ffde7f',0,33,1],
  ['樱花团子','puff','#80496c','#c291b4','#ffdfdf',.22,47,.93],
  ['夜航灯塔','paper','#172c53','#455f98','#9aaee8',.4,46,.95],
  ['海盐泡沫','leaf','#075061','#219d9f','#97efe2',.55,17,1.04],
  ['红丝绒','pine','#572541','#a6334f','#e5796e',.42,50,.93],
  ['极光螺旋','ribbon','#203554','#327881','#73f5b5',.12,32,.98],
  ['雪原木屋','paper','#66423a','#9f7654','#efd4ac',.83,45,1.04],
  ['霜雾蓝柏','pine','#15344b','#3e7494','#c0f1ff',.71,31,1.02],
  ['糖渍橙花','puff','#793827','#cc6940','#ffd681',.38,46,.99],
  ['雾紫丝带','ribbon','#403150','#8b70ac','#fee0ff',.26,32,.97],
  ['松露金叶','leaf','#2d3634','#58704e','#ffc476',.4,50,1.05]
]
export const scenes=['冬港','极光','暮霞','雪镇']
export const lamps=['暖金','冰蓝','彩灯','熄灯','莓粉','薄荷','月紫']
export const slots=Array.from({length:6},(_,i)=>Array.from({length:i+1},(_,j)=>({
  x:280+(j-i/2)*(i<3?81:76), y:148+i*73-Math.pow((j-i/2)/3,2)*21+Math.sin(2*j+i)*4
}))).flat()
const svg=(s:string)=>'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 560 650" width="560" height="650" stroke-linejoin="round" stroke-linecap="round">'+s+'</svg>'
export const asImage=(s:string)=>'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(s)
const cream='#fff8d9'
const grad=(id:string,colors:string[],radial=false,angle=false)=>{
  const tag=radial?'radialGradient':'linearGradient'
  return '<'+tag+' id="'+id+'" '+(radial?'':angle?'x2="1" y2="0"':'x2="0" y2="1"')+'>'+
    colors.map((c,i)=>'<stop offset="'+(i/(colors.length-1))+'" stop-color="'+c+'"/>').join('')+'</'+tag+'>'
}
const fade=(opacity:number,s:string)=>'<g opacity="'+opacity.toFixed(2)+'">'+s+'</g>'
const at=(x:number,y:number,s:string)=>g('translate('+x.toFixed(1)+' '+y.toFixed(1)+')',s)
const scale=(size:number,s:string)=>g('scale('+size+')',s)
const seq=(count:number,fn:(i:number)=>string)=>Array.from({length:count},(_,i)=>fn(i)).join('')
const lights=[['#ffcf57','#ffdf81'],['#aeffff','#a7ccff'],['#ff7770','#ffea7e','#8af6bd','#aaceff','#f4adff'],[],['#ff839c','#ffe2d6','#e35f80'],['#87fbd1','#dbfff1','#86d9ec'],['#c4a4ff','#ffe8ba','#f3c9ff']]
const halo=(id:string,color:string)=>grad(id,['#fffef3',color+'bc',color+'49',color+'00'],true)
// A single reusable sprite keeps the snow line inexpensive on dense pines.
const drift='<g id="drift">'+
  path('M-18 0Q-17-7-11-7Q-6-15 4-10Q17-11 19-2Q20 5 14 5Q10 13 5 8Q-3 14-7 6Q-17 8-18 0','url(#frost)')+
  path('M-16-1Q-15-7-9-6Q-5-13 4-9Q13-10 16-5Q8-6 3-2Q-3 1-9-1Q-14 1-16-1','#fffefa')+'</g>'
type Canopy={body:string,crown:string,gifts:string}
const cache=new Map<string,Canopy>()
export function treeArt(index:number,light:number,small=false,topper:number|null=null,stage:0|1|2|3|4=4) {
  // Reuse the large branch geometry across every topper option and growth stage.
  const {body,crown,gifts}=canopy(trees[index]?index:0,lights[light]?light:0,small,stage)
  const custom=topper===null?'':topperArt(topper)
  const crownScale=stage===0?.55:stage===1?.74:stage===2?.88:1
  const crownY=stage===0?112:stage===1?86:stage===2?68:57
  const peak=stage===0
    ? at(280,crownY,oval(0,0,46,34,'url(#glow)')+path('M0-24C-12-8-14 8 0 18C14 8 12-8 0-24Z','url(#bough)','#fff5cf',1.8)+sparkle(0,-20,9,cream))
    : custom
      ? at(280,crownY,scale(crownScale,oval(0,0,77,56,'url(#glow)')+custom))
      : stage<3
        ? at(280,crownY,scale(crownScale,at(-280,-57,crown)))
        : crown
  return svg(body+peak+gifts)
}
function canopy(index:number,light:number,small:boolean,stage:0|1|2|3|4):Canopy {
  const key=index+'/'+light+'/'+small+'/'+stage
  if(cache.has(key)) return cache.get(key)!
  let seed=335+index*97
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  const [_,shape,dark,mid,edge,snow,top,baseSpread]=trees[index]
  // Distinct botanical silhouette evolution across growth stages (beyond simple scaling).
  // The display already scales around the roots. Keep even the youngest
  // branches wide enough to support the outermost fixed wish positions.
  const stageSpread=[0.84,0.87,0.91,0.96,1][stage]
  const spread=baseSpread*stageSpread
  const boughRows=stage===0?[0,1,2,3,4]:[0,1,2,3,4,5]
  const rowY=(i:number)=>stage===0?184+i*84:158+i*73+(stage===1?16-i*3:0)
  const snowFactor=stage===0?.35:stage===1?.62:stage===2?.82:1
  const defs='<defs>'+grad('fir',[dark,mid,mid,edge])+grad('shade',[mid,dark])+grad('bough',[mid,edge])+grad('frost',['#fbffff','#dfedff','#9ec7e3'])+
    drift+(lights[light]??[]).map((c,i)=>halo('lamp'+i,c)).join('')+
    grad('glow',[light===1?'#cefaffcc':'#ffda8bcc',light===1?'#86dfff30':'#f2c27b30','#f3bf5d00'],true)+
    grad('rim',[edge+'aa',edge+'00',dark+'22',dark+'88'],false,true)+
    grad('gold',['#fff9c6','#ffe48a','#ed9a37'])+grad('bark',['#492f38','#ab6951','#804239','#412f3c'],false,true)+
    grad('ground',['#1528469c','#27377140','#2c497500'],true)+'</defs>'
  const trunkSlim=g('translate(280 0) scale('+[.52,.68,.8,.92,1][stage]+' 1)',
    path('M-26 466H24C20 532 24 582 36 592L57 605Q34 607 19 603Q12 612-2 613L-9 606Q-29 611-56 605L-34 591Q-20 572-26 466','url(#bark)')+
    line('M-17 523Q-11 579-29 598M9 532Q6 576 21 600M-1 567Q-7 582-3 605M19 558Q21 582 30 593','#45243099',3)+
    line('M-11 559Q-11 582-19 593M1 585L4 604M12 559Q11 572 16 582','#f1b37399',2)+
    path('M-24 514H22L23 574Q-3 564-24 580Z','#29203355'))
  const base=oval(278,609,Math.round(280*stageSpread),39,'url(#ground)')+
    trunkSlim+
    (stage>=1?path('M180 607Q209 591 233 598Q247 585 268 600Q298 594 316 601Q365 585 392 611Q275 628 180 607','url(#frost)'):
      path('M226 607Q252 595 278 601Q306 594 332 608Q278 618 226 607','url(#frost)'))
  // Layered branches. Each row has its own scallops, cast shadow and drift of snow.
  function bough(row:number) {
    const width=(77+row*(stage===0?44:34.4))*spread
    const profile = (index%3===0 ? 1+.115*Math.sin(row*1.6) : index%3===1 ? 1.12-.025*row : .92+.026*row)
    const w=index===0 ? Math.round(width) : Math.min(265,Math.round(width*profile)), h=row===0?(stage===0?82:105):141, y=rowY(row)
    const n=shape==='pine'?9+row*4:shape==='puff'?5+2*row:7+row*2
    const half=2*w/n
    const tilt=Math.sin(index*4+row*1.9)
    const ridge=(x:number)=>Math.round(17-37*(x/w)**2+tilt*6*x/w+3*Math.sin(x/19+row))
    const spine='M0 '+(-h)+' Q'+(-w*.42)+' -58 '+(-w)+' -20 '
    let tips='',sprays='',frost='',details=''
    const botanical=['fir','pine','leaf','puff'].includes(shape)
    for(let j=0;botanical && j<n;j++){
      const x=Math.round(-w+half*j), next=Math.round(-w+half*(j+1)), m=(x+next)/2, d=16+Math.round(rand()*17)
      const v=ridge(m), off=Math.round(m/w*13)
      const tipX=m+off, tipY=v+d
      const round=shape==='puff'||shape==='fir'
      const tip=round?'Q'+(tipX+off)+' '+Math.round(v+d*(shape==='puff'?2:1.65))+' '+next+' '+ridge(next):'L'+tipX+' '+tipY+' '+next+' '+ridge(next)
      tips+=tip+' '
      const len=42+Math.floor(rand()*29)
      const sx=Math.round(m*.69), sy=v-len
      const leaf='M'+sx+' '+sy+'Q'+(m-off)+' '+v+' '+x+' '+ridge(x)+tip+' Q'+(m-off*2)+' '+(v-7)+' '+sx+' '+sy
      sprays+=fade(.25+rand()*.6,path(leaf,j%3?'url(#bough)':mid))
      if(shape==='leaf') {
        sprays+=g('translate('+m+' '+(v-10)+') rotate('+(-off*3)+')',path('M0 -53Q-29 0 0 40Q29 0 0-53','url(#bough)')+line('M0-16V26',mid,2))
      }
      if(!small && shape!=='leaf'){
        // Curved midrib and paired needle cuts, following the fan of each spray.
        const vein=shape==='puff'?'M-10 4Q-8 12 0 13':
          'M0-19Q-1 0 0 13M0 0L-6-9M0 5L6-5M0 9L-5 3'
        details+=g('translate('+tipX+' '+(v+2)+') rotate('+(-off*3)+')',
          line(vein,dark+'60',1.6)+line('M2-13Q1-3 2 1M-7-4L-4 1',edge+'a0',1.4))
      }
      if(rand()<snow*snowFactor || (snow*snowFactor>.4 && (j===0||j===n-1))){
        const depth=(.45+snow*snowFactor*.55)*(.63+rand()*.8)
        frost+=at(m+off*.5,v-7+rand()*14,g('rotate('+(-off*1.25)+') scale('+(half/32).toFixed(2)+' '+depth.toFixed(2)+')',
          oval(0,6,17,7,dark+'59')+'<use href="#drift"/>'))
      }
    }
    const skirt=spine+tips+'Q'+Math.round(w*.42)+' -58 0 '+(-h)+'Z'
    let body=botanical?at(0,10,path(skirt,dark+'b5'))+path(skirt,'url(#fir)')+sprays+
      path(skirt,'url(#rim)')+details+frost:''
    if(shape==='prism'||shape==='paper'){
      const peak='M0 '+(-h)
      body=path(peak+'L-'+w+' 4L0 44L'+w+' 4Z','url(#fir)')+path(peak+'L0 44L'+w+' 4','url(#shade)')+
        path(peak+'L-'+w+' 4L-'+Math.round(w*.38)+' 6Z',edge)+
        path('M-'+w+' 4L0 44L'+w+' 4L0 18Z',snow>.3?'url(#frost)':edge)
      if(shape==='prism') body+=seq(8,j=>{
        const x=Math.round((j-4)*w/4), next=Math.round(x+w/4)
        const point='L'+((x+next)/2)+' '+(ridge(x)+37)
        return path(peak+'L'+x+' '+ridge(x)+point+'L'+next+' '+ridge(next)+'Z',['url(#bough)',mid,'url(#shade)',snow?'url(#frost)':edge][j%4])+
          path(peak+point+'L'+next+' '+ridge(next)+'Z',dark+'55')+line(peak+point,'#fffefa70',1.2)
      })
      else if(!small) body+=line('M-'+w+' 4L0 30L'+w+' 4','#fff9dba0',1.6)+
        path(peak+'L0 18L-'+Math.round(w*.38)+' 6Z','#ffffff23')
    }
    if(shape==='ribbon'){
      body=g('scale('+(w/230)+' 1)',path('M0-103Q-94-82-228-23Q-260 18 -25 38Q170 60 233 5Q246-26 0-103','url(#shade)')+
        line('M-225-22Q-94-82 0-103',edge,3)+
        path('M-232 -13Q-72 46 140-62Q220-39 233 5C173 60-190 74-232-13','url(#fir)')+
        line('M-229 -8C-183 55 159 33 221-8',snow>.4?cream:edge,6)+line('M-212 9C-111 60 124 43 209 16',dark,2)+
        line('M-195 6Q-58 47 148-53','#fff8de80',3))
    }
    if(snow>.34 && ['pine','fir','puff'].includes(shape)){
      for(const side of [-1,1]){
        const ridgeSnow=g('scale('+side+' 1)',path('M'+(-w)+' -17Q'+(-w-14)+' -22 '+(-w+5)+' -35Q'+Math.round(-w*.72)+' -48 '+Math.round(-w*.53)+' -74Q'+Math.round(-w*.41)+' -84 '+Math.round(-w*.4)+' -70Q'+Math.round(-w*.48)+' -55 '+Math.round(-w*.55)+' -55Q'+Math.round(-w*.63)+' -32 '+Math.round(-w*.76)+' -36Q'+Math.round(-w*.88)+' -13 '+(-w)+' -17','url(#frost)'))
        body+=at(0,side*tilt*5,ridgeSnow)
      }
    }
    return at(280,y,body)
  }

  let festoon=''
  const lightTiers=stage===0?2:stage===1?3:stage===2?4:stage===3?5:6
  if(light!==3)for(let i=0;i<lightTiers;i++){
    const rowIdx=stage===0?i+2:stage===1?i+1:i
    const w=(57+rowIdx*(stage===0?43:34))*spread, y=rowY(rowIdx)-26
    const curve=(t:number)=>Math.round(y+Math.sin(Math.PI*t)*(24+rowIdx*2)+((rowIdx%2?1:-1)*(t-.5)*22))
    const wire='M'+Math.round(280-w)+' '+curve(0)+'Q280 '+(2*curve(.5)-y)+' '+Math.round(280+w)+' '+curve(1)
    festoon+=line(wire,'#35263788',3)+line(wire,light===1?'#d1f6ff':'#ffdb92',1.25)
    const count=Math.max(4,Math.round(w/(stage<=1?15:11)))
    for(let j=0;j<=count;j++){
      const x=Math.round(280-w+2*w*j/count), py=curve(j/count)
      const colors=lights[light], bulb=(j+rowIdx)%colors.length
      festoon+=at(x,py,line('M0 0V5','#89532e',2)+dot(0,6,14+(j*3+rowIdx)%8,'url(#lamp'+bulb+')')+
        dot(0,6,4.2,colors[bulb])+dot(0,5.5,2.7,'#fffff1')+(!small && j%5===1?sparkle(0,6,8,'#fffef1'):''))
    }
  }
  const crown=at(280,57,oval(0,0,77,56,'url(#glow)')+seq(12,k=>g('rotate('+k*30+')',fade(.7,line('M0 -39V-'+(k%2?47:53),'#ffe497',1.7))))+
    (top===30?path('M0-42L12-14L43-10L20 11L26 41L0 26L-26 41L-20 11L-43-10L-12-14Z','url(#gold)',cream,2.6)+
    path('M0-39V1L-12-13L-39-10L-20 10L0 1L-25 38L0 25V1L25 38L19 10L0 1L40-10L12-13Z','#ffdb70')+
    path('M0-38L0 1L12-13M0 1L-38-9L-12-13M0 1L-19 10L-24 37',cream):
    scale(1.43,at(-32,-32,top===50?bow:art[top]))))
  const giftParts=[
    at(99,534,scale(1.35,art[8])),
    at(165,559,scale(1.07,art[8].replaceAll('#ec5244','#397099').replaceAll('#fc7357','#65a4cc').replaceAll('#ffc359',cream))),
    at(355,556,scale(1.05,art[8].replaceAll('#ec5244','#f3b35d').replaceAll('#fc7357','#ffe0a0').replaceAll('#ffc359','#dc5142'))),
    at(410,546,scale(1.17,art[4]))
  ]
  const gifts=stage===0?'':stage===1?giftParts[1]:stage===2?giftParts[1]+giftParts[2]:stage===3?giftParts[0]+giftParts[1]+giftParts[2]:giftParts.join('')
  let extras=''
  const baubleStart=stage===0?6:stage===1?3:stage===2?1:0
  for(let i=baubleStart;i<6;i++){
    if(!boughRows.includes(i))continue
    for(let j=0;j<i+2;j++) {
      const x=280+(j-(i+1)/2)*(i<=2?81:76), y=rowY(i)+16-15*Math.abs(j*2/(i+1)-1)
      if(Math.abs(x-280)>(77+i*34)*spread-6)continue
      const color=['#ee624e','#f8c55b',edge,'#9ccfe0'][(j+i+index)%4]
      extras+=at(x,y,line('M0-12V0','#f8cd9d',1.6)+dot(0,2,6,dark)+dot(0,1,5.7,color)+dot(-2,-1,1.8,'#fff5d6'))
    }
  }
  const aura=stage===4&&light!==3?fade(.55,at(280,310,oval(0,0,220,255,'url(#glow)'))):''
  const boughs=[...boughRows].reverse().map(r=>bough(r)).join('')
  const result={body:defs+aura+base+boughs+extras+festoon,crown,gifts}
  if(cache.size>=64)cache.delete(cache.keys().next().value!)
  cache.set(key,result)
  return result
}
