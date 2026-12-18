$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$jdk = (Get-Item "$root\.runtime\android-tools\jdk\*\bin").FullName
$tools = (Get-Item "$root\.runtime\android-tools\build\android-15").FullName
$platform = (Get-Item "$root\.runtime\android-tools\platform\android-35\android.jar").FullName
$work = Join-Path $root ".runtime\android-tools\work-$([guid]::NewGuid().ToString('N'))"
New-Item -ItemType Directory -Path "$work\classes","$work\dex","$work\res\drawable-nodpi" | Out-Null
Copy-Item -LiteralPath "$root\web\public\pine-512.png" -Destination "$work\res\drawable-nodpi\pine.png"
Copy-Item -LiteralPath "$root\web\public\chalet.webp" -Destination "$work\res\drawable-nodpi\chalet.webp"
Copy-Item -LiteralPath "$PSScriptRoot\res\drawable" -Destination "$work\res" -Recurse
function Invoke-AndroidTool {
    $bin,$options = $args
    & $bin @options
    if ($LASTEXITCODE) {throw "$bin failed ($LASTEXITCODE)"}
}
Invoke-AndroidTool "$tools\aapt2.exe" compile --dir "$work\res" -o "$work\res.zip"
Invoke-AndroidTool "$tools\aapt2.exe" link -I $platform --manifest "$PSScriptRoot\AndroidManifest.xml" --java $work -o "$work\package.apk" "$work\res.zip"
$sources = (Get-ChildItem "$PSScriptRoot\src","$work\com" -Filter '*.java' -Recurse).FullName
Invoke-AndroidTool "$jdk\javac.exe" -encoding UTF-8 --release 8 -classpath $platform -d "$work\classes" @sources
Invoke-AndroidTool "$jdk\jar.exe" cf "$work\classes.jar" -C "$work\classes" .
Invoke-AndroidTool "$jdk\java.exe" -cp "$tools\lib\d8.jar" com.android.tools.r8.D8 --release --min-api 26 --lib $platform --output "$work\dex" "$work\classes.jar"
[IO.Compression.ZipFile]::Open("$work\package.apk", 'Update') | ForEach-Object {
    try { [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($_, "$work\dex\classes.dex", 'classes.dex') | Out-Null }
    finally { $_.Dispose() }
}
Invoke-AndroidTool "$tools\zipalign.exe" -f -p 4 "$work\package.apk" "$work\aligned.apk"
Copy-Item -LiteralPath "$work\aligned.apk" -Destination "$root\.runtime\android-tools\unsigned.apk" -Force
Write-Output 'Ready for signing (.runtime/android-tools/unsigned.apk)'
