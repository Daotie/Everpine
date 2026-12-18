<?php

namespace App\Services;

use Illuminate\Support\Facades\{DB,Crypt};
use Illuminate\Support\Str;

final class AlertWorker
{
    public function reserve(string $channel, int $now): bool
    {
        return DB::transaction(function () use ($channel,$now) {
            $q=DB::table('alert_limits')->where('channel',$channel);
            $l=$q->lockForUpdate()->first();
            if (!$l) return false;
            $day=intdiv($now+28800,86400);
            $minute=intdiv($now,60);
            $used=$day==$l->day_key ? $l->day_used : 0;
            $recent=$minute==$l->min_key ? $l->min_used : 0;
            $cost=$day==$l->day_key ? $l->spent : 0;
            if ($l->paused || $used>=$l->daily || $recent>=$l->minute || ($l->unit_cost && $cost+$l->unit_cost>$l->budget)) return false;
            $q->update(['day_key'=>$day,'day_used'=>$used+1,'min_key'=>$minute,'min_used'=>$recent+1,'spent'=>$cost+$l->unit_cost]);
            return true;
        });
    }

    private function pending()
    {
        $pilot=app(PushPlus::class)->pilotTrees();
        return DB::table('alert_jobs as j')->join('alert_events as e','j.event_id','=','e.id')
            ->join('alert_subscriptions as s','j.subscription_id','=','s.id')->whereColumn('e.tree_id','s.tree_id')
            ->whereColumn('j.channel','s.channel')
            ->when($pilot!==null,fn($q)=>$q->where(fn($g)=>$g->where('j.channel','<>','wechat')->orWhereIn('s.tree_id',$pilot)))
            ->where('j.status','pending')->where('j.due','<=',time())
            ->select(['j.*','s.tree_id','s.destination','s.status as state','s.expires','e.occurred','e.kind','e.dedup','e.opening']);
    }

    private function allowed(object $job, int $now): bool
    {
        $p=AlertEngine::prefs($job->tree_id);
        $kind=$job->kind;
        $type=AlertEngine::MESSAGES[$kind][0];
        $direct=in_array($kind,AlertEngine::DIRECT,true);
        $valid=$kind==='confirm'
            ? ($job->state==='pending' && $job->expires>$now && $job->payload)
            : $job->state==='active' && ($direct || ($p['enabled'] && in_array($job->channel,$p['types'][$type],true)));
        $q=DB::table('alert_jobs')->where('id',$job->id)->where('status','pending');
        if ($valid && $kind==='system') {
            // Delays and retries can outlive the announcement that created this job.
            $raw=DB::table('site_settings')->where('key','announcement')->value('value');
            $body=json_decode($raw ?? '',true);
            $valid=is_string($body) && trim($body)!==''
                && $job->dedup===hash('sha256',$job->tree_id.'|system|'.hash('sha256',$raw));
        }
        if (in_array($kind,['release_code','backup_code'],true)) {
            $job->expires = DB::table('contact_challenges')->where('event_id',$job->event_id)
                ->where('subscription_id',$job->subscription_id)->where('purpose',$kind)
                ->where('checks','<',5)->value('expires');
            $valid = $valid && $job->payload && $job->expires > $now;
        }
        if ($job->opening) {
            $actual=DB::table('trees')->where('id',$job->tree_id)->value('opens_at');
            $delta=['tomorrow'=>86400,'soon'=>3600][$kind]??0;
            $valid=$valid && $actual && strtotime($actual.' UTC')===$job->opening && (!$delta || $now<$job->opening-$delta+900);
        }
        if (!$valid || $now-$job->occurred>172800) {
            $q->update(['status'=>'cancelled','payload'=>null,'updated_at'=>now()->utc()]);
            return false;
        }
        if (!$direct && ($end=AlertEngine::afterQuiet($p,$now))>$now) {
            $q->update(['due'=>$end]);
            return false;
        }
        return true;
    }

