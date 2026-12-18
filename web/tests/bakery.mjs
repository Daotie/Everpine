import assert from 'node:assert/strict'
import {act,newShop,start,tick,buy,restore,shopKey,goal,burnAt,pairBonus,pairWindow} from '../src/town/bakery.ts'
const save=s=>restore(JSON.stringify(s))
const pass=(s,seconds)=>{for(let i=0;i<seconds*10;i++)tick(s,.1)}
function send(s){
 const f=s.shift,o=f.orders[0]
 act(s,'bake',o.recipe)
 if(o.drink&&!f.cups)act(s,'cocoa')
 pass(s,4.1)
 act(s,'oven')
 act(s,'spread',o.topping)
 if(o.drink)act(s,'cocoa')
 const before=f.earnings
 const n=act(s,'serve',o.id)
 assert(n>=10)
 assert.equal(act(s,'serve',o.id),undefined)
 assert.equal(f.earnings,before+n)
 assert.deepEqual(save(s),s)
}
{
 const s=newShop()
 s.tools[0]=true
 start(s)
 const f=s.shift
 const center=f.orders[0].seat
 act(s,'bake',2,1)
 act(s,'bake',1,1)
 assert.deepEqual(f.ovens.map(o=>o.recipe),[-1,2])
 pass(s,10.1)
 assert.equal(f.orders[0].seat,center)
 assert.notEqual(f.orders[1].seat,center)
 assert.equal(save(s).shift.orders[0].seat,center)
 for(const o of f.orders)delete o.seat
 assert.equal(new Set(save(s).shift.orders.map(o=>o.seat)).size,2)
}
let s=newShop()
assert.notEqual(shopKey('t',null),shopKey('t',0))
start(s)
const f=s.shift
start(s)
assert.equal(s.shift,f)
act(s,'bake',0)
act(s,'bake',1)
assert.equal(f.ovens[0].recipe,0)
pass(s,3.9)
act(s,'oven')
assert.equal(f.plate,-1)
pass(s,.2)
act(s,'oven')
assert.equal(f.plate,0)
act(s,'spread',2)
act(s,'serve',1)
assert.equal(f.orders[0].id,1)
act(s,'spread',0)
act(s,'cocoa')
pass(s,3.1)
act(s,'cocoa')
act(s,'serve',1)
assert.equal(f.served,0)
act(s,'cocoa')
assert.equal(f.cups,1)
act(s,'serve',1)
assert.equal(f.served,1)
assert.equal(f.orders[0].drink,true)
act(s,'bake',2)
pass(s,10.2)
assert.equal(f.burnt,1)
assert.equal(f.chain,0)
act(s,'oven')
assert.equal(f.plate,-1)
pass(s,40)
assert.equal(f.orders.length,3)
assert(f.lost>0)
s=save(s)
pass(s,25)
assert.equal(s.day,1)
assert(s.coins>0)
assert.equal(s.report.cleared,false)
for(let day=1;day<=10;day++){
 start(s)
 assert.equal(s.day,day)
 assert.equal(s.shift.ovens.length,day>1?2:1)
 for(let i=0;i<Math.max(goal(s),4);i++)send(s)
 s=save(s)
 pass(s,76)
 const before=s.coins
 tick(s,100)
 assert.equal(s.coins,before)
 assert.equal(s.report.cleared,true)
 assert.equal(s.day,day+1)
 if(day===1){
  buy(s,0)
  assert.equal(s.coins,before-48)
  buy(s,0)
  assert.equal(s.coins,before-48)
 }
 if(day===2){buy(s,1);assert.equal(burnAt(s),14)}
 if(day===3)buy(s,2)
}
assert(s.tools.every(Boolean))
start(s)
act(s,'bake',0)
act(s,'bake',1)
pass(s,4.3)
act(s,'oven',1)
assert.equal(s.shift.plate,1)
act(s,'oven',0)
assert.equal(s.shift.ovens[0].recipe,0)
act(s,'return')
act(s,'oven',0)
assert.equal(s.shift.plate,0)
assert.throws(()=>restore('bad save'))
for(const patch of [{orders:[]},{time:-1},{ovens:[]},{plate:4},{cups:'2'},{orders:[{recipe:0}]}]){
 assert.throws(()=>restore(JSON.stringify({...s,shift:{...s.shift,...patch}})))
}
// Serve a pair in either order. The bonus must survive pause, expire once and never block delivery.
for(const wait of [0,pairWindow-3,pairWindow+1]){
 let t=newShop()
 t.day=2
 start(t)
 assert.deepEqual(t.shift.orders.map(o=>o.pair),[1,1])
 t.shift.orders.reverse()
 send(t)
 assert.equal(t.shift.orders[0].bonusLeft,pairWindow)
 t=save(t)
 pass(t,wait)
 const prior=t.shift.earnings
 const drink=t.shift.orders[0].drink
 send(t)
 assert.equal(t.shift.earnings-prior,10+Number(drink)*5+2+1+(wait+8.2<14.4?3:0)+(wait?0:pairBonus))
 assert.equal(t.shift.served,2)
}
console.log('PASS pairs, either order, optional timed bonus, saved progress')
console.log('PASS bakery time, queue, errors, 10 shifts, upgrades, storage, corrupt save, rush and duplicate delivery')
