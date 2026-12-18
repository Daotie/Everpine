import { Group } from 'three'
import { palette, type HouseType } from './home'
import { Carving, TAU, star, marker, tint, brass, glow, iron, ivory, red, snow, spruce, stone, trim, wood } from './carving'
export { furniture, preloadModels } from './furnishings'
export type Look={wall:number,roof:number,door:number,garden:number,paper:number,floor:number,light:number}

const half=Math.PI/2
const colors=(key:keyof Look)=>palette[key].slice(1).map(hex=>parseInt(hex.slice(1),16))
const walls=colors('wall'),roofs=colors('roof'),doors=colors('door'),candles=colors('light'),gardens=colors('garden')

function gable(b:Carving,x:number,y:number,z:number,span:number,rise:number,depth:number,paint:number,low:boolean){
  const pitch=Math.atan2(rise,span),len=Math.hypot(span,rise)
  for(const s of [-1,1]){
    b.at(x+s*span/2,y+rise/2,z,0,()=>{
      b.box(0,0,0,len+.16,.32,depth,paint,.07)
      b.box(0,.222,0,len+.23,.165,depth+.07,snow,.08)
      if(!low){
        for(const face of [-1,1]){
          b.box(0,-.045,face*(depth/2+.011),len+.18,.042,.03,ivory)
          for(let j=1;j<=6;j++){
            const t=j/7-.5
            b.oval(t*len,.18,face*depth/2,.27,.078+.045*Math.sin(j*3.4+s),.09,snow,6)
          }
        }
        for(let j=0;j<7;j++){
          const v=(j-3)*depth/7
          b.oval(s*len*.48,.18,v,.21,.148,.33,snow)
          b.pot(s*(len/2+.09),.02,v,.013,.056,.22+.095*Math.sin(j*5.7),0xc3e6ee,5)
        }
      }
    },-s*pitch)
  }
  b.box(x,y+rise+.237,z,.32,.205,depth+.065,snow,.094)
}

function fence(b:Carving,x:number,z:number,n:number,yaw:number,paint:number,low:boolean){
  b.at(x,0,z,yaw,()=>{
    b.box(0,.63,0,n,.17,.12,paint)
    b.box(0,.73,0,n,.079,.17,snow)
    if(!low)b.box(0,.29,0,n,.12,.1,paint)
    const bays=Math.round(n/2)
    for(let i=0;i<=bays;i++){
      const u=n*(i/bays-.5)
      b.box(u,.415,0,.2,.91,.2,wood)
      b.box(u,.91,0,.265,.14,.26,snow,.05)
      if(i&&!low)for(let k=1;k<4;k++){
        const w=u-k*n/bays/4
        b.box(w,.47,.074,.18,.72,.093,paint,.065)
      }
    }
  })
}

function shrub(b:Carving,x:number,z:number,h=.7){
  for(let k=-1;k<=1;k++){
    const f=h*(1-Math.abs(k)*.29)
    b.oval(x+k*h*.58,.35*f,z+k*.16,f*.64,f*.59,f*.55,spruce)
    b.oval(x+k*h*.58,.65*f,z+k*.16,f*.63,f*.36,f*.53,snow)
  }
}

