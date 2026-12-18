<?php

namespace App\Services;

use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

final class WishPreview
{
    // Same upper bounds and Unicode scalar counting as web/src/wishPreview.ts.
    private const BANDS = [50, 100, 300, 500, 1000, 3000, 10000, 30000, 100000, 300000];

    /** Ignore a leading run of blanks/format marks for display only. Never rewrite a letter. */
    public static function withoutBlankPrefix(string $text): string
    {
        return preg_replace('/\A[\s\p{Z}\p{Cf}\p{Cc}\p{Mn}\p{Me}\x{2800}\x{3164}\x{FFA0}]+/u', '', $text) ?? '';
    }

    public static function count(string $text, string $format): int
    {
        $text = str_replace(["\r\n", "\r"], "\n", $text);
        $text = preg_replace('~</?[a-zA-Z][^<>\n]*>~', '', $text);
        if ($format === 'rich') {
            $text = preg_replace('/\A::style [^\n]*(?:\n|\z)/', '', $text);
            $text = preg_replace('/^(?:[ \t]*-{3,}[ \t]*$|#{1,2} |> |(?:[-*]|[0-9]+\.)[ \t]+)/m', '', $text);
            $text = preg_replace('/\*\*([^*\n]+)\*\*|\*([^*\n]+)\*/', '$1$2', $text);
        }

        return mb_strlen($text, 'UTF-8');
    }

    public static function columns(Request $request, bool $private, string $format, ?object $original = null): array
    {
        $data = $request->validate([
            'countMode' => ['sometimes', Rule::in(['exact', 'range', 'hidden'])],
            'visibleChars' => ['sometimes', 'integer', 'between:0,300000'],
            'charBand' => ['sometimes', 'integer', Rule::in(self::BANDS)],
        ]);
        // Legacy private clients never opted in. Legacy edits must not reveal hidden counts.
        $fallback = $original
            ? ($original->visible_chars !== null ? 'exact' : ($original->char_band !== null ? 'range' : 'hidden'))
            : ($private ? 'hidden' : 'exact');
        $mode = $data['countMode'] ?? $fallback;
        $empty = ['visible_chars' => null, 'char_band' => null];
        if ($private) {
            if (!isset($data['countMode'])) return $empty;
            abort_if(
                ($mode === 'exact') !== isset($data['visibleChars']) ||
                ($mode === 'range') !== isset($data['charBand']),
                422, '请确认私密祝福的字数显示方式'
            );
            return ['visible_chars' => $data['visibleChars'] ?? null, 'char_band' => $data['charBand'] ?? null];
        }
        if ($mode === 'hidden') return $empty;
        $count = self::count((string) $request->input('content'), $format);
        if ($mode === 'exact') return ['visible_chars' => $count, 'char_band' => null];
        foreach (self::BANDS as $ceiling) {
            if ($count <= $ceiling) return ['visible_chars' => null, 'char_band' => $ceiling];
        }
        return $empty;
    }

    public static function statistics(iterable $wishes): array
    {
        $today = now('Asia/Shanghai')->startOfDay()->utc()->format('Y-m-d H:i:s');
        $stats = ['total' => 0, 'unopened' => 0, 'today' => 0, 'opened' => 0, 'exactLetters' => 0, 'totalChars' => 0, 'longest' => 0];
        foreach ($wishes as $wish) {
            $stats['total']++;
            $stats[$wish->opened_at ? 'opened' : 'unopened']++;
            if ($wish->created_at >= $today) $stats['today']++;
            if ($wish->visible_chars === null) continue;
            $stats['exactLetters']++;
            $stats['totalChars'] += (int) $wish->visible_chars;
            $stats['longest'] = max($stats['longest'], (int) $wish->visible_chars);
        }
        return $stats;
    }
}
