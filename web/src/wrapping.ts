export const WRAP_IDS = [
  'classic-christmas',
  'winter-fairytale',
  'warm-minimal',
  'burgundy-champagne',
  'deep-starry',
  'pine-natural',
  'vintage-letter',
  'handmade-kraft',
  'ice-snowflake',
  'warm-wood',
  'moonlight-silver',
  'soft-pastel',
  'aurora-parcel',
  'camellia-letter',
  'cocoa-tin',
  'blue-porcelain',
] as const

export type WrapId = typeof WRAP_IDS[number]
export type WrapContainer = 'box' | 'envelope' | 'scroll' | 'folio' | 'satchel'
export type WrapRibbon = 'cross' | 'bow' | 'twine' | 'diagonal' | 'none'
export type WrapSeal = 'wax-star' | 'wax-pine' | 'wax-moon' | 'wax-heart' | 'tag-knot' | 'sticker'
export type UnwrapAnimation = 'untying-ribbon' | 'open-box' | 'tear-envelope' | 'break-wax' | 'unfold-paper' | 'unroll-scroll'

export interface WrapCustom {
  container?: WrapContainer
  ribbon?: WrapRibbon
  seal?: WrapSeal
  tag?: boolean
  sticker?: string
  animation?: UnwrapAnimation
}

export interface WrapPreset {
  id: WrapId
  name: string
  subtitle: string
  container: WrapContainer
  ribbon: WrapRibbon
  seal: WrapSeal
  animation: UnwrapAnimation
  primary: string
  secondary: string
  accent: string
  ribbonColor: string
  sealColor: string
  pattern: 'plaid' | 'stars' | 'clean' | 'damask' | 'constellation' | 'botanical' | 'airmail' | 'kraft' | 'crystal' | 'wood' | 'lunar' | 'dots'
  sticker: string
}

