import type {Keys} from '../api'

export type PresenceVisibility = 'hidden'|'friends'|'village'
export type PresencePose = {
  x:number
  z:number
  yaw:number
  action:'idle'|'wave'|'sit'|'warm'|'snow'|'skate'|'piano'|'dance'
  look:{hair:number,coat:number,scarf:number,face:number}
}
export type CampActivity='fire'|'bakery'|'music'
export type SiteCodes=Record<CampActivity,number>
// Stable public candidate IDs. The server independently reconstructs the same anchors.
export function stationPoint(activity:CampActivity,id:number){
  const angle=(id%64)*2*Math.PI/64, ring=Math.floor(id/64)
  const r=activity==='fire'?18+ring*3:10+ring*2
  return {x:+(Math.sin(angle)*r).toFixed(3),z:+(Math.cos(angle)*r).toFixed(3)}
}
export function campSeatPosition(activity:CampActivity,seat:number,center:{x:number,z:number}){
  const angle=seat*Math.PI/3
  const x=center.x+(activity==='fire'?Math.sin(angle)*1.7:(seat%3-1)*1.2)
  const z=activity==='fire'?center.z+Math.cos(angle)*1.7:center.z+1.6+Math.floor(seat/3)*1.2
  return {x,z,yaw:Math.atan2(center.x-x,center.z-z)}
}
export type PresencePeer = PresencePose & {id:string,name:string,slot:number,campSeat?:number,activity?:CampActivity}
export type CampAction = 'join'|'leave'|'feed'
export type CampState = {
  activity:CampActivity
  seat:number
  players:number
  heat:number
  goal:number
  celebrating:boolean
  cooldown:number
  waitingForPartner?:boolean
  lastSeat:number
  actionSeq:number
  bonus:number
  error?:'full'|'distance'|'private'|'turn'|'offline'|'seat'
}
export type CrewRole='baker'|'server'
export type CrewAction='bake'|'oven'|'spread'|'serve'|'return'|'brew'|'pour'|'undo'|'again'
export type CrewOp=CrewRole|CrewAction|'leave'
export type CrewState={
  role:CrewRole
  paired:boolean
  error?:string
  again:boolean
  earned:boolean
  number:number
  served:number
  goal:number
  missed:number
  patience:number
  order:import('./bakery').Order
  ovens:{recipe:number,elapsed:number}[]
  readyAt:number
  burnAt:number
  plate:number
  topping:number
  drink:boolean
  cups:number
  brewing:number
}
type CrewIntent={op:CrewOp,id:number,order?:number,i?:number}
type Options = {
  crew?:(state:CrewState|null,error?:string)=>void
  sites?:SiteCodes
  slug:string
  owner:Keys
  sample:()=>PresencePose|null
  update:(peers:PresencePeer[],live:boolean)=>void
  status?:(message:string)=>void
  camp?:(state:CampState)=>void
}

