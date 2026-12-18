import {Carving,star,iron,ivory,brass,red,trim,tint} from './carving'
import type {Outfit} from './wardrobe'

const hairPaint=[trim,0x281e2b,0xa55336,0x75402a,0x52293d,0xc0baca,0x874631,0xc78b54,0x664028,0x332640,
 0x7d5964,0x633627,0x472d26,0xd19355,0x994025,0x634831,0x342739,0x704132,0x482b47,0x274254]
const rose=0xf0626c
const sides=[-1,1]

function expression(b:Carving,f:number){
 for(const s of sides){
  const x=.132*s
  const raised=[1,4,17].includes(f)||[3,7].includes(f)&&s===1
  const closed=[10,12,19].includes(f)
  if(raised||closed||f===18){
   for(const a of sides)b.rod([x+a*.05,closed?1.35:1.319,.417],[x,closed?1.326:1.363,.427],.015,iron)
   if(f===18)for(const a of sides)b.rod([x+a*.05,1.363,.417],[x,1.303,.425],.015,iron)
  }else if(f===5){
   for(const a of sides)b.oval(x+a*.029,1.355,.423,.044,.042,.024,0xdb204a)
   b.prism([[x,1.274],[x+.07,1.351],[x-.07,1.351]],.422,.038,0xdb204a)
  }else if(f===6){
   b.oval(x,1.336,.411,.077,.079,.031,trim)
   star(b,x,1.338,.446,.074,brass)
  }else if(f===9){
   b.box(x,1.344,.417,.218,.14,.045,0x212640,.055)
   b.rod([x-.056,1.32,.443],[x-.011,1.375,.443],.012,0x73cdda)
  }else{
   const size=f===13?1.49:f===11?1.27:f===16?.71:1
   b.oval(x,1.336,.411,.036*size,.055*size,.027,iron)
   b.oval(x-.01,1.356,.436,.012*size,.013*size,.008,ivory)
   if(f===13)b.oval(x+.014,1.305,.437,.012,.013,.008,ivory)
  }
  if([13,14,15,16].includes(f)){
   const slope=f===14?.045:f===13?-.03:.021*s
   b.rod([x-.05*s,1.402,.417],[x+.056*s,1.402+slope,.401],.016,trim)
  }
  b.oval(.228*s,1.25,.354,f===11?.084:.052,f===11?.048:.034,.032,rose)
  if(f===12)b.rod([x,1.305,.41],[x,1.18,.382],.03,0x56bafb)
 }
 if(f===9)b.box(0,1.367,.418,.09,.033,.031,iron)
 if(f===17)b.oval(.266,1.383,.362,.034,.064,.03,0x63c7e9)
 if(f===2||f===10||f===18)b.oval(0,1.22,.423,f===10?.029:.04,.045,.02,trim)
 else if([4,8,12,17].includes(f)){
  b.oval(0,1.223,.423,.077,.058,.022,trim)
  b.oval(0,f===8?1.176:1.197,.444,.044,f===8?.047:.027,.013,rose)
 }else if(f===7){
  for(const s of sides)b.rod([-.02,1.222+s*.031,.43],[.028,1.222,.431],.014,red)
 }else if(f===15||f===16)b.rod([-.05,1.213,.431],[.063,1.213+(f===15?-.024:.035),.431],.013,trim)
 else for(const s of sides){
  const sad=f===13||f===14
  b.rod([s*.05,sad?1.196:1.229,.424],[0,sad?1.225:1.206,.425],.012,trim)
 }
}