function yard(b:Carving,style:number,low:boolean){
  const color=gardens[style]
  fence(b,-3.47,4.32,4.6,0,color,low)
  fence(b,3.47,4.32,4.6,0,color,low)
  if(low)return
  const side=style%2?1:-1
  fence(b,side*5.82,.33,7.8,half,color,false)
  fence(b,-side*5.82,-2.36,3.6,half,color,false)
  fence(b,0,-4.21,11.67,0,color,false)
  for(let i=0;i<5;i++){
    const u=i/5,v=(i+1)/5
    b.rod([-1.24-4.4*u,.89-.27*Math.sin(u*Math.PI),4.45],
      [-1.24-4.4*v,.89-.27*Math.sin(v*Math.PI),4.45],.06,spruce)
    b.oval(-1.24-4.4*v,.83-.27*Math.sin(v*Math.PI),4.48,.078,.09,.078,i%2?brass:red)
  }
  shrub(b,3.7,-2.8,.87);shrub(b,-4.4,2.7,.9);shrub(b,-3.4,3.3,.55)
  if(style===4||style===6){
    // Two-tone sled, sunk runners and a bundle of parcels beside the gate.
    b.at(-4.46,0,.24,.28,()=>{
      for(const s of [-1,1]){
        b.rod([s*.47,.075,-.88],[s*.47,.075,.87],.065,iron)
        b.rod([s*.47,.075,.87],[s*.47,.36,1.12],.06,iron)
        for(const z of [-.57,.57])b.box(s*.47,.24,z,.095,.34,.11,wood)
      }
      for(let j=-2;j<=2;j++)b.box(.247*j,.453,0,.218,.14,1.88,color,.035)
      for(const s of [-1,1]){
        b.box(.061*s,.82,.39*s,.69,.58,.68,s>0?red:spruce,.05)
        b.box(.061*s,.82,.39*s,.701,.597,.101,brass)
        b.box(.061*s,.82,.39*s,.113,.601,.708,brass)
      }
    })
  }else if(style===5||style===7){
    for(let i=0;i<3;i++){
      const z=1.38-i*1.52,h=1.17+.27*i
      b.box(-4.68,h*.5,z,.16,h,.16,trim)
      b.pot(-4.68,h,z,.29,.315,.5,brass,6)
      b.pot(-4.68,h+.4,z,.43,.048,.29,color,6)
      b.pot(-4.68,h+.47,z,.387,.057,.26,snow,6)
      shrub(b,-4.68,z,.61)
    }
  }else if(style===1||style===3){
    b.oval(-4.42,.5,.5,.53,.58,.49,snow)
    b.oval(-4.42,1.22,.5,.38,.38,.38,snow)
    for(const s of [-1,1])b.oval(-4.42+s*.14,1.28,.84,.042,.05,.043,iron)
    b.rod([-4.42,1.18,.85],[-4.47,1.13,1.1],.057,0xf58837)
    b.pot(-4.42,1.54,.5,.46,.41,.13,iron)
    b.pot(-4.42,1.72,.5,.33,.31,.31,iron)
    b.pot(-4.42,.995,.5,.387,.36,.15,red)
    b.box(-4.21,.83,.97,.15,.48,.06,red,.04)
  }else{
    for(let k=0;k<6;k++){
      const h=k<3?.18:k<5?.45:.715
      const x=-4.5+(k<3?k-1:k<5?k-3.5:0)*.32
      b.at(x,h,-.14,0,()=>{
        b.pot(0,0,0,.16,.16,1.36,trim)
        b.pot(0,.685,0,.13,.13,.015,0xeaa46d)
      },0,half)
    }
    b.oval(-4.5,.87,-.14,.55,.13,.74,snow)
  }
  // The letterbox is a separate pickable item installed by district.populate.
}

