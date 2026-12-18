param([switch]$Initialize, [string]$UnsignedApk)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$jdk = (Get-Item "$root\.runtime\android-tools\jdk\*\bin").FullName
$tools = (Get-Item "$root\.runtime\android-tools\build\android-15").FullName
$vault = Join-Path $root '.runtime\private-android'
$p12 = Join-Path $vault 'everpine.p12'
$cipher = Join-Path $vault 'password.dpapi'
$user = [Security.Principal.WindowsIdentity]::GetCurrent()
if ($user.Name -match 'CodexSandbox') { throw 'Sign using your own Windows account. Password protection is tied to this user.' }
if ($Initialize) {
    if (Test-Path -LiteralPath $vault) { throw 'Key directory already exists. Never overwrite the signing identity.' }
    New-Item -ItemType Directory -Path $vault | Out-Null
    $acl = Get-Acl -LiteralPath $vault
    $acl.SetAccessRuleProtection($true, $false)
    $acl.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new($user.User,'FullControl','ContainerInherit,ObjectInherit','None','Allow'))
    Set-Acl -LiteralPath $vault -AclObject $acl
    $bytes = [byte[]]::new(36)
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    [Convert]::ToBase64String($bytes) | ConvertTo-SecureString -AsPlainText -Force | ConvertFrom-SecureString | Set-Content -LiteralPath $cipher -Encoding ASCII -NoNewline
}
$secure = Get-Content -LiteralPath $cipher -Raw | ConvertTo-SecureString
try {
    $env:EVERPINE_SIGNING = [Net.NetworkCredential]::new('', $secure).Password
    if ($Initialize) {
        & "$jdk\keytool.exe" -genkeypair -storetype PKCS12 -keystore $p12 -alias everpine -dname CN=daotie -keyalg RSA -keysize 3072 -validity 12000 -storepass:env EVERPINE_SIGNING
        if ($LASTEXITCODE) {throw 'Key generation failed'}
        return
    }
    if (!$UnsignedApk) {throw 'Provide aligned APK'}
    $out = Join-Path $PSScriptRoot 'release\everpine-3.0.0.apk'
    New-Item -ItemType Directory -Force -Path (Split-Path $out) | Out-Null
    & "$jdk\java.exe" -jar "$tools\lib\apksigner.jar" sign --ks $p12 --ks-key-alias everpine --ks-pass env:EVERPINE_SIGNING --v4-signing-enabled false --out $out $UnsignedApk
    if ($LASTEXITCODE) {throw 'Signing failed'}
} finally {
    $env:EVERPINE_SIGNING = $null
    $secure.Dispose()
}
& "$jdk\java.exe" -jar "$tools\lib\apksigner.jar" verify --verbose --print-certs $out
if ($LASTEXITCODE) {throw 'Signature verification failed'}
& "$tools\zipalign.exe" -c -p 4 $out
if ($LASTEXITCODE) {throw 'Alignment failed'}
& "$tools\aapt2.exe" dump badging $out
if ($LASTEXITCODE) {throw 'Invalid APK'}
$hash = (Get-FileHash $out).Hash.ToLowerInvariant()
"$hash  $(Split-Path $out -Leaf)" | Set-Content -Encoding Ascii -LiteralPath "$out.sha256"
Write-Output $hash
