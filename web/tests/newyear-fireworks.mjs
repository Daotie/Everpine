import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
registerHooks({resolve(id,ctx,next){return next(ctx.parentURL?.endsWith('.ts')&&id.startsWith('./')?id+'.ts':id,ctx)}})
const {burstPoints,hashSeed,validateFirework,launchPoint}=await import('../src/newyear/fireworks.ts')
const {buildNewYearReviewHtml}=await import('../src/newyear/review.ts')
const shapes=['chrysanthemum','willow','ring','heart','star','number','text']
const base={id:'test',seed:20270101,color:'#ffd66b',size:1,effect:'glitter',x:.5,y:.6}
assert.equal(hashSeed(1,4),hashSeed(1,4))
assert.notEqual(hashSeed(1,4),hashSeed(2,4))
for(const shape of shapes){
 const design=validateFirework({...base,shape,glyph:shape==='number'?'2027':'冬'})
 const points=burstPoints(design,180)
 assert.equal(points.length,180)
 assert(points.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(p.z)&&p.delay>=0))
 assert.deepEqual(points,burstPoints(design,180))
}
let emptyTextCanvasCalls=0
globalThis.document={createElement(){emptyTextCanvasCalls++;throw new Error('empty text should not build a glyph canvas')}}
try{
 burstPoints({...base,shape:'text',glyph:''},12)
 assert.equal(emptyTextCanvasCalls,0)
}finally{
 delete globalThis.document
}
assert.equal(validateFirework({...base,shape:'ring',color:'#abcdef'}).color,'#ABCDEF')
const englishEmpty=buildNewYearReviewHtml([],new Date('2026-12-31T00:00:00Z'),'en')
assert.match(englishEmpty,/There are no public wishes to export yet./)
assert.doesNotMatch(englishEmpty,/这片夜空还没有/)
const englishAnonymous=buildNewYearReviewHtml([{id:'a',content:'Hello',design:{shape:'heart'}}],new Date('2026-12-31T00:00:00Z'),'en')
assert.match(englishAnonymous,/Everpine friend/)
assert.doesNotMatch(englishAnonymous,/冬枝朋友/)
assert.deepEqual(launchPoint({...base,shape:'star',x:3,y:-2}),{x:1,height:0})
for(const bad of [
 {...base,shape:'bad'},
 {...base,color:'red'},
 {...base,size:2},
 {...base,x:-.1},
 {...base,glyph:'0123456789'},
]) assert.throws(()=>validateFirework(bad))
console.log('new year fireworks shapes, deterministic points and input limits passed')