export const WRAP_PRESETS: readonly WrapPreset[] = [
  {
    id: 'classic-christmas', name: '经典圣诞', subtitle: '红绿礼盒 · 丝带蝴蝶结',
    container: 'box', ribbon: 'cross', seal: 'wax-star', animation: 'open-box',
    primary: '#a42b26', secondary: '#7a1d1a', accent: '#24664e', ribbonColor: '#f3cb7a', sealColor: '#b9362b',
    pattern: 'plaid', sticker: '🎄',
  },
  {
    id: 'winter-fairytale', name: '冬日童话', subtitle: '绘本礼袋 · 暖金星贴',
    container: 'satchel', ribbon: 'bow', seal: 'sticker', animation: 'untying-ribbon',
    primary: '#f6d9a8', secondary: '#e4b777', accent: '#c95c39', ribbonColor: '#cc4b37', sealColor: '#c95c39',
    pattern: 'stars', sticker: '🏡',
  },
  {
    id: 'warm-minimal', name: '暖白极简', subtitle: '折页信笺 · 细麻绳吊牌',
    container: 'folio', ribbon: 'twine', seal: 'tag-knot', animation: 'unfold-paper',
    primary: '#fbf8f1', secondary: '#ebe3d3', accent: '#997c58', ribbonColor: '#9e8260', sealColor: '#5c4b39',
    pattern: 'clean', sticker: '✨',
  },
  {
    id: 'burgundy-champagne', name: '酒红香槟金', subtitle: '绒面礼盒 · 烫金火漆',
    container: 'box', ribbon: 'diagonal', seal: 'wax-star', animation: 'break-wax',
    primary: '#4b1623', secondary: '#310d16', accent: '#d8b06c', ribbonColor: '#e4c280', sealColor: '#c49347',
    pattern: 'damask', sticker: '🥂',
  },
  {
    id: 'deep-starry', name: '深蓝星空', subtitle: '星夜信封 · 弯月金印',
    container: 'envelope', ribbon: 'diagonal', seal: 'wax-moon', animation: 'tear-envelope',
    primary: '#142747', secondary: '#0c1a32', accent: '#8cb8e6', ribbonColor: '#f0cf88', sealColor: '#c89b4b',
    pattern: 'constellation', sticker: '🌙',
  },
  {
    id: 'pine-natural', name: '松枝自然', subtitle: '植物卷轴 · 松针火漆',
    container: 'scroll', ribbon: 'twine', seal: 'wax-pine', animation: 'unroll-scroll',
    primary: '#e5efe0', secondary: '#c8dcc0', accent: '#275c45', ribbonColor: '#2d684f', sealColor: '#245842',
    pattern: 'botanical', sticker: '🌲',
  },
  {
    id: 'vintage-letter', name: '复古信件', subtitle: '航空信封 · 朱红蜡封',
    container: 'envelope', ribbon: 'none', seal: 'wax-heart', animation: 'break-wax',
    primary: '#fbf1da', secondary: '#e8d2a7', accent: '#a43b2f', ribbonColor: '#2c6858', sealColor: '#9c2d23',
    pattern: 'airmail', sticker: '📮',
  },
  {
    id: 'handmade-kraft', name: '手工牛皮纸', subtitle: '牛皮礼袋 · 麻绳封口',
    container: 'satchel', ribbon: 'twine', seal: 'tag-knot', animation: 'untying-ribbon',
    primary: '#dfc296', secondary: '#c39f6b', accent: '#754926', ribbonColor: '#6f4322', sealColor: '#8d3c27',
    pattern: 'kraft', sticker: '🔖',
  },
  {
    id: 'ice-snowflake', name: '冰晶雪花', subtitle: '冰蓝折页 · 霜晶封贴',
    container: 'folio', ribbon: 'cross', seal: 'sticker', animation: 'unfold-paper',
    primary: '#e7f4fc', secondary: '#c6e2f5', accent: '#35749c', ribbonColor: '#5698c2', sealColor: '#28648a',
    pattern: 'crystal', sticker: '❄️',
  },
  {
    id: 'warm-wood', name: '温暖木质', subtitle: '木纹礼盒 · 红棕缎带',
    container: 'box', ribbon: 'cross', seal: 'wax-pine', animation: 'open-box',
    primary: '#8f5d3c', secondary: '#694026', accent: '#e5ba82', ribbonColor: '#c94c38', sealColor: '#a63826',
    pattern: 'wood', sticker: '🪵',
  },
  {
    id: 'moonlight-silver', name: '月光银白', subtitle: '银霜卷轴 · 银蓝火漆',
    container: 'scroll', ribbon: 'bow', seal: 'wax-moon', animation: 'unroll-scroll',
    primary: '#edf2f8', secondary: '#d1dce9', accent: '#5a7396', ribbonColor: '#7a95ba', sealColor: '#4c658a',
    pattern: 'lunar', sticker: '⭐',
  },
  {
    id: 'soft-pastel', name: '柔和粉彩', subtitle: '蜜桃信封 · 甜霜蝴蝶结',
    container: 'envelope', ribbon: 'bow', seal: 'wax-heart', animation: 'tear-envelope',
    primary: '#fbe8ec', secondary: '#f1ccd5', accent: '#be6a82', ribbonColor: '#d9899e', sealColor: '#c4647e',
    pattern: 'dots', sticker: '🎀',
  },
  {
    id:'aurora-parcel', name:'极光邮袋', subtitle:'孔雀蓝绒袋 · 银线星结',
    container:'satchel', ribbon:'twine', seal:'wax-star', animation:'untying-ribbon',
    primary:'#103340', secondary:'#1b4555', accent:'#70c6bd', ribbonColor:'#b4efde', sealColor:'#1d827a',
    pattern:'constellation', sticker:'✨',
  },
  {
    id:'camellia-letter', name:'山茶花信', subtitle:'粉色折页 · 胭脂心印',
    container:'folio', ribbon:'bow', seal:'wax-heart', animation:'unfold-paper',
    primary:'#fff6f1', secondary:'#f5e1dc', accent:'#b65669', ribbonColor:'#8e3747', sealColor:'#b14458',
    pattern:'botanical', sticker:'🌸',
  },
  {
    id:'cocoa-tin', name:'可可礼匣', subtitle:'焦糖格纹 · 栗色缎带',
    container:'box', ribbon:'diagonal', seal:'wax-pine', animation:'open-box',
    primary:'#fbf1dd', secondary:'#efddbd', accent:'#a3734c', ribbonColor:'#704431', sealColor:'#9d4e33',
    pattern:'plaid', sticker:'☕',
  },
  {
    id:'blue-porcelain', name:'雪瓷长卷', subtitle:'青花卷轴 · 蓝釉月印',
    container:'scroll', ribbon:'cross', seal:'wax-moon', animation:'unroll-scroll',
    primary:'#f8fbff', secondary:'#e1e9fa', accent:'#3c67a7', ribbonColor:'#224c85', sealColor:'#315692',
    pattern:'crystal', sticker:'🕊️',
  },
] as const

export const CONTAINER_LABELS: Record<WrapContainer, string> = {
  box: '礼物盒',
  envelope: '信封',
  scroll: '卷轴',
  folio: '折页信笺',
  satchel: '手作礼袋',
}

export const RIBBON_LABELS: Record<WrapRibbon, string> = {
  cross: '十字丝带',
  bow: '蝴蝶结',
  twine: '手工麻绳',
  diagonal: '斜纹飘带',
  none: '极简无带',
}

export const ANIMATION_LABELS: Record<UnwrapAnimation, string> = {
  'open-box': '掀开礼盒',
  'untying-ribbon': '解开丝带',
  'tear-envelope': '拆开信封',
  'break-wax': '启开火漆印',
  'unfold-paper': '展开折页信',
  'unroll-scroll': '拉开冬日卷轴',
}

const BY_ID = new Map<string, WrapPreset>(WRAP_PRESETS.map(p => [p.id, p]))

export function resolveWrap(id?: string | null, custom?: WrapCustom | null): WrapPreset {
  const base = (id && BY_ID.get(id)) || WRAP_PRESETS[0]
  if (!custom) return base
  return {
    ...base,
    container: custom.container ?? base.container,
    ribbon: custom.ribbon ?? base.ribbon,
    seal: custom.seal ?? base.seal,
    animation: custom.animation ?? base.animation,
    sticker: custom.sticker ?? base.sticker,
  }
}
