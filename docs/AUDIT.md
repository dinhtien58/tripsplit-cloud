# Audit of TripSplit v1.0.1

Baseline commit: `2f0c886`. No user modifications were present at the start. Git history contains the original product, Linux smoke check and portable NuGet lock fix. Project remains ASP.NET Core 10 + EF Core SQLite with a plain JavaScript UI.

## Existing behavior to preserve

Cookie authentication (HttpOnly, same-site, secure on HTTPS), PBKDF2 PasswordHasher, CSRF token on writes, rate-limited login/AI, trip-scoped authorization, owner-managed traveler profiles, manually created activities, feedback, plan preview/apply, integer-VND expenses and custom shares, request idempotency, transaction-serialized settlement and existing CSV export.

Money tests cover 3,008 assertions including 1,000 random cases. API baseline covers 69 checks including restart and session persistence. Linux release/systemd/Nginx/online-backup smoke passed previously; it is not a GCP deployment. UI review previously covered landing and registration only; internal flows lack browser automation coverage.

## Findings and decisions

| Finding | Impact | Remediation |
| --- | --- | --- |
| EnsureCreated with no versioned migrations | Upgrades cannot safely add columns to existing installations | Adopt verified v1 schema with online backup, establish migration history and test upgrade with populated data |
| Budget only on Trip; activities have estimates | No daily/member/category dashboard or payment commitments | Add a separate budget/commitment model; never rewrite the existing paid ledger |
| Large single endpoint file | Growing changes risk duplicating authorization | New modules use endpoint extensions and shared scoped query helpers |
| Eager loading entire trip for every operation | Repeated queries; no paging | Keep bounded v1 views for compatibility, use scoped lean queries/paged endpoints for new modules |
| No expense edit/versioning | New features may introduce lost updates | Use serial transactions and revision checks for new mutable resources |
| No invite rotation/revocation | A previously shared code stays useful | Security backlog; do not claim revocable membership yet |
| Broad InvalidOperationException handling | Internal failures can appear as 422 | Replace for new business errors with explicit error types; sanitize provider errors |
| Gemini uses JSON MIME, no live provider validation | Structural/semantic checks exist but not a complete agent | Keep financial math in code, add structured proposal paths and minimize provider data |
| Missing Maps/weather/receipts/wallet/MQTT | Product scope incomplete | Track explicitly; missing secrets are not an implementation blocker for abstractions/tests |
| Deployment lacks restore/rollback/CD | Readiness is partial | Add verified scripts and opt-in WIF workflow; do not create paid cloud resources |
| No PWA offline policy | Could accidentally expose private data if implemented naively | Cache public shell only, network-only API/private files, no offline transaction success |

## Baseline execution

Initial build hit a Windows file lock from the previously launched local preview. The preview was stopped, then baseline rerun without source modifications. Final results are recorded in VALIDATION and roadmap when the gate completes.

## Requirements evidence

Original classroom Word/PowerPoint and theory PDFs remain in `../CloudComputing_Student/`; they are not copied into the public repository. The note emphasizes deploy web to a VM, optional DB and a theory-linked report. The full Word also covers MQTT and alternative storage architectures. Razor MVC strictness, whether both DB deployments are mandatory, and MQTT grading scope remain instructor clarifications. No technology switch is inferred from examples.

## External readiness

No `gcloud` command was found in PATH at audit. No new Project ID, credentials or spending approval was supplied in this request. GCP, Google Maps and live Gemini validation remain unconfigured; work on independent modules continues.
