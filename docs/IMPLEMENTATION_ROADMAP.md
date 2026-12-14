# TripSplit implementation roadmap

Status vocabulary: DONE = implemented and verified against the stated criteria; PARTIAL = some functionality exists; READY FOR CONFIGURATION = implemented provider path awaiting credentials/live validation; BLOCKED = required access/approval unavailable; NOT STARTED = no implementation yet.

## Current checkpoint

Baseline: commit `2f0c886`; clean worktree on `main`. Audit and baseline tests precede product changes. Existing local preview was stopped to release a Windows build lock; no user data removed.

| Phase | Module | Initial status | Current status | Evidence / next requirement |
| --- | --- | --- | --- | --- |
| 0 | Audit / roadmap | NOT STARTED | DONE | `AUDIT.md`; unchanged baseline: build, 3,008 money assertions, 69 API checks |
| 1 | Smart Budget | PARTIAL | PARTIAL | Implementation/local acceptance passed; PR and remote CI/merge pending |
| 2 | Smart Itinerary / fixed activities | PARTIAL | NOT STARTED | Existing day list; no lock/duration/conflict engine yet |
| 3 | Google Maps | NOT STARTED | NOT STARTED | Isolated provider; no billable calls without approval |
| 4 | AI Travel Agent | PARTIAL | PARTIAL | Existing Gemini draft and read-only chat; live key missing |
| 5 | Receipt Scanner | NOT STARTED | NOT STARTED | Private upload + confirmation required |
| 6 | Adaptive itinerary / weather | NOT STARTED | NOT STARTED | Manual scenario fallback first |
| 7 | Group decision | PARTIAL | PARTIAL | Existing like/change feedback only |
| 8 | Travel Wallet | NOT STARTED | NOT STARTED | Private server storage abstraction required |
| 9 | Checklist | NOT STARTED | NOT STARTED | Templates, assignment and personal/group visibility |
| 10 | Recap | PARTIAL | PARTIAL | Existing settlement CSV retained |
| 11 | TripSync / MQTT | NOT STARTED | NOT STARTED | Authenticated local broker, events after DB commit |
| 12 | UI/PWA | PARTIAL | PARTIAL | Responsive UI exists; no SW/manifest or full browser test |
| 13 | Security/performance | PARTIAL | PARTIAL | Authentication, CSRF, trip scope and idempotency exist |
| 14 | Cloud readiness | PARTIAL | PARTIAL | Existing startup/systemd/backup; no restore/update/rollback |
| 15 | CI/CD | PARTIAL | PARTIAL | Existing Ubuntu build and deployment smoke; CD not configured |
| 16 | Assignment mapping | PARTIAL | PARTIAL | Original DOCX/PPTX available in parent workspace; no GCP VM yet |

## Work order

1. Audit, unchanged baseline, migration adoption of EnsureCreated v1 databases.
2. Smart Budget as a complete feature with UI, permission checks, deterministic formulas, migration and regression tests; PR/CI/review/merge.
3. Smart Itinerary and locked activities, then independent product modules.
4. Provider modules must expose missing configuration honestly and be tested with isolated mocks.
5. GCP live deployment and real paid provider validation only after credentials/project and approval; they do not block local work.

## Acceptance gate for each module

Build, existing regressions, new behavior tests, legacy DB upgrade and restart, authorization, no-key behavior, UI mobile when relevant, documentation and full diff review. Do not mark DONE or merge while a required check is failing or unobserved.

## Smart Budget checkpoint

Local gate passed: zero compiler warnings/errors; 3,008 original money assertions, 15 populated-legacy migration checks, 17 budget formula checks, 16 budget scenario assertions and 114 API checks. Desktop/mobile browser flows both passed, including Cancel, deposit/full payment and reload. NuGet and npm audits reported no known vulnerable packages at the time checked. Source still needs successful remote PR checks and merge before phase 1 is DONE.