    public function drain(?int $mailConfirmation=null, ?int $contactEvent=null): int
    {
        $now=time();
        $sent=0;
        $wechat=app(PushPlus::class);
        $pilot=$wechat->pilotTrees();
        $available=AlertEngine::availability($pilot[0]??null);
        if ($contactEvent!==null) {
            $rows=$this->pending()->where('j.event_id',$contactEvent)->whereIn('e.kind',['release_code','backup_code'])
                ->whereIn('j.channel',array_keys(array_filter($available)))->where('j.attempts',0)->limit(1)->get();
        } elseif ($mailConfirmation!==null) {
            if (!$available['mail']) return 0;
            $rows=$this->pending()->where('j.channel','mail')->where('e.kind','confirm')
                ->where('j.subscription_id',$mailConfirmation)->where('j.attempts',0)->limit(1)->get();
        } else {
            DB::table('alert_jobs')->where('status','sending')->where('due','<=',$now)->update(['status'=>'pending']);
            $rows=collect();
            foreach (array_keys(array_filter($available)) as $channel) {
                $rows=$rows->concat($this->pending()->where('j.channel',$channel)->orderBy('j.priority')->orderBy('j.due')->orderBy('j.id')->limit(config('alerts.batch'))->get());
            }
        }
        $rows=$rows->sortBy('priority');
        $blocked=[];
        foreach ($rows as $j) {
            $ch=$j->channel;
            if (isset($blocked[$ch]) || time()-$now>40) continue;
            $j=$this->pending()->where('j.id',$j->id)->first();
            if (!$j || !$this->allowed($j,time())) continue;
            $group=collect([$j]);
            $bulk=$ch==='wechat' && $pilot===null && !$wechat->openTrial() && in_array($j->kind,['tomorrow','soon','unlocked','collective'],true);
            if ($bulk || (!in_array($j->kind,AlertEngine::DIRECT,true) && AlertEngine::MESSAGES[$j->kind][0]!=='security')) {
                $others=$this->pending()->where('j.id','<>',$j->id)->where('j.channel',$ch)->where('e.kind',$j->kind)->where('e.opening',$j->opening)
                    ->when(!$bulk,fn($q)=>$q->where('j.subscription_id',$j->subscription_id))
                    ->where('j.attempts',$j->attempts)->orderBy('j.id')
                    ->limit($bulk?max(0,min(10,(int)config('pushplus.batch',10))-1):49)->get();
                foreach ($others as $o) if ($this->allowed($o,time())) $group->push($o);
            }
            $ids=$group->pluck('id');
            $jobs=fn()=>DB::table('alert_jobs')->whereIn('id',$ids);
            $claimed=DB::transaction(function () use ($jobs,$ids,$ch,&$blocked) {
                $q=$jobs()->where('status','pending')->where('due','<=',time());
                if (count($q->lockForUpdate()->get(['id']))!==count($ids)) return false;
                if (!$this->reserve($ch,time())) {
                    $blocked[$ch]=true;
                    $q->update(['due'=>(intdiv(time(),60)+1)*60]);
                    return false;
                }
                return $q->update(['status'=>'sending','due'=>time()+180,'attempts'=>DB::raw('attempts+1'),'updated_at'=>now()->utc()]);
            });
            if (!$claimed) continue;
            $changes=['updated_at'=>now()->utc(),'error'=>null,'payload'=>null,'status'=>'accepted'];
            try {
                [, $title,$text]=AlertEngine::MESSAGES[$j->kind];
                $address=Crypt::decryptString($j->destination);
                if ($ch==='mail') {
                    $changes['provider_id']=AlertMail::send($address,$j->kind,$j->payload?Crypt::decryptString($j->payload):null,
                        count($ids),$j->occurred,$j->dedup);
                } elseif ($ch==='push') {
                    $code=app(ReminderPush::class)->sendTo($address);
                    if (in_array($code,[404,410],true)) {
                        DB::table('alert_subscriptions')->where('id',$j->subscription_id)->update(['status'=>'invalid','destination'=>null,'fingerprint'=>null]);
                        $changes['status']='invalid';
                    } elseif ($code<200 || $code>=300) throw new \RuntimeException('push',$code);
                } else {
                    if (in_array($j->kind,['release_code','backup_code'],true)) {
                        $text='验证码 '.Crypt::decryptString($j->payload).'。'.$text;
                    }
                    $tokens=$group->unique('subscription_id')->map(fn($s)=>Crypt::decryptString($s->destination))->values()->all();
                    $changes['provider_id']=$wechat->send($tokens,$title,$text,$j->tree_id);
                }
                if ($changes['status']==='accepted') $sent++;
            } catch (\Throwable $e) {
                $code=(int)$e->getCode();
                $changes['error']=$code>=400 && $code<600 ? 'HTTP '.$code : 'transport';
                $changes['status']=$j->attempts>=4 || in_array($code,[400,401,403,422]) ? 'failed' : 'pending';
                $changes['due']=time()+60*(1<<min(5,$j->attempts));
                if ($j->payload && $changes['due']>=$j->expires) $changes['status']='failed';
                if ($changes['status']==='pending') unset($changes['payload']);
                if ($code===429) $blocked[$ch]=true;
            }
            $updated=$jobs()->where('status','sending')->update($changes);
            if ($updated && $j->kind==='confirm' && $ch==='mail' && $changes['error']) {
                logger()->warning('Mail confirmation attempt failed',['status'=>$changes['status'],'reason'=>$changes['error']]);
            }
        }
        return $sent;
    }

