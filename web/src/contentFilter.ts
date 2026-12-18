/**
 * Client-side minimal-necessary content filter mirroring api/config/content_filter.php.
 *
 * Privacy guarantee:
 * - For public wishes, provides instant UX feedback before backend validation.
 * - For E2EE private wishes, runs strictly locally BEFORE encryption. Private plaintext
 *   is NEVER sent to the server, third-party AI moderation, or logs.
 */

export type FilterCategory =
  | 'malicious_code'
  | 'external_link'
  | 'phishing_malware'
  | 'explicit_porn'
  | 'gambling'
  | 'drugs'
  | 'scam_fraud'

export interface FilterResult {
  ok: boolean
  category: FilterCategory | null
  label: string | null
  message: string | null
  appealable: boolean
}

const SHORT_DOMAINS = [
  'bit.ly', 't.cn', 'tinyurl.com', 't.co', 'dwz.cn', 'suo.im', 'url.cn',
  'goo.gl', 'ow.ly', 'is.gd', 'reurl.cc', 'rb.gy', 'shorturl.at', 'v.gd',
  'cutt.ly', 'b23.tv', 'xhslink.com', 'tb.cn', 'u.jd.com', 'v.douyin.com',
  'mp.weixin.qq.com', 'qr.ae', 'lnkd.in',
]

const BARE_TLDS = [
  'com', 'cn', 'net', 'org', 'io', 'vip', 'cc', 'xyz', 'biz', 'icu', 'apk',
  'gov.cn', 'com.cn', 'net.cn', 'org.cn', 'edu.cn', 'com.hk', 'com.tw', 'co.uk',
]

const PATH_TLDS = [
  'co', 'me', 'ly', 'tv', 'gg', 'hk', 'tw', 'jp', 'uk', 'de', 'fr',
  'ru', 'ca', 'au', 'to', 'gd', 'im', 'in', 'us', 'kr', 'sg',
  'top', 'app', 'site', 'online', 'shop', 'club', 'live', 'win', 'bet',
  'info', 'dev', 'tech', 'store', 'fun', 'link', 'click', 'buzz',
]

const SAFE_TECH_TERMS = [
  'node.js', 'vue.js', 'react.js', 'next.js', 'nuxt.js', 'three.js',
  'express.js', 'd3.js', 'chart.js', 'p5.js', 'alpine.js', 'solid.js',
  'asp.net', 'vb.net', '.net', 'draw.io', 'socket.io',
]

