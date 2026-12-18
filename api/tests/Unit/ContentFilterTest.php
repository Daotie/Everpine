<?php

namespace Tests\Unit;

use App\Services\ContentFilter;
use Tests\TestCase;

class ContentFilterTest extends TestCase
{
    private ContentFilter $filter;

    protected function setUp(): void
    {
        parent::setUp();
        $this->filter = new ContentFilter();
    }

    public function test_blocks_external_links_and_obfuscations(): void
    {
        $blocked = [
            '欢迎访问 https://example.com/gift 领取礼物',
            '点击 http://evil.test/login',
            '快来看 www.example.com',
            '短链接 bit.ly/3xAbCd9 快来',
            '短链接 t.cn/A6xxxx',
            'Markdown 链接 [点这里](https://phish.example.org)',
            'HTML 链接 <a href="https://spam.example.com">领取</a>',
            '混淆链接 hxxps://malware.example.cn/dl',
            '空格混淆 https : // example.com/test',
            '括号混淆 example[.]com 进站',
            '中文点混淆 example点cn 看一下',
            'dot混淆 mypromo dot com',
            '裸域名 example.com/hello',
            '裸域名 shop.cn 欢迎光临',
            '带路径短域名 site.top/promo123',
            '全角网址 ｈｔｔｐｓ：／／ｅｘａｍｐｌｅ．ｃｏｍ',
            '零宽混淆 h' . "\u{200B}" . 'ttps://example.com',
        ];

        foreach ($blocked as $sample) {
            $res = $this->filter->check($sample);
            $this->assertFalse($res['ok'], "Expected link to be blocked: {$sample}");
            $this->assertSame('external_link', $res['category'], "Expected external_link for: {$sample}");
            $this->assertTrue($res['appealable']);
        }
    }

    public function test_blocks_malicious_code_and_abuse_categories(): void
    {
        $cases = [
            'malicious_code' => [
                '<script>alert(1)</script>',
                '<img src=x onerror="alert(1)">',
                'javascript:alert(document.cookie)',
                'UNION SELECT password FROM users',
                '<?php system($_GET["c"]); ?>',
            ],
            'phishing_malware' => [
                '您的银行卡冻结请立即验证输入密码转账解冻',
                '点击下载最新版助手.apk 安装后领红包',
                '免费木马下载远程控制工具',
            ],
            'explicit_porn' => [
                '同城约炮加微信看色情视频',
                '一对一激情裸聊福利',
                '高清无码AV在线观看',
            ],
            'gambling' => [
                '澳门新葡京线上赌场首存送彩金',
                '皇冠体育投注外围滚球代理返水',
                '幸运飞艇计划快三带赚',
            ],
            'drugs' => [
                '出售冰毒现货加微联系',
                '飞叶子电报渠道现货',
                '上头电子烟依托咪酯电子烟',
            ],
            'scam_fraud' => [
                '兼职刷单足不出户日赚500元',
                '导师带单稳赚不赔加V私聊领取',
                '洗钱跑分高价收购银行卡',
            ],
        ];

        foreach ($cases as $expectedCategory => $samples) {
            foreach ($samples as $sample) {
                $res = $this->filter->check($sample);
                $this->assertFalse($res['ok'], "Expected {$expectedCategory} to be blocked: {$sample}");
                $this->assertSame($expectedCategory, $res['category'], "Wrong category for: {$sample}");
            }
        }
    }

    public function test_allows_normal_sentences_emails_versions_decimals_and_broad_expression(): void
    {
        $allowed = [
            // Emails, versions, decimals, technical terms, normal English
            '联系我请发邮件到 alice.winter@example.com 或 bob+2026@university.edu.cn 哦！',
            '今年我们一起把项目升到了 PHP 8.3.37、MySQL 8.4.11 和 v2.4.1，太棒了！',
            '圆周率大约是 3.14159，你考了 99.5 分，比去年进步了 12.8%！',
            '最近在学 Vue.js 和 Node.js，还有 ASP.NET 与 socket.io，祝你写代码零 bug！',
            'Hello.My friend! Wishing you a warm winter, e.g. hot cocoa and snow. See you at 8 a.m. or 9 p.m. Dr. Li and Mr. Wang say hi.',
            'Merry Christmas!Good luck.Have fun.Stay warm.Win your dream offer!',
            '私密雪夜🐋🕯️\n冬天相会 & <摘星> (a < b && c > d)',
            // Classmate jokes & emotional expression
            '哈哈哈你这学期早八又迟到了吧，下次打赌谁先写完论文请喝奶茶！',
            '愿你勇敢去爱，也温柔接住自己每一次脆弱和眼泪。',
            // Political / social / academic / literary / medical / historical discussions
            '这一年我们聊过公共政策、选举制度改革和社会福利分配，希望明年依然能坦诚交流彼此不同的政治观点。',
            '关于鸦片战争的历史论文写得真好，批判视角也很犀利。',
            '感谢你在医学院给我科普乳腺癌早筛、性教育、生殖健康以及临床麻醉药品的规范使用知识！',
            '概率论课上讲的赌徒谬误太有意思了，祝你期末统计满分。',
            '读完你写的那篇批评现代消费主义和城市孤独感的散文，我感慨良多。',
        ];

        foreach ($allowed as $sample) {
            $res = $this->filter->check($sample);
            $this->assertTrue($res['ok'], "False positive on allowed text ({$res['category']}): {$sample}");
        }
    }
}
