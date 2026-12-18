<?php

namespace App\Http\Controllers;

use App\Services\ServiceHealth;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class StatusFeedbackController extends Controller
{
    public function __construct(private readonly ServiceHealth $health) {}

    /**
     * Public service status page endpoint.
     * SECURITY INVARIANT: Never exposes internal IPs, DB credentials, server hostnames, or internal software versions.
     */
    public function status(): array
    {
        return $this->health->current() + ['history' => $this->health->history()];
    }

    public function changelog(): array
    {
        return [
            'releases' => [
                [
                    'version' => config('everpine.app_version'),
                    'date' => '2026-12-18',
                    'title' => '更清楚地选择谁能看树、谁能读信',
                    'items' => [
                        '新树默认通过链接访问，已入住小镇的树也能被同镇居民找到。已有树的选择保持不变，可在「空间设置」里查看。',
                        '新祝福默认私密、不署名、隐藏字数。选择公开正文或显示署名时，寄出前可以再确认一次。',
                        '首页公告可在通知中心重看。反馈可附截图，树主可查看举报进度，附上私密信原文需要单独勾选。',
                        '优化了小镇道路弯曲和门前坡度，保留原来的住宅位置。',
                    ],
                ],
                [
                    'version' => '3.6.0',
                    'date' => '2026-12-18',
                    'title' => '写手帐，谱一首冬日小曲',
                    'items' => [
                        '打开「小镇生活」里的「冬日手帐」，收藏地点、安排路线。点「下一站」出发，抵达后自动打勾。',
                        '按地点查看纪念品，也可以从「待收集」里挑一项挑战，或随机出发。',
                        '在「小镇生活」或风铃音乐亭打开音乐盒。用八音琴录谱，修改音高和节拍，调速回放，也可以试弹两首小曲。',
                        '路线、收藏和曲谱保存在当前浏览器里。音乐盒只记录音符和节奏，无需麦克风权限。',
                    ],
                ],
                [
                    'version' => '3.5.0',
                    'date' => '2026-12-18',
                    'title' => '在雪地里会合',
                    'items' => [
                        '从林间篝火到冰湖码头，七处地点有 22 项单人活动。可以烤棉花糖、揉面、冰钓，或去山上观星。',
                        '开启小镇成员同屏后，可以和伙伴围炉添柴、合烤节日面包、接力合奏。每次进镇默认隐身。',
                        '电脑按 Tab 打开表情轮盘，手机点笑脸。摇杆轻推慢走，推远快走，横屏也能玩。',
                        'Android 客户端支持在手机上设置定时提醒。',
                    ],
                ],
                [
                    'version' => '3.4.0',
                    'date' => '2026-12-18',
                    'title' => '带着小屋，换一台设备',
                    'items' => [
                        '「我的冬枝」可查看备份状态。换设备时，可以只授权阅读，或核对数字后迁移完整树主身份。完整副本无法远程撤销。',
                        '寄信记录、祝福草稿和未封存的时间胶囊可以按需加密同步。两份祝福草稿内容不同时会分别保留。',
                        '小镇新增人物装扮、弹琴、滑冰和堆雪人。想和朋友碰面时，可开启同屏。每次进镇默认隐身。',
                        '二层、阁楼、地下室、阳台和庭院都能装修。家具可成组移动、复制、换色和调整材质。',
                        '新树入住同一个小镇时，可以沿用旧屋的装修。新家的访问权限、留言和来访记录独立保留。',
                        '清晨薄雾、夜间极光和风雪随时间变化。平安夜可以来钟楼广场看金色星光。',
                    ],
                ],
                [
                    'version' => '3.3.0',
                    'date' => '2026-12-18',
                    'title' => '在新设备上重逢',
                    'items' => [
                        '「我的树」新增「我的冬枝」。为每年选一棵主树，打开首页就能回到它身边。往年的树仍保留在纪念馆。',
                        '可自愿开启加密云备份，在新设备用独立恢复码或受支持的通行密钥找回树。原有恢复卡继续可用。',
                        '用原设备为另一台设备授权阅读，到期或撤销后停止访问。配对不改变拆信时间。',
                        '丢失原树密钥后，可验证原通知渠道来解除绑定。仅凭验证码无法获得树主权限或解密信件。',
                    ],
                ],
                [
                    'version' => '3.2.0',
                    'date' => '2026-12-17',
                    'title' => '沿街漫步，抬头看小镇',
                    'items' => [
                        '进入小镇后，镜头会跟随你。按 M 或轻触地图按钮，切到鸟瞰视角，自由移动镜头。',
                        '入镇时可挑选小屋的初始风格。移动家具时，正在摆放的那一件会亮起。',
                        '唱片机和播放器新增《提灯走过石桥》《蓝调时分的松林》《车站的第一场雪》。',
                        '祝福、附件和胶囊按服务器时间拆封。调整设备时间不会让信件提前打开。',
                        '隐藏字数或只显示区间时，新私密祝福会先填充再加密，减少正文长度泄露。',
                        '邮箱绑定可以查看验证码发送进度，未收到时可以重新申请。微信提醒开放试用，可在通知设置中扫码绑定。',
                        '通知中心新增每棵树的总开关。暂停提醒会保留各渠道的设置，申请验证码时也能保留尚未保存的修改。',
                        '可以在「我的树与密钥」制作加密恢复卡，换浏览器时用文件和口令找回原树。请将两者分开保存。',
                    ],
                ],
                [
                    'version' => '3.1.0',
                    'date' => '2026-12-17',
                    'title' => '雪地里的家',
                    'items' => [
                        '沿着山间小路去拜访朋友，走到门前按 E 或点进屋。设备负担较重时可切换轻量地图。',
                        '首页会打开最近使用的树。写到一半的信会在本机加密保存，胶囊也能从寄件设备续写。',
                        '新增信纸和礼物包装，装修时可一键挑选整屋配色。',
                    ],
                ],
                [
                    'version' => '3.0.0',
                    'date' => '2026-12-16',
                    'title' => '新挂件落在枝头',
                    'items' => [
                        '新祝福到来时，树上的挂件和未读数会自动更新。拆封前可以查看包装和寄件人愿意展示的字数。',
                        '在通知中心选择邮件、浏览器等提醒方式，设置免打扰时段。也可把拆信日加入日历。',
                    ],
                ],
                [
                    'version' => '2.0.0',
                    'date' => '2026-12-15',
                    'title' => '冬日小镇与纪念空间',
                    'items' => [
                        '开放冬日小镇、时间胶囊和年度纪念馆。',
                        '写信时可选择包装并添加手写、图片或语音。',
                        '新增隐私、安全与服务状态页面。',
                    ],
                ],
                [
                    'version' => '1.1.0',
                    'date' => '2026-12-15',
                    'title' => '原生系统分享、多阶段树形生长、共生之树与站主管理中心',
                    'items' => [
                        '实现 Web Share API 系统原生分享与高清 PNG 海报文件预缓存分享。',
                        '新增 5 阶段差异化树形生长样式、共生之树（Canvas 2D + 空间索引）与独立站主管理中心。',
                    ],
                ],
                [
                    'version' => '1.0.0',
                    'date' => '2026-12-15',
                    'title' => '冬枝 Everpine 1.0 第一阶段上线准备',
                    'items' => [
                        '20 款冬日圣诞树、100 款挂件、10 款独立信纸主题、E2EE v1/v2 端到端加密与最小必要内容过滤。',
                    ],
                ],
            ],
        ];
    }

    public function submitFeedback(Request $r): array
    {
        $data = $r->validate([
            'category' => 'required|in:bug,suggestion,ui,compatibility,security,experience,defaults',
            'title' => 'required|string|max:120',
            'description' => 'required|string|max:4000',
            'deviceInfo' => 'nullable|string|max:255',
            'contact' => 'nullable|string|max:120',
        ]);

        $image = $r->input('screenshot');
        if ($image !== null) {
            abort_unless(is_string($image) && strlen($image) <= 460000 && str_starts_with($image, 'data:image/jpeg;base64,'), 422, '截图格式或大小不符合要求');
            $bytes = base64_decode(substr($image, 23), true);
            $info = $bytes ? @getimagesizefromstring($bytes) : false;
            abort_unless($info && $info[2] === IMAGETYPE_JPEG && max($info[0], $info[1]) <= 1600, 422, '请重新选择截图');
            abort_unless(function_exists('imagecreatefromstring') && function_exists('imagejpeg'), 422, '暂不支持截图，请移除后提交文字反馈');
            $bitmap = @imagecreatefromstring($bytes);
            abort_unless($bitmap, 422, '无法读取截图');
            ob_start();
            try {
                imagejpeg($bitmap, null, 84);
                $jpeg = ob_get_contents();
            } finally {
                ob_end_clean();
            }
            abort_unless($jpeg && strlen($jpeg) <= 600000, 422, '请裁剪截图后重试');
            $image = base64_encode($jpeg);
        }

        // Cover every field, including optional contact and client-supplied device info.
        foreach ($data as $field) {
            abort_if(preg_match('/E[PCR]1\.|-----BEGIN [^-]*PRIVATE KEY-----|\bBearer\s+[a-z0-9._-]{16,}|(?:^|[\s#])(?:key|secret|token)=[^\s]{16,}/i', (string) $field) === 1,
                422, '检测到疑似凭证，请移除后再提交');
        }

        $id = (string) Str::uuid();
        DB::table('feedback_reports')->insert([
            'id' => $id,
            'category' => $data['category'],
            'title' => trim($data['title']),
            'description' => trim($data['description']),
            'device_info' => $data['deviceInfo'] ?? null,
            'screenshot' => $image,
            'contact' => $data['contact'] ?? null,
            'status' => 'open',
            'created_at' => now()->utc(),
        ]);

        return ['id' => $id, 'recorded' => true];
    }
}