// Preserve the doorway and walkable yard at both levels of detail. Old homes
// without a starter type keep their original silhouette.
export function house(index:number,look:Look,low=false,type?:HouseType|null){
  const home=new Group(),roof=marker(home,'roof',0,0,0)
  const b=new Carving(),r=new Carving(),d=new Carving(),lights=new Carving()
  const variant=type?({hazel:1,dawn:0,harbor:2,berry:3,mist:1})[type]:(index+1+Math.floor(index/4)*2)%4
  const w=[2.82,2.52,2.67,2.8][variant],h=[3.04,3.43,3.18,3.36][variant],z=2.36
  const peak=type==='mist'?6.62:[5.33,5.92,5.47,5.61][variant],accent=doors[look.door],paint=roofs[look.roof],lamp=candles[look.light]
  b.prism([[-w,0],[w,0],[w,h],[0,peak],[-w,h]],0,z*2,walls[look.wall])
  b.box(0,.147,0,w*2+.18,.46,4.87,stone,.06)
  b.box(0,.434,0,w*2+.13,.118,4.84,trim)
  b.box(0,h-.19,0,w*2+.13,.19,4.84,trim)
  for(const s of [-1,1])for(const t of [-1,1])b.box(s*w*.985,h*.5,t*z*.981,.18,h,.19,trim)
  const pitch=(peak-h)/w
  if(type==='mist'){
    // Deep overhanging rafters and exposed timber trusses.
    gable(r,0,h-pitch*.93,0,w+.93,peak-h+pitch*.93,5.98,paint,low)
    for(const s of [-1,1]){
      b.rod([s*2.97,2.77,z+.24],[0,peak-.21,z+.24],.115,wood,5)
      b.rod([s*2.79,2.97,z+.24],[s*2.79,.11,z+.24],.12,trim)
      if(!low) for(let j=0;j<12;j++){
        const y=.58+j*.23
        b.pot(s*w*.985,y,z+.08,.14,.14,.14,wood,8)
      }
    }
    b.rod([0,h+1.12,z+.08],[0,peak-.2,z+.08],.074,trim)
  }else gable(r,0,h-pitch*.46,0,w+.46,peak-h+pitch*.46,5.63,paint,low)
  const chimneyX=variant%2||type==='harbor'?1.49:-1.47, chimneyZ=-.93,top=peak+.35
  r.box(chimneyX,peak-.72,chimneyZ,.69,2.13,.77,0x995446,.06)
  r.box(chimneyX,top,chimneyZ,.86,.27,.94,trim)
  r.box(chimneyX,top+.136,chimneyZ,.9,.16,.96,snow,.047)
  r.box(chimneyX,top+.219,chimneyZ,.53,.017,.57,iron)
  marker(roof,'chimney',chimneyX,top+.22,chimneyZ)
  if(!low){
    for(let k=0;k<5;k++)r.box(chimneyX,peak-.04-k*.31,chimneyZ,.71,.036,.79,0xc98364)
    if((variant===0||variant===2)&&type!=='harbor'){
      const s=chimneyX<0?1:-1,xx=s*2.39
      r.at(xx,h+.37,.64,s*half,()=>{
        r.prism([[-.77,-.44],[.77,-.44],[.77,.5],[0,1.2],[-.77,.5]],-.68,1.56,ivory)
        gable(r,0,.32,-.61,.95,.89,2.01,paint,true)
        r.arch(0,-.37,.15,.85,1.13,.14,trim)
        r.arch(0,-.28,.23,.665,.946,.08,glow)
        r.box(0,.102,.28,.078,.9,.05,wood)
      })
    }
    for(const s of [-1,1]){
      b.box(0,h-.51,s*z,w*2,.078,.14,wood)
      b.at(0,h+.25,s*(z+.05),0,()=>b.box(0,0,0,.15,1.01,.12,trim),s*.88)
    }
    if((variant===1||variant===3)&&type!=='berry'){
      for(const s of [-1,1]){
        b.rod([s*.917,h-.129,z+.083],[s*.917,h+.976,z+.083],.075,trim,4)
        b.rod([s*1.873,h-.125,z+.081],[s*.917,h+.939,z+.081],.07,trim,4)
      }
    }
  }
  function windowAt(x:number,y:number,z0:number,yaw:number,small=false){
    const W=small?.86:1.04,H=small?1.03:1.37
    for(const part of [b,lights])part.at(x,y,z0,yaw,()=>{
      if(part===lights){
        if(!low&&(small||variant%2))lights.arch(0,-H/2,.115,W,H,.072,lamp)
        else lights.box(0,0,.115,W,H,.072,lamp)
      }else{
        if(!low&&(small||variant%2))b.arch(0,-H/2-.117,.052,W+.235,H+.235,.133,trim)
        else b.box(0,0,.052,W+.235,H+.235,.133,trim)
        if(low)return
        b.box(0,-.015,.181,.074,H,.08,wood)
        b.box(0,.088,.181,W,.073,.08,wood)
        b.box(0,-H/2-.124,.151,W+.42,.12,.375,wood,.03)
        b.box(0,-H/2-.057,.282,W+.35,.085,.184,snow,.039)
        if(!small&&look.door%2===0){
          for(const s of [-1,1]){
            b.box(s*(W/2+.283),0,.072,.287,H+.12,.097,accent)
            for(const k of [-1,1])b.box(s*(W/2+.283),k*H*.36,.134,.287,.06,.052,trim)
          }
        }
      }
    })
  }
  for(const s of [-1,1]){
    if(s===1||type!=='berry')windowAt(s*(w-.993),1.68,z,0)
    windowAt(-s*1.5,1.68,-z,Math.PI)
    windowAt(s*w,1.68,-.89,s*half)
    if(!low&&(s===1||type!=='harbor'))windowAt(s*w,1.68,1.06,s*half)
  }
  if(variant===2){
    b.at(0,h+.606,z+.081,0,()=>b.pot(0,0,0,.62,.62,.19,trim,16),0,half)
    lights.at(0,h+.606,z+.189,0,()=>lights.pot(0,0,0,.497,.497,.087,lamp,16),0,half)
    b.box(0,h+.606,z+.258,.087,.991,.074,trim)
    b.box(0,h+.606,z+.258,.991,.087,.074,trim)
  }else windowAt(0,h+.626,z,0,true)
  if(type==='dawn'){
    // Front attic annex projects into the main roof with its own snow saddle.
    r.prism([[-2.65,2.83],[-.61,2.83],[-.61,4.27],[-1.63,5.39],[-2.65,4.27]],1.54,2.38,walls[look.wall])
    gable(r,-1.63,4.14,1.52,1.25,1.32,2.85,paint,true)
    windowAt(-1.63,3.83,2.74,0,true)
    if(!low){
      for(const x of [-2.54,-.74])b.box(x,3.62,2.766,.1,1.23,.085,trim)
      star(b,-1.63,4.77,2.81,.217)
    }
  }else if(type==='harbor'){
    // Octagonal lantern gallery, tapered snow cap and brass weather vane.
    const x=-2.09,t=1.36
    b.pot(x,2.48,t,1.11,1.01,4.93,walls[look.wall],8)
    b.pot(x,.26,t,1.16,1.17,.48,stone,8)
    for(const y of [2.77,4.86,6.12])b.pot(x,y,t,1.19,1.19,.17,trim,8)
    lights.pot(x,5.49,t,.953,.953,1.12,lamp,8)
    for(let i=0;i<8;i++){
      const a=i*TAU/8,dx=Math.cos(a),dz=Math.sin(a)
      b.box(x+.96*dx,5.49,t+.96*dz,.106,1.18,.106,wood)
      if(!low)b.at(x+.986*dx,1.64,t+.986*dz,half-a,()=>b.box(0,0,.043,.115,2.31,.098,trim))
    }
    r.pot(x,6.62,t,1.38,.22,1.05,paint,8)
    r.pot(x,6.77,t,1.38,.215,1.05,snow,8)
    r.pot(x,7.53,t,.067,.048,.6,brass)
    if(!low)r.prism([[x,7.52],[x+.54,7.66],[x,7.84]],t,.065,red)
  }else if(type==='berry'){
    // Conservatory with a bank of glowing windows and raised planting boxes.
    const x=-1.98
    b.box(x,.46,2.84,1.96,.79,1.18,walls[look.wall],.025)
    lights.box(x,1.71,2.82,1.84,1.67,1.09,lamp)
    for(let i=-2;i<=2;i++)b.box(x+i*.466,1.71,3.395,.078,1.82,.12,ivory)
    for(const y of [.86,1.84,2.58])b.box(x,y,3.385,1.99,.092,.13,ivory)
    r.prism([[x-1,2.54],[x+1,2.54],[x,3.53]],2.73,1.39,accent)
    gable(r,x,2.48,2.76,1.11,1.12,1.57,paint,true)
    if(!low){
      b.box(x,.764,3.51,1.95,.244,.45,wood,.035)
      for(let j=-2;j<=2;j++){
        b.oval(x+.36*j,.96,3.55,.24,.209,.18,spruce)
        b.oval(x+.36*j,1.075,3.6,.18,.091,.143,snow)
        b.oval(x+.35*j,.946,3.707,.072,.077,.049,red)
      }
    }
  }
  if(variant===1&&type!=='mist'){
    b.box(0,h-.177,z+.436,3.54,.192,.933,wood,.053)
    b.box(0,h+.388,z+.86,3.54,.11,.129,wood)
    b.box(0,h+.456,z+.86,3.56,.075,.159,snow,.025)
    for(let i=-5;i<=5;i++){
      const x=i*.327
      b.box(x,h+.123,z+.866,.112,.527,.116,wood,.028)
      if(!low)b.box(x,h+.143,z+.933,.085,.085,.032,ivory,.028)
    }
    for(const s of [-1,1])b.box(s*1.69,h+.139,z+.531,.107,.527,.119,wood)
  }
  b.arch(0,.28,z+.04,1.62,2.42,.18,trim)
  d.arch(0,.28,z+.175,1.29,2.24,.142,accent)
  b.box(0,.09,z+.614,2.13,.22,1.09,stone,.06)
  b.box(0,.229,z+.364,1.84,.186,.75,wood,.064)
  if(!low){
    if(look.wall>=4){
      for(const face of [-1,1]){
        for(let j=0;j<7;j++){
          const y=.68+j*.33
          for(const s of [-1,1])b.box(s*(w+.014),y,0,.051,.041,4.52,tint(walls[look.wall],.7))
          b.box(0,y,face*(z+.014),2*w-.1,.041,.051,tint(walls[look.wall],.7))
        }
      }
    }
    for(const s of [-1,1])d.box(s*.274,.841,z+.256,.458,.77,.062,tint(accent,.66),.04)
    d.oval(.446,1.174,z+.345,.093,.092,.107,brass)
    for(let k=0;k<14;k++){
      const a=k*TAU/14
      d.oval(.359*Math.cos(a),1.848+.359*Math.sin(a),z+.314,.119,.133,.085,k%2?spruce:0x34845d,6)
    }
    d.box(0,1.494,z+.439,.4,.172,.12,red,.08)
    for(const s of [-1,1]){
      b.box(.868*s,1.536,z+.424,.12,2.66,.14,wood)
      b.box(.868*s,.53,z+.424,.235,.63,.24,stone)
    }
    if(variant===0||variant===3){
      b.prism([[-1.001,2.692],[1.001,2.692],[0,3.305]],z+.407,.851,wood)
      gable(r,0,2.724,z+.425,1.14,.632,1.183,paint,true)
      star(b,0,2.978,z+.867,.184)
    }else{
      b.box(0,2.796,z+.393,2.22,.152,1.015,paint,.028)
      b.box(0,2.926,z+.393,2.26,.162,1.09,snow,.068)
    }
    for(let k=0;k<=8;k++)lights.oval((k-4)*.249,2.659-.078*Math.sin(k*Math.PI/4),z+.885,.057,.073,.055,glow,6)
  }
  yard(b,look.garden,low)
  b.finish(home,'chalet')
  d.finish(home,'door')
  r.finish(roof,'eaves')
  lights.finish(home,'windows',.84)
  return home
}

