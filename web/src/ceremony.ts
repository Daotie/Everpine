import { ref } from 'vue'
import { cue } from './audioEngine'
import { request } from './api'

export function annualTarget(now=Date.now()/1000){
  const year=new Date(now*1000).getUTCFullYear()
  const date=Date.UTC(year,11,24,12)/1000
  return now>=date+24*3600?Date.UTC(year+1,11,24,12)/1000:date
}
export const lighting=ref(0)
let lastSync=-Infinity
let sampleAt=0
let synchronizedSeconds=0
// Device wall-clock adjustments must not jump an already calibrated countdown.
export function ceremonyNow(){
  return synchronizedSeconds ? synchronizedSeconds + (performance.now()-sampleAt)/1000 : Date.now()/1000
}
export interface CeremonyState {
  enabled: boolean
  ceremonyAt: number
  serverOffset: number
  active: boolean
  peakProtection: boolean
  recommendedPollSec: number
  chimeMuted: boolean
}

export const ceremony = ref<CeremonyState>({
  enabled: true,
  ceremonyAt: annualTarget(),
  serverOffset: 0,
  active: false,
  peakProtection: false,
  recommendedPollSec: 20,
  chimeMuted: true,
})

export async function syncCeremony() {
  if(performance.now()-lastSync<10000)return
  lastSync=performance.now()
  const sent=lastSync
  try {
    const data = await request<{
      enabled: boolean
      serverTime: number
      ceremonyAt: number
      active: boolean
      peakProtection: boolean
      recommendedPollSec: number
    }>('ceremony')
    if (!Number.isFinite(data.serverTime) || !Number.isFinite(data.ceremonyAt) || typeof data.enabled !== 'boolean') return
    const received=performance.now()
    if (received-sent>6000 || sent!==lastSync) return
    sampleAt=received
    synchronizedSeconds=data.serverTime+(received-sent)/2000
    ceremony.value = {
      ...ceremony.value,
      enabled: data.enabled,
      ceremonyAt: data.ceremonyAt+24*3600>data.serverTime?data.ceremonyAt:annualTarget(data.serverTime),
      serverOffset: synchronizedSeconds-Date.now()/1000,
      active: data.active,
      peakProtection: data.peakProtection,
      recommendedPollSec: Math.max(20,Math.min(120,Number(data.recommendedPollSec)||20)),
    }
  } catch { /* retain last known schedule */ }
}


export function playHolidayChime(){
  if(!ceremony.value.chimeMuted)cue('ceremony',true)
}
