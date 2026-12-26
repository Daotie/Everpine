export type FireworkShape='chrysanthemum'|'willow'|'ring'|'heart'|'star'|'number'|'text'
export type FireworkEffect='glitter'|'crackle'|'gold-tail'
export type FireworkDesign={id:string;seed:number;shape:FireworkShape;glyph?:string;color:string;size:number;effect:FireworkEffect;x:number;y:number}
export type BurstPoint={x:number;y:number;z:number;delay:number;weight:number}
const shapes=new Set<FireworkShape>(['chrysanthemum','willow','ring','heart','star','number','text'])
const effects=new Set<FireworkEffect>(['glitter','crackle','gold-tail'])
const clamp=(n:number,min:number,max:number)=>Math.min(max,Math.max(min,n))
export function hashSeed(seed:number,index:number){
 let x=(seed|0)+Math.imul(index+1,0x9e3779b1)
 x=Math.imul(x^(x>>>16),0x21f0aaad);x=Math.imul(x^(x>>>15),0x735a2d97)
 return ((x^(x>>>15))>>>0)/4294967296
}
export function validateFirework(input:FireworkDesign):FireworkDesign{
 if(!input||typeof input.id!=='string'||input.id.length<1||input.id.length>80)throw Error('invalid firework id')
 if(!Number.isInteger(input.seed))throw Error('invalid firework seed')
 if(!shapes.has(input.shape))throw Error('invalid firework shape')
 if(!effects.has(input.effect))throw Error('invalid firework effect')
 if(!/^#[a-f0-9]{6}$/i.test(input.color))throw Error('invalid firework color')
 if(!Number.isFinite(input.size)||input.size<.6||input.size>1.6)throw Error('invalid firework size')
 if(!Number.isFinite(input.x)||input.x<0||input.x>1||!Number.isFinite(input.y)||input.y<0||input.y>1)throw Error('invalid firework launch position')
 if(input.glyph!==undefined&&(typeof input.glyph!=='string'||[...input.glyph].length>8))throw Error('invalid firework glyph')
 return {...input,color:input.color.toUpperCase()}
}
function glyphSamples(glyph:string,seed:number){
 if(typeof document==='undefined'||!glyph)return [] as Array<[number,number]>
 const canvas=document.createElement('canvas');canvas.width=128;canvas.height=128
 const ctx=canvas.getContext('2d');if(!ctx)return []
 ctx.fillStyle='#000';ctx.fillRect(0,0,128,128);ctx.fillStyle='#fff';ctx.textAlign='center';ctx.textBaseline='middle'
 let size=76
 do{ctx.font='800 '+size+'px system-ui';if(ctx.measureText(glyph).width<=112)break;size-=4}while(size>24)
 ctx.fillText(glyph,64,65,112)
 const pixels=ctx.getImageData(0,0,128,128).data,points:Array<[number,number]>=[]
 for(let y=9;y<119;y+=3)for(let x=9;x<119;x+=3){const i=(y*128+x)*4;if(pixels[i]>100&&hashSeed(seed,x+y*128)>.23)points.push([(x-64)/42,(64-y)/42])}
 return points
}
export function burstPoints(design:FireworkDesign,count=210):BurstPoint[]{
 const f=validateFirework(design),rng=(i:number)=>hashSeed(f.seed,i),out:BurstPoint[]=[]
 const points=f.shape==='number'||f.shape==='text'?glyphSamples(f.glyph??(f.shape==='number'?'7':''),f.seed):[]
 for(let i=0;i<count;i++){
  const u=rng(i*5),v=rng(i*5+1),w=rng(i*5+2),a=2*Math.PI*u
  let x=Math.cos(a),y=Math.sin(a),z=2*v-1
  if(f.shape==='ring'){x=Math.cos(a);y=0;z=Math.sin(a)}
  else if(f.shape==='willow'){const theta=Math.acos(2*v-1);x=Math.sin(theta)*Math.cos(a);z=Math.sin(theta)*Math.sin(a);y=-.3-.7*v}
  else if(f.shape==='heart'){const t=2*Math.PI*u;x=16*Math.sin(t)**3/17;y=(13*Math.cos(t)-5*Math.cos(2*t)-2*Math.cos(3*t)-Math.cos(4*t))/17;z=(2*v-1)*.17}
  else if(f.shape==='star'){const angle=2*Math.PI*u,r=(i%2===0?1:.47);x=Math.cos(angle)*r;y=Math.sin(angle)*r;z=(w-.5)*.17}
  else if((f.shape==='number'||f.shape==='text')&&points.length){const p=points[i%points.length];x=p[0];y=p[1];z=(w-.5)*.16}
  const radius=f.shape==='chrysanthemum'?.58+.42*w:f.shape==='willow'?.4+.54*w:f.shape==='ring'?.88+.12*w:f.shape==='heart'?.83+.17*w:.76+.24*w
  out.push({x:x*radius*f.size,y:y*radius*f.size,z:z*radius*f.size,delay:f.effect==='crackle'&&i%4===0?.1+.3*rng(i*5+3):0,weight:.6+.8*rng(i*5+4)})
 }
 return out
}
export const launchPoint=(f:FireworkDesign)=>({x:clamp(f.x,0,1),height:clamp(f.y,0,1)})
