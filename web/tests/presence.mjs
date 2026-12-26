import assert from 'node:assert/strict'
import {stationPoint,campSeatPosition,createPresence} from '../src/town/presence.ts'

for(const activity of ['fire','bakery','music'])for (const id of [0,31,132,575]){
  const center=stationPoint(activity,id)
  const seats=new Set()
  for(let seat=0;seat<6;seat++){
    const {x,z,yaw}=campSeatPosition(activity,seat,center)
    seats.add(x+','+z)
    if(activity==='fire')assert(Math.abs(Math.hypot(x-center.x,z-center.z)-1.7)<1e-6)
    else assert.equal(z,center.z+1.6+Math.floor(seat/3)*1.2)
    assert.equal(yaw,Math.atan2(center.x-x,center.z-z))
  }
  assert.equal(seats.size,6)
}

const document=globalThis.document=Object.assign(new EventTarget(),{hidden:false})
let tick
globalThis.window=Object.assign(new EventTarget(),{
  setInterval(fn){tick=fn;return 1},
  clearInterval(){tick=null},
  setTimeout,clearTimeout,
})
const calls=[], seen=[], statuses=[], connected=[]
let hold,code=200,camp,crew
globalThis.fetch=async (url,options)=>{
  const body=JSON.parse(options.body)
  calls.push({url,options,body})
  if(hold&&body.mode!=='hidden')await hold
  return {ok:code===200,status:code,json:async()=>({peers:[{id:'p'}],camp,crew})}
}
const settle=()=>new Promise(resolve=>setImmediate(resolve))
const pose={x:1.245,z:-1.234,yaw:25,action:'wave',look:{hair:0,coat:3,scarf:1,face:2},junk:'discard'}
let current=pose
const presence=createPresence({
  slug:'winter',owner:{tree:'private-tree',secret:'private-key',token:'test-token'},
  sample:()=>current,update:(peers,live)=>{seen.push(peers);connected.push(live)},status:status=>statuses.push(status),
})
assert.equal(calls.length,0)
presence.setVisibility('friends')
await settle()
const first=calls[0]
assert.equal(first.url,'/api/villages/winter/presence')
assert.equal(first.options.credentials,'omit')
assert.equal(first.options.headers.Authorization,'Bearer test-token')
assert.equal(first.body.pose.x,1.2)
assert.equal(first.body.mode,'friends')
assert.match(first.body.session,/^[a-f0-9]{32}$/)
assert.doesNotMatch(first.options.body,/private|junk/)
assert.equal(seen.at(-1).length,1)
assert.equal(connected.at(-1),true)
current=null
tick()
assert.equal(calls.at(-1).body.mode,'hidden')
assert.equal(calls.at(-1).body.pose,undefined)
assert.equal(calls.at(-1).body.session,first.body.session)
assert.deepEqual(seen.at(-1),[])
assert.equal(connected.at(-1),false)
current=pose
tick()
await settle()
assert.notEqual(calls.at(-1).body.session,first.body.session)
document.hidden=true
document.dispatchEvent(new Event('visibilitychange'))
assert.equal(calls.at(-1).body.mode,'hidden')
assert.equal(tick,null)
let release
hold=new Promise(resolve=>{release=resolve})
document.hidden=false
document.dispatchEvent(new Event('visibilitychange'))
const pending=calls.at(-1)
assert.equal(pending.body.mode,'friends')
presence.setVisibility('hidden')
assert.ok(pending.options.signal.aborted)
release()
await settle()
assert.deepEqual(seen.at(-1),[])
code=403
presence.setVisibility('village')
await settle()
assert.equal(tick,null)
assert.equal(statuses.length,1)
presence.dispose()
const length=calls.length
document.dispatchEvent(new Event('visibilitychange'))
presence.setVisibility('village')
assert.equal(calls.length,length)
console.log('Village presence lifecycle passed')

