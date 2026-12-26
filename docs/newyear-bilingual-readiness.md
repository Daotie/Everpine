# 元旦活动与双语托管准备 / New Year and bilingual hosting readiness

## 已完成 / Completed

- Added the 2027 New Year firework table, guarded API routes, owner token checks, share visibility checks, content filtering, E2EE envelope validation, scheduled launch and message release fields, withdrawal, and a 1,000-firework per-space limit.
- Added the lazy-loaded New Year activity page and connected public firework persistence and client preview.
- Added simplified Chinese, Traditional Chinese, and English strings for the main navigation and New Year observatory, plus a bilingual hosting summary.
- Added private metadata redaction to public feeds while preserving owner-only design and envelope visibility.
- Added throttled report submission and owner report status routes using the existing moderation queue. Private reports never upload plaintext. Public message evidence is attached only after explicit consent and release.

## 实际验证 / Evidence

- `npm run build` passed with `vue-tsc --noEmit` and Vite. Three.js still triggers a 559 kB chunk warning.
- `node tests/newyear-fireworks.mjs` passed, including empty English text-firework fallback and English offline review copy.
- Isolated MySQL 8.4.11 migrations completed. Final full PHPUnit passed with 110 tests and 2,819 assertions. Focused New Year tests passed with 13 tests and 74 assertions.
- `php artisan route:list --path=new-year` lists six routes.
- Playwright passed seven New Year save, error-language, show and report tests, including narrow viewports.

## 未完成与限制 / Remaining work

- Private E2EE firework creation and authorized reading are not wired to the designer UI.
- The report API reuses the moderation queue, but New Year does not have a dedicated admin inbox or operations page.
- The observatory is a lightweight 2.5D GPU scene. It does not include the requested midnight show director, server-persisted replay snapshots or append-only performances, original licensed audio, or real multi-client room synchronization.
- Existing legacy forms and operational pages remain mainly Simplified Chinese. Full page-by-page translation remains a follow-up task.
- The current scene has not passed the requested anime-film visual review or real low-end mobile GPU validation.
- No hosting application was submitted and no production deployment was performed. `docs/hosting-application.md` is provider-neutral so current free-tier terms can be checked before submission.
