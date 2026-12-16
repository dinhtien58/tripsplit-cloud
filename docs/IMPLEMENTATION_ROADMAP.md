# TripSplit implementation roadmap

## Travel toolkit checkpoint supersedes the status table below

v1.6.0 adds selective Gợi ý AI / Khung review: per-item add/replace/skip and one-item regeneration, budget/anchor/owner/stale guards, atomic confirmation and retained/deferred originals. It is not the full agent or automatic route optimization. See [PLAN_REVIEW](PLAN_REVIEW.md).

See [CHECKPOINT_TRAVEL_TOOLKIT](CHECKPOINT_TRAVEL_TOOLKIT.md). Checklist basic scope implemented/tested; Wallet, Recap and PWA implemented with explicit remaining scope. Since v1.5.1 the Maps UI uses no-key Google Maps URLs; legacy paid provider defaults off even with leftover keys. API-driven routing/optimizer remains partial and is not exposed in this UI. Freeform import retained. Receipt line-item workflow and full agent are next modules. No live Cloud/Maps API evidence. Earlier tables below are historical.

MQTT checkpoint supersedes its pending status above: implemented durable atomic outbox, authenticated/ACL Mosquitto, verified post-commit publish, authorized SSE replay and browser polling fallback. Real local broker fault/restart tests and 12 desktop/mobile browser flows passed. See MQTT_SETUP; Cloud broker/HA/retention/load remain unverified. Receipt line items/manual flow and full agent are next independent work.

Status vocabulary: DONE = implemented and verified against the stated criteria; PARTIAL = some functionality exists; READY FOR CONFIGURATION = implemented provider path awaiting credentials/live validation; BLOCKED = required access/approval unavailable; NOT STARTED = no implementation yet.

## Current checkpoint

Audit baseline: commit `2f0c886`, initially clean on `main`. Current application release: v1.2.0 at `79e675b`, Smart Budget and Smart Itinerary merged after CI. Local preview was stopped during build work to release a Windows file lock; no user data removed.

| Phase | Module | Initial status | Current status | Evidence / next requirement |
| --- | --- | --- | --- | --- |
| 0 | Audit / roadmap | NOT STARTED | DONE | `AUDIT.md`; unchanged baseline: build, 3,008 money assertions, 69 API checks |
| 1 | Smart Budget | PARTIAL | DONE | [PR #1](https://github.com/dinhtien58/tripsplit-cloud/pull/1), all Ubuntu backend/browser checks passed; merged `33c76c8` |
| 2 | Smart Itinerary / fixed activities | PARTIAL | DONE | [PR #2](https://github.com/dinhtien58/tripsplit-cloud/pull/2), all verify/browser checks succeeded; merged `79e675b` |
| 3 | Google Maps | NOT STARTED | NOT STARTED | Isolated provider; no billable calls without approval |
| 4 | AI Travel Agent | PARTIAL | PARTIAL | Existing Gemini draft and read-only chat; live key missing |
| 5 | Receipt Scanner | NOT STARTED | NOT STARTED | Private upload + confirmation required |
| 6 | Adaptive itinerary / weather | NOT STARTED | NOT STARTED | Manual scenario fallback first |
| 7 | Group decision | PARTIAL | PARTIAL | Existing like/change feedback only |
| 8 | Travel Wallet | NOT STARTED | NOT STARTED | Private server storage abstraction required |
| 9 | Checklist | NOT STARTED | NOT STARTED | Templates, assignment and personal/group visibility |
| 10 | Recap | PARTIAL | PARTIAL | Existing settlement CSV retained |
| 11 | TripSync / MQTT | NOT STARTED | NOT STARTED | Authenticated local broker, events after DB commit |
| 12 | UI/PWA | PARTIAL | PARTIAL | Budget/itinerary responsive E2E passed; no SW/manifest or full product browser coverage |
| 13 | Security/performance | PARTIAL | PARTIAL | Authentication, CSRF, trip scope and idempotency exist |
| 14 | Cloud readiness | PARTIAL | PARTIAL | v1.2.0 Nginx/systemd/backup/restart smoke passed; repeatable Windows packaging corrected; no restore/update/rollback automation |
| 15 | CI/CD | PARTIAL | PARTIAL | Backend/browser/security/migration/publish CI passes; CD/WIF not configured |
| 16 | Assignment mapping | PARTIAL | PARTIAL | CLOUD_ASSIGNMENT_MAPPING + original DOCX/PPTX read; no GCP VM/MQTT evidence yet |

## Work order

1. Audit, unchanged baseline, migration adoption of EnsureCreated v1 databases.
2. Smart Budget as a complete feature with UI, permission checks, deterministic formulas, migration and regression tests; PR/CI/review/merge.
3. Smart Itinerary and locked activities, then independent product modules.
4. Provider modules must expose missing configuration honestly and be tested with isolated mocks.
5. GCP live deployment and real paid provider validation only after credentials/project and approval; they do not block local work.

## Acceptance gate for each module

Build, existing regressions, new behavior tests, legacy DB upgrade and restart, authorization, no-key behavior, UI mobile when relevant, documentation and full diff review. Do not mark DONE or merge while a required check is failing or unobserved.

## Smart Budget checkpoint

Local and remote gates passed: zero compiler warnings/errors; 3,008 original money assertions, 15 populated-legacy migration checks, 17 budget formula checks, 16 budget scenario assertions and 114 API checks at that phase. Desktop/mobile browser flows both passed. PR #1 merged after both Ubuntu verify/browser checks succeeded; phase 1 DONE. Later test totals below supersede earlier checkpoint counts.

## Smart Itinerary checkpoint — 15 December 2026

New modules: ItineraryEngine, ItineraryEndpoints and itinerary.js; versioned migration SmartItinerary. Timeline/calendar/list, desktop drag/mobile buttons, day moves/copy, owner lock, entered-time conflict detection and five explicit-confirmation proposals. No map routing, live provider or financial ledger changes.

Local and Ubuntu gates passed: zero build warnings/errors; 3,008 money, 20 migration, 17 budget formula, 36 itinerary unit assertions; 16 budget + 32 itinerary scenario assertions and 173 HTTP/status/persistence checks; all 4 browser tests passed. No-key behavior and restart checked. [PR CI](https://github.com/dinhtien58/tripsplit-cloud/actions/runs/49346220170) passed before merge. [Released v1.2.0 Linux smoke](https://github.com/dinhtien58/tripsplit-cloud/actions/runs/49346874314) passed Nginx/systemd/backup/restart. Detail: SMART_ITINERARY, API, DATABASE, UAT_SCENARIOS and VALIDATION.

Next independent module is Google Maps integration abstraction/configuration/UI/mock tests, then the AI agent and remaining product modules in the requested order. These are not blocked by missing keys; only live provider validation is. GCP credentials/cost approval remain a blocker for actual deployment, not for code work. Main must remain healthy at each checkpoint.

## Local Gemini reliability fix

Local model override and a real demo draft succeeded with gemini-flash-lite-latest after the previous default returned 404. Subsequent user-reported 503 prompted bounded same-model retries for 502/503/504, a shared timeout, status-specific errors, and 19 mock regression assertions. See GEMINI_SETUP.md. The default is updated; the full AI agent remains PARTIAL. Provider availability cannot be guaranteed by local retries.
