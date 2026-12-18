# Windows 中文目录开发

在仓库真实目录运行 PowerShell。MySQL 的数据路径、PHP 的 OpenSSL 配置和 PHPUnit 的 XML 路径在部分 Windows 环境遇到中文会解析失败。用一个纯 ASCII 的目录联接指向此仓库，可以继续使用原有数据库和依赖。Vite 构建仍在真实目录执行。

若已有目录联接，可直接把它的路径传给 `-AsciiRoot`。没有联接时，可在自己的本地 ASCII 目录中创建一个。下面示例仅在用户目录也是 ASCII 时适用。

```powershell
$link = Join-Path $env:LOCALAPPDATA 'EverpineDev'
if (!(Test-Path -LiteralPath $link)) {
    New-Item -ItemType Junction -Path $link -Target $PWD.Path
}
$env:EVERPINE_ASCII_ROOT = $link
.\local.ps1 -CheckOnly
```

脚本检查联接是否直接指向当前仓库。环境变量仅对本次会话和子进程生效。也可每次指定 `.\local.ps1 -AsciiRoot $link -CheckOnly`。

- `-CheckOnly` 需要已安装开发依赖及已运行的本机 MySQL。它在内存测试 OpenSSL、列出 PHPUnit 套件，再通过本机 33846 端口读取数据库版本。它不运行用例、创建库、迁移或重启进程。
- 完成备份且确认 `api/.env` 只指向本地开发库后，运行 `.\local.ps1 -Build` 会启动所需服务、执行迁移、构建，并检查 8787 端口。仅首次生成本地配置时使用初始化 SQL。已有配置下残留的 `.runtime/first.sql` 不会自动重放。若首次初始化中断，应先检查本机日志和备份。该文件可能包含口令，请勿分享。
- 启动 PHP 测试前，先确认 `api/.env.testing` 和当前环境变量只指向可清空的独立测试库。以下命令使用开发脚本设置的 PATH 和 OPENSSL_CONF，须在同一个 PowerShell 会话中运行。

```powershell
Push-Location -LiteralPath "$link\api"
try {
    php vendor/bin/phpunit --configuration "$link\api\phpunit.xml"
} finally { Pop-Location }
```