let time=0
Object.defineProperty(performance,'now',{value:()=>time,configurable:true})
const states=[]
const fire=createPresence({
  slug:'winter',owner:{token:'test-token'},sample:()=>pose,update:()=>{},
  camp:state=>states.push(state),
})
const advance=async (ms=1250)=>{time+=ms;tick();await settle()}
code=200
hold=null
camp={activity:'fire',seat:-1,players:0,heat:0,goal:6,cooldown:0,celebrating:false,actionSeq:0,lastSeat:-1,bonus:0}
fire.camp('join','music')
assert.equal(states.at(-1).error,'private')
assert.equal(states.at(-1).activity,'music')
assert.equal(calls.length,length)
fire.setVisibility('village')
await settle()
assert.equal(calls.at(-1).body.camp,undefined)
fire.camp('join')
fire.camp('join')
camp={...camp,seat:0,players:1}
const beforeJoin=states.length
code=503
await advance()
assert.deepEqual(calls.at(-1).body.camp,{action:'join',id:1})
assert.equal(states.length,beforeJoin,'transient error must not trigger the game leave callback')
code=200
await advance()
assert.deepEqual(calls.at(-1).body.camp,{action:'join',id:1})
assert.equal(states.at(-1).seat,0)
await advance()
assert.equal(calls.at(-1).body.camp,undefined)
fire.camp('feed','fire')
code=503
await advance()
assert.equal(states.at(-1).seat,0,'keep the confirmed seat while retrying the same feed')
const failed=calls.at(-1).body
assert.deepEqual(failed.camp,{action:'feed',id:2,activity:'fire'})
code=200
camp={...camp,heat:1,lastSeat:0,actionSeq:1}
await advance(2100)
assert.deepEqual(calls.at(-1).body.camp,failed.camp)
assert.ok(calls.at(-1).body.seq>failed.seq)
assert.equal(states.at(-1).heat,1)
fire.camp('feed')
hold=new Promise(resolve=>{release=resolve})
await advance()
const count=states.length
fire.camp('leave')
release()
await settle()
assert.equal(states.length,count)
camp={...camp,seat:-1,players:0}
await advance()
assert.equal(calls.at(-1).body.camp.action,'leave')
assert.equal(states.at(-1).seat,-1)
fire.camp('join','bakery')
camp={...camp,activity:'bakery',seat:1,players:2}
await advance()
assert.equal(calls.at(-1).body.camp.activity,'bakery')
assert.equal(states.at(-1).activity,'bakery')
fire.camp('feed','bakery')
camp={...camp,heat:3,actionSeq:2,lastSeat:1,bonus:1}
await advance()
assert.equal(calls.at(-1).body.camp.activity,'bakery')
assert.deepEqual(states.at(-1),camp)
// A stalled foreground client loses its lease. It must rejoin, never repeat a feed.
code=503
await advance(6400)
await advance(6500)
assert.equal(states.at(-1).seat,1)
code=200
camp={...camp,seat:-1}
await advance()
camp={...camp,seat:4}
await advance()
assert.equal(calls.at(-1).body.camp.action,'join')
assert.equal(calls.at(-1).body.camp.activity,'bakery')
assert.equal(states.at(-1).seat,4)
await advance()
assert.equal(calls.at(-1).body.camp,undefined)
fire.camp('leave','bakery')
camp=null
await advance()
assert.equal(calls.at(-1).body.camp.activity,'bakery')
assert.equal(states.at(-1).actionSeq,0)
assert.equal(states.at(-1).activity,'bakery')
assert.equal(states.at(-1).lastSeat,-1)
fire.camp('join')
document.hidden=true
document.dispatchEvent(new Event('visibilitychange'))
assert.equal(calls.at(-1).body.mode,'hidden')
document.hidden=false
document.dispatchEvent(new Event('visibilitychange'))
await settle()
assert.equal(calls.at(-1).body.camp,undefined)
fire.camp('leave','music')
fire.camp('join','fire')
await advance()
assert.equal(calls.at(-1).body.camp.action,'join')
assert.equal(calls.at(-1).body.camp.activity,'fire')
fire.dispose()
console.log('Camp visibility, opt-in, retry, leave and background cancellation passed')

const shifts=[]
const staff=createPresence({
  slug:'winter',owner:{token:'test-token'},sample:()=>pose,update:()=>{},
  crew:(state,error)=>{
    shifts.push({state,error})
    // Closing the board synchronously sends a second leave.
    if(!state)staff.crew('leave')
  },
  camp:state=>states.push(state),
})
const last=()=>calls.at(-1).body
camp={...camp,activity:'bakery',seat:-1}
assert.equal(staff.crew('server'),false)
staff.setVisibility('village')
await settle()
staff.camp('join','bakery')
camp.seat=1
await advance()
assert.equal(last().camp.action,'join')
staff.camp('leave','bakery')
assert.equal(staff.crew('baker'),true)
camp.seat=-1
code=503
await advance()
const departing=last().camp
assert.equal(departing.action,'leave')
assert.equal(departing.activity,'bakery')
code=200
await advance()
assert.deepEqual(last().camp,departing)
assert.equal(shifts.length,0)
crew={role:'baker',paired:true,number:321}
await advance()
assert.equal(last().crew.op,'baker')
assert.equal(shifts.at(-1).state.role,'baker')
assert.equal(staff.crew('bake',321,0),true)
assert.equal(staff.crew('bake',321,0),false)
code=503
await advance()
const baking=last().crew
assert.equal(baking.op,'bake')
code=200
await advance()
assert.deepEqual(last().crew,baking)

