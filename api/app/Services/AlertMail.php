<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;
use Symfony\Component\Mime\Email;

final class AlertMail
{
    public static function sender(): string
    {
        return (string) config('mail.from.address');
    }

    private const NAME = 'Everpine 冬枝';

    public static function provider(): ?string
    {
        if (!config('alerts.mail.enabled')) return null;
        if (config('alerts.mail.brevo')) return 'brevo';
        if (config('alerts.mail.resend')) return 'resend';
        return config('alerts.mail.smtp') && config('mail.mailers.smtp.host') ? 'smtp' : null;
    }

    public static function render(string $kind, ?string $code, int $count, int $timestamp): array
    {
        [, $subject,$body] = AlertEngine::MESSAGES[$kind];
        $date=gmdate('Y年n月j日 H:i',$timestamp+28800).' 北京时间';
        if ($count>1) $body.=" 本次共合并了 {$count} 条同类提醒。";
        $foot=match($kind) {
            'confirm' => '请勿转发验证码。如未申请订阅，请忽略这封邮件。',
            'backup_code','release_code' => '请回到刚才申请验证码的冬枝页面，核对操作后再输入。',
            'test' => '这是一次手动测试。日常提醒取决于你在通知中心选择的消息类型和渠道。',
            default => '可在通知中心的通知设置中关闭邮件提醒或调整频率。',
        };
        $url=rtrim((string) config('app.url'), '/').'/#notifications';
        $safeCode=$code!==null ? e($code) : '';
        $plain="Everpine 冬枝\n$subject\n$date\n\n$body\n$safeCode\n\n$foot\n$url";
        $html='<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>'
            .'<body style="margin:0;background:#edf2f6"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">'
            .'<table role="presentation" width="100%" style="max-width:560px;background:#fffdf6;font:16px/1.75 Arial,Microsoft YaHei,PingFang SC,sans-serif;color:#19354c" cellpadding="24" cellspacing="0">'
            .'<tr><td bgcolor="#142f48" style="color:#ffe2a7;font-size:21px">✧　Everpine 冬枝</td></tr>'
            .'<tr><td><h1 style="font-size:22px;margin:0">'.$subject.'</h1><small>'.$date.'</small><p>'.$body.'</p>'
            .($safeCode ? '<p style="font-size:28px;letter-spacing:5px">'.$safeCode.'</p>' : '')
            .'<a href="'.e($url).'" style="color:#194f68">打开冬枝通知中心</a></td></tr>'
            .'<tr><td style="font-size:13px;color:#526677">'.$foot.'</td></tr></table></td></tr></table></body></html>';
        return [$subject,$plain,$html];
    }

    public static function send(string $address, string $kind, ?string $code, int $count, int $occurred, string $id): string
    {
        [$subject,$plain,$html]=self::render($kind,$code,$count,$occurred);
        $provider=self::provider();
        $client=Http::withoutRedirecting()->connectTimeout(3)->timeout(8)->acceptJson();
        if ($provider==='brevo') {
            $r=$client->withHeaders(['api-key'=>config('alerts.mail.brevo')])->post('https://api.brevo.com/v3/smtp/email',[
                'sender'=>['name'=>self::NAME,'email'=>self::sender()],'to'=>[['email'=>$address]],
                'subject'=>$subject,'htmlContent'=>$html,'textContent'=>$plain,
                'headers'=>['idempotencyKey'=>$id],
            ]);
            $ref=$r->json('messageId');
        } elseif ($provider==='resend') {
            $r=$client->withToken(config('alerts.mail.resend'))->withHeaders(['Idempotency-Key'=>$id])
                ->post('https://api.resend.com/emails',[
                    'from'=>self::NAME.' <'.self::sender().'>','to'=>[$address],'subject'=>$subject,'html'=>$html,'text'=>$plain,
                ]);
            $ref=$r->json('id');
        } elseif ($provider==='smtp') {
            $email=(new Email())->from(self::NAME.' <'.self::sender().'>')->to($address)->subject($subject)->text($plain)->html($html);
            $result=Mail::mailer('smtp')->getSymfonyTransport()->send($email);
            if (!$result) throw new \RuntimeException('smtp');
            return $result->getMessageId();
        } else {
            throw new \RuntimeException('disabled');
        }
        if (!$r->successful() || !is_string($ref) || $ref==='') throw new \RuntimeException('provider', $r->status());
        return trim($ref,'<>');
    }
}