const RULES: Record<Exclude<FilterCategory, 'external_link'>, { label: string; message: string; patterns: RegExp[] }> = {
  malicious_code: {
    label: '脚本或可执行代码',
    message: '请移除脚本标签或可执行代码后再试。',
    patterns: [
      /<script\b[^>]*>/iu,
      /<\/script\s*>/iu,
      /<(?:iframe|object|embed|applet)\b[^>]*>/iu,
      /\b(?:javascript|vbscript)\s*:/iu,
      /\bdata\s*:\s*text\/html\b/iu,
      /<[a-z][a-z0-9]*\b[^>]*\bon(?:error|load|click|mouseover|focus|blur|submit|input|animationstart)\s*=/iu,
      /<\?php\b/iu,
      /\bunion\s+(?:all\s+)?select\b.{0,40}\bfrom\b/iu,
      /\b(?:drop|truncate)\s+table\s+[a-z0-9_`]+/iu,
      /\bdocument\.cookie\b/iu,
      /\beval\s*\(\s*(?:atob|unescape|String\.fromCharCode)\b/iu,
    ],
  },
  phishing_malware: {
    label: '钓鱼或恶意软件',
    message: '请检查文中的链接或下载提示，移除可疑内容后再试。',
    patterns: [
      /(?:木马|远控|盗号|窃密)(?:软件|程序|工具|下载|安装包)/u,
      /(?:点击|扫码|前往).{0,16}(?:领取补贴|解冻账户|验证银行卡|输入银行卡密码|填写验证码)/u,
      /(?:账户异常|银行卡冻结).{0,18}(?:立即验证|输入密码|转账解冻)/u,
      /(?:下载安装|点击下载).{0,24}\.(?:apk|exe|scr|bat|msi)\b/iu,
      /\b(?:steal\s+password|phishing\s+kit|trojan\s+download|malware\s+download)\b/iu,
    ],
  },
  explicit_porn: {
    label: '色情或露骨内容',
    message: '请移除色情或露骨的描述后再试。',
    patterns: [
      /(?:约炮|同城约炮|激情裸聊|一对一裸聊|视频裸聊|招嫖|上门服务包夜|包夜上门|楼凤|外围女|援交)/u,
      /(?:色情视频|成人视频|黄片下载|色情网站|成人网站|情色网站|高清无码av|国产自拍av|在线观看av|无码中出|色情直播|黄播平台)/iu,
      /(?:加(?:微|v|vx|q|qq|电报|tg).{0,8}(?:看片|裸聊|约炮|福利视频|成人资源))/iu,
      /\b(?:pornhub|xvideos|xnxx|onlyfans\s+leak|camgirl\s+live|hardcore\s+porn)\b/iu,
    ],
  },
  gambling: {
    label: '赌博推广',
    message: '请移除推广赌博或博彩的内容后再试。',
    patterns: [
      /(?:线上赌场|网络赌博|网赌平台|网赌上岸带飞|博彩平台|博彩代理|赌场上线|性感荷官在线发牌)/u,
      /(?:澳门新葡京|葡京娱乐城|威尼斯人娱乐城|皇冠体育投注|外围滚球|足彩外围|赌球代理|体育盘口)/u,
      /(?:六合彩特码|时时彩计划|快三带赚|幸运飞艇计划|北京赛车pk10|棋牌代理返水|首存送彩金|注册送彩金)/iu,
      /\b(?:online\s+casino|betting\s+agent|sportsbook\s+bonus|slot\s+jackpot\s+vip)\b/iu,
    ],
  },
  drugs: {
    label: '毒品交易',
    message: '请移除涉及毒品交易的内容后再试。',
    patterns: [
      /(?:出售|售卖|批发|代购|购买|求购|交易).{0,6}(?:冰毒|海洛因|可卡因|大麻|摇头丸|麻古|k粉|笑气|依托咪酯|芬太尼)/iu,
      /(?:冰毒|海洛因|可卡因|大麻|摇头丸|麻古|k粉|笑气).{0,6}(?:出售|售卖|批发|现货|发货|交易|加微|加v|电报|tg)/iu,
      /(?:飞叶子|溜冰|散冰).{0,10}(?:加微|加v|微信|电报|tg|现货|渠道|联系)/iu,
      /(?:上头电子烟|依托咪酯电子烟|迷奸药|听话水|乖乖水|失身水|春药出售)/u,
      /\b(?:buy\s+(?:cocaine|meth|heroin|fentanyl|mdma)|weed\s+for\s+sale|drug\s+plug\s+telegram)\b/iu,
    ],
  },
  scam_fraud: {
    label: '疑似诈骗或垃圾广告',
    message: '请检查文中的转账、返利或兼职推广信息，修改后再试。',
    patterns: [
      /(?:兼职刷单|刷单兼职|刷单日赚|点赞刷单|垫付刷单|足不出户日赚)/u,
      /(?:日赚\d{3,5}元?|在家躺赚|稳赚不赔|导师带单|内部稳赚).{0,16}(?:加(?:微|v|vx|q|qq|电报|tg)|私聊领取|联系客服)/iu,
      /(?:无抵押秒下款|黑户秒下款|洗钱跑分|跑分兼职|高价收购银行卡|收购微信号|收购支付宝号)/u,
      /(?:免费领(?:皮肤|点券|话费|红包)).{0,14}(?:加(?:q|qq|微|v)|扫码领取|点击领取)/iu,
    ],
  },
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

const safeTechRe = new RegExp(
  '(?<![a-z0-9@/-])(?:' + SAFE_TECH_TERMS.map(escapeRe).join('|') + ')(?![a-z0-9/-])',
  'giu'
)
const shortDomainRe = new RegExp(
  '(?<![a-z0-9@.-])(?:' + SHORT_DOMAINS.map(escapeRe).join('|') + ')(?:\\/[^\\s<>"\'\\p{Script=Han}]*)?(?![a-z0-9-])',
  'iu'
)
const obfTldAlt = [...BARE_TLDS, 'top', 'bet', 'app', 'vip', 'tv', 'me', 'co', 'ly'].map(escapeRe).join('|')
const obfuscatedRe = new RegExp(
  '(?<![a-z0-9@])[a-z0-9][a-z0-9-]{1,61}\\s*(?:\\[\\s*\\.\\s*\\]|\\(\\s*\\.\\s*\\)|\\{\\s*\\.\\s*\\}|\\[\\s*dot\\s*\\]|\\(\\s*dot\\s*\\)|\\s+dot\\s+|点)\\s*(?:' + obfTldAlt + ')(?![a-z0-9-])',
  'iu'
)
const bareTldAlt = [...BARE_TLDS, ...BARE_TLDS.map(t => t.toUpperCase())].map(escapeRe).join('|')
const bareDomainRe = new RegExp(
  '(?<![A-Za-z0-9@._-])(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\\.)+(?:' + bareTldAlt + ')(?:\\/[^\\s<>"\']*)?(?![A-Za-z0-9._-])',
  'u'
)
const pathDomainRe = new RegExp(
  '(?<![a-z0-9@._-])(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+(?:' + PATH_TLDS.map(escapeRe).join('|') + ')\\/[a-z0-9_~:?#\\[\\]@!$&\'()*+,;=%.-]+',
  'iu'
)

function normalizeForInspection(text: string): string {
  const cleaned = text.replace(/[\u200B-\u200D\uFEFF\u2060]/g, '')
  return cleaned.replace(/[\uFF01-\uFF5E]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0))
}

function containsExternalLink(text: string): boolean {
  if (/\[[^\]\r\n]{1,200}\]\(\s*(?:(?:https?|hxxps?|ftp)\s*:\s*\/\/|www\.|[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.[a-z]{2,})/iu.test(text)) {
    return true
  }
  if (/<a\b[^>]*\bhref\s*=\s*["']?\s*(?!#)[^\s>"']+/iu.test(text)) {
    return true
  }
  if (/(?:https?|hxxps?|ftp)\s*:\s*\/\/\s*[a-z0-9-]/iu.test(text)) {
    return true
  }
  const masked = text
    .replace(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/giu, ' [EMAIL] ')
    .replace(safeTechRe, ' [TECH] ')

  if (/(?<![a-z0-9@])www\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9-]{2,})+/iu.test(masked)) {
    return true
  }
  if (shortDomainRe.test(masked)) {
    return true
  }
  if (obfuscatedRe.test(masked)) {
    return true
  }
  const noVersions = masked.replace(/(?<![a-z0-9])v?\d+(?:\.\d+)+(?![a-z0-9])/giu, ' [NUM] ')
  if (bareDomainRe.test(noVersions)) {
    return true
  }
  if (pathDomainRe.test(noVersions)) {
    return true
  }
  return false
}

export function checkContent(text: string): FilterResult {
  if (!text || !text.trim()) {
    return { ok: true, category: null, label: null, message: null, appealable: false }
  }
  const normalized = normalizeForInspection(text)

  for (const p of RULES.malicious_code.patterns) {
    if (p.test(normalized)) {
      return {
        ok: false,
        category: 'malicious_code',
        label: RULES.malicious_code.label,
        message: RULES.malicious_code.message,
        appealable: true,
      }
    }
  }

  if (containsExternalLink(normalized)) {
    return {
      ok: false,
      category: 'external_link',
      label: '外部链接',
      message: '祝福里不能附带网址或短链接。请移除链接后再试。',
      appealable: true,
    }
  }

  const others: Array<Exclude<FilterCategory, 'external_link' | 'malicious_code'>> = [
    'phishing_malware',
    'explicit_porn',
    'gambling',
    'drugs',
    'scam_fraud',
  ]
  for (const key of others) {
    const rule = RULES[key]
    for (const p of rule.patterns) {
      if (p.test(normalized)) {
        return {
          ok: false,
          category: key,
          label: rule.label,
          message: rule.message,
          appealable: true,
        }
      }
    }
  }

  return { ok: true, category: null, label: null, message: null, appealable: false }
}