export function carveHead(b:Carving,look:Outfit,coat:number){
 const h=look.hair,hair=hairPaint[h],light=tint(hair,1.28)
 b.oval(0,1.307,.006,.397,.39,.39,hair,16)
 b.oval(0,1.317,.105,.361,.345,.328,0xffc595,18)
 expression(b,look.face)
 for(const s of sides)b.oval(.34*s,1.317,.122,.075,.123,.119,tint(coat,.6))
 if(!h){
  b.turn(0,1.48,0,[[0,0],[.428,0],[.419,.154],[.346,.27],[.21,.356],[0,.39]],coat,20)
  b.pot(0,1.535,0,.452,.451,.14,ivory,24)
  b.oval(0,1.92,0,.137,.135,.137,ivory,10)
  for(let j=0;j<20;j++){
   const a=j*Math.PI/10,x=.45*Math.sin(a),z=.45*Math.cos(a)
   b.rod([x,1.476,z],[x,1.585,z],.014,0xeed6aa)
  }
  star(b,0,1.56,.471,.108)
  return
 }
 b.oval(0,1.547,-.036,.409,.215,.411,hair,16)
 for(let i=-2;i<=2;i++){
  const fringe=[4,5,11,17,18].includes(h)
  b.at(i*.119,1.549-.022*Math.abs(i),.318-i*i*.021,0,()=>{
   b.oval(0,0,0,fringe?.079:.113,fringe?.134:.1+Math.sin(i*3.6)*.024,.103,i===1?light:hair)
  },fringe?.63:0)
 }
 if(h===4||h===18){
  b.oval(0,1.741,-.141,.135,.095,.152,red)
  b.oval(0,1.859,-.17,.205,.191,.221,hair,12)
  if(h===4){
   b.oval(.135,1.732,-.395,.188,.186,.234,light)
   b.at(.24,1.52,-.481,0,()=>b.oval(0,0,0,.139,.337,.157,hair),.41)
  }else for(const s of sides)b.rod([s*.239,1.762,-.031],[s*.081,1.713,.122],.023,brass)
 }
 if(h===8||h===9||h===10){
  const cap=h===8?0xab7247:h===9?0x3e3956:ivory
  b.oval(0,1.548,0,.451,.284,.436,cap,16)
  for(const s of sides){
   if(h===9){
    b.at(s*.298,1.767,.025,0,()=>{
     b.prism([[-.153,-.115],[.153,-.115],[0,.211]],0,.153,cap)
     b.prism([[-.087,-.055],[.087,-.055],[0,.139]],.084,.034,rose)
    },-.36*s)
   }else{
    const bunny=h===10
    b.at(s*.285,bunny?1.924:1.764,0,0,()=>{
     b.oval(0,0,0,bunny?.114:.158,bunny?.336:.15,.096,cap,10)
     b.oval(0,0,.078,bunny?.062:.093,bunny?.244:.09,.033,bunny?0xf8a8ad:0x684433)
    },-.31*s)
   }
  }
  b.oval(0,1.612,.437,.042,.029,.023,h===9?rose:trim)
  for(const s of sides)b.oval(.107*s,1.657,.411,.021,.029,.02,iron)
 }
 if(h===11){
  b.at(.066,1.71,0,0,()=>{
   b.oval(0,0,0,.478,.139,.437,red,16)
   b.pot(0,.141,0,.033,.031,.071,red)
   star(b,.21,.023,.386,.088)
  },-.22)
 }
 if(h===12){
  b.oval(0,1.56,-.054,.441,.262,.44,0x814636,14)
  b.box(0,1.606,.364,.594,.174,.129,ivory,.072)
 }
 if(h===13){
  b.turn(0,1.535,0,[[.419,0],[.392,.139],[.252,.312],[.146,.422],[.057,.466]],red,16,
   (a,r,t)=>[r*Math.cos(a)+1.62*t*t,t,r*Math.sin(a)])
  b.pot(0,1.552,0,.451,.445,.13,ivory,20)
  b.rod([.3,1.953,0],[.496,1.807,0],.083,red)
  b.oval(.502,1.759,0,.119,.122,.122,ivory)
 }
 if(h===15)for(let i=-3;i<=3;i++){
  const a=i*.361
  b.oval(.387*Math.sin(a),1.622,.405*Math.cos(a),.106,.084,.085,i%2?0x398361:0x1b5b4b)
  b.oval(.394*Math.sin(a),1.638,.49*Math.cos(a),.051,.045,.048,i%2?red:ivory)
 }
 if(h===19){
  b.pot(0,1.605,0,.449,.444,.084,iron,16)
  b.box(0,1.623,.373,.679,.225,.157,ivory,.1)
  b.box(0,1.621,.455,.611,.172,.028,0x2768a4,.076)
  for(const x of [-.156,-.087])b.rod([x-.035,1.57,.474],[x+.026,1.681,.474],.014,0x93e2ee)
 }
 for(const s of sides){
  if(h===1){
   b.oval(.32*s,1.683,-.056,.178,.168,.168,hair)
   star(b,.319*s,1.632,.13,.111)
  }else if(h===2||h===15){
   for(let i=-2;i<=2;i++)b.oval(s*.332,(h===2?1.54:1.289)+.074*Math.cos(i),i*.116,.113,.139,.111,hair)
  }else if(h===3||h===17&&s===1){
   for(let i=0;i<6;i++)b.oval((.347+.023*Math.sin(i*3))*s,1.412-i*.093,.131+i*.03,.099-i*.006,.096,.095,i%2?hair:light)
   b.oval(s*.355,.965,.291,.1,.041,.104,brass)
  }else if(h===6||h===16){
   b.box(.346*s,1.322,0,.135,.473,.431,hair,.064)
   b.oval(.329*s,1.342,.199,.073,.206,.083,light)
   if(h===16){
    b.at(.149*s,1.766,.132,0,()=>b.box(0,0,0,.265,.205,.141,red,.062),s*.32)
    b.oval(0,1.746,.174,.08,.08,.088,brass)
   }
  }else if(h===7){
   b.oval(.395*s,1.492,0,.099,.085,.11,red)
   b.at(.49*s,1.258,.014,0,()=>b.oval(0,0,0,.146,.299,.147,hair,12),s*.35)
  }else if(h===12){
   b.box(.391*s,1.353,.016,.151,.47,.357,0x814636,.071)
   b.oval(.463*s,1.313,.017,.066,.132,.131,ivory)
  }else if(h===14){
   b.rod([s*.18,1.618,.081],[s*.391,1.986,.081],.042,0x8a4b29)
   b.rod([s*.298,1.819,.081],[s*.483,1.864,.081],.038,0x8a4b29)
   b.rod([s*.271,1.794,.081],[s*.229,1.921,.081],.033,0x8a4b29)
   b.oval(.241*s,1.674,.179,.079,.064,.07,red)
  }
 }
}
