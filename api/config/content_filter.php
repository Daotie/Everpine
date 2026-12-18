<?php

/**
 * Minimal-necessary content filtering rules for Everpine.
 *
 * Scope is strictly limited to:
 * - external_link: External URLs, short links, Markdown/HTML links, obfuscated links
 * - malicious_code: XSS / script injection / SQL injection exploit payloads
 * - phishing_malware: Phishing credential theft & malware download links/prompts
 * - explicit_porn: Explicit pornography & sexual solicitation
 * - gambling: Online gambling promotion & solicitation
 * - drugs: Illegal drug trafficking & solicitation
 * - scam_fraud: Obvious fraud/scam recruitment & promotion
 *
 * Normal emotional expression, jokes, social/political/academic/literary/medical
 * discussions, email addresses, decimals, version numbers, and ordinary prose
 * MUST NOT be restricted.
 */
return [
    'enabled' => (bool) env('EVERPINE_CONTENT_FILTER_ENABLED', true),

    'categories' => [
        'malicious_code' => [
            'label' => '脚本或可执行代码',
            'message' => '请移除脚本标签或可执行代码后再试。',
            'patterns' => [
                '/<script\b[^>]*>/iu',
                '/<\/script\s*>/iu',
                '/<(?:iframe|object|embed|applet)\b[^>]*>/iu',
                '/\b(?:javascript|vbscript)\s*:/iu',
                '/\bdata\s*:\s*text\/html\b/iu',
                '/<[a-z][a-z0-9]*\b[^>]*\bon(?:error|load|click|mouseover|focus|blur|submit|input|animationstart)\s*=/iu',
                '/<\?php\b/iu',
                '/\bunion\s+(?:all\s+)?select\b.{0,40}\bfrom\b/iu',
                '/\b(?:drop|truncate)\s+table\s+[a-z0-9_`]+/iu',
                '/\bdocument\.cookie\b/iu',
                '/\beval\s*\(\s*(?:atob|unescape|String\.fromCharCode)\b/iu',
            ],
        ],

        'external_link' => [
            'label' => '外部链接',
            'message' => '祝福里不能附带网址或短链接。请移除链接后再试。',
            'short_domains' => [
                'bit.ly', 't.cn', 'tinyurl.com', 't.co', 'dwz.cn', 'suo.im', 'url.cn',
                'goo.gl', 'ow.ly', 'is.gd', 'reurl.cc', 'rb.gy', 'shorturl.at', 'v.gd',
                'cutt.ly', 'b23.tv', 'xhslink.com', 'tb.cn', 'u.jd.com', 'v.douyin.com',
                'mp.weixin.qq.com', 'qr.ae', 'lnkd.in',
            ],
            // Unambiguous web TLDs that rarely collide with ordinary English words when bare.
            'bare_tlds' => [
                'com', 'cn', 'net', 'org', 'io', 'vip', 'cc', 'xyz', 'biz', 'icu', 'apk',
                'gov.cn', 'com.cn', 'net.cn', 'org.cn', 'edu.cn', 'com.hk', 'com.tw', 'co.uk',
            ],
            // Word-like or short country TLDs matched when accompanied by a URL path (/...) or scheme/www.
            'path_tlds' => [
                'co', 'me', 'ly', 'tv', 'gg', 'hk', 'tw', 'jp', 'uk', 'de', 'fr',
                'ru', 'ca', 'au', 'to', 'gd', 'im', 'in', 'us', 'kr', 'sg',
                'top', 'app', 'site', 'online', 'shop', 'club', 'live', 'win', 'bet',
                'info', 'dev', 'tech', 'store', 'fun', 'link', 'click', 'buzz',
            ],
            // Technical names that look like word.tld but are ordinary prose.
            'safe_tech_terms' => [
                'node.js', 'vue.js', 'react.js', 'next.js', 'nuxt.js', 'three.js',
                'express.js', 'd3.js', 'chart.js', 'p5.js', 'alpine.js', 'solid.js',
                'asp.net', 'vb.net', '.net', 'draw.io', 'socket.io',
            ],
        ],

        'phishing_malware' => [
            'label' => '钓鱼或恶意软件',
            'message' => '请检查文中的链接或下载提示，移除可疑内容后再试。',
            'patterns' => [
                '/(?:木马|远控|盗号|窃密)(?:软件|程序|工具|下载|安装包)/u',
                '/(?:点击|扫码|前往).{0,16}(?:领取补贴|解冻账户|验证银行卡|输入银行卡密码|填写验证码)/u',
                '/(?:账户异常|银行卡冻结).{0,18}(?:立即验证|输入密码|转账解冻)/u',
                '/(?:下载安装|点击下载).{0,24}\.(?:apk|exe|scr|bat|msi)\b/iu',
                '/\b(?:steal\s+password|phishing\s+kit|trojan\s+download|malware\s+download)\b/iu',
            ],
        ],

        'explicit_porn' => [
            'label' => '色情或露骨内容',
            'message' => '请移除色情或露骨的描述后再试。',
            'patterns' => [
                '/(?:约炮|同城约炮|激情裸聊|一对一裸聊|视频裸聊|招嫖|上门服务包夜|包夜上门|楼凤|外围女|援交)/u',
                '/(?:色情视频|成人视频|黄片下载|色情网站|成人网站|情色网站|高清无码av|国产自拍av|在线观看av|无码中出|色情直播|黄播平台)/iu',
                '/(?:加(?:微|v|vx|q|qq|电报|tg).{0,8}(?:看片|裸聊|约炮|福利视频|成人资源))/iu',
                '/\b(?:pornhub|xvideos|xnxx|onlyfans\s+leak|camgirl\s+live|hardcore\s+porn)\b/iu',
            ],
        ],

        'gambling' => [
            'label' => '赌博推广',
            'message' => '请移除推广赌博或博彩的内容后再试。',
            'patterns' => [
                '/(?:线上赌场|网络赌博|网赌平台|网赌上岸带飞|博彩平台|博彩代理|赌场上线|性感荷官在线发牌)/u',
                '/(?:澳门新葡京|葡京娱乐城|威尼斯人娱乐城|皇冠体育投注|外围滚球|足彩外围|赌球代理|体育盘口)/u',
                '/(?:六合彩特码|时时彩计划|快三带赚|幸运飞艇计划|北京赛车pk10|棋牌代理返水|首存送彩金|注册送彩金)/iu',
                '/\b(?:online\s+casino|betting\s+agent|sportsbook\s+bonus|slot\s+jackpot\s+vip)\b/iu',
            ],
        ],

        'drugs' => [
            'label' => '毒品交易',
            'message' => '请移除涉及毒品交易的内容后再试。',
            'patterns' => [
                '/(?:出售|售卖|批发|代购|购买|求购|交易).{0,6}(?:冰毒|海洛因|可卡因|大麻|摇头丸|麻古|k粉|笑气|依托咪酯|芬太尼)/iu',
                '/(?:冰毒|海洛因|可卡因|大麻|摇头丸|麻古|k粉|笑气).{0,6}(?:出售|售卖|批发|现货|发货|交易|加微|加v|电报|tg)/iu',
                '/(?:飞叶子|溜冰|散冰).{0,10}(?:加微|加v|微信|电报|tg|现货|渠道|联系)/iu',
                '/(?:上头电子烟|依托咪酯电子烟|迷奸药|听话水|乖乖水|失身水|春药出售)/u',
                '/\b(?:buy\s+(?:cocaine|meth|heroin|fentanyl|mdma)|weed\s+for\s+sale|drug\s+plug\s+telegram)\b/iu',
            ],
        ],

        'scam_fraud' => [
            'label' => '疑似诈骗或垃圾广告',
            'message' => '请检查文中的转账、返利或兼职推广信息，修改后再试。',
            'patterns' => [
                '/(?:兼职刷单|刷单兼职|刷单日赚|点赞刷单|垫付刷单|足不出户日赚)/u',
                '/(?:日赚\d{3,5}元?|在家躺赚|稳赚不赔|导师带单|内部稳赚).{0,16}(?:加(?:微|v|vx|q|qq|电报|tg)|私聊领取|联系客服)/iu',
                '/(?:无抵押秒下款|黑户秒下款|洗钱跑分|跑分兼职|高价收购银行卡|收购微信号|收购支付宝号)/u',
                '/(?:免费领(?:皮肤|点券|话费|红包)).{0,14}(?:加(?:q|qq|微|v)|扫码领取|点击领取)/iu',
            ],
        ],
    ],
];
