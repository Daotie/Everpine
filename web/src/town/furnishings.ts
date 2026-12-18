import { Group, Mesh } from 'three'
import { Carving, TAU, star, brass, glow, iron, ivory, red, snow, spruce, stone, trim, wood } from './carving'
import { pine } from './models'

const teal=0x478e85,cherry=0xcc5046,oak=0xd79860,coffee=0x7d4230,caramel=0xc37d48
const catalog=new Map<string,Group>()
let loading:Promise<void>|undefined
// Copy GPU resources on placement so disposing a room cannot invalidate another room.
export function preloadModels(){
  return loading??=(async()=>{
    const {GLTFLoader}=await import('three/examples/jsm/loaders/GLTFLoader.js')
    const url=new URL('./hearth-v1.glb',import.meta.url)
    const {scene}=await new GLTFLoader().loadAsync(url.href)
    for(const node of scene.children){
      if(!node.children.length)continue
      const wrapper=new Group()
      wrapper.name=node.name
      for(const child of [...node.children])wrapper.add(child)
      catalog.set(node.name,wrapper)
    }
  })().catch(()=>{loading=undefined})
}

function legs(b:Carving,x:number,z:number,h:number){
  for(const s of [-1,1])for(const t of [-1,1]){
    b.rod([s*x,0,t*z],[s*x*.914,h,t*z*.914],.055,wood)
    b.pot(s*x,.056,t*z,.057,.058,.086,brass)
  }
}
function drawers(b:Carving,x:number,y:number,z:number,w:number){
  b.box(x,y,z,w,.292,.72,wood,.037)
  b.box(x,y,z+.373,w-.062,.234,.046,oak,.037)
  b.oval(x,y,z+.419,.044,.036,.047,brass)
}
function cushion(b:Carving,x:number,y:number,z:number,w:number,h:number,d:number,paint:number){
  b.turn(x,y,z,[[0,-1],[.886,-.94],[1,-.38],[1,.38],[.886,.94],[0,1]],paint,16,(a,r,t)=>{
    const f=(v:number)=>Math.sign(v)*Math.pow(Math.abs(v),.367)
    return [w/2*f(Math.cos(a))*r,h*t/2,d/2*f(Math.sin(a))*r]
  })
}
function vase(b:Carving,x:number,y:number,z:number,s:number){
  b.turn(x,y,z,[[0,0],[.23*s,0],[.302*s,.35*s],[.321*s,.37*s],[.317*s,.46*s],[0,.46*s]],caramel)
  b.pot(x,y+s*.456,z,.26*s,.26*s,.022*s,trim)
  for(let k=0;k<8;k++){
    const a=TAU*k/8
    b.at(x,y+s*.437,z,a,()=>{
      b.oval(.135*s,.27*s,0,.147*s,(.41+.121*Math.sin(k*4))*s,.069*s,k%2?spruce:teal)
    },-.53)
  }
}
function books(b:Carving,x:number,y:number,z:number,n:number){
  for(let k=0;k<n;k++){
    const h=.351+.068*Math.sin(k*4.68+x)
    const u=x+k*.131
    b.box(u,y+h/2,z,.129,h,.297,[red,teal,caramel,0x596092,0x903145][k%5],.012)
    b.box(u,y+.082,z+.153,.129,.025,.013,brass)
  }
}