// Each visit starts hidden. No browser storage, media permissions or precise location data.
export function createPresence({slug,owner,sample,update,status,camp,sites,crew}:Options){
  const url='/api/villages/'+encodeURIComponent(slug)+'/presence'
  const headers={Authorization:'Bearer '+owner.token,'Content-Type':'application/json',Accept:'application/json'}
  let mode:PresenceVisibility='hidden',disposed=false
  let session='',seq=0,nextAt=0,failures=0,timer=0
  // Keep the last authorized roster so the server can acknowledge an
  // unchanged snapshot without sending it over the wire again. The digest is
  // only a transport hint. The server still rebuilds and authorizes peers on
  // every pulse before deciding whether to omit the array.
  let peersDigest='',cachedPeers:PresencePeer[]=[]
  let active:AbortController|undefined
  let pending:{action:CampAction,id:number,activity?:CampActivity,until:number,sent:boolean}|undefined
  let actionId=0
  let counter:CrewIntent|undefined,crewUntil=0,atCounter=false
  // Only one activity can own a seat. Keep its release separate from the
  // next choice, even if the previous join is still awaiting a response.
  let release:{camp?:{action:'leave',id:number,activity?:CampActivity},crew?:CrewIntent}|undefined
  function leaveCounter(){
    if(atCounter||crewUntil)release={crew:{op:'leave',id:++actionId}}
    atCounter=false
    counter=undefined
    crewUntil=0
  }
  function leaveCamp(activity?:CampActivity){
    if(seatUntil||pending?.sent)release={camp:{action:'leave',id:++actionId,activity:activity??pending?.activity??currentActivity}}
    seatUntil=0
    pending=undefined
  }
  function resetCounter(error?:string){
    const show=atCounter||counter&&counter.op!=='leave'
    counter=undefined
    crewUntil=0
    atCounter=false
    if(show)crew?.(null,error)
  }
  let campVisible=false
  let seatUntil=0
  let currentActivity:CampActivity='fire'
  function resetCamp(error?:CampState['error'],activity=pending?.activity??currentActivity){
    seatUntil=0
    campVisible=false
    camp?.({activity,seat:-1,players:0,heat:0,goal:6,celebrating:false,cooldown:0,lastSeat:-1,actionSeq:0,bonus:0,error})
  }

  function request(body:object,signal?:AbortSignal){
    return fetch(url,{
      method:'POST',headers,body:JSON.stringify(body),credentials:'omit',
      mode:'same-origin',referrerPolicy:'no-referrer',redirect:'error',cache:'no-store',
      signal,keepalive:!signal,
    })
  }
  function leave(error?:'offline'){
    const activity=pending?.activity
    pending=undefined
    release=undefined
    seatUntil=0
    resetCounter('offline')
    if(!session)return
    active?.abort()
    active=undefined
    void request({session,seq:++seq,mode:'hidden'}).catch(()=>{})
    session=''
    peersDigest=''
    cachedPeers=[]
    nextAt=seq=actionId=0
    if(!error)failures=0
    update([],false)
    resetCamp(error,activity)
  }
  function pause(){
    window.clearInterval(timer)
    timer=0
    leave()
  }
  async function pulse(){
    if(disposed||mode==='hidden'||document.hidden)return
    const pose=sample()
    if(!pose){leave();return}
    if(active||performance.now()<nextAt)return
    if(!session){
      session=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('')
    }
    // A timed-out scoring action may already have reached the server. Retire
    // the whole session so no stale participant is renewed by later pulses.
    if((pending?.sent&&performance.now()>pending.until)||(crewUntil&&performance.now()>crewUntil)){
      leave('offline')
      return
    }
    const controller=new AbortController()
    active=controller
    const timeout=window.setTimeout(()=>controller.abort(),6500)
    const {x,z,yaw,action,look:{hair,coat,scarf,face}}=pose
    // The API stores yaw at two decimals. Quantize before JSON encoding so a
    // heartbeat does not carry redundant IEEE-754 digits.
    const normalizedYaw=Math.atan2(Math.sin(yaw),Math.cos(yaw))
    const position={x:Math.round(x*10)/10,z:Math.round(z*10)/10,yaw:Math.round(normalizedYaw*100)/100,action,look:{hair,coat,scarf,face}}
    // Six people on the same connection stay below the shared 360/minute limit.
    nextAt=performance.now()+1200
    if(pending&&performance.now()>pending.until){
      const expired=pending;pending=undefined
      if(expired.action==='join')resetCamp('offline',expired.activity)
    }
    const barrier=release
    const intent=barrier?barrier.crew:counter
    const sent=barrier||intent?undefined:pending
    // Queueing behind an in-flight heartbeat must not consume the retry window.
    // Bound replays to less than the server's 10 s command deduplication TTL.
    if(sent&&!sent.sent){
      sent.sent=true
      sent.until=performance.now()+8500
    }
    if(intent&&!barrier&&!crewUntil)crewUntil=performance.now()+8500
    const command=barrier?.camp??(sent?{action:sent.action,id:sent.id,activity:sent.activity}:undefined)
    let code=0
    try {
      const requestedDigest=peersDigest
      const response=await request({session,seq:++seq,mode,pose:position,camp:command,sites,crew:intent,...(requestedDigest?{peerDigest:requestedDigest}:{})},controller.signal)
      code=response.status
      if(!response.ok)throw Error()
      const payload=await response.json()
      const responseDigest=typeof payload?.peersDigest==='string'&&/^[a-f0-9]{64}$/i.test(payload.peersDigest)?payload.peersDigest:''
      const peers=payload?.peers
      // New servers return peers:null when the freshly authorized roster has
      // the requested digest. Older servers keep returning an array, which is
      // accepted unchanged for a rolling deployment.
      let visiblePeers:PresencePeer[]
      if(Array.isArray(peers)){
        visiblePeers=peers as PresencePeer[]
        cachedPeers=visiblePeers
      }else if(peers===null&&requestedDigest&&responseDigest===requestedDigest){
        visiblePeers=cachedPeers
      }else throw Error()
      if(responseDigest)peersDigest=responseDigest
      const state=payload?.camp,shared=payload?.crew
      if(controller!==active||document.hidden||controller.signal.aborted)return
      if(!sample()){leave();return}
      failures=0
      if(barrier!==release){update(visiblePeers,true);return}
      release=undefined
      if(intent===counter&&(atCounter||intent)){
        counter=undefined
        crewUntil=0
        atCounter=!!shared?.role
        crew?.(atCounter?shared:null,shared?.error)
      }
      // Only a previously confirmed participant can rejoin after the 10 s
      // roster TTL. Ask for a free seat once. Never replay a scoring action.
      if(sent===pending&&mode==='village'&&seatUntil>performance.now()&&
        (!sent||sent.action==='feed')&&state?.seat===-1&&
        state.activity===currentActivity&&(!state.error||state.error==='seat')){
        seatUntil=0
        pending={action:'join',activity:currentActivity,id:++actionId,until:performance.now()+12000,sent:false}
        update(visiblePeers,false)
        return
      }
      update(visiblePeers,true)
      if(sent===pending){
        pending=undefined
        seatUntil=state?.seat>=0?performance.now()+25000:0
        if(state){campVisible=true;currentActivity=state.activity;camp?.(state)}
        else if(campVisible&&state===null)resetCamp()
        else if(sent)resetCamp('offline',sent.activity)
      }
    } catch {
      if(controller!==active)return
      // The offline and status callbacks both cause the game to issue a leave,
      // cancelling a pending join. Give one transient failure a bounded retry
      // with the same command id before releasing the player's seat.
      if((!failures||seatUntil>performance.now())&&(code===0||code>=500||code===200)&&
        (seatUntil>performance.now()||pending?.action==='join'||atCounter||!!counter||!!release)){
        failures++
        update([],false)
        nextAt=performance.now()+1200
        return
      }
      leave('offline')
      if([401,403,404].includes(code)){
        setVisibility('hidden')
        status?.('同屏已暂停，请重新确认小镇成员身份')
        return
      }
      if(++failures<=2){
        status?.(code===409?'另一处正在同屏，关闭后这里会自动重试':'同屏连接中断，正在重试')
      }
      nextAt=performance.now()+(code===429?30000:Math.min(15000,1000*2**failures))
    } finally {
      window.clearTimeout(timeout)
      if(active===controller)active=undefined
    }
  }
  function resume(){
    if(document.hidden||disposed||mode==='hidden'){pause();return}
    if(!timer)timer=window.setInterval(()=>void pulse(),150)
    void pulse()
  }
  function setVisibility(value:PresenceVisibility){
    if(disposed||mode===value)return
    pause()
    mode=value
    resume()
  }
  document.addEventListener('visibilitychange',resume)
  window.addEventListener('pagehide',pause)
  window.addEventListener('pageshow',resume)
  return {
    setVisibility,
    crew(op:CrewOp,order?:number,i?:number){
      if(disposed||mode!=='village'||document.hidden||!sample())return false
      if(op==='leave'){leaveCounter();if(release)void pulse();return true}
      if(counter)return false
      if(op==='baker'||op==='server'){
        leaveCamp()
        leaveCounter()
      }else if(!atCounter)return false
      // Send exactly one intent per heartbeat. A lost response retries the same id.
      counter={op,id:++actionId,order,i}
      void pulse()
      return true
    },
    camp(action:CampAction,activity?:CampActivity){
      if(disposed)return
      if(mode!=='village'){resetCamp('private',activity);return}
      if(document.hidden||!sample()){resetCamp('offline',activity);return}
      if(action==='leave'){leaveCamp(activity);if(release)void pulse();return}
      if(pending)return
      if(action==='join')leaveCounter()
      else if(counter||atCounter||release)return
      if(action!=='feed')seatUntil=0
      pending={action,activity,id:++actionId,until:performance.now()+12000,sent:false}
      void pulse()
    },
    dispose(){
      disposed=true
      pause()
      document.removeEventListener('visibilitychange',resume)
      window.removeEventListener('pagehide',pause)
      window.removeEventListener('pageshow',resume)
    },
  }
}
