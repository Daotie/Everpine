# Everpine · 冬枝

*A little warmth, privately shared.*

**语言 / Language** · [简体中文](README.md) · [English](README.en.md)

在冬枝种一棵圣诞树，把分享链接交给朋友。来访者可以选信纸、挂件和礼物，留下一封按时拆开的信。你也可以在冬日小镇里布置自己的小屋，邀请朋友一起探索。

| 目录 | 内容 |
| --- | --- |
| [web](web/) | Vue 3、TypeScript、Vite、Three.js，含轻量地图、3D 小镇、Web Crypto、Service Worker 与浏览器测试 |
| [api](api/) | Laravel 12、数据库迁移、祝福与时间胶囊、匿名身份、通知任务和后端测试 |
| [android](android/) | Android 客户端、提醒和 Windows 构建脚本 |
| [film](film/) | 《下一场雪》的动画、配乐合成程序及字幕 |
| [deploy](deploy/) | 开发与部署配置示例 |

## 在本地打开冬枝

推荐使用 PHP 8.3、Composer 2、MySQL 8.4、Node.js 22.24 和 npm。PHP 需启用 Laravel 所需扩展，以及 PDO MySQL、OpenSSL、mbstring、cURL 和 XML。用 `php -m` 查看本机扩展。以下命令使用系统安装的工具，适用于 Linux 终端和 Windows PowerShell 7。从仓库根目录开始。

### 1. 初始化独立数据库

在本机 MySQL 创建一个空库和仅能访问该库的开发用户。使用 utf8mb4。也可以通过 Docker Compose 启动独立的本地 MySQL。

```sh
docker compose -f deploy/docker-compose.dev.yml up -d
```

使用 Compose 时，等待数据库就绪，再将下方配置中的端口改成宿主机映射端口，其他数据库设置按 Compose 文件填写。示例密码仅用于隔离的本地开发。

### 2. 配置后端

```sh
cd api
php -r "if (!file_exists('.env')) copy('.env.example', '.env');"
composer install
composer check-platform-reqs
```

编辑 `api/.env` 的 `DB_HOST`、`DB_PORT`、`DB_DATABASE`、`DB_USERNAME`、`DB_PASSWORD`，确认当前终端没有覆盖它们的同名环境变量或 `DB_URL`。保留 `APP_URL=http://127.0.0.1:8787` 和 `ALERTS_EXTERNAL=false`。初次安装且 `APP_KEY` 为空时执行 `php artisan key:generate`，日后妥善备份并沿用此值。

```sh
php artisan config:clear
php artisan migrate
cd ..
```

### 3. 构建并运行

```sh
cd web
npm ci
npm run build
cd ..
php -S 127.0.0.1:8787 -t web/dist router.php
```

