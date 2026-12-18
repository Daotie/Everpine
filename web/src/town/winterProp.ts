import {Group,PointLight,MathUtils} from 'three'
import {Carving,marker,star,snow,wood,trim,ivory,brass,iron,stone,red,spruce} from './carving'
import type {Activity} from './wardrobe'

// These are temporary activity props. Their transforms travel with the avatar,
// so observers can replay the action without any shared furniture permissions.
export function winterProp(parent:Group,action:Activity,local:boolean){
 if(action!=='warm'&&action!=='snow'&&action!=='piano')return
 const root=marker(parent,action,0,-.055,action==='piano'?.87:1.04)
 const b=new Carving()
 if(action==='snow'){
  const head=marker(root,'snow-head',0,.82,0),h=new Carving()
  b.oval(0,.419,0,.532,.5,.5,snow,14)
  for(const s of [-1,1]){
   b.rod([s*.31,.53,0],[s*.75,.868,0],.033,wood)
   b.rod([s*.61,.76,0],[s*.78,.741,0],.025,wood)
   h.oval(s*.129,.34,.326,.032,.039,.037,iron)
  }
  for(const y of [.36,.56])b.oval(0,y,.484,.046,.046,.042,iron)
  b.finish(root,'snowball')
  h.oval(0,.263,0,.381,.36,.359,snow,14)
  h.at(0,.247,.46,0,()=>h.pot(0,0,0,.071,.01,.3,0xe4722a),0,Math.PI/2)
  h.pot(0,.008,0,.395,.36,.14,red,16)
  h.box(.15,-.166,.379,.16,.427,.051,red,.042)
  h.pot(0,.643,0,.312,.206,.253,spruce,16)
  h.pot(0,.545,0,.339,.342,.082,brass,16)
  h.oval(0,.787,0,.087,.09,.09,snow)
  h.finish(head,'cap')
  return {root,animate(t:number){
   root.scale.setScalar(MathUtils.smoothstep(t,0,1.8))
   head.scale.setScalar(MathUtils.smoothstep(t,1.7,2.7))
   head.position.y=.82+.38*(1-MathUtils.smoothstep(t,2.2,2.9))
  }}
 }
 if(action==='warm'){
  const flame=marker(root,'bonfire',0,.19,0),f=new Carving()
  for(let i=0;i<11;i++)b.at(0,0,0,i*Math.PI*2/11,()=>b.oval(0,.107,.548,.168,.126,.112,stone))
  for(let i=0;i<5;i++)b.at(0,0,0,i*Math.PI/2.5,()=>b.rod([0,.076,.441],[0,.336,-.143],.088,wood))
  for(let i=0;i<7;i++)f.at(0,0,0,i*2.39,()=>f.turn(.16,0,0,[[0,0],[.144,.083],[.129,.25],[0,.399+i*.056]],i%2?0xfd652b:brass))
  b.finish(root,'hearth');f.finish(flame,'embers',1.25)
  const glow=local?new PointLight(0xff833d,3,3):null
  if(glow){glow.position.set(0,.69,0);root.add(glow)}
  return {root,animate(t:number){
   flame.scale.y=.94+.09*Math.sin(t*7)+.07*Math.sin(t*17)
   flame.rotation.y=t*.66
   if(glow)glow.intensity=3*flame.scale.y
  }}
 }
 b.box(0,.642,.126,1.54,1.261,.366,trim,.052)
 b.box(0,1.298,.115,1.63,.081,.423,wood,.029)
 b.box(0,1.06,-.07,1.34,.322,.042,wood,.021)
 star(b,0,1.067,-.107,.11,brass)
 b.box(0,.726,-.217,1.54,.12,.357,wood,.029)
 for(const s of [-1,1])b.pot(s*.687,.335,-.312,.067,.088,.67,trim)
 for(let i=0;i<19;i++){
  const x=(i-9)*.071
  b.box(x,.809,-.224,.066,.049,.309,ivory)
  if(i<18&&![2,6].includes(i%7))b.box(x+.035,.857,-.151,.044,.058,.17,iron)
 }
 b.finish(root,'upright')
 const notes=[-1,1].map(s=>{
  const g=marker(root,'note',s*.36,1.33,0),note=new Carving()
  note.oval(0,0,0,.097,.063,.062,brass)
  note.rod([.078,.009,0],[.078,.274,0],.024,brass)
  note.finish(g,'note',.39)
  return g
 })
 return {root,animate(t:number){notes.forEach((g,i)=>{
  const k=(t*.93+i*.5)%1
  g.position.y=1.4+k*.95;g.scale.setScalar(Math.sin(k*Math.PI))
 })}}
}
