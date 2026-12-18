import assert from 'node:assert/strict'
import {thumbstick,steerBlend} from '../src/town/thumbstick.ts'

for(const size of [90,100,108]){
  const drag=thumbstick(40,100,size)
  assert.equal(drag(40,100).x,0)
  assert.equal(drag(43,103).y,0)
  const small=drag(51,100),medium=drag(65,100),fast=drag(90,100)
  assert(small.x>0&&small.x<.2&&medium.x>small.x&&medium.x<.68)
  assert.equal(fast.x,1)
  assert.equal(fast.y,0)
  assert(fast.dx<size*.3)
  assert.equal(drag(240,100).x,1)
  assert.equal(drag(240-size*.39,100).x,0)
  assert(drag(185,100).x<0)
  const diagonal=thumbstick(0,0,size)(80,-80)
  assert(Math.abs(Math.hypot(diagonal.x,diagonal.y)-1)<1e-6)
  assert.equal(diagonal.x,-diagonal.y)
}
assert.equal(steerBlend(1,0,0,0,.001),1)
assert.equal(steerBlend(1,0,-1,0,.001),1)
for(const hz of [30,60,120]){
  let speed=.2
  for(let n=0;n<hz/10;n++)speed+=(1-speed)*steerBlend(speed,0,1,0,1/hz)
  assert(Math.abs(speed-(1-.8*Math.exp(-3.3)))<1e-6)
}
console.log('Thumbstick dead zone, fine control, full speed, diagonal, reversal and 30/60/120Hz damping passed')