export function civic(){
  const hall=new Group(), b=new Carving(),l=new Carving()
  for(const side of [-1,1]){
    b.at(side*2.81,0,-.6,0,()=>{
      b.prism([[-1.59,0],[1.59,0],[1.59,3.96],[0,5.67],[-1.59,3.96]],0,4.8,0x9e4945)
      gable(b,0,3.59,0,1.94,2.08,5.54,0x325363,false)
      b.box(0,.29,0,3.22,.61,4.96,stone)
      b.box(0,3.59,0,3.33,.151,4.95,ivory)
      for(const s of [-1,1]){
        b.arch(s*.677,.92,2.44,1.064,2.16,.22,ivory)
        l.arch(side*2.81+s*.677,1.04,2,.81,1.92,.17,glow)
        b.box(s*.677,1.95,2.691,.084,2.06,.07,wood)
        b.box(s*.677,2.18,2.691,.94,.085,.07,wood)
        b.box(s*1.525,2.13,2.39,.16,3.47,.165,ivory)
        for(const z of [-1.31,0,1.31]){
          b.box(s*1.59,1.93,z,.181,2.15,1.165,ivory)
          l.box(side*2.81+s*1.69,1.93,z-.6,.115,1.886,.94,glow)
          b.box(s*1.75,1.93,z,.089,2.038,.082,wood)
        }
      }
      star(b,0,4.18,2.48,.445)
    })
  }
  b.box(0,3.19,.25,3.26,6.38,4.79,0xf2bc74,.098)
  b.box(0,6.11,.25,3.58,.4,5.09,trim)
  b.box(0,6.32,.25,3.77,.164,5.24,snow)
  b.box(0,6.56,.25,3.42,.29,4.91,0x406761)
  b.turn(0,6.59,.25,[[0,0],[1.46,0],[.85,.56],[.73,1.04],[0,1.11]],0x285059,8,(a,r,y)=>[Math.cos(a)*r*1.36,y,Math.sin(a)*r*1.87])
  b.pot(0,7.96,.25,.816,.807,.869,trim,8)
  l.pot(0,7.99,.25,.85,.85,.477,glow,8)
  b.turn(0,8.35,.25,[[0,0],[1.18,.1],[.66,.62],[.19,1.75],[.043,2.04],[0,2.04]],0x376b65,8)
  b.pot(0,10.48,.25,.061,.061,.91,brass)
  star(b,0,10.89,.25,.494)
  b.arch(0,.43,2.74,2.051,2.96,.281,ivory)
  b.arch(0,.43,2.89,1.713,2.78,.23,0x2d675d)
  b.box(0,1.69,3.023,.074,2.555,.074,trim)
  for(let k=0;k<3;k++)b.box(0,.39-k*.15,3.37+k*.444,2.65+.286*k,.17,.59,stone,.04)
  b.at(0,4.752,2.797,0,()=>{
    b.pot(0,0,0,1.084,1.084,.296,trim,32)
    b.pot(0,.166,0,.945,.945,.082,brass,32)
    b.pot(0,.216,0,.842,.842,.052,ivory,32)
  },0,half)
  for(let j=0;j<12;j++)b.at(0,4.752,3.062,0,()=>b.box(0,.703,0,.055,.15,.067,iron),j*TAU/12)
  b.rod([0,4.752,3.095],[-.402,4.984,3.095],.054,iron)
  b.rod([0,4.752,3.095],[.518,5.088,3.095],.041,iron)
  b.oval(0,4.752,3.141,.088,.088,.084,brass)
  b.finish(hall,'townHall');l.finish(hall,'windows',.79)
  return hall
}

