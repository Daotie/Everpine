import {Carving,star,brass,trim,ivory,tint,iron,red} from './carving'
import {swatches,type Outfit} from './wardrobe'

const wool=0xf6be56
const sides=[-1,1]
export function paint(look:Outfit){
 const coat=parseInt(swatches.coat[look.coat].slice(1),16)
 const thread=parseInt(swatches.scarf[look.scarf].slice(1),16)
 return {coat,thread}
}

export function carveCoat(b:Carving,c:number,coat:number){
 const dark=tint(coat,.6),light=tint(coat,1.42)
 const formal=[5,8,13].includes(c),flared=[4,8,13,15,19].includes(c)
 const base=flared?.408:.35
 b.turn(0,0,0,[[0,.44],[base-.03,.44],[base,.49],[.296,.86],[.266,.98],[.16,1.04],[0,1.04]],coat,16)
 b.pot(0,.485,0,base+.003,base-.007,.066,c===10||c===15?ivory:dark,16)
 if(c===4||c===15){
  b.turn(0,0,0,[[.377,.65],[.437,.69],[.343,.884],[.256,1.006]],coat,20)
  b.pot(0,.696,0,.446,.423,.064,c===15?ivory:brass,20)
  star(b,0,.794,.409,.081,c===15?ivory:brass)
 }else if(c===6||c===18){
  for(const [i,y] of [.56,.69,.82].entries()){
   const r=.367-i*.019
   b.turn(0,y,0,[[r-.028,-.065],[r,-.025],[r,.025],[r-.044,.079]],i%2?light:coat,16)
  }
  b.rod([0,.49,.368],[0,.91,.327],.013,dark)
  b.box(0,.814,.352,.039,.083,.013,brass,.012)
 }else if(c===7||c===11){
  for(const y of [.612,.76]){
   const z=.33-(y-.61)*.12
   b.rod([-.116,y,z],[.116,y,z],.015,trim)
   b.rod([-.038,y-.035,z+.014],[.031,y+.035,z+.014],.019,ivory)
  }
  if(c===11)for(const s of sides)for(const x of [.163,.212])b.rod([s*x,.486,.302-x*.21],[s*x,.901,.265-x*.21],.011,light)
 }else if(c===9||c===17){
  for(const s of sides)b.rod([s*.223,.837,.216],[0,.662,.335],.046,c===9?ivory:red)
  b.pot(0,.57,0,.349,.341,.056,ivory,16)
  b.rod([0,.488,.351],[0,.926,.306],.013,iron)
 }else if(c===12){
  for(const y of [.59,.773])b.pot(0,y,0,.36-(y-.49)*.14,.355-(y-.49)*.14,.044,dark,16)
  for(const s of sides)b.rod([.131*s,.499,.319],[.108*s,.931,.28],.022,wool)
 }else if(c===19){
  b.turn(0,0,0,[[.375,.435],[.435,.455],[.32,.712]],light,24,(a,r,y)=>[
   r*Math.cos(a),y+.015*Math.cos(a*8),r*Math.sin(a)])
  b.pot(0,.689,0,.343,.332,.054,ivory,16)
  star(b,0,.68,.366,.075)
 }else{
  if(formal){
   for(const s of sides)b.rod([s*.169,.943,.259],[0,.723,.344],.042,c===5?ivory:dark)
   b.pot(0,.596,0,.389,.373,.055,dark,16)
   b.box(0,.599,.39,.091,.065,.028,brass,.012)
  }
  if(c===10)for(let i=-3;i<=3;i++)b.oval(.342*Math.sin(i*.292),.506,.342*Math.cos(i*.292),.064,.067,.067,ivory)
  if([14,16].includes(c))for(const s of sides){
   b.at(s*.164,.637,.281,s*.482,()=>{
    b.box(0,0,0,.142,.159,.05,light,.026)
    b.box(0,.055,.034,.151,.059,.038,dark,.018)
    b.oval(0,.051,.056,.017,.017,.009,brass)
   })
  }
  for(const y of [.65,.8])for(const s of formal?sides:[0]){
   b.oval(.119*s,y,.335-(y-.65)*.17,formal?.027:.039,formal?.027:.039,.033,brass)
  }
 }
}

export function carveScarf(b:Carving,tail:Carving,k:number,thread:number){
 const accent=k===19?brass:k===8||k===14?iron:k===18?wool:ivory
 const light=tint(thread,1.42)
 b.oval(0,1.012,0,.384,.128,.373,thread,16)
 b.oval(0,.948,0,.359,.081,.345,light,16)
 if([5,10,19].includes(k)){
  for(const s of sides){
   b.at(.106*s,.92,.35,s*.25,()=>b.box(0,0,0,.189,.147,.088,thread,.045),s*.32)
   if(k!==10)b.at(.074*s,.797,.341,s*.12,()=>{
    b.box(0,0,0,.078,.22,.059,thread,.015)
    b.box(0,-.077,.03,.079,.026,.008,accent)
   },s*.35)
  }
  b.oval(0,.919,.404,.071,.061,.05,k===19?brass:light)
 }else if([7,18].includes(k)){
  b.pot(0,.968,0,.386,.385,.066,thread,16)
  star(b,0,.966,.401,.099,accent)
 }else if(k===12){
  for(let i=0;i<12;i++){
   const a=i*Math.PI/6
   b.oval(.329*Math.sin(a),.966,.323*Math.cos(a),.102,.102,.107,ivory)
  }
 }else if(k===9||k===17||k===14){
  for(const s of sides){
   const y=.795+s*.049
   b.rod([.043*s,.971,.357],[.125*s,y,.346],.046,thread)
   b.oval(.125*s,y,.347,.071,.078,.067,k===14?light:ivory)
  }
 }else if(k===13){
  b.prism([[0,.743],[.188,.964],[-.188,.964]],.352,.036,thread)
  for(const s of sides)b.rod([0,.76,.377],[.157*s,.955,.377],.015,trim)
 }else if(k>=4){
  b.pot(0,.966,0,.378,.379,.034,accent,16)
  if(k===4||k===11)b.pot(0,1.034,0,.386,.38,k===4?.059:.026,accent,16)
  else if(k===8||k===16)for(let i=-3;i<=3;i++)b.at(0,1,i*.001,i*.393,()=>{
   b.box(0,0,.381,.043,.115,.016,accent)
  },k===16?-.5:0)
  else for(let i=-2;i<=2;i++)b.rod([i*.059,.951,.344],[i*.075,.819,.352],.015,thread)
 }
 tail.box(0,-.191,-.046,.164,.452,.092,thread,.029)
 tail.box(0,-.361,-.046,.165,.053,.095,k<4?wool:accent)
 if(k===6||k===15)for(let i=-2;i<=2;i++)tail.rod([.029*i,-.41,-.046],[.033*i,-.48,-.046],.013,light)
 if([4,8,11,16].includes(k))for(const y of [-.149,-.254])tail.box(0,y,-.046,.165,.033,.098,accent)
}
