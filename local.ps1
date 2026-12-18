param(
    [switch]$Build, [switch]$DatabaseOnly, [switch]$Stop,
    [switch]$CheckOnly, [string]$AsciiRoot = $env:EVERPINE_ASCII_ROOT
)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
# Keep Vite in the physical checkout. Native tools may need an ASCII path.
$nativeRoot = $PSScriptRoot
if ($AsciiRoot) {
    $link = Get-Item -LiteralPath $AsciiRoot
    if ($link.LinkType -ne 'Junction' -or $link.FullName -match '[^\x00-\x7F]' -or
        ([string]$link.Target).TrimEnd('\') -ne $PSScriptRoot.TrimEnd('\')) {
        throw 'AsciiRoot must be an ASCII directory junction pointing directly to this checkout.'
    }
    $nativeRoot = $link.FullName
} elseif ($nativeRoot -match '[^\x00-\x7F]') {
    Write-Warning 'For native tools use -AsciiRoot with a junction to this checkout. See docs/windows-dev.md.'
}
$root = "$nativeRoot\.runtime"
if (Test-Path -LiteralPath "$root\php\extras\ssl\openssl.cnf") {
    $env:OPENSSL_CONF = "$root\php\extras\ssl\openssl.cnf"
}
$env:Path = "$root\node-v22.24.0-win-x64;$root\php;$root\mysql-8.4.11-winx64\bin;$env:Path"
$env:COMPOSER_HOME = "$root\composer"
function Test-EverpinePort([int]$Port) {
    $client = New-Object Net.Sockets.TcpClient
    try { $client.Connect('127.0.0.1',$Port); return $true } catch { return $false } finally { $client.Dispose() }
}
function New-LocalSecret {
    $bytes = New-Object byte[] 32
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    $rng.GetBytes($bytes)
    $rng.Dispose()
    return ([BitConverter]::ToString($bytes)).Replace('-','').ToLower()
}
if ($CheckOnly) {
    & "$root\php\php.exe" -r 'exit(openssl_pkey_new() ? 0 : 1);'
    if ($LASTEXITCODE) { throw 'PHP OpenSSL check failed' }
    Push-Location -LiteralPath "$nativeRoot\api"
    try {
        & "$root\php\php.exe" vendor/bin/phpunit --configuration "$nativeRoot\api\phpunit.xml" --list-suites
        if ($LASTEXITCODE) { throw 'PHPUnit configuration check failed' }
    } finally { Pop-Location }
    if (!(Test-EverpinePort 33846)) { throw 'Local MySQL is not running on port 33846' }
    & "$root\mysql-8.4.11-winx64\bin\mysql.exe" "--defaults-file=$root\client.cnf" --protocol=TCP --host=127.0.0.1 --port=33846 -e 'SELECT VERSION()'
    if ($LASTEXITCODE) { throw 'Local MySQL check failed' }
    return
}
if ($Stop) {
    if (Test-Path "$root\php.pid") {
        $service = Get-Process -Id (Get-Content "$root\php.pid") -ErrorAction SilentlyContinue
        if ($service -and $service.Path -in @("$root\php\php.exe","$PSScriptRoot\.runtime\php\php.exe")) { Stop-Process -Id $service.Id }
    }
    if ((Test-Path "$root\client.cnf") -and (Test-EverpinePort 33846)) {
        mysqladmin.exe "--defaults-file=$root\client.cnf" shutdown
    }
    return
}
if (!(Test-EverpinePort 33846)) {
    if (!(Test-Path "$root\db\mysql")) {
        mysqld.exe --no-defaults --initialize-insecure --console "--datadir=$root\db"
        if ($LASTEXITCODE) { throw "MySQL initialization failed" }
    }
    $options = @('--no-defaults','--port=33846','--bind-address=127.0.0.1','--mysqlx=OFF','--skip-log-bin','--innodb-buffer-pool-size=64M',('--datadir="{0}\db"' -f $root))
    $firstStart = !(Test-Path "$root\client.cnf")
    if ($firstStart) {
        if (Test-Path api/.env) { throw "Existing api/.env found, please preserve your settings." }
        $admin = New-LocalSecret
        $secret = New-LocalSecret
        @"
ALTER USER 'root'@'localhost' IDENTIFIED BY '$admin';
CREATE DATABASE IF NOT EXISTS everpine CHARACTER SET utf8mb4;
CREATE USER 'winter'@'127.0.0.1' IDENTIFIED BY '$secret';
GRANT ALL PRIVILEGES ON everpine.* TO 'winter'@'127.0.0.1';
"@ | Set-Content "$root\first.sql" -Encoding ascii
        @"
[client]
host=127.0.0.1
port=33846
user=root
password=$admin
"@ | Set-Content "$root\client.cnf" -Encoding ascii
        $key = [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes((New-LocalSecret).Substring(0,32)))
        @"
APP_NAME=Everpine
APP_ENV=local
APP_KEY=base64:$key
APP_DEBUG=false
APP_URL=http://127.0.0.1:8787
LOG_LEVEL=error
DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=33846
DB_DATABASE=everpine
DB_USERNAME=winter
DB_PASSWORD=$secret
CACHE_STORE=database
SESSION_DRIVER=array
QUEUE_CONNECTION=sync
"@ | Set-Content api/.env -Encoding ascii
    }
    if ($firstStart) { $options += ('--init-file="{0}\first.sql"' -f $root) }
    $db = Start-Process -FilePath "$root\mysql-8.4.11-winx64\bin\mysqld.exe" -ArgumentList $options -WindowStyle Hidden -PassThru
    for ($i=0; $i -lt 90 -and !(Test-EverpinePort 33846); $i++) {
        if ($db.HasExited) { throw "Check .runtime/db/*.err" }
        Start-Sleep -Milliseconds 500
    }
    mysql.exe "--defaults-file=$root\client.cnf" -e "SELECT VERSION(), SCHEMA_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME='everpine'"
    if ($LASTEXITCODE) { throw "MySQL failed" }
    if ($firstStart) { Remove-Item -LiteralPath "$root\first.sql" }
}
if ($DatabaseOnly) { return }
php api/artisan migrate --force
if ($LASTEXITCODE) { throw "Migration failed" }
if ($Build -or !(Test-Path web/dist/index.html)) {
    npm.cmd --prefix web run build
    if ($LASTEXITCODE) { throw "Build failed" }
}
if (!(Test-EverpinePort 8787)) {
    New-Item -ItemType Directory -Force -Path "$root\http-tmp" | Out-Null
    $http = Start-Process -FilePath "$root\php\php.exe" -ArgumentList '-d sys_temp_dir=.runtime/http-tmp -d upload_tmp_dir=.runtime/http-tmp -d display_errors=0 -d log_errors=1 -d upload_max_filesize=24M -d post_max_size=26M -d zend_extension=opcache -d opcache.enable_cli=1 -d opcache.revalidate_freq=0 -S 127.0.0.1:8787 -t web/dist router.php' -WorkingDirectory $PSScriptRoot -WindowStyle Hidden -RedirectStandardError "$root\http.log" -PassThru
    $http.Id | Set-Content "$root\php.pid"
    Start-Sleep -Milliseconds 500
}
curl.exe -fsS http://127.0.0.1:8787/api/health
if ($LASTEXITCODE) { throw "Local HTTP check failed" }
Write-Host "  http://127.0.0.1:8787/"
