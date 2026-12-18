<?php

namespace App\Services;

class ContentFilter
{
    private array $config;

    public function __construct(?array $config = null)
    {
        $this->config = $config ?? (array) config('content_filter', []);
    }

    /**
     * Check text against minimal-necessary safety rules.
     *
     * @return array{ok:bool,category:?string,label:?string,message:?string,appealable:bool}
     */
    public function check(string $text): array
    {
        if (!($this->config['enabled'] ?? true) || trim($text) === '') {
            return $this->pass();
        }

        // Normalize fullwidth ASCII variants (e.g. ｈｔｔｐｓ：//, ａ．ｃｏｍ) for link/exploit detection
        // without altering or mutating the user's original stored text.
        $normalized = $this->normalizeForInspection($text);
        $categories = $this->config['categories'] ?? [];

        // 1. Malicious code / exploit payloads first.
        if ($this->matchesPatterns($normalized, $categories['malicious_code']['patterns'] ?? [])) {
            return $this->reject('malicious_code', $categories['malicious_code']);
        }

        // 2. External links (URLs, short links, bare domains, Markdown/HTML links, obfuscated links).
        if ($this->containsExternalLink($normalized, $categories['external_link'] ?? [])) {
            return $this->reject('external_link', $categories['external_link']);
        }

        // 3. Phishing/malware, explicit porn, gambling, drugs, obvious scams.
        foreach (['phishing_malware', 'explicit_porn', 'gambling', 'drugs', 'scam_fraud'] as $key) {
            if (!isset($categories[$key])) {
                continue;
            }
            if ($this->matchesPatterns($normalized, $categories[$key]['patterns'] ?? [])) {
                return $this->reject($key, $categories[$key]);
            }
        }

        return $this->pass();
    }

    private function pass(): array
    {
        return [
            'ok' => true,
            'category' => null,
            'label' => null,
            'message' => null,
            'appealable' => false,
        ];
    }

    private function reject(string $category, array $meta): array
    {
        return [
            'ok' => false,
            'category' => $category,
            'label' => $meta['label'] ?? $category,
            'message' => $meta['message'] ?? '内容触发安全限制，请修改后重试。',
            'appealable' => true,
        ];
    }

    private function matchesPatterns(string $text, array $patterns): bool
    {
        foreach ($patterns as $pattern) {
            if (preg_match($pattern, $text) === 1) {
                return true;
            }
        }
        return false;
    }

    private function normalizeForInspection(string $text): string
    {
        // Strip zero-width characters often used to obfuscate links or spam keywords.
        $cleaned = preg_replace('/[\x{200B}-\x{200D}\x{FEFF}\x{2060}]/u', '', $text) ?? $text;
        // Convert fullwidth ASCII letters, digits, and punctuation to halfwidth ASCII.
        return preg_replace_callback('/[\x{FF01}-\x{FF5E}]/u', static function (array $m): string {
            $cp = mb_ord($m[0], 'UTF-8');
            return chr($cp - 0xFEE0);
        }, $cleaned) ?? $cleaned;
    }