打开 [本地冬枝](http://127.0.0.1:8787/)，种一棵测试树，再用另一个浏览器配置文件访问分享链接。开发时保留后端进程，在另一终端进入 `web` 执行 `npm run dev`。Vite 会将 `/api` 代理到 8787。不同端口的浏览器存储相互独立。

需要定时任务时，在 `api` 下执行 `php artisan schedule:list` 核对任务，然后运行 `php artisan schedule:work`。在 api/.env 中填写 APP_URL、MAIL_FROM_ADDRESS 和 PUSHPLUS_MESSAGE_CALLBACK，后者应指向本站 /api/webhooks/pushplus/message。外部通知需另行配置供应商、回调、权限与限额，并由用户主动订阅。

## 测试与隔离

**测试可能重建数据库或增加、删除记录。** 使用独立测试副本、可丢弃的 MySQL 库和仅能访问该测试库的用户。请勿在含真实数据、生产密钥或真实外部通知配置的环境运行测试。

1. 在测试副本中依照上述步骤安装并先完成前端构建，状态接口会检查 web/dist/index.html。确保 PHP 临时目录可写，Windows 下确认 OpenSSL 配置可用。将 `api/.env` 指向专用测试库。另建 `api/.env.testing` 使用同一测试库，设置 `APP_ENV=testing`。检查终端环境变量，清除 Laravel 配置缓存。`api/phpunit.xml` 没有指定独立的数据库名。
2. 在 `api` 下执行 `php artisan config:clear` 和 `php artisan test`。随后执行 `php artisan migrate`，确认浏览器测试使用的表完整。
3. 构建测试副本的前端并启动本地服务。安装 Microsoft Edge，进入 `web` 运行 `npm test -- --list` 或 `npm test`。部分测试限定使用 8791 端口。请将隔离服务启动在 127.0.0.1:8791，并用环境变量 `EVERPINE_TEST_PORT` 指定 8791（未设置时默认 8787）。

单独的 `.mjs` 辅助脚本有各自的环境要求。执行前请核对目标地址、端口、浏览器和输出路径。

## 重新生成资源

常规网页构建直接使用随附资源。修改模型、图标或曲谱后，可在 `web` 下分别运行以下命令。

| 命令 | 产物 |
| --- | --- |
| `node build-town-models.mjs` | 生成并回读校验 `src/town/hearth-v1.glb` |
| `node artwork.mjs` | 根据 `public/pine.svg` 生成三种尺寸的应用图标 |
| `npm run music` | 根据 `music/scores.mjs` 合成 MP3 曲目 |

### Android

客户端支持 Android 8.0 起的设备，目标 API 35。Windows 构建脚本使用以下目录结构。自行安装 JDK 17 或更新版本、Android SDK Platform 35 和 Build Tools 35，将解压目录对应到下列路径。保持各工具目录完整。

```text
.runtime/android-tools/
  jdk/<单个 JDK 目录>/bin/javac.exe
  build/android-15/aapt2.exe
  build/android-15/lib/d8.jar
  platform/android-35/android.jar
```

在根目录运行 `pwsh -File android/build.ps1`，生成 `.runtime/android-tools/unsigned.apk`。独立发行前请检查 `android/src/MainActivity.java` 中的站点地址和允许的域名，替换应用标识与签名主体，使用自己的密钥签名并验证。签名密钥决定后续更新兼容性。Windows 签名脚本使用与本机用户关联的 DPAPI，需另做安全、可恢复的密钥备份。源码仓库不附带签名密钥或签名 APK。

如提供网页下载，请让 `web/src/AndroidLink.vue`、`router.php`、APK 文件名及对应 SHA-256 校验文件与自己的发行版本一致。下载入口默认隐藏。准备好签名 APK 和校验文件后，在构建时设置 VITE_ANDROID_DOWNLOAD=true。

### 宣传片

在根目录安装独立渲染依赖。准备带 libx264 和 AAC 编码器的 FFmpeg，将环境变量 `FFMPEG` 设成可执行文件的绝对路径。确认系统有合适的中文字体，缺少字体会改变画面排版。

```sh
npm install --prefix .runtime/film --no-save @napi-rs/canvas@0.1.80
node film/score.cjs
node film/film.cjs
node film/film.cjs cover
node film/film.cjs render
```

先查看 `.runtime/film/contact.jpg` 的分镜，再进行完整渲染。成片写入 `film/Everpine-First-Snow.mp4`，时长 36 秒、1920 × 1080、30 帧每秒。

## 自托管与隐私

- 只将 `web/dist` 作为静态站点目录，把 `/api/` 交给 `api/public/index.php`。启用 HTTPS、限制写权限并检查反向代理配置。PHP 内置服务器只用于本地开发。
- 核对所有域名、邮件地址、分享链接、回调地址、移动端地址与下载入口。为自己的服务生成独立密钥和安全配置。在生产环境禁用调试，使用独立的数据库账户。按 Laravel 的调度方式每分钟运行一次 `php artisan schedule:run`。
- 用户凭据与私钥保存在客户端。更换设备前，请保存恢复卡或设置独立恢复方式。通知绑定本身不能接管树主身份。服务端参与定时开放，浏览器及其加载的代码也在信任边界内。
- 请勿提交真实用户数据、恢复资料、截图中的二维码、密钥、数据库导出、站点日志或运维记录。提交问题时请使用可公开的合成数据。

## 许可证

Everpine 的项目代码采用 [GNU GPL 第 3 版](LICENSE)（`GPL-3.0-only`）。随附字体与第三方组件沿用各自许可证，详见 [第三方声明](THIRD_PARTY.md)。
