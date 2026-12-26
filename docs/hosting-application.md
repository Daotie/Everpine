# 免费开源托管申请摘要 / Free open-source hosting application summary

This document is a factual, bilingual summary for a free open-source hosting application. It does not assume a particular provider or claim that a provider has approved the project. Replace the provider name and resource limits after checking the provider current terms.

本文用于免费开源托管申请，提供中英文项目摘要和部署清单。它不代表任何平台已经批准项目，也不预设平台的具体配额。提交前请按照目标平台最新条款补充平台名称和限制。

## Project / 项目

- **Name / 名称**: Everpine · 冬枝
- **License / 许可证**: GNU GPL-3.0-only
- **Purpose / 用途**: A free, privacy-first space where friends leave encrypted or public wishes on a personal winter tree and open them on an agreed date.
- **目的**: 提供免费、重视隐私的个人冬日空间，让朋友留下公开或加密祝福，并在约定日期共同拆开。
- **Repository / 仓库**: This repository, including README.en.md and SECURITY.md.
- **Audience / 服务对象**: Individuals, families, classrooms, and small communities. No paid content is required.
- **面向人群**: 个人、家庭、课堂和小型社区，不要求用户付费。

## Why free hosting / 为什么申请免费托管

Everpine is an open-source public-good project. Free hosting keeps the service available to people who cannot pay for a seasonal social product. The project is designed for low and predictable usage, with client-side rendering for winter scenes and no always-on realtime process when rooms are idle.

冬枝是开源公益项目。免费托管可以让无法承担季节性社交产品费用的人继续使用。项目按低成本、可预测使用量设计，冬日场景主要在客户端渲染，无人使用时不会保持常驻实时房间。

## Deployment footprint / 部署规模

| Component / 组件 | Requirement / 需求 |
| --- | --- |
| Static web / 静态网页 | web/dist, served by a normal HTTPS web server |
| API / 接口 | PHP 8.3+, Laravel 12, standard PHP extensions |
| Database / 数据库 | MySQL 8.4 or compatible utf8mb4 database |
| Scheduler / 定时任务 | One php artisan schedule:run invocation per minute |
| Realtime / 实时通信 | Optional and released when no one is connected |
| Outbound mail / 外部邮件 | Optional, disabled by default |

The core personal space, wishes, scheduled release, sharing, privacy controls, and replay features work without paid APIs.

核心个人空间、祝福、定时解封、分享、隐私控制和回放功能不依赖付费 API。

## Operational safeguards / 运营保护

1. Use a separate database account and a production application key.
2. Keep debug mode off and force HTTPS.
3. Do not expose .env, logs, backups, recovery cards, or database exports.
4. Run tests only against a disposable database with synthetic data.
5. Rate-limit public writes and provide report/block controls.
6. Close idle realtime rooms. Independent viewing and saved asynchronous wishes remain available if realtime services are unavailable.
7. Keep a migration and rollback procedure before each release.

1. 使用独立数据库账户和生产环境应用密钥。
2. 关闭调试并强制使用 HTTPS。
3. 禁止暴露 .env、日志、备份、恢复卡和数据库导出文件。
4. 仅使用可丢弃测试库和合成数据运行测试。
5. 对公开写入限流，并提供举报和屏蔽入口。
6. 释放空闲实时房间。实时功能异常时，个人观赏和异步保存的祝福仍可使用。
7. 每次发布前准备迁移和回滚步骤。

## Maintainer commitment / 维护承诺

- Keep the source and license public.
- Publish release notes and disclose known limitations.
- Avoid telemetry that is unnecessary for the service.
- Do not sell user messages, identities, or private keys.
- Respond to security reports through the private channel described in SECURITY.md.

- 保持源码和许可证公开。
- 发布版本说明并披露已知限制。
- 不收集服务不需要的遥测信息。
- 不出售用户信件、身份信息或私钥。
- 按 SECURITY.md 中的私密渠道处理安全报告。