// Changing boards while a scoring action is in flight must ignore stale callbacks.
hold=new Promise(resolve=>{release=resolve})
staff.crew('oven',321)
await advance()
const countBeforeExit=shifts.length
staff.crew('leave')
staff.camp('join','bakery')
release()
await settle()
assert.equal(shifts.length,countBeforeExit)
hold=null
crew=null
await advance()
assert.equal(last().crew.op,'leave')
camp.seat=0
await advance()
assert.equal(last().camp.action,'join')
assert.equal(states.at(-1).seat,0)
staff.camp('leave','bakery')
staff.crew('server')
camp.seat=-1
await advance()
assert.equal(last().camp.action,'leave')
crew={role:'server',paired:true,number:321}
await advance()
assert.equal(last().crew.op,'server')
staff.crew('leave')
staff.crew('baker')
crew=null
await advance()
assert.equal(last().crew.op,'leave')
crew={role:'baker',paired:true,number:321}
await advance()
assert.equal(last().crew.op,'baker')

// Lost acknowledgments must not retain a ghost seat or repeat an expired order.
staff.crew('bake',321,0)
code=503
await advance()
const lost=last()
await advance(8600)
assert.equal(last().mode,'hidden')
assert.equal(last().session,lost.session)
assert.equal(shifts.at(-1).error,'offline')
assert.equal(staff.crew('bake',321,0),false)
code=200
crew=null
await advance()
assert.notEqual(last().session,lost.session)
assert.equal(last().crew,undefined)
staff.crew('server')
await advance()
staff.crew('server')
crew={role:'server',paired:true,number:345}
await advance()
staff.crew('leave')
code=503
await advance()
const leaving=last()
await advance()
assert.deepEqual(calls.at(-2).body.crew,leaving.crew)
assert.equal(last().mode,'hidden')
assert.equal(last().session,leaving.session)
code=200
crew=null
await advance(4500)
assert.notEqual(last().session,leaving.session)
hold=new Promise(resolve=>{release=resolve})
staff.crew('baker')
await advance()
const joining=last()
document.hidden=true
document.dispatchEvent(new Event('visibilitychange'))
assert.equal(last().mode,'hidden')
assert.equal(last().session,joining.session)
release()
await settle()
document.hidden=false
document.dispatchEvent(new Event('visibilitychange'))
await settle()
assert.notEqual(last().session,joining.session)
assert.equal(last().crew,undefined)
assert.equal(last().camp,undefined)
staff.dispose()
assert.ok(calls.every(({body})=>!body.crew||!body.camp))
console.log('Crew handoff, retry IDs, expired actions, failed leave and background cancellation passed')

// A stable authorized roster is acknowledged by digest and rendered from the
// existing client cache. This models a rolling new/old server deployment.
const deltaPeers=[{id:'peer-1',name:'居民',slot:2,x:1,z:2,yaw:.5,action:'idle',look:{hair:1,coat:2,scarf:3,face:4}}]
const deltaDigest='a'.repeat(64)
const deltaCalls=[],deltaSeen=[]
let deltaCount=0
globalThis.fetch=async (url,options)=>{
  const body=JSON.parse(options.body);deltaCalls.push(body);++deltaCount
  return {ok:true,status:200,json:async()=>deltaCount===1
    ?{peers:deltaPeers,peersDigest:deltaDigest,camp:null,crew:null}
    :{peers:null,peersDigest:deltaDigest,camp:null,crew:null}}
}
const compact=createPresence({slug:'winter',owner:{token:'test-token'},sample:()=>pose,update:(rows)=>deltaSeen.push(rows)})
compact.setVisibility('friends')
await settle()
time+=1250;tick();await settle()
assert.equal(deltaCalls[1].peerDigest,deltaDigest)
assert.deepEqual(deltaSeen.at(-1),deltaPeers)
const fullWire=JSON.stringify({peers:deltaPeers,peersDigest:deltaDigest,camp:null,crew:null})
const deltaWire=JSON.stringify({peers:null,peersDigest:deltaDigest,camp:null,crew:null})
assert.ok(new TextEncoder().encode(deltaWire).byteLength<new TextEncoder().encode(fullWire).byteLength)
console.log('Presence digest delta passed',{fullBytes:fullWire.length,deltaBytes:deltaWire.length})
compact.dispose()