export function furniture(kind:string){
  if(kind!=='mailbox' && !loading && typeof document!=='undefined')void preloadModels()
  const source=catalog.get(kind)
  if(source){
    const instance=source.clone(true)
    instance.traverse(node=>{
      if(node instanceof Mesh){
        node.geometry=node.geometry.clone()
        node.material=node.material.clone()
        node.castShadow=node.receiveShadow=!node.material.emissive?.getHex()
      }
    })
    return instance
  }
  const group=new Group(),b=new Carving(),light=new Carving()
  group.name=kind
  switch(kind){
    case 'tree':{
      const fir=pine(75,true,false)
      fir.scale.setScalar(.534)
      group.add(fir)
      break
    }
    case 'fireplace':{
      b.box(0,.841,-.13,1.77,1.68,.64,0xa84b3e,.04)
      for(let j=0;j<7;j++){
        b.box(0,.247*j+.037,.199,1.77,.035,.02,0xd19376)
        for(let i=0;i<3;i++)b.box(-.71+i*.55+j%2*.26,.247*j+.164,.201,.031,.23,.023,0xd19376)
      }
      b.arch(0,.127,.225,1.45,1.303,.091,0xd18c66)
      b.arch(0,.128,.28,1.22,1.163,.09,0x402c34)
      b.box(0,.099,0,1.974,.206,.974,stone,.047)
      b.box(0,1.67,-.05,1.967,.164,.867,wood,.042)
      for(const s of [-1,1]){
        b.rod([s*.418,.277,.391],[-s*.319,.38,.395],.069,wood)
        b.box(.551*s,1.408,.342,.189,.311,.109,red,.042)
        b.box(.599*s,1.258,.342,.289,.132,.107,red,.05)
        b.box(.553*s,1.541,.342,.218,.088,.122,ivory,.024)
      }
      for(let k=-1;k<=1;k++)light.turn(k*.175,.349,.383,[[0,0],[.124,.087],[.101,.241],[0,k?.465:.727]],k?0xff5731:glow,7,(a,r,h)=>[r*Math.cos(a)+Math.sin(h*8)*.05,h,.055*Math.sin(a)*r/.124])
      vase(b,-.621,1.75,-.12,.509)
      star(b,.13,1.987,-.033,.277)
      break
    }
    case 'book':{
      legs(b,.352,.332,.797)
      b.box(0,.797,0,.913,.137,.743,wood,.035)
      b.box(0,.895,0,.848,.059,.572,red,.026)
      for(const s of [-1,1]){
        b.at(s*.186,.959,0,0,()=>{
          b.box(0,0,0,.374,.076,.52,ivory,.023)
          for(let k=-2;k<3;k++)b.box(0,.043,.081*k,.241+.035*Math.cos(k),.014,.016,stone)
        },s*.112)
      }
      b.rod([.241,1.019,.282],[.396,1.421,.203],.02,brass)
      break
    }
    case 'photo':{
      b.box(0,1.044,-.177,1.912,1.801,.128,wood,.077)
      b.box(0,1.04,-.089,1.765,1.669,.067,0xc38963)
      for(const s of [-1,1])b.box(s*.79,.219,0,.148,.437,.684,wood,.043)
      for(let j=0;j<2;j++)for(let k=-1;k<=1;k++){
        b.at(k*.552,.709+.687*j,.024,0,()=>{
          b.box(0,0,0,.493,.568,.072,ivory)
          b.box(0,.044,.044,.425,.384,.032,j?0x6588aa:0x9abcca)
          b.oval(.087,.131,.073,.064,.058,.012,j?brass:snow)
          b.prism([[-.202,-.136],[.116,-.136],[-.086,.096]],.07,.016,spruce)
          b.prism([[-.059,-.136],[.203,-.136],[.089,.041]],.083,.014,snow)
          b.oval(0,.24,.082,.035,.036,.027,red)
        },.112*Math.sin(5.2*k+j+1.3))
      }
      break
    }
    case 'record':{
      legs(b,.31,.327,.61)
      drawers(b,0,.561,0,.797)
      b.box(0,.741,0,.889,.092,.818,oak,.043)
      b.pot(-.099,.805,.023,.274,.274,.038,iron,24)
      b.pot(-.099,.829,.023,.097,.097,.017,red,16)
      b.rod([.267,.832,.266],[.074,.832,.141],.018,brass)
      b.rod([.267,.832,.266],[.267,.768,.266],.038,brass)
      b.at(.24,.87,-.221,-.674,()=>{
        b.turn(0,0,0,[[.064,0],[.069,.186],[.114,.378],[.254,.463],[.303,.522],[.289,.542],[.224,.487],[.093,.393],[.052,.18],[.038,0]],brass,18)
      },0,.68)
      b.rod([.24,.879,-.221],[.24,.764,-.221],.071,wood)
      break
    }
    case 'mailbox':{
      b.box(0,.106,0,.69,.195,.614,wood,.046)
      b.pot(0,.691,0,.101,.091,1.312,wood)
      b.arch(0,1.059,0,.727,.749,.864,red)
      b.arch(0,1.118,.437,.598,.614,.069,cherry)
      b.box(0,1.465,.478,.421,.058,.023,trim)
      b.box(.378,1.627,0,.053,.521,.063,brass)
      b.box(.38,1.873,-.109,.061,.17,.262,teal)
      break
    }
    case 'sofa':case 'chair':{
      const sofa=kind==='sofa',count=sofa?3:1,width=sofa?2.866:.946
      legs(b,width*.411,.368,.31)
      cushion(b,0,.309,.013,width,.292,.921,sofa?spruce:coffee)
      cushion(b,0,.728,-.33,width,.931,.303,sofa?teal:caramel)
      for(let k=0;k<count;k++){
        const span=(width-.272)/count
        const u=(k-(count-1)/2)*span
        cushion(b,u,.518,.104,span-.016,.213,.707,sofa?0x72a39b:0xde9969)
        cushion(b,u,.895,-.189,span-.019,.565,.251,sofa?0x5d948f:0xd2915e)
        b.oval(u,.921,-.061,.042,.041,.018,sofa?spruce:coffee)
      }
      for(const s of [-1,1]){
        cushion(b,s*(width/2-.078),.641,.067,.143,.447,.809,sofa?teal:caramel)
        if(sofa)b.at(s*.983,.864,.111,0,()=>cushion(b,0,0,0,.456,.463,.209,s===1?ivory:red),s*.32)
      }
      break
    }
    case 'bed':{
      legs(b,.814,1.357,.451)
      b.box(0,.411,0,1.937,.305,2.896,wood,.085)
      b.arch(0,.276,-1.359,1.914,1.137,.212,wood)
      cushion(b,0,.687,.061,1.822,.331,2.702,ivory)
      cushion(b,0,.864,.534,1.898,.197,1.812,0xba5250)
      for(let k=-3;k<=3;k++)b.box(k*.256,.965,.541,.025,.017,1.533,cherry)
      for(const s of [-1,1]){
        cushion(b,s*.452,.954,-.865,.836,.268,.556,ivory)
        b.box(0,.962,s*.675+.556,1.736,.026,.067,ivory,.021)
      }
      break
    }
    case 'table':{
      b.turn(0,0,0,[[0,0],[.49,0],[.43,.123],[.123,.266],[.134,.744],[.597,.878],[0,.878]],wood)
      b.pot(0,.914,0,.885,.915,.137,oak,24)
      b.pot(0,.984,0,.492,.492,.031,teal,18)
      vase(b,.092,.997,-.047,.72)
      break
    }
    case 'lamp':{
      b.pot(0,.061,0,.286,.24,.117,brass)
      b.pot(0,.846,0,.041,.033,1.589,wood)
      light.pot(0,1.646,0,.427,.251,.571,0xffdb94,12)
      b.pot(0,1.364,0,.438,.438,.051,brass,12)
      b.pot(0,1.922,0,.263,.263,.046,brass,12)
      b.oval(0,1.993,0,.068,.084,.071,wood)
      break
    }
    case 'plant':vase(b,0,0,0,.962);break
    case 'desk':{
      legs(b,.832,.338,.898)
      b.box(0,.91,0,1.913,.128,.92,oak,.041)
      drawers(b,.456,.709,-.046,.793)
      books(b,-.777,.974,-.173,5)
      b.box(.313,.992,.075,.556,.028,.594,ivory)
      b.rod([.561,1.024,.295],[.47,1.024,-.089],.021,red)
      break
    }
    case 'shelf':{
      b.box(0,1.14,-.27,1.877,2.28,.157,coffee)
      for(const s of [-1,1])b.box(.9*s,1.154,0,.127,2.309,.616,wood,.029)
      for(let k=0;k<=4;k++){
        b.box(0,.067+.548*k,0,1.891,.105,.651,oak,.036)
        if(k<4)books(b,-.726,.119+.548*k,.053,7+k)
      }
      vase(b,.537,.119,0,.448)
      star(b,.516,.911,.084,.261)
      break
    }
    case 'stool':{
      legs(b,.278,.268,.541)
      b.pot(0,.518,0,.413,.427,.132,wood,14)
      cushion(b,0,.647,0,.794,.194,.788,cherry)
      break
    }
    case 'gift':{
      b.box(0,.364,0,.747,.719,.723,cherry,.053)
      b.box(0,.644,0,.792,.182,.781,red,.033)
      b.box(0,.379,0,.121,.742,.799,brass)
      b.box(0,.381,0,.803,.763,.133,brass)
      for(const s of [-1,1])b.at(.131*s,.825,0,0,()=>b.oval(0,0,0,.155,.069,.081,brass),.435*s)
      break
    }
    case 'clock':{
      b.arch(0,0,0,.867,2.327,.478,wood)
      b.box(0,.119,0,.946,.228,.621,coffee,.061)
      b.arch(0,.241,.249,.548,1.126,.065,trim)
      b.rod([0,1.331,.283],[.049,.541,.283],.024,brass)
      b.oval(.049,.536,.302,.163,.161,.048,brass)
      b.at(0,1.794,.277,0,()=>{
        b.pot(0,0,0,.372,.372,.127,brass,20)
        b.pot(0,.073,0,.312,.312,.036,ivory,20)
      },0,Math.PI/2)
      b.rod([0,1.794,.386],[-.154,1.926,.386],.019,iron)
      b.rod([0,1.794,.386],[.127,1.886,.386],.022,iron)
      break
    }
    case 'bear':{
      b.oval(0,.377,0,.286,.377,.238,caramel)
      b.oval(0,.872,0,.342,.336,.27,caramel,12)
      b.oval(0,.793,.226,.173,.124,.121,ivory)
      b.oval(0,.822,.351,.059,.046,.039,iron)
      b.pot(0,.596,0,.291,.261,.142,red)
      for(const s of [-1,1]){
        b.oval(.251*s,1.093,0,.118,.139,.105,coffee)
        b.oval(.139*s,.919,.247,.038,.045,.031,iron)
        b.oval(.173*s,.123,.175,.146,.119,.162,coffee)
        b.oval(.29*s,.396,.075,.121,.211,.106,caramel)
      }
      break
    }
    case 'piano':{
      b.box(0,.88,-.177,1.88,1.76,.49,coffee,.068)
      b.box(0,1.79,-.172,1.96,.122,.574,wood,.052)
      b.box(0,1.34,.08,1.54,.48,.062,trim,.036)
      b.box(0,1.115,.133,1.6,.049,.101,brass)
      b.box(0,.856,.222,1.91,.198,.493,wood,.038)
      for(let j=0;j<21;j++){
        const x=(j-10)*.078
        b.box(x,.965,.274,.074,.056,.354,ivory)
        if(![2,6].includes(j%7))b.box(x+.039,1.014,.196,.051,.056,.203,iron)
      }
      for(const s of [-1,1]){
        b.rod([s*.861,.025,.338],[s*.861,.87,.338],.062,wood)
        b.box(s*.085,.113,.163,.077,.061,.274,brass,.025)
        b.box(s*.166,1.304,.141,.32,.334,.025,ivory)
        for(let i=0;i<5;i++)b.box(s*.166,1.239+.033*i,.157,.257,.008,.01,iron)
      }
      vase(b,.61,1.851,-.124,.551)
      break
    }
    case 'wardrobe':{
      legs(b,.76,.345,.19)
      b.box(0,1.231,-.045,1.859,2.127,.799,wood,.045)
      b.box(0,2.327,-.035,1.979,.113,.905,coffee,.045)
      for(const s of [-1,1]){
        b.arch(s*.44,.235,.367,.849,1.99,.083,teal)
        b.arch(s*.44,.349,.415,.68,1.739,.025,spruce)
        star(b,s*.44,1.77,.444,.159)
        b.oval(s*.138,1.091,.445,.049,.049,.048,brass)
      }
      break
    }
    case 'cocoa':{
      for(const s of [-1,1])for(const t of [-1,1]){
        b.at(s*.758,.142,t*.348,0,()=>{
          b.pot(0,0,0,.137,.137,.086,iron)
          b.pot(0,0,0,.067,.067,.099,brass)
        },0,Math.PI/2)
        b.rod([s*.758,.193,t*.348],[s*.758,1.022,t*.348],.037,brass)
      }
      for(const y of [.302,.871])b.box(0,y,0,1.739,.088,.818,oak,.037)
      b.rod([-.758,1.022,-.348],[-.758,1.022,.348],.044,brass)
      books(b,-.618,.347,-.082,6)
      b.pot(-.411,1.206,0,.232,.194,.571,teal)
      b.pot(-.411,1.514,0,.21,.185,.069,brass)
      b.oval(-.411,1.606,0,.057,.068,.057,coffee)
      for(const z of [-.201,.179]){
        b.pot(.314,1.053,z,.122,.164,.272,ivory)
        b.pot(.314,1.193,z,.135,.135,.011,coffee)
        b.oval(.328,1.212,z,.059,.046,.061,snow)
        for(let k=0;k<6;k++){
          const a=k*Math.PI/6, d=a+Math.PI/6
          b.rod([.453+.109*Math.sin(a),1.061+.085*Math.cos(a),z],[.453+.109*Math.sin(d),1.061+.085*Math.cos(d),z],.024,ivory)
        }
      }
      break
    }
    case 'bench':{
      legs(b,.861,.299,.525)
      b.box(0,.482,-.02,1.902,.163,.849,oak,.045)
      cushion(b,0,.642,-.017,1.869,.199,.829,teal)
      for(const s of [-1,1]){
        b.box(s*.922,.734,0,.085,.491,.805,wood,.034)
        b.at(s*.675,.862,-.113,0,()=>cushion(b,0,0,0,.361,.388,.47,s<0?ivory:cherry),-.23*s)
      }
      break
    }
    case 'ottoman':{
      b.turn(0,0,0,[[0,0],[.362,0],[.449,.081],[.461,.367],[.398,.526],[.273,.553],[0,.541]],0xbb5651,36,
        (a,r,t)=>{const k=r*(1+.029*Math.cos(18*a));return [Math.cos(a)*k,t,Math.sin(a)*k]})
      for(let i=0;i<18;i++)b.at(0,.282,0,i*TAU/18,()=>b.box(0,0,.47,.074,.074,.02,ivory),Math.PI/4)
      b.pot(0,.548,0,.073,.065,.028,brass)
      break
    }
    case 'fox':{
      b.oval(0,.286,-.111,.29,.269,.318,ivory,12)
      b.oval(0,.689,.048,.348,.299,.272,snow,12)
      for(const s of [-1,1]){
        b.prism([[s*.212-.125,.839],[s*.212+.125,.839],[s*.345,1.177]],.014,.134,ivory)
        b.prism([[s*.23-.072,.878],[s*.23+.072,.878],[s*.31,1.093]],.092,.028,0xdf9684)
        b.oval(s*.147,.699,.284,.037,.047,.03,iron)
        b.oval(s*.129,.086,.128,.097,.083,.162,stone)
      }
      b.oval(0,.599,.29,.158,.112,.129,ivory)
      b.oval(0,.637,.411,.052,.04,.03,iron)
      b.pot(0,.441,.022,.261,.232,.128,teal)
      b.oval(.319,.161,-.107,.145,.143,.321,stone)
      b.oval(.347,.189,.179,.119,.122,.161,snow)
      break
    }
    case 'sleigh':{
      for(const s of [-1,1]){
        const z=s*.326
        b.rod([-.923,.057,z],[.707,.057,z],.05,red)
        b.rod([.707,.057,z],[.941,.284,z],.05,red)
        b.rod([.941,.284,z],[.827,.457,z],.05,red)
        for(const x of [-.611,.496])b.box(x,.256,z,.118,.374,.106,oak,.032)
      }
      for(let j=-2;j<=2;j++)b.box(-.12,.443,j*.172,1.59,.091,.146,caramel,.036)
      b.box(-.535,.66,0,.532,.341,.572,spruce,.038)
      b.box(-.535,.66,0,.114,.366,.591,brass)
      b.box(-.535,.66,0,.562,.369,.113,brass)
      break
    }
    case 'lantern':{
      b.pot(0,.129,0,.391,.349,.241,iron,8)
      light.pot(0,.593,0,.293,.311,.686,glow,8)
      for(let j=0;j<8;j++){
        const a=j*TAU/8
        b.rod([.306*Math.sin(a),.237,.306*Math.cos(a)],[.326*Math.sin(a),.931,.326*Math.cos(a)],.025,brass)
      }
      b.pot(0,1.053,0,.407,.124,.262,iron,8)
      b.pot(0,1.185,0,.129,.117,.088,brass,8)
      for(let j=0;j<12;j++){
        const a=j*TAU/12
        b.rod([.156*Math.cos(a),1.337+.156*Math.sin(a),0],[.156*Math.cos(a+TAU/12),1.337+.156*Math.sin(a+TAU/12),0],.024,brass)
      }
      star(b,0,.611,.333,.183)
      break
    }
    case 'easel':{
      for(const x of [-.368,.368])b.rod([x,.024,.232],[0,1.95,-.097],.051,wood)
      b.rod([0,.021,-.408],[0,1.734,-.073],.043,wood)
      b.box(0,.766,.163,.979,.086,.28,oak,.024)
      b.box(0,1.3,.114,.936,1.024,.072,ivory,.027)
      b.box(0,1.3,.157,.833,.928,.027,0x3a5879)
      b.oval(.189,1.55,.18,.117,.117,.026,ivory)
      b.prism([[-.411,.897],[.262,.897],[-.138,1.354]],.185,.018,0x90b5c7)
      b.prism([[-.205,.87],[.411,.87],[.172,1.17]],.204,.022,snow)
      for(const x of [-.32,-.143,.239]){
        b.prism([[x-.083,.855],[x+.083,.855],[x,x<0?1.166:1.074]],.231,.018,spruce)
      }
      break
    }
    case 'rug':{
      cushion(b,0,.028,0,2.744,.053,1.933,red)
      cushion(b,0,.052,0,2.61,.029,1.81,ivory)
      cushion(b,0,.068,0,2.55,.024,1.743,spruce)
      for(const s of [-1,1]){
        for(let i=-6;i<=6;i++)b.box(1.397*s,.024,i*.112,.18,.029,.045,ivory)
        for(let j=-2;j<=2;j++)b.at(j*.432,.083,s*.417,Math.PI/4,()=>b.box(0,0,0,.21,.012,.21,j%2?ivory:brass))
      }
      b.at(0,.089,0,0,()=>star(b,0,0,0,.274,ivory),0,-Math.PI/2)
      break
    }
    case 'screen':{
      for(let k=-1;k<=1;k++){
        b.at(k*.615,0,k?.116:0,-k*.38,()=>{
          b.box(0,1.07,0,.641,2.14,.083,wood,.04)
          b.box(0,1.17,0,.533,1.708,.099,ivory,.025)
          for(let j=0;j<3;j++)b.prism([[-.223+j*.026,.439+j*.314],[.223-j*.026,.439+j*.314],[0,1.06+j*.314]],.06,.02,j%2?spruce:teal)
          star(b,0,1.827,.084,.085)
        })
      }
      break
    }
    case 'telescope':{
      for(let j=0;j<3;j++){
        const a=j*TAU/3
        b.rod([.409*Math.cos(a),.028,.409*Math.sin(a)],[0,1.147,0],.041,wood)
      }
      b.pot(0,1.207,0,.145,.114,.218,brass)
      b.at(0,1.331,0,.65,()=>{
        b.pot(0,0,0,.074,.139,.929,0x315271,12)
        for(const [y,r] of [[-.439,.085],[.14,.128],[.411,.162]])b.pot(0,y,0,r,r,.074,brass,12)
        b.pot(0,.467,0,.108,.108,.018,0x98cde2,12)
      },0,1.029)
      break
    }
    default:throw new Error('暂时没有这件家具')
  }
  b.finish(group,'frame')
  light.finish(group,kind==='fireplace'?'fire':'lights',.73)
  return group
}
