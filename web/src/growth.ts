import type { Growth } from './api'

export const modes = { off: '保持全尺寸', count: '按祝福数', time: '按拆信时间' }

export interface GrowthStageInfo {
  stage: 0 | 1 | 2 | 3 | 4
  name: string
  subtitle: string
  minProgress: number
}

export const GROWTH_STAGES: readonly GrowthStageInfo[] = [
  { stage: 0, name: '幼苗初生', subtitle: '嫩枝芽尖与初雪微光', minProgress: 0 },
  { stage: 1, name: '抽枝舒展', subtitle: '枝叶渐开，点亮第一串灯', minProgress: 0.2 },
  { stage: 2, name: '青枝渐丰', subtitle: '层叠常青，挂起彩球与星光', minProgress: 0.45 },
  { stage: 3, name: '繁茂冬枝', subtitle: '树冠丰盈，树顶星辉绽放', minProgress: 0.72 },
  { stage: 4, name: '满枝星华', subtitle: '盛装冬枝，礼盒雪人齐聚', minProgress: 0.92 },
] as const

export function progress(mode: Growth, count: number, createdAt: number, opensAt: number | null, now: number) {
  if (mode === 'count') return Math.sqrt(Math.min(1, Math.max(0, count) / 100))
  if (mode === 'time' && opensAt && opensAt > createdAt) {
    const t = Math.min(1, Math.max(0, (now - createdAt) / (opensAt - createdAt)))
    return t * t * (3 - 2 * t)
  }
  return 1
}

export function growthStage(fraction: number): 0 | 1 | 2 | 3 | 4 {
  const f = Math.min(1, Math.max(0, fraction))
  if (f < 0.2) return 0
  if (f < 0.45) return 1
  if (f < 0.72) return 2
  if (f < 0.92) return 3
  return 4
}

export function stageInfo(fraction: number): GrowthStageInfo {
  return GROWTH_STAGES[growthStage(fraction)]
}

export const treeScale = (fraction: number) => 0.76 + 0.24 * fraction
