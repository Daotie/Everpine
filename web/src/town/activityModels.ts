import { Color, Group, type Mesh, type BufferGeometry, type MeshStandardMaterial } from 'three'
import { Carving, star, brass, glow, snow, iron, wood, ivory, spruce, trim, red, TAU, type Point } from './carving'
import { book, type Game } from './life'

export interface Activity {
  game: Game
  step: number
  mode: string
  value: number
  chosen: number
  list: number[]
  target: number[]
  open: number[]
  won: boolean
  paused: boolean
}

type Part = Mesh<BufferGeometry, MeshStandardMaterial>
type Tick = (part: Part, state: Activity, time: number, age: number, blend: number) => void
const mint = 0x54b997, sky = 0x6bbfee, berry = 0xd83946, amber = 0xd98337, crust = 0xe9a455
const palette = [berry, sky, mint, brass, 0xcb86c7]
const {sin, cos, PI, max} = Math
const floor = -1.04
function ring(b:Carving, x:number, y:number, z:number, radius:number, paint:number, thickness=.055) {
  const edge = (a:number):Point => [x+radius*cos(a), y+radius*sin(a), z]
  for (let i=0; i<24; i++) b.rod(edge(i*TAU/24), edge((i+1)*TAU/24), thickness, paint)
}
function pine(b:Carving, x:number, z:number, h:number) {
  b.pot(x,floor+h*.14,z,.09,.08,h*.28,wood)
  for (let i=0; i<3; i++) {
    const y = floor+h*(.37+i*.21), r = h*(.29-i*.054)
    b.pot(x,y,z,r,.03,h*.4,spruce)
    b.pot(x,y+h*.08,z,r*.84,.01,h*.34,snow)
  }
}

