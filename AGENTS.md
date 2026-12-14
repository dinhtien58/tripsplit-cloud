# TripSplit contributor instructions

- Continue the existing ASP.NET Core 10 + SQLite + HTML/CSS/JavaScript application. Do not rewrite the platform or switch to Razor MVC without a confirmed requirement.
- Read `docs/IMPLEMENTATION_ROADMAP.md` and `docs/AUDIT.md` before continuing work.
- Preserve the existing financial ledger: amounts are integer VND, shares sum exactly to the paid expense, settlements alter balances but do not create spending. Planned amounts must never become actual expenses without an explicit recorded payment.
- Schema changes require versioned migrations, an upgrade test with legacy data, backup and rollback guidance. Never use EnsureDeleted or replace user data.
- Every trip endpoint must check membership; owner-only configuration and deletion must retain that restriction. Never use a client-supplied TripId as authorization.
- Do not cache authenticated API responses, financial data or private files in the service worker.
- Provider mocks are tests, never evidence of live Gemini, Google Maps, MQTT or GCP integration.
- Run baseline and regression tests, use feature branches and PRs, wait for CI, review the diff, and merge without force-pushing or bypassing protection.
- Credentials, external paid calls and real Google Cloud deployment remain separate from deployment readiness. Obtain the user's approval of actual costs before creating billable resources.
