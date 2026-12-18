import {registerHooks} from 'node:module'
import assert from 'node:assert/strict'
registerHooks({resolve(id,ctx,next){return next(ctx.parentURL?.endsWith('.ts')&&id.startsWith('./')?id+'.ts':id,ctx)}})
const {makeRoom}=await import('../src/town/room.ts')
const {initialLook}=await import('../src/town/home.ts')
const {dispose}=await import('../src/town/atmosphere.ts')
const {seats}=await import('../src/town/seats.ts')
const effects=['bear','fox','gift','telescope','plant','cocoa','table']
const kinds=[...Object.keys(seats),'lamp','lantern','fireplace','screen',...effects]
const items=kinds.map((kind,i)=>({kind,id:kind,x:i%5,z:Math.floor(i/5),r:i%4}))
const house={items,look:initialLook(0),privacy:'private'}
const original=JSON.stringify(house)
const room=makeRoom(house,false,'',true)
const edit=makeRoom(house,true,'',true)
global.document={createElement:()=>({getContext:()=>({createRadialGradient:()=>({addColorStop(){}}),fillRect(){}})})}
const actor='seated-traveller'
edit.use('chair')
assert(!edit.root.getObjectByName(actor))
dispose(edit.root)
const get=id=>room.things.get(id)
for(const id of Object.keys(seats)){
 room.use(id,{hair:7,coat:3,face:2,scarf:5})
 room.animate(.5,0,false)
 const person=get(id).getObjectByName(actor)
 assert(person)
 assert.equal(room.root.getObjectsByProperty('name',actor).length,1)
 assert.equal(person.getObjectByName('hip').rotation.x,-1.31)
 assert.equal(person.rotation.y,seats[id].yaw??0)
 assert(Math.abs(person.position.y+.589*person.scale.y-seats[id].height)<1e-5)
 const direction=person.getWorldDirection(person.position.clone())
 const yaw=get(id).rotation.y+person.rotation.y
 assert(Math.abs(direction.x-Math.sin(yaw))<1e-5&&Math.abs(direction.z-Math.cos(yaw))<1e-5)
}
const parka=()=>room.root.getObjectByName('parka').geometry.getAttribute('color').array
const first=parka()
room.use('chair',{coat:12})
assert.notDeepEqual(first,parka())
for(const id of ['lamp','lantern']){
 const light=get(id).getObjectByProperty('type','PointLight')
 const material=get(id).getObjectByName('lights').material
 const power=material.emissiveIntensity
 room.use(id)
 assert.equal(light.intensity+material.emissiveIntensity,0)
 room.use(id)
 assert.equal(light.intensity,3)
 assert.equal(material.emissiveIntensity,power)
}
room.use('screen')
assert(get('screen').scale.x<1)
room.use('screen')
assert.equal(get('screen').scale.x,1)
assert(room.sync(house,false,'',false))
assert(!get('fireplace').getObjectByName('fire').visible)
assert(get('chair').getObjectByName(actor))
room.use('')
assert(!room.root.getObjectByName(actor))
for(const id of effects){
 room.use(id)
 room.animate(.6,0)
 room.animate(.6,.5)
 assert(get(id).getObjectByName('reaction'))
 room.animate(.6,2)
 assert(!get(id).getObjectByName('reaction'))
 assert.equal(get(id).position.y,0)
 room.use(id)
 room.animate(.6,3,false)
 assert(!get(id).getObjectByName('reaction'))
}
assert.equal(get('table').getObjectsByProperty('name','hot-cocoa').length,1)
assert.equal(JSON.stringify(house),original)
dispose(room.root)
console.log('Seating, rotation, outfit, switches, reactions, motion preferences and layout isolation passed')
