<?php

namespace App\Console\Commands;

use App\Services\{ReleaseClock, WishPreview};
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

final class PublicPreviewCheckCommand extends Command
{
    protected $signature = 'everpine:check-public-previews';
    protected $description = 'Count reasons for missing public wish previews without printing any wish data';

    public function handle(): int
    {
        $at = gmdate('Y-m-d H:i:s', ReleaseClock::now());
        $counts = [
            'sealed'=>0, 'visible'=>0, 'blank_prefix'=>0,
            'empty_with_media'=>0, 'empty_without_media'=>0,
        ];
        // Match OpsConsole's tree join. Do not fetch any sealed body, private row or file.
        DB::table('wishes as w')->join('trees as t', 'w.tree_id', '=', 't.id')
            ->where('w.private', false)
            ->select('w.id as wish_id')
            ->selectRaw('CASE WHEN t.opens_at > ? THEN 1 ELSE 0 END AS sealed', [$at])
            ->selectRaw('CASE WHEN t.opens_at IS NULL OR t.opens_at <= ? THEN w.content ELSE NULL END AS body', [$at])
            ->chunkById(16, function ($rows) use (&$counts) {
                $empty = [];
                foreach ($rows as $row) {
                    if ($row->sealed) {
                        ++$counts['sealed'];
                        continue;
                    }
                    $body = (string) $row->body;
                    if (WishPreview::withoutBlankPrefix($body) === '') {
                        $empty[] = $row->wish_id;
                    } elseif (WishPreview::withoutBlankPrefix(mb_substr($body, 0, 240)) === '') {
                        ++$counts['blank_prefix'];
                    } else {
                        ++$counts['visible'];
                    }
                }
                if ($empty) {
                    $media = DB::table('wish_attachments')->whereIn('wish_id', $empty)
                        ->where('encrypted', false)->distinct()->count('wish_id');
                    $counts['empty_with_media'] += $media;
                    $counts['empty_without_media'] += count($empty) - $media;
                }
            }, 'w.id', 'wish_id');
        $this->line(json_encode($counts, JSON_THROW_ON_ERROR));
        return self::SUCCESS;
    }
}