export function pine(seed:number,decorated:boolean,low=false){
  const root=new Group(),b=new Carving(),l=new Carving()
  const h=decorated?4.7:3.58+.46*Math.cos(seed*2.611)
  const width=decorated?1.54:1.11+.18*Math.sin(seed*5.69)
  const layers=low?3:5
  const n=low?9:24
  b.pot(0,.615,0,.196,.146,1.24,wood,7)
  for(let j=0;j<layers;j++){
    const u=j/(layers-1),y=h*(.155+u*.591),size=width*(1-.602*u)
    const lift=h*(.398-u*.143)
    const phase=seed*.472+j*.679
    const branch=(a:number,r:number,t:number):[number,number,number]=>{
      const limb=.093*Math.cos(a*8+phase)+.045*Math.sin(a*5-phase)
      const reach=r*size*(1+limb*r)
      return [Math.cos(a)*reach,t*lift-limb*r*r*.94,Math.sin(a)*reach]
    }
    b.turn(0,y,0,low?[[0,0],[1,.017],[0,1]]:[[0,.047],[1,0],[.82,.147],[.48,.534],[0,1]],
      [0x184743,0x1d5754,0x266a5a,0x22615b,0x347166][Math.round(4*u)],n,branch)
    b.turn(0,y+.021,0,low?[[0,.121],[.921,.134],[0,1.029]]:
      [[0,.143],[.902,.074],[.945,.118],[.797,.232],[.531,.476],[0,1.044]],snow,n,branch)
    if(decorated){
      const count=Math.floor((low?5:12)*(1-u*.48))
      for(let k=0;k<count;k++){
        const a=k*TAU/count+phase
        const [x,t,z]=branch(a,1,.022)
        l.oval(x,y+t,z,.079,.088,.079,glow,5)
        if(!low){
          const [dx,dy,dz]=branch(a+.197,1.02,.049)
          b.oval(dx,y+dy,dz,.107,.123,.107,[red,brass,0x4277b3][(j+k)%3],6)
        }
      }
    }
  }
  if(decorated){
    star(l,0,h+.192,0,.424)
    l.finish(root,'lights',.86)
  }
  b.finish(root,'fir')
  return root
}

