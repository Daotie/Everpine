<?php
// Single loopback origin for the production SPA and the API. Never serve the repository.
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
header("X-Content-Type-Options: nosniff");
header('Referrer-Policy: no-referrer');
header('Cache-Control: no-store');
if (str_starts_with($path, '/t/') || str_starts_with($path, '/mine/') || str_starts_with($path, '/newyear/') || str_starts_with($path, '/api/') || str_starts_with($path, '/ops-console')) {
    header('X-Robots-Tag: noindex, nofollow, noarchive');
}
header("Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'");
if (str_starts_with($path, '/api/')) {
    require __DIR__.'/api/public/index.php';
    return;
}
if ($path === '/sw.js' && is_file(__DIR__.'/web/dist/sw.js')) {
    header('Content-Type: text/javascript; charset=utf-8');
    header('Cache-Control: no-store');
    readfile(__DIR__.'/web/dist/sw.js');
    return;
}
if ($path === '/manifest.webmanifest' && is_file(__DIR__.'/web/dist/manifest.webmanifest')) {
    header('Content-Type: application/manifest+json; charset=utf-8');
    header('Cache-Control: public, max-age=600');
    readfile(__DIR__.'/web/dist/manifest.webmanifest');
    return;
}
if ($path === '/robots.txt' && is_file(__DIR__.'/web/dist/robots.txt')) {
    header('Content-Type: text/plain; charset=utf-8');
    header('Cache-Control: public, max-age=600');
    readfile(__DIR__.'/web/dist/robots.txt');
    return;
}
$file = __DIR__.'/web/dist'.$path;
if (in_array($path, ['/everpine-3.0.0.apk', '/everpine-3.0.0.apk.sha256'], true) && is_file($file)) {
    header('Content-Type: '.(str_ends_with($path, '.apk') ? 'application/vnd.android.package-archive' : 'text/plain; charset=utf-8'));
    header('Content-Disposition: attachment; filename="'.basename($path).'"');
    header('Content-Length: '.filesize($file));
    readfile($file);
    return;
}
if (preg_match('~^/(?:assets/|town/)?[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9_-]+)*\.(js|css|png|svg|webp|woff2|mp3|glb)$~D', $path, $m) && is_file($file)) {
    $types = ['js'=>'text/javascript','css'=>'text/css','svg'=>'image/svg+xml','png'=>'image/png','webp'=>'image/webp','woff2'=>'font/woff2','mp3'=>'audio/mpeg','glb'=>'model/gltf-binary'];
    header('Content-Type: '.$types[$m[1]]);
    $hashedAsset = str_starts_with($path, '/assets/') && preg_match('~-[A-Za-z0-9_-]{8,}[.]~', basename($path));
    $etag = '"'.sha1((string) filemtime($file).'|'.(string) filesize($file)).'"';
    header('ETag: '.$etag);
    header('Cache-Control: public, max-age=' . ($hashedAsset ? '31536000, immutable' : '604800'));
    if (($_SERVER['HTTP_IF_NONE_MATCH'] ?? '') === $etag) {
        http_response_code(304);
        return;
    }
    readfile($file);
    return;
}
header('Content-Type: text/html; charset=utf-8');
readfile(__DIR__.'/web/dist/index.html');
