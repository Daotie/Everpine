<?php

namespace App\Console\Commands;

use App\Services\PushPlus;
use DateTimeImmutable;
use DateTimeZone;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

final class PilotCheckCommand extends Command
{
    protected $signature = 'everpine:check-pilot {file : Private JSON roster, up to '.PushPlus::MAX_PILOT_TREES.' entries}';
    protected $description = 'Resolve an operator-supplied tree roster without changing permissions or subscriptions';

    public function handle(): int
    {
        $path = $this->argument('file');
        if (!is_file($path) || !is_readable($path) || filesize($path) > 4096) return self::INVALID;
        $roster = json_decode(file_get_contents($path), true);
        if (!is_array($roster) || !array_is_list($roster) || !$roster || count($roster) > PushPlus::MAX_PILOT_TREES) return self::INVALID;
        $ids = [];
        foreach ($roster as $index => $item) {
            $name = $item['nickname'] ?? null;
            $prefix = $item['prefix'] ?? null;
            $stamp = $item['localTime'] ?? null;
            if (!is_string($name) || !trim($name) || !is_string($prefix)
                || !preg_match('/^[a-f0-9]{8}$/D', $prefix) || !is_string($stamp)) return self::INVALID;
            $dt = DateTimeImmutable::createFromFormat('!Y-m-d H:i:s', $stamp, new DateTimeZone('Asia/Singapore'));
            if (!$dt || $dt->format('Y-m-d H:i:s') !== $stamp) return self::INVALID;
            $utc = $dt->setTimezone(new DateTimeZone('UTC'));
            $matches = DB::table('trees')->where('id','like',$prefix.'%')
                ->where('created_at','>=',$utc)->where('created_at','<',$utc->modify('+1 second'))
                ->get(['id','nickname'])->whereStrict('nickname', $name);
            if ($matches->count() !== 1 || !Str::isUuid($matches->first()->id)
                || in_array($matches->first()->id, $ids, true)) {
                $this->error('第 '.($index+1).' 条未唯一匹配或重复，未生成名单。');
                return self::FAILURE;
            }
            $ids[] = $matches->first()->id;
        }
        $this->line('PUSHPLUS_PILOT_TREES='.implode(',', $ids));
        $this->info('仅供核对。没有修改配置、权限或通知订阅。');
        return self::SUCCESS;
    }
}