export function prop(kind:'lamp'|'bench'|'rock'|'shrub'){
  const group=new Group(),b=new Carving()
  if(kind==='lamp'){
    const glass=new Carving()
    b.turn(0,0,0,[[0,0],[.268,0],[.26,.155],[.175,.23],[.151,.58],[.09,.727],[.067,2.414],[.207,2.54],[.217,2.61],[0,2.61]],iron,8)
    b.pot(0,.63,0,.16,.154,.105,brass)
    b.pot(0,2.31,0,.117,.127,.097,brass)
    glass.pot(0,2.936,0,.213,.328,.638,glow,6)
    for(let k=0;k<6;k++){
      const a=k*TAU/6,x=Math.cos(a),z=Math.sin(a)
      b.rod([.215*x,2.598,.215*z],[.335*x,3.259,.335*z],.033,iron,4)
    }
    b.pot(0,3.366,0,.424,.094,.282,iron,6)
    b.pot(0,3.433,0,.392,.079,.231,snow,6)
    b.oval(0,3.6,0,.073,.142,.073,brass)
    glass.finish(group,'windows',1.31)
  }else if(kind==='bench'){
    for(let k=0;k<3;k++){
      b.box(0,.541,.226*k-.226,2.29,.108,.198,wood,.043)
      b.box(0,.799+.181*k,-.369-.034*k,2.25,.148,.082,wood,.037)
    }
    for(const s of [-1,1]){
      b.rod([s*.861,.025,.278],[s*.861,.535,.207],.075,iron)
      b.rod([s*.861,.025,-.199],[s*.861,1.24,-.536],.068,iron)
    }
    b.oval(-.33,.62,-.147,.793,.065,.201,snow)
    b.box(0,1.27,-.452,2.25,.101,.17,snow,.049)
  }else if(kind==='rock'){
    b.oval(0,.146,0,.71,.42,.49,stone,6)
    b.oval(0,.39,0,.636,.252,.429,snow,6)
  }else shrub(b,0,0,.91)
  b.finish(group,kind)
  return group
}
