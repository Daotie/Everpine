import { registerHooks } from 'node:module'
import assert from 'node:assert/strict'
registerHooks({resolve(id,ctx,next){return next(ctx.parentURL?.endsWith('.ts')&&id.startsWith('./')?id+'.ts':id,ctx)}})
const {readPreviousHouse}=await import('../src/town/heirloom.ts')
const {initialLook}=await import('../src/town/home.ts')
const source={
 slot:0,mine:true,version:29,privacy:'private',look:initialLook(3),
 rooms:{attic:{paper:7,floor:3,light:1}},
 items:[
   {kind:'bear',id:'bear1',zone:'attic',x:1,z:2,r:3,bundle:'old',tint:3,finish:1},
   {kind:'bear',id:'bear2',zone:'attic',x:2,z:2,r:0,bundle:'old'},
   {kind:'piano',id:'piano',x:1,z:2,r:1}
 ],
 notes:[{text:'never copied'}],visits:[{slot:22}]
}
const original=structuredClone(source)
const paths=[]
const next=await readPreviousHouse(1,async path=>{
 paths.push(path)
 return path.startsWith('?')?{mySlot:0}:source
})
assert.deepEqual(paths,['?mine=1&limit=1','/homes/0'])
assert.deepEqual(Object.keys(next).sort(),['items','look','rooms'])
assert.deepEqual(next.look,original.look)
assert.deepEqual(next.rooms,original.rooms)
assert.equal(next.items.length,3)
assert.equal(next.items[0].bundle,next.items[1].bundle)
assert.notEqual(next.items[0].bundle,'old')
assert.equal(next.items[0].finish,1)
assert.equal(next.items[0].tint,3)
for(const i of next.items)assert(!source.items.some(s=>s.id===i.id))
next.rooms.attic.floor=6
next.items[0].tint=4
assert.deepEqual(source,original)
for(const mySlot of [null,undefined,-1,1,'0']){
 let reads=0
 await assert.rejects(readPreviousHouse(1,async()=>{reads++;return {mySlot}}))
 assert.equal(reads,1)
}
for(const changes of [{mine:false},{slot:2},{items:[source.items[0],{...source.items[1],x:1}]}]){
 await assert.rejects(readPreviousHouse(1,async path=>path.startsWith('?')?{mySlot:0}:{...source,...changes}))
}
console.log('Previous house: owner-only read, no social data, independent bundles, old layout unchanged, invalid layouts rejected')
