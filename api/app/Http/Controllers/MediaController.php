<?php

namespace App\Http\Controllers;

use App\Services\ReleaseClock;
use App\Services\SiteSettingsService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class MediaController extends Controller
{
    private const PUBLIC_IMAGE_MIMES = ['image/png', 'image/jpeg', 'image/webp'];
    private const PUBLIC_AUDIO_MIMES = ['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/wav', 'audio/x-m4a', 'video/webm'];

    public function __construct(private readonly SiteSettingsService $settings) {}

    private function mediaRoot(): string
    {
        $dir = storage_path('app/everpine_media');
        if (!is_dir($dir)) {
            @mkdir($dir, 0750, true);
        }
        return $dir;
    }

    public function upload(Request $r): array
    {
        abort_if((bool) $this->settings->get('maintenance_mode', false), 503, '站点维护中，暂不支持上传附件');

        $data = $r->validate([
            'treeShare' => 'nullable|string|size:32',
            'treeId' => 'nullable|uuid',
            'kind' => 'required|in:handwriting,image,audio,custom_ornament',
            'encrypted' => 'required|boolean',
            'durationSec' => 'nullable|integer|min:1|max:600',
            'meta' => 'nullable|string|max:4096',
            'file' => 'required|file',
        ]);

        $kind = $data['kind'];
        if ($kind === 'image') abort_unless($this->settings->featureEnabled('media_images'), 403, '图片祝福功能当前已暂停');
        if ($kind === 'audio') abort_unless($this->settings->featureEnabled('media_audio'), 403, '语音祝福功能当前已暂停');
        if ($kind === 'custom_ornament') abort_unless($this->settings->featureEnabled('custom_ornaments'), 403, '自定义挂件功能当前已暂停');

        $quotas = $this->settings->get('media_quotas', config('everpine.media', []));
        $maxImageBytes = (int) ($quotas['max_image_mb'] ?? 10) * 1048576;
        $maxAudioBytes = (int) ($quotas['max_audio_mb'] ?? 12) * 1048576;
        $maxAudioSec = (int) ($quotas['max_audio_sec'] ?? 180);
        $treeQuotaBytes = (int) ($quotas['tree_storage_quota_mb'] ?? 200) * 1048576;

        $file = $r->file('file');
        $size = (int) $file->getSize();
        abort_if($size <= 0, 422, '附件文件不能为空');

        if ((bool) $this->settings->get('peak_protection', false) && $size > 2 * 1048576) {
            abort(503, '当前处于节日高峰保护期，暂缓超过 2MB 的大文件上传，文字与轻量祝福不受影响');
        }

        $maxBytes = match ($kind) {
            'audio' => $maxAudioBytes,
            'handwriting' => 3 * 1048576,
            default => $maxImageBytes,
        };
        abort_if($size > $maxBytes, 413, '附件体积超过单文件上限');
        if ($kind === 'audio' && isset($data['durationSec']) && (int) $data['durationSec'] > $maxAudioSec) {
            abort(422, "单条语音最长支持 {$maxAudioSec} 秒");
        }

        // Resolve parent tree (public share or authenticated owner)
        $tree = null;
        if (!empty($data['treeId'])) {
            $row = DB::table('trees')->where('id', $data['treeId'])->first();
            abort_unless($row && hash_equals($row->owner_hash, hash('sha256', (string) $r->bearerToken())), 403, '树主密钥无效');
            $tree = $row;
        } elseif (!empty($data['treeShare'])) {
            $row = DB::table('trees')->where('share', $data['treeShare'])->first();
            abort_unless($row, 404, '分享链接无效');
            abort_if(($row->visibility ?? 'public') === 'private', 403, '私密圣诞树不允许外部上传');
            abort_unless($row->accepting, 409, '树主已暂停收信');
            $tree = $row;
        } else {
            abort(422, '请指定目标圣诞树');
        }

        $usedBytes = (int) DB::table('wish_attachments')->where('tree_id', $tree->id)->sum('size_bytes');
        abort_if($usedBytes + $size > $treeQuotaBytes, 422, '该圣诞树的附件存储配额已满');

        $encrypted = (bool) $data['encrypted'];
        $rawPath = $file->getRealPath();
        $detectedMime = 'application/octet-stream';

        if (!$encrypted) {
            // Public attachment: strictly verify real binary magic bytes (NEVER trust extension or allow SVG/HTML/JS!).
            $rawHead = (string) file_get_contents($rawPath, false, null, 0, 512);
            $detectedMime = '';
            if (function_exists('finfo_open')) {
                $finfo = finfo_open(FILEINFO_MIME_TYPE);
                $detectedMime = $finfo ? (string) finfo_file($finfo, $rawPath) : '';
                if ($finfo) finfo_close($finfo);
            } else {
                // Pure-PHP binary magic-byte fallback when fileinfo extension is absent
                if (str_starts_with($rawHead, "\x89PNG\r\n\x1a\n")) $detectedMime = 'image/png';
                elseif (str_starts_with($rawHead, "\xFF\xD8\xFF")) $detectedMime = 'image/jpeg';
                elseif (strlen($rawHead) >= 12 && substr($rawHead, 0, 4) === 'RIFF' && substr($rawHead, 8, 4) === 'WEBP') $detectedMime = 'image/webp';
                elseif (str_starts_with($rawHead, "\x1A\x45\xDF\xA3")) $detectedMime = 'audio/webm';
                elseif (str_starts_with($rawHead, 'OggS')) $detectedMime = 'audio/ogg';
                elseif (strlen($rawHead) >= 12 && substr($rawHead, 4, 4) === 'ftyp') $detectedMime = 'audio/mp4';
                elseif (strlen($rawHead) >= 12 && substr($rawHead, 0, 4) === 'RIFF' && substr($rawHead, 8, 4) === 'WAVE') $detectedMime = 'audio/wav';
                elseif (str_starts_with($rawHead, 'ID3') || (strlen($rawHead) >= 2 && ord($rawHead[0]) === 0xFF && (ord($rawHead[1]) & 0xE0) === 0xE0)) $detectedMime = 'audio/mpeg';
            }

            $head = strtolower($rawHead);
            abort_if(
                str_contains($head, '<svg') || str_contains($head, '<html') || str_contains($head, '<script') || str_contains($head, '<?php'),
                422,
                '禁止上传可执行脚本、HTML 或 SVG 文件'
            );

            if ($kind === 'image' || $kind === 'custom_ornament') {
                abort_unless(in_array($detectedMime, self::PUBLIC_IMAGE_MIMES, true), 422, '仅支持 PNG、JPEG 或 WebP 格式图片');
                abort_unless(@getimagesize($rawPath) !== false, 422, '图片文件校验失败');
            } elseif ($kind === 'audio') {
                abort_unless(in_array($detectedMime, self::PUBLIC_AUDIO_MIMES, true), 422, '不支持的音频格式');
            } elseif ($kind === 'handwriting') {
                if (in_array($detectedMime, self::PUBLIC_IMAGE_MIMES, true)) {
                    abort_unless(@getimagesize($rawPath) !== false, 422, '手写图片校验失败');
                } else {
                    $json = json_decode((string) file_get_contents($rawPath), true);
                    abort_unless(is_array($json) && isset($json['strokes']) && is_array($json['strokes']), 422, '手写笔迹格式无效');
                    $detectedMime = 'application/json';
                }
            }
        }

        $meta = null;
        if (!empty($data['meta'])) {
            $decodedMeta = json_decode($data['meta'], true);
            abort_unless(is_array($decodedMeta), 422, '附件元数据格式无效');
            $meta = $encrypted ? array_intersect_key($decodedMeta, array_flip(['v','epk','salt','iv','wrapped','origMime','origSize'])) : $decodedMeta;
        }

        $id = (string) Str::uuid();
        $filename = $id . '.bin';
        $dest = $this->mediaRoot() . DIRECTORY_SEPARATOR . $filename;
        abort_unless(copy($rawPath, $dest), 500, '附件保存失败');

        DB::table('wish_attachments')->insert([
            'id' => $id,
            'tree_id' => $tree->id,
            'wish_id' => null,
            'capsule_id' => null,
            'kind' => $kind,
            'encrypted' => $encrypted,
            'mime' => $detectedMime,
            'size_bytes' => $size,
            'duration_sec' => $data['durationSec'] ?? null,
            'storage_path' => $filename,
            'meta' => $meta ? json_encode($meta, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR) : null,
            'created_at' => now()->utc(),
        ]);

        return [
            'id' => $id,
            'kind' => $kind,
            'encrypted' => $encrypted,
            'mime' => $detectedMime,
            'sizeBytes' => $size,
            'durationSec' => $data['durationSec'] ?? null,
        ];
    }

    public function download(Request $r, string $id)
    {
        $att = DB::table('wish_attachments')->where('id', $id)->first();
        abort_unless($att, 404, '附件不存在');

        $tree = $att->tree_id ? DB::table('trees')->where('id', $att->tree_id)->first() : null;
        $isOwner = $tree && \App\Services\TreeDevice::allows($r,$tree);
        $wish = $att->wish_id ? DB::table('wishes')->where('id', $att->wish_id)->first() : null;
        if ($r->attributes->has('everpine.device')) {
            abort_unless($tree && $wish && $wish->tree_id===$tree->id,404,'附件不可见');
        }
        $senderToken = (string) $r->header('X-Sender-Token', '');
        $isSender = $wish && $wish->sender_token_hash && $senderToken !== ''
            && hash_equals($wish->sender_token_hash, hash('sha256', $senderToken));

        // A public blob inherits the visibility of the letter that contains it.
        // Keep owner access to staging uploads for compatibility.
        if (!$isOwner && !$isSender) {
            abort_if($att->encrypted, 403, '加密附件仅树主或发送者可获取');
            abort_unless($tree && $wish && $wish->tree_id === $tree->id && !$wish->private && $wish->slot !== null, 404, '附件不可见');
        }

        // Enforce tree privacy, opening time lock, and E2EE ownership rules
        if ($tree) {
            if (($tree->visibility ?? 'public') === 'private' && !$isOwner) {
                abort(403, '私密圣诞树附件仅树主可访问');
            }
            // Every file inherits the tree deadline, including custom artwork.
            // A sender receipt grants access only after release.
            ReleaseClock::requireOpen($tree->opens_at);
        }
        // Prevent any path traversal by strictly using basename()
        $path = $this->mediaRoot() . DIRECTORY_SEPARATOR . basename($att->storage_path);
        abort_unless(is_file($path), 404, '附件文件已丢失');

        return response()->file($path, [
            'Content-Type' => $att->encrypted ? 'application/octet-stream' : $att->mime,
            'X-Content-Type-Options' => 'nosniff',
            'Content-Security-Policy' => "default-src 'none'",
            'Cache-Control' => 'no-store',
        ]);
    }
}
