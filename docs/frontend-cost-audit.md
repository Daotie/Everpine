# 前端长期降本审计 / Frontend cost audit

## Scope

This audit covers browser polling, render loops, and production bundle output. It preserves the existing scene quality ceiling, local data, visual features, and API privacy boundaries. No client cache was added for API responses because private wishes, owner state, and release timing must remain network-authoritative.

## Measured baseline

- A production build was run with `web/npm run build` after the existing activity and town changes. The build completed with `vue-tsc --noEmit` and Vite.
- The current production output reports an entry JavaScript chunk of about **333.93 kB** minified, the Three.js chunk of about **558.68 kB**, and the lazy New Year page chunk of about **17.53 kB**. These are compressed-transfer estimates only when gzip values are shown by Vite, not storage billing values.
- Source audit found a fixed `setInterval(..., 2000)` in `web/src/App.vue` that invoked refresh logic even though the server already returned an adaptive notification interval. The same app also maintained a clock interval and news interval.
- `web/src/newyear/NewYearObservatory.vue` ran a requestAnimationFrame loop while the document was hidden.
- Runtime request counts, CPU time, GPU time, egress bytes, storage growth, and provider billing were not available in this local workspace. They are intentionally left as **unmeasured**.

## Implemented changes

### Adaptive owner and guest refresh

`web/src/App.vue` now uses a single-shot scheduler. It reads the server-advertised pulse interval, schedules the next refresh after the current request finishes, and backs off when the page is hidden, a modal is open, or the app is busy. This avoids overlapping timers and removes the fixed two-second request cadence. The existing explicit refreshes on visibility, reconnect, and user actions remain.

Expected effect is fewer idle API requests and less duplicate work. The exact reduction depends on owner count, server interval, tab visibility, and user activity.

### Hidden-tab GPU pause

`web/src/newyear/NewYearObservatory.vue` stops its animation frame when `document.hidden` is true and resumes on visibility change. It keeps all particles, scene detail, and high-DPI behavior while visible.

Expected effect is lower background CPU/GPU use in inactive tabs without reducing visible quality.

## Before and after evidence

| Area | Before | After | Evidence |
| --- | --- | --- | --- |
| Owner refresh | Fixed 2-second interval called `refresh(false)` | One adaptive timeout using server pulse interval and backoff | Source inspection in `App.vue` |
| Hidden activity scene | RAF loop continued in hidden document | RAF loop exits while hidden and resumes on visibility change | Source inspection in `NewYearObservatory.vue` |
| Build validity | Existing build state | `vue-tsc --noEmit`, Vite build, and `git diff --check` pass | Local command output |
| Visual quality | Existing scene detail and pixel-ratio limits | Same visible renderer and particle counts | Code diff preserves visible path |
| Runtime traffic | Not captured locally | Not claimed | Requires deployed request metrics |
| Storage and egress cost | Not captured locally | Not claimed | Requires provider or reverse-proxy metrics |
| Currency savings | No provider price data | Not claimed | Requires selected host rates and measured usage |

## Follow-up measurement plan

Before assigning a currency value, collect a 24-hour baseline and a 24-hour optimized sample from a staging deployment with synthetic users. Record API requests by route, response bytes, cache hits, browser-visible frame rate, tab visibility, database query time, object storage bytes, and scheduler invocations. Compare equal traffic windows and report provider rates separately. Do not use production user content in the sample.

The next safe candidates are server-side query telemetry, database index review with `EXPLAIN`, immutable asset cache headers, and event-driven notification delivery. They require deployment or database evidence before changing behavior.