    private function containsExternalLink(string $text, array $cfg): bool
    {
        // Markdown links: [label](url or domain)
        if (preg_match('/\[[^\]\r\n]{1,200}\]\(\s*(?:(?:https?|hxxps?|ftp)\s*:\s*\/\/|www\.|[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.[a-z]{2,})/iu', $text) === 1) {
            return true;
        }

        // HTML anchor tags with href
        if (preg_match('/<a\b[^>]*\bhref\s*=\s*["\']?\s*(?!#)[^\s>"\']+/iu', $text) === 1) {
            return true;
        }

        // Explicit URL schemes (including common obfuscations like hxxp:// or spaced "https : //")
        if (preg_match('/(?:https?|hxxps?|ftp)\s*:\s*\/\/\s*[a-z0-9-]/iu', $text) === 1) {
            return true;
        }

        // Mask email addresses so alice@example.com is NEVER misclassified as a link.
        $masked = preg_replace('/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/iu', ' [EMAIL] ', $text) ?? $text;

        // Mask known safe technical names (e.g. Node.js, Vue.js, ASP.NET, socket.io).
        $safeTech = $cfg['safe_tech_terms'] ?? [];
        if ($safeTech) {
            $safePattern = '/(?<![a-z0-9@\/-])(?:' . implode('|', array_map(
                static fn (string $term) => preg_quote($term, '/'),
                $safeTech
            )) . ')(?![a-z0-9\/-])/iu';
            $masked = preg_replace($safePattern, ' [TECH] ', $masked) ?? $masked;
        }

        // www.domain.tld
        if (preg_match('/(?<![a-z0-9@])www\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9-]{2,})+/iu', $masked) === 1) {
            return true;
        }

        // Known short-link domains (with or without path)
        $shortDomains = $cfg['short_domains'] ?? [];
        if ($shortDomains) {
            $shortPattern = '/(?<![a-z0-9@.-])(?:' . implode('|', array_map(
                static fn (string $d) => preg_quote($d, '/'),
                $shortDomains
            )) . ')(?:\/[^\s<>"\'\p{Han}]*)?(?![a-z0-9-])/iu';
            if (preg_match($shortPattern, $masked) === 1) {
                return true;
            }
        }

        // Obfuscated domain forms: example[.]com, example(.)cn, example dot com, example点com
        $bareTlds = $cfg['bare_tlds'] ?? ['com', 'cn', 'net', 'org'];
        $pathTlds = $cfg['path_tlds'] ?? [];
        $obfTldAlt = implode('|', array_map(static fn (string $t) => preg_quote($t, '/'), array_merge($bareTlds, ['top', 'bet', 'app', 'vip', 'tv', 'me', 'co', 'ly'])));
        $tldAlt = implode('|', array_map(static fn (string $t) => preg_quote($t, '/'), $bareTlds));
        $obfuscated = '/(?<![a-z0-9@])[a-z0-9][a-z0-9-]{1,61}\s*(?:\[\s*\.\s*\]|\(\s*\.\s*\)|\{\s*\.\s*\}|\[\s*dot\s*\]|\(\s*dot\s*\)|\s+dot\s+|点)\s*(?:' . $obfTldAlt . ')(?![a-z0-9-])/iu';
        if (preg_match($obfuscated, $masked) === 1) {
            return true;
        }

        // Mask decimal numbers & version numbers (e.g. 3.14, v2.4.1, 8.4.11) before bare-domain check.
        $masked = preg_replace('/(?<![a-z0-9])v?\d+(?:\.\d+)+(?![a-z0-9])/iu', ' [NUM] ', $masked) ?? $masked;

        // Bare domain with unambiguous TLD (case-sensitive on TLD: lowercase or all-caps, avoiding "End.Net" typos).
        $tldUpperAlt = implode('|', array_map(static fn (string $t) => preg_quote(strtoupper($t), '/'), $bareTlds));
        $barePattern = '/(?<![A-Za-z0-9@._-])(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+(?:' . $tldAlt . '|' . $tldUpperAlt . ')(?:\/[^\s<>"\']*)?(?![A-Za-z0-9._-])/u';
        if (preg_match($barePattern, $masked) === 1) {
            return true;
        }

        // Word-like / short country TLDs ONLY when accompanied by a URL path (e.g. git.io/abc, site.top/promo)
        if ($pathTlds) {
            $pathTldAlt = implode('|', array_map(static fn (string $t) => preg_quote($t, '/'), $pathTlds));
            $pathPattern = '/(?<![a-z0-9@._-])(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:' . $pathTldAlt . ')\/[a-z0-9_~:?#\[\]@!$&\'()*+,;=%.-]+/iu';
            if (preg_match($pathPattern, $masked) === 1) {
                return true;
            }
        }

        return false;
    }
}