// The model reads the authoritative round state. No independent timers, outcomes
// or hit targets. Bake stationary details together and move only the jointed parts.
export function makeActivity(game:Game) {
  const root = new Group()
  const ticks: ((s:Activity, t:number, age:number, blend:number) => void)[] = []
  const b = new Carving()
  function part(name:string, draw:(c:Carving)=>void, tick:Tick) {
    const c = new Carving()
    draw(c)
    const mesh = c.finish(root, name)!
    ticks.push((s,t,age,blend) => tick(mesh,s,t,age,blend))
    return mesh
  }
  const place = book[game][0]
  const outside = ['forest','lake','ridge','hall'].includes(place)
  const ice = place === 'lake'
  const surface = outside ? (ice ? 0x95d6ea : 0xe7f5ff) : 0xb27850
  // Oval music-box plinth, chamfered lip and a band of brass inlay.
  const plinth = (r:number,h:number,color:number) => {
    b.turn(0,floor+h,0,[[0,-.12],[r-.06,-.12],[r,-.06],[r,0],[r-.04,.035],[0,.035]],
      color,40,(a,r,y)=>[r*cos(a),y,r*.49*sin(a)])
  }
  plinth(3,-.24,trim)
  plinth(3.04,-.15,brass)
  plinth(3.08,-.035,surface)
  if (outside && game!=='stars') {
    pine(b,-2.33,-.57,1.63)
    pine(b,-1.85,-.82,1.05)
    pine(b,2.25,-.68,1.24)
    for (const x of [-2.26,2.25]) b.oval(x,floor,-.46,.63,.21,.56,snow)
  }
  if(game!=='stars') for (let i=0; i<14; i++) {
    star(b, (i%2 ? -1 : 1)*(1.77+(i*19%14)*.126), .6+(i*7%11)*.112, -1.3, .035+i%3*.02, i%3?snow:brass)
  }
  function steam(x:number,y:number) {
    for(let i=0;i<3;i++) part('steam', c=>c.oval(0,0,0,.086,.13,.09,snow), (m,s,t)=>{
      const p=(t*.61+i/3)%1
      m.visible = s.won || (game==='kettle' ? s.value>28 : s.list.some(Boolean))
      m.position.set(x+.09*sin(i+t*3), y+.78*p, 0)
      m.scale.setScalar(sin(p*PI))
      m.material.transparent=true
      m.material.opacity=.62*(1-p)
    })
  }
  if(game==='toast'||game==='kettle') {
    for(const dir of [-1,1]) {
      b.rod([-1.12,-.83,dir*.44],[1.12,-.83,-dir*.44],.21,wood,10)
      b.rod([-1.14,-.83,dir*.448],[-1.12,-.83,dir*.44],.15,crust)
      b.rod([1.14,-.83,-dir*.448],[1.12,-.83,-dir*.44],.15,crust)
    }
    for(let i=-2; i<=2; i++) part('flame', c=>{
      c.pot(0,.39,0,.28,.015,.78,0xf26926)
      c.pot(0,.24,.14,.21,.01,.48,glow)
    },(m,s,t)=>{
      const heat = s.won?.25 : s.mode==='running' ? (game==='toast'?1:.45+s.value*.009) : .15
      m.position.set(i*.3,-.72,i%2*.18)
      m.scale.y=heat*(1.3-Math.abs(i)*.21+.11*sin(t*9+i))
      m.rotation.z=.14*sin(i+t*5)
      m.material.emissive.setHex(0xff8024)
      m.material.emissiveIntensity=heat*.5
    })
    if(game==='toast') {
      part('skewer',c=>{
        c.rod([-2.8,0,0],[1.14,0,0],.05,wood)
        c.rod([-2.85,0,0],[-1.88,0,0],.12,red)
        c.turn(0,0,0,[[0,-.51],[.46,-.51],[.56,-.39],[.56,.39],[.46,.51],[0,.51]],snow,20)
      }, (m,s,t,age,blend)=>{
        m.position.y=.83+(s.won?.32:sin(t*3)*.035)
        m.rotation.z=-.13
        m.rotation.x+= (PI*s.step-m.rotation.x)*blend
        m.material.color.setHex(s.won?0xefaa66:ivory).lerp(brown,s.won?0:s.value*.01)
      })
      const brown = new Color(0x752412)
    } else {
      for(const d of [-1,1]) {
        b.rod([d*.76,floor,0],[d*.63,-.03,0],.06,iron)
        b.rod([d*.67,-.03,0],[d*.35,-.03,0],.06,iron)
      }
      b.turn(0,.25,0,[[0,-.33],[.64,-.33],[.88,-.06],[.77,.57],[.52,.68],[0,.68]],0x478187,20)
      ring(b,0,.8,-.25,.67,iron,.09)
      b.pot(0,.95,0,.63,.29,.17,brass,18)
      b.oval(0,1.11,0,.14,.11,.14,wood)
      b.rod([.6,.24,0],[1.14,.55,0],.19,brass)
      b.rod([1.12,.54,0],[1.29,.89,0],.14,brass)
      star(b,0,.31,.86,.27,glow)
      steam(1.29,.92)
    }
  } else if(game==='dough') {
    b.box(0,-.93,0,4,.21,1.98,crust,.1)
    for(let i=0;i<20;i++) b.oval(sin(i)*1.62,-.82,cos(1.2*i)*.79,.075,.015,.055,ivory)
    part('dough',c=>c.oval(0,0,0,1.08,.64,.83,0xffdb9c,18),(m,s,t,age)=>{
      const press=sin(PI*Math.min(1,age*3.6))
      const stretch=s.won?.86:1+s.step*.057+press*.09
      m.scale.set(stretch,1/stretch,1)
      m.position.set((s.step%2?1:-1)*press*.14,-.82+.64/stretch,0)
      m.rotation.z=press*(s.step%2?.13:-.13)
    })
    part('rolling pin',c=>{
      c.rod([-1.65,0,0],[1.65,0,0],.085,wood)
      c.rod([-1.08,0,0],[1.08,0,0],.24,0xc17a45,16)
      for(const x of [-1.12,1.12]) c.rod([x-.05,0,0],[x+.05,0,0],.17,brass)
    },(m,s,t,age)=>{
      m.position.set(0,.93-Math.min(s.step,8)*.047-.28*sin(PI*Math.min(1,age*3.6)),0)
      m.rotation.z=s.won?0:(s.step%2?1:-1)*.15
    })
  } else if(game==='order') {
    for(let i=0;i<3;i++) {
      const x=(i-1)*1.68
      b.pot(x,-.91,0,.54,.8,.24,ivory,18)
      b.pot(x,-.81,0,.8,.8,.05,brass,18)
      for(let kind=0;kind<4;kind++) part('dessert',c=>pastry(c,kind),(m,s,t,age)=>{
        m.visible=i<s.step && s.target[i]===kind
        m.position.set(x,-.78+(s.step===i+1?.55*max(0,1-age*5):0),0)
      })
    }
  } else if(game==='cocoa') {
    b.turn(0,floor,0,[[0,0],[.67,0],[.85,.16],[.99,1.61],[.88,1.61],[.72,.24],[0,.24]],red,22)
    b.turn(0,.57,0,[[.99,-.09],[1,.015],[.88,.015]],ivory,22)
    ring(b,1.05,-.21,0,.49,red,.13)
    star(b,0,-.16,.94,.39,ivory)
    part('cocoa',c=>c.pot(0,0,0,.88,.88,.06,snow,24),(m,s)=>{
      const [milk=0,cocoa=0,sugar=0]=s.list
      m.visible=milk+cocoa+sugar>0
      m.position.y=-.75+1.26*Math.min(1,(milk+cocoa+sugar)/Math.max(1,s.target.reduce((a,b)=>a+b,0)))
      m.material.color.setHex(ivory).lerp(chocolate, Math.min(1,cocoa*.36))
    })
    const chocolate = new Color(0x572916)
    part('spoon',c=>{
      c.rod([0,-.57,0],[0,1.41,0],.055,brass)
      c.oval(0,1.41,0,.11,.17,.1,brass)
    },(m,s,t)=>{
      m.rotation.z=-.37
      m.rotation.y=s.won?t*5:0
    })
    steam(-.38,.59)
  } else if(game==='bells'||game==='tune') {
    b.box(0,1.48,0,5.46,.18,.42,wood,.08)
    for(const x of [-2.55,2.55]) {
      b.box(x,.24,0,.17,2.56,.24,wood)
      b.oval(x,1.61,0,.14,.14,.14,brass)
    }
    for(let i=0;i<5;i++) {
      b.rod([i-2,.68,0],[i-2,1.48,0],.033,brass)
      part('chime',c=>{
        if(game==='bells') {
          c.turn(0,0,0,[[0,-.96],[.44,-.96],[.43,-.86],[.34,-.73],[.3,-.29],[.16,-.16],[0,-.16]],brass,16)
          c.oval(0,-1.02,0,.109,.13,.109,iron)
          c.rod([0,-.28,0],[0,.05,0],.064,red)
        } else {
          c.box(0,-.84,0,.78,1.62,.39,palette[i],.14)
          c.oval(0,-.24,.21,.07,.07,.045,ivory)
          star(c,0,-1.17,.23,.22)
        }
      },(m,s,t,age,blend)=>{
        const pitch=game==='bells'?(s.list[i]??i):i
        const hit=s.chosen===i||(s.mode!=='running'&&s.step>0&&s.target[s.step-1]===i&&age<.34)
        m.position.set(i-2,.86,0)
        m.rotation.z+=((hit?.18*sin(t*18):.025*sin(t*2+i))-m.rotation.z)*blend
        m.scale.y=game==='bells'?1.61-pitch*.19:1.04-pitch*.061
        m.material.emissive.setHex(0xffcf61)
        m.material.emissiveIntensity=hit?1:s.won?.27:0
      })
    }
  } else if(game==='beat') {
    b.pot(0,-.32,0,1.05,1.05,1.08,red,20)
    for(const y of [-.89,.23]) b.pot(0,y,0,1.15,1.15,.17,brass,20)
    for(let i=0;i<16;i++){
      const a=i*TAU/16, k=(i+1)*TAU/16
      b.rod([cos(a)*1.09,i%2?.21:-.9,sin(a)*1.09],[cos(k)*1.09,i%2?-.9:.21,sin(k)*1.09],.041,ivory)
    }
    b.pot(0,.32,0,1.03,1.03,.04,ivory,24)
    for(const side of [-1,1]) part('mallet',c=>{
      c.rod([0,0,0],[-side*1.39,.31,0],.063,wood)
      c.oval(-side*1.39,.31,0,.19,.19,.19,crust)
    },(m,s,t,age)=>{
      m.position.set(side*1.81,.33,.23)
      m.rotation.z=-side*(.4-.18*cos(s.value*.02*PI)-(s.step&&s.step%2===(side>0?1:0)?.66*max(0,1-age*4):0))
    })
  } else if(game==='berry') {
    for(let i=0;i<12;i++){
      const x=(i%4-1.5)*.81,y=1.21-Math.floor(i/4)*.783
      b.rod([0,floor,-.46],[x,y,-.32],.051,spruce)
      for(const d of [-1,1]) b.at(x+d*.18,y+.16,-.21,0,()=>{
        b.oval(0,0,0,.29,.135,.11,mint)
      },d*.66)
      part('fruit',c=>{
        c.oval(0,0,0,.28,.28,.28,snow)
        c.oval(-.08,.12,.246,.046,.046,.035,snow)
      },(m,s,t)=>{
        m.position.set(x,y+.025*sin(i+t*2),0)
        m.visible=s.list[i]!==-1
        m.material.color.setHex(s.list[i]===1?berry:mint)
      })
    }
  } else if(game==='match') {
    for(let i=0;i<8;i++) {
      const x=(i%4-1.5)*1.02,y=.91-Math.floor(i/4)*1.25
      part('snow tile',c=>{
        c.box(0,0,0,.88,1.05,.17,0x93d0e7,.115)
        star(c,0,0,.115,.31,snow)
        c.box(0,0,-.099,.71,.88,.064,snow,.08)
      },(m,s,t,age,blend)=>{
        m.position.set(x,y,0)
        m.rotation.y+=((s.open.includes(i)||s.list[i]===-1?PI:0)-m.rotation.y)*blend
        m.material.color.setHex(s.list[i]===-1?mint:snow)
      })
      part('token',c=>star(c,0,0,0,.33,snow),(m,s)=>{
        m.visible=s.list[i]===-1||s.open.includes(i)
        m.position.set(x,y,.2)
        m.material.color.setHex(s.list[i]===-1?brass:palette[s.list[i]])
      })
    }
  } else if(game==='wood') {
    b.pot(0,-.84,0,.85,.77,.45,wood,14)
    b.pot(0,-.59,0,.72,.72,.07,crust,14)
    for(const dir of [-1,1]) part('wood',c=>{
      c.box(0,.41,0,.51,.82,.86,wood,.04)
      c.box(0,.84,0,.49,.073,.79,crust,.03)
      c.box(0,.42,.43,.042,.75,.03,trim)
    },(m,s,t,age)=>{
      const fall=s.won?Math.min(1,age*4):max(0,sin(PI*Math.min(1,age*2)))
      m.position.set(dir*(.26+fall*.82),-.55-fall*.19,0)
      m.rotation.z=-dir*fall*1.12
    })
    part('axe',c=>{
      c.rod([0,0,0],[1.68,0,0],.09,wood)
      c.prism([[1.1,-.38],[1.98,-.38],[1.77,.25],[1.38,.25]],0,.24,iron)
      c.box(1.54,-.42,0,.9,.085,.24,snow,.03)
      c.box(1.58,.1,0,.35,.19,.31,red)
    },(m,s,t,age)=>{
      m.position.set(-1.59,.66,0)
      m.rotation.z=(s.mode==='running'?.54*s.value/100:.14)-.32*max(0,1-age*4)
    })
  } else if(game==='fish') {
    b.pot(0,floor+.015,0,1.18,1.18,.06,0x296f98,24)
    b.rod([-1.81,floor,.2],[-1.28,.51,.2],.067,wood)
    b.rod([-1.28,.51,.2],[0,1.59,0],.05,crust)
    b.oval(-1.59,-.41,.2,.17,.17,.17,brass)
    const line=part('line',c=>{
      c.rod([0,.02,0],[0,1,0],.012,ivory)
    },(m,s,t,age,blend)=>{
      const height=s.won?1.07:s.mode!=='running'?1.44:s.value?2.54:2.08+.042*sin(t*4)
      m.scale.y+=(height-m.scale.y)*blend
      m.position.y=1.59-m.scale.y
    })
    part('float',c=>{
      c.pot(0,.15,0,.16,.085,.31,red)
      c.pot(0,-.15,0,.085,.16,.31,snow)
    },m=>{m.position.y=line.position.y})
    part('fish',c=>{
      c.oval(0,0,0,.63,.32,.28,sky,12)
      c.prism([[-.9,-.3],[-.44,0],[-.9,.3]],0,.15,sky)
      c.oval(.31,.1,.25,.07,.07,.07,iron)
    },(m,s,t)=>{
      m.visible=s.won
      m.position.set(-.32,-.32,0)
      m.rotation.z=.92+.15*sin(t*8)
    })
  } else if(game==='curl') {
    for(let i=0;i<3;i++) b.pot(1.71,-1.03+i*.021,.34,.95-i*.29,.95-i*.29,.04,[sky,snow,0x296db0][i],24)
    part('stone',c=>{
      c.turn(0,0,0,[[0,0],[.44,0],[.59,.15],[.59,.39],[.45,.54],[0,.54]],0x687d95,18)
      c.pot(0,.54,0,.46,.39,.1,sky,18)
      c.rod([-.23,.56,0],[-.23,.77,0],.077,sky)
      c.rod([-.23,.77,0],[.27,.77,0],.077,sky)
    },(m,s,t,age,blend)=>{
      const x=s.won?1.71:-1.64-s.value*.004
      m.position.set(m.position.x+(x-m.position.x)*blend,floor+.05,.34)
      m.rotation.y=s.won?Math.min(age,1)*TAU:s.value*.01
    })
  } else if(game==='tracks'||game==='compass'||game==='trail') {
    if(game==='tracks') {
      b.oval(1.71,-.58,.19,.35,.46,.26,amber)
      b.oval(1.71,-.54,.34,.24,.31,.16,ivory)
      for(const d of [-1,1]) b.pot(1.71+d*.27,.29,.19,.21,0,.54,amber)
      b.oval(1.71,-.02,.19,.52,.38,.38,amber)
      b.oval(1.71,-.18,.42,.32,.21,.23,ivory)
      b.oval(1.71,-.11,.65,.07,.06,.05,iron)
      for(const d of [-1,1]) b.oval(1.71+d*.21,.04,.55,.051,.056,.046,iron)
    } else if(game==='compass') {
      b.prism([[.85,floor],[2.55,floor],[1.7,.32]],.14,.93,amber)
      b.prism([[1.31,floor],[2.09,floor],[1.7,-.09]],.618,.05,trim)
      b.rod([1.7,.25,.1],[1.7,1.1,.1],.035,wood)
      b.prism([[1.7,.68],[2.36,.88],[1.7,1.09]],.1,.068,red)
    } else {
      b.rod([1.88,floor,0],[1.88,1.11,0],.045,wood)
      b.prism([[1.88,.41],[2.82,.74],[1.88,1.09]],0,.1,red)
    }
    part('traveller',c=>{
      c.oval(0,.41,0,.38,.46,.37,snow)
      c.oval(0,1.06,0,.39,.38,.39,snow)
      c.pot(0,1.39,0,.43,.27,.32,red)
      c.oval(0,1.59,0,.115,.115,.115,snow)
      c.pot(0,.79,0,.41,.37,.16,red)
      c.rod([0,1.05,.32],[.27,1.06,.53],.079,amber)
      for(const d of [-1,1]){
        c.oval(d*.147,1.16,.33,.041,.046,.051,iron)
        c.rod([d*.27,.6,0],[d*.63,.83,0],.042,wood)
      }
    },(m,s,t,age,blend)=>{
      const index=max(0,s.chosen)
      const x=-1.52+(index%5)*.51,z=-.36+Math.floor(index/5)*.24
      m.position.x+=(x-m.position.x)*blend
      m.position.z+=(z-m.position.z)*blend
      m.position.y=floor+(game==='trail'?0:.22*sin(PI*Math.min(1,age*4)))
      m.rotation.z=.06*sin(t*3)
    })
  } else if(game==='light') {
    b.box(0,.07,0,2.14,2.22,1.06,wood)
    b.prism([[-1.29,1.1],[1.29,1.1],[0,1.93]],0,1.29,red)
    b.oval(0,1.43,.68,.26,.26,.07,ivory,16)
    b.rod([0,1.43,.76],[0,1.61,.76],.023,iron)
    b.rod([0,1.43,.76],[.13,1.36,.76],.023,iron)
    for(let i=0;i<9;i++){
      const x=(i%3-1)*.66, y=.55-Math.floor(i/3)*.65
      b.arch(x,y-.05,.56,.52,.61,.09,trim)
      b.box(x,y,.72,.045,.45,.04,wood)
      part('window',c=>c.arch(x,y,.63,.42,.5,.08,snow),(m,s,t,age,blend)=>{
        m.material.color.setHex(s.list[i]?glow:iron)
        m.material.emissive.setHex(0xff9a32)
        m.material.emissiveIntensity+=((s.list[i]?.82:0)-m.material.emissiveIntensity)*blend
      })
    }
  } else if(game==='lens') {
    for(const dx of [-.79,.79,0]) b.rod([0,.17,0],[dx,floor,dx?0:.72],.066,wood)
    b.at(0,.31,0,0,()=>{
      b.rod([-1.18,0,0],[1.13,0,0],.36,brass,16)
      b.rod([-1.57,0,0],[-1.18,0,0],.21,iron)
      b.rod([1.06,0,0],[1.22,0,0],.441,iron,16)
      for(const x of [-.91,.73]) b.rod([x-.056,0,0],[x+.056,0,0],.38,wood)
    },.43)
    for(const i of [0,1]) part('focus',c=>star(c,0,0,0,.23,i?brass:sky),(m,s,t)=>{
      const error=(s.list[i]??0)-(s.target[i]??0)
      m.position.set(1.99+error*.12,1.35+(i?1:-1)*error*.077,i*.07)
      m.rotation.z=t*.31
    })
  } else if(game==='stars') {
    const points:Point[]=[[-2.61,.91,0],[-1.39,1.4,0],[-.32,.87,0],[.67,.33,0],[.48,-.56,0],[2.05,-.36,0],[2.36,.63,0]]
    points.forEach(([x,y,z],i)=>{
      part('star',c=>star(c,0,0,0,.259,snow),(m,s,t)=>{
        m.position.set(x,y,z)
        m.scale.setScalar(i<s.step?1:i===s.step?.81+.14*sin(t*4):.46)
        m.material.color.setHex(i<=s.step?glow:0x9ccaf4)
      })
      if(i)part('connection',c=>c.rod(points[i-1],[x,y,z],.026,glow),(m,s)=>{m.visible=i<s.step})
    })
  } else if(game==='parcel') {
    for(let i=0;i<5;i++) part('parcel', c=>{
      c.box(0,.4,0,.79,.78,.74,palette[i],.046)
      c.box(0,.72,0,.86,.16,.82,palette[i],.04)
      c.box(0,.42,0,.107,.82,.84,ivory)
      c.box(0,.42,0,.87,.82,.098,ivory)
      for(const d of [-1,1]) ring(c,d*.12,.91,0,.116,glow,.038)
    },(m,s,t,age)=>{
      m.visible=i>=s.step||s.won
      m.position.set(i-2,floor+(i===s.step?.52+.06*sin(t*4):0),.21)
      m.rotation.y=i===s.step?t:0
    })
  } else if(game==='wreath'||game==='yarn') {
    if(game==='wreath') {
      for(let i=0;i<30;i++) {
        const a=i*TAU/30
        b.at(1.23*sin(a),.31+1.23*cos(a),0,0,()=>{
          b.oval(0,0,0,.35,.18,.18,i%2?spruce:mint)
        },-a+.48)
      }
      star(b,0,1.56,.23,.33)
    } else {
      for(const d of [-1,1]) b.rod([d*2.15,1.38,0],[-d*1.17,-.76,0],.053,wood)
      for(let i=0;i<5;i++){
        b.box(i*.56-1.12,.01,0,.55,1.49,.18,i%2?red:spruce,.07)
        for(let j=-1;j<2;j++) b.rod([i*.56-1.12+.14*j,-.69,0],[i*.56-1.12+.14*j,-.98,0],.054,ivory)
      }
    }
    for(let i=0;i<5;i++) {
      const a=(i+.5)*PI/5
      const x=game==='wreath'?sin(a)*1.23:i*.56-1.12
      const y=game==='wreath'?.31+cos(a)*1.23:.82
      for(const side of (game==='wreath'?[-1,1]:[1])) part('stitch',c=>{
        if(game==='wreath') c.oval(0,0,0,.229,.229,.23,snow)
        else c.box(0,0,0,.54,.42,.31,snow,.11)
      },(m,s,t,age)=>{
        m.visible=side<0||i<s.step
        m.position.set(side*x,y,.18)
        m.material.color.setHex(palette[s.target[i]??0])
        m.scale.setScalar(side>0&&i===s.step-1?1+.24*max(0,1-age*3):1)
      })
    }
  }
  b.finish(root,'plinth')
  let previous=-1, changed=-1
  function update(s:Activity, time:number, dt:number, reduced:boolean) {
    if(previous!==s.step) {
      changed=s.step && previous!==-1?time:-1
      previous=s.step
    }
    const age=reduced?10:time-changed
    const blend=reduced||!dt?1:1-Math.exp(-13*dt)
    for(const tick of ticks) tick(s,time,age,blend)
    root.rotation.y=reduced?0:.036*sin(time*.8)
  }
  return {root,update}
}

function pastry(c:Carving,kind:number) {
  if(kind===0) {
    c.pot(0,.21,0,.39,.64,.41,crust,14)
    c.pot(0,.43,0,.53,.53,.05,glow,14)
  } else if(kind===1) {
    c.pot(0,.38,0,.54,.39,.76,glow,16)
    c.pot(0,.78,0,.39,.39,.068,amber,16)
  } else if(kind===2) {
    for(let n=0;n<3;n++) c.pot(0,.14+n*.24,0,.59,.63,.22,crust,16)
    c.box(0,.74,0,.39,.14,.39,glow,.05)
  } else {
    c.rod([0,.44,-.38],[0,.44,.38],.49,crust,16)
    c.rod([0,.44,.38],[0,.44,.41],.37,ivory,16)
    ring(c,0,.44,.435,.229,red,.064)
  }
}
