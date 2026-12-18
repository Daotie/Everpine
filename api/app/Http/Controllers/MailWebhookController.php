<?php

namespace App\Http\Controllers;

use App\Services\AlertMail;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

final class MailWebhookController
{
    public function receive(Request $r,string $provider): array
    {
        abort_if(strlen($r->getContent())>262144,413);
        if ($provider==='resend') {
            $secret=config('alerts.mail.resend_webhook');
            $stamp=(string)$r->header('svix-timestamp');
            $id=(string)$r->header('svix-id');
            abort_unless($secret && $id && ctype_digit($stamp) && abs(time()-(int)$stamp)<300,403);
            $key=base64_decode(preg_replace('/^whsec_/','',$secret),true);
            abort_unless($key,403);
            $expected='v1,'.base64_encode(hash_hmac('sha256',"$id.$stamp.".$r->getContent(),$key,true));
            $valid=false;
            foreach (explode(' ',(string)$r->header('svix-signature')) as $signature) $valid=hash_equals($expected,$signature)||$valid;
            abort_unless($valid,403);
            // Only the raw body is covered by Svix. Never merge query parameters.
            $body=json_decode($r->getContent(),true);
            // Resend sends team-wide receipts. Ignore unrelated senders before any DB access.
            $from=$body['data']['from']??null;
            if (!is_string($from) || !preg_match('/\A(?:[^<>\r\n,;]*<([^<>]+)>|([^<>]+))\z/',trim($from),$parts)
                || strcasecmp($parts[2]??$parts[1],AlertMail::sender())!==0) {
                return ['ok'=>true];
            }
            $ref=$body['data']['email_id']??null;
            $event=$body['type']??null;
        } else {
            $key=config('alerts.mail.webhook');
            abort_unless($key && hash_equals($key,(string)$r->bearerToken()),403);
            $ref=$r->input('message-id');
            $event=$r->input('event');
        }
        abort_unless(is_string($ref) && strlen($ref)<190 && trim($ref,'<>')!=='',422);
        $bounce=in_array($event,['hard_bounce','hardBounce','spam','unsubscribed','email.bounced','email.complained','email.suppressed'],true);
        $failed=$event==='email.failed';
        if ($bounce || $failed || in_array($event,['delivered','email.delivered'],true)) {
            DB::transaction(function () use ($ref,$bounce,$failed) {
                $jobs=DB::table('alert_jobs')->where('channel','mail')->where('provider_id',trim($ref,'<>'))
                    ->whereIn('status',$bounce?['accepted','delivered','confirmed','failed']:['accepted']);
                if ($bounce) {
                    $ids=(clone $jobs)->lockForUpdate()->pluck('subscription_id');
                    DB::table('alert_subscriptions')->where('channel','mail')->whereIn('id',$ids)
                        ->update(['status'=>'bounced','destination'=>null,'challenge'=>null,'expires'=>null,'updated_at'=>now()->utc()]);
                    DB::table('alert_jobs')->where('channel','mail')->whereIn('subscription_id',$ids)->where('status','pending')
                        ->update(['status'=>'cancelled','payload'=>null,'updated_at'=>now()->utc()]);
                }
                $jobs->update(['status'=>$bounce?'bounced':($failed?'failed':'delivered'),
                    'error'=>$failed?'mail_delivery_failed':null,'payload'=>null,'updated_at'=>now()->utc()]);
            });
        }
        return ['ok'=>true];
    }
}
