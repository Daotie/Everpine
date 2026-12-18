<?php

namespace App\Console\Commands;

use App\Services\SystemMetricsService;
use Illuminate\Console\Command;

class CollectMetricsCommand extends Command
{
    protected $signature = 'everpine:collect-metrics';
    protected $description = 'Collect a real system & application telemetry snapshot and evaluate alert rules.';

    public function handle(SystemMetricsService $metrics): int
    {
        $live = $metrics->collectAndStore();
        $this->info(sprintf(
            'Collected metrics (%s): CPU=%s%% MEM=%s%% DISK=%s%% MySQL=%s',
            $live['source'],
            $live['cpu']['usagePercent'] ?? 'n/a',
            $live['memory']['usedPercent'] ?? 'n/a',
            $live['disk']['usedPercent'] ?? 'n/a',
            $live['application']['mysql']['ready'] ? 'ok' : 'down'
        ));
        return self::SUCCESS;
    }
}
