import assert from 'node:assert/strict'
import {course,gameRandom,growBerries} from '../src/town/life.ts'
import {route,harvest} from './life-solvers.mjs'
let routes=0,fruit=0
for(let round=0;round<=100;round++){
 for(const level of [1,2,3]){
  for(const g of ['tracks','compass','trail']){
   const {tiles,stops,budget}=course(g,level,round===100?()=>0:gameRandom(round))
   assert.equal(stops.length,level)
   const cells=tiles.map((v,i)=>stops.includes(i)?'★':v==='■'?'▰':v)
   const optimal=route(cells,g==='trail')
   assert.equal(optimal.length+3-level,budget)
   routes++
  }
  const berries=growBerries(level,gameRandom(round))
  assert.equal(harvest(berries)?.length,6+level*2)
  fruit++
 }
}
console.log('PASS',routes,'routes including fallback and',fruit,'harvests')
