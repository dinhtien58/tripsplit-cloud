# Changelog

## 1.1 — Smart Budget

- Added total/day/member/category allocation and a deterministic budget dashboard with planned/actual/outstanding separation, payment statuses, explainable alerts, shared/personal costs and forecast.
- Added CostPlans linked to activities, preventing double counting, with confirmed payments using the existing expense ledger.
- Introduced EF migrations, verified v1 EnsureCreated adoption, online pre-upgrade backups and populated-data upgrade tests.
- Preserved existing money/settlement/CSV behavior and added concurrency, permission and desktop/mobile browser tests.
- Fixed Cancel buttons submitting forms and serialized expense deletion with settlement checks.
- Extended CI with browser coverage, pattern secret scan, npm audit and Linux publish artifact. Live cloud/provider validation is not implied.
