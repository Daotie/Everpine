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
let hold,code=200,camp
globalThis.fetch=async (url,options)=>{
  const body=JSON.parse(options.body)
  calls.push({url,options,body})
  if(hold&&body.mode!=='hidden')await hold
  return {ok:code===200,status:code,json:async()=>({peers:[{id:'p'}],camp})}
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