    // Persist the last (opening time, UUID) so a large release can span many ticks.
    private function timings(string $kind, int $delta, int $now): void
    {
        $capsule=$kind==='capsule';
        $cursor=DB::table('alert_cursors')->where('name',$kind)->first();
        $end=$now+$delta;
        $start=max($cursor->stamp ?? 0,$end-($delta?900:86400));
        $last=$cursor && $start===$cursor->stamp ? $cursor->last : '';
        $time=gmdate('Y-m-d H:i:s',$start);
        $q=$capsule
            ? DB::table('capsules as t')->join('alert_links as l','t.id','=','l.capsule_id')
                ->whereNull('t.withdrawn_at')->select('l.tree_id','t.id','t.opens_at','t.created_at')
            : DB::table('trees as t')->select('t.id','t.id as tree_id','t.opens_at','t.created_at');
        $rows=$q->whereBetween('t.opens_at',[$time,gmdate('Y-m-d H:i:s',$end)])
            ->where(fn($q)=>$q->where('t.opens_at','>',$time)->orWhere('t.id','>',$last))
            ->orderBy('t.opens_at')->orderBy('t.id')->limit(500)->get();
        foreach ($rows as $item) {
            if ($delta && strtotime($item->created_at.' UTC')>strtotime($item->opens_at.' UTC')-$delta) continue;
            AlertEngine::emit($item->tree_id,$kind,$capsule?$item->id:$item->opens_at,strtotime($item->opens_at.' UTC')-$delta);
        }
        $tail=$rows->last();
        DB::table('alert_cursors')->updateOrInsert(['name'=>$kind],[
            'stamp'=>count($rows)===500 ? strtotime($tail->opens_at.' UTC') : $end,
            'last'=>count($rows)===500 ? $tail->id : '',
        ]);
    }

    private function broadcast(string $kind,string $source,int $occurred): void
    {
        $name=$kind.':'.hash('sha256',$source);
        $cursor=DB::table('alert_cursors')->where('name',$name)->first();
        if ($cursor && $cursor->last==='done') return;
        $rows=DB::table('trees')->where('id','>',$cursor->last??'')
            ->when($kind==='collective',fn($q)=>$q->where('collective_opt_in',true))
            ->orderBy('id')->limit(500)->pluck('id');
        foreach ($rows as $id) AlertEngine::emit($id,$kind,$source,$occurred);
        DB::table('alert_cursors')->updateOrInsert(['name'=>$name],['stamp'=>time(),'last'=>count($rows)<500?'done':$rows->last()]);
    }

    public function schedule(): void
    {
        foreach (DB::table('alert_recovery')->orderBy('id')->limit(100)->get() as $row) {
            $tree=$row->tree_id ?: DB::table('alert_links')->where('wish_id',$row->wish_id)->value('tree_id');
            try {
                if ($tree && $row->created>=time()-86400) AlertEngine::record($tree,$row->kind,$row->source,occurred:(int)$row->created);
                DB::table('alert_recovery')->where('id',$row->id)->delete();
            } catch (\Throwable) { logger()->warning('Notification recovery pending'); }
        }
        $now=now()->timestamp;
        $expired = DB::table('contact_challenges')->where('expires','<=',$now);
        DB::table('alert_jobs')->whereIn('event_id',(clone $expired)->select('event_id'))
            ->whereIn('status',['pending','sending'])->update(['status'=>'cancelled','payload'=>null,'updated_at'=>now()->utc()]);
        $expired->delete();
        foreach (['tomorrow'=>86400,'soon'=>3600,'unlocked'=>0,'capsule'=>0] as $kind=>$delta) $this->timings($kind,$delta,$now);
        $ceremony=app(\App\Http\Controllers\CeremonyController::class)->show();
        if ($ceremony['active']) $this->broadcast('collective',(string)$ceremony['ceremonyAt'],(int)$ceremony['ceremonyAt']);
        $news=DB::table('site_settings')->where('key','announcement')->first();
        if ($news && trim((string)json_decode($news->value,true))!=='' && strtotime($news->updated_at.' UTC')>$now-86400) {
            $this->broadcast('system',hash('sha256',$news->value),strtotime($news->updated_at.' UTC'));
        }
        // Retain aggregate outcomes only. Expiry cascades the encrypted address and the confirmation job.
        $outcomes=DB::table('alert_subscriptions as s')->leftJoin('alert_jobs as j','j.subscription_id','=','s.id')
            ->where('s.channel','mail')->where('s.status','pending')->where('s.expires','<=',$now)
            ->selectRaw('j.status, COUNT(*) AS n')->groupBy('j.status')->pluck('n','status');
        DB::table('alert_subscriptions')->where('status','pending')->where('expires','<=',$now)->delete();
        if ($outcomes->isNotEmpty()) logger()->info('Expired mail confirmations',$outcomes->all());
        DB::table('alert_events')->where('occurred','<',$now-config('alerts.retention')*86400)->limit(1000)->delete();
        DB::table('alert_cursors')->where('name','like','%:%')->where('stamp','<',$now-604800)->delete();
    }
}
