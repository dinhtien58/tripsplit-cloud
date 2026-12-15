# Kiểm chứng bản v1

Ngày kiểm tra: 14/12/2026, Asia/Saigon.

| Kiểm tra | Kết quả đã quan sát |
| --- | --- |
| Build ASP.NET Core | Thành công, không có lỗi hoặc warning compiler |
| Cú pháp JavaScript | `node --check` thành công |
| Logic tiền | 3.008 assertions; gồm 1.000 bộ dữ liệu ngẫu nhiên |
| API / quyền / persistence | 69 checks; gồm quyền, CSRF, payload không hợp lệ, request trùng và persistence |
| UI Chrome | Trang chủ và biểu mẫu đăng ký hiển thị, có kiểm tra ảnh thực tế |
| Linux self-contained publish | Tạo thành công gói linux-x64 trên Windows |
| Chạy bản release trên Ubuntu 24.04 | Nginx + systemd + SQLite online backup + restart: [đã qua kiểm tra](https://github.com/dinhtien58/tripsplit-cloud/actions/runs/49151603602) |

API test tạo DB tạm riêng, kiểm tra đăng ký, CSRF, phân quyền chuyến đi, mã mời, quyền chủ nhóm, phản hồi, draft cần xác nhận, chặn áp dụng hai lần, thiếu cấu hình AI, chia không đều VND, thành viên không hợp lệ, tổng phần chia sai, request lặp, giới hạn quyết toán, bảo vệ xóa giao dịch, tra cứu DB và restart ứng dụng.

Kiểm thử tiền kiểm tra bảo toàn tổng, chênh lệch phần chia đều tối đa 1 đồng, phân bổ dư ổn định, số dư kỳ vọng theo ví dụ nhiều người ứng tiền và quyết toán đưa tất cả số dư về 0.

## Chưa được kiểm chứng

- Tạo VM Compute Engine, firewall GCP, truy cập External IP và reboot VM GCP.
- Phục hồi backup trên một máy mới; kiểm thử hiện tại mới xác nhận tạo backup và integrity.
- Gọi Gemini thật (chưa có key được cấu hình).
- Độ chính xác giá/giờ mở cửa, hiệu năng tải đông người hoặc khả năng chịu lỗi mất VM.
- Toàn bộ màn hình bên trong bằng UI end-to-end; các luồng nghiệp vụ đã kiểm qua API.

Kết quả Ubuntu trên GitHub Actions không thay cho kết quả Google Cloud. Không ghi pass cho GCP hoặc AI thật khi chưa có bằng chứng.

## Smart Budget checkpoint

Baseline trước sửa vẫn qua: build không warning/error, 3.008 kiểm tra tiền và 69 API checks. Một tiến trình preview cũ gây khóa file lúc đầu; đã dừng và chạy lại baseline, không sửa test để bỏ qua lỗi.

Sau nâng cấp: 3.008 kiểm tra tiền được giữ; thêm 15 kiểm tra migration từ DB v1 có dữ liệu, 17 kiểm tra công thức ngân sách, 16 assertions nghiệp vụ ngân sách và tổng 114 API/status checks. Migration kiểm tra tiền, shares, settlements, password hash, mã mời, snapshot/backup, chạy lặp và restart. Test đồng thời kiểm tra một budget version chỉ được cập nhật một lần và hai request payment trùng chỉ tạo một Expense.

Playwright desktop 1280×900 và mobile 390×844: tạo tài khoản và chuyến gia đình, thêm ba người, phân bổ, hủy form không ghi, tạo dự kiến, đặt cọc, thanh toán đủ, reload, xem phân bổ theo người và không overflow toàn trang; cả hai qua, không có pageerror. Ảnh và trace nằm trong test artifacts, không phải dữ liệu người dùng thật. Chỉ các luồng này được gọi là E2E đã kiểm chứng.

`dotnet list ... --vulnerable --include-transitive` và `npm audit --audit-level=high`: không phát hiện advisory tại thời điểm chạy. CI bổ sung browser checks, targeted secret scan và Linux publish artifact; trạng thái CI/PR sẽ được ghi sau khi quan sát thực tế.
## Smart Itinerary — 15/12/2026

Local build: 0 warnings, 0 errors. Giữ 3.008 money assertions, 17 budget formula assertions và 16 budget scenario assertions. Hiện có 20 checks nâng cấp/backup/restart từ v1 và từ SmartBudget; 36 itinerary unit assertions và 32 itinerary UAT assertions; tổng 173 API/status/persistence checks. Browser: 4/4 qua trên desktop và mobile, hai bài budget + hai bài itinerary; kéo thả desktop, chuyển ngày, giờ kết thúc, notes, copy không nhân booking, preview không ghi lịch, áp dụng và reload. Không có pageerror hoặc overflow trang; đã xem ảnh mobile. Các số đếm thuộc các tầng khác nhau, không cộng thành một tỷ lệ chất lượng.

Code tài chính Money.cs không thay đổi. Các test dùng DB tạm và nguồn demo được ghi rõ; không gọi Maps, Gemini hoặc tạo GCP resource. [PR #2 CI](https://github.com/dinhtien58/tripsplit-cloud/actions/runs/49346220170) thành công, merge `79e675b`. [Smoke v1.2.0](https://github.com/dinhtien58/tripsplit-cloud/actions/runs/49346874314) đã cài release thật trên Ubuntu 24.04, qua health Kestrel/Nginx, systemd enable, online backup và restart. Đây là CI Ubuntu, chưa phải VM Google Cloud.

Rà soát packaging phát hiện PowerShell Copy-Item có thể lồng thư mục deploy/deploy khi publish lại. Đã sửa cách copy file và kiểm tra publish hai lần trong checkout tạm riêng: layout phẳng, có systemd/UI, không có DB/keys. Không xóa dữ liệu người dùng. Gói v1.2.0 đã phát hành vẫn chạy qua smoke; thay đổi packaging áp dụng cho lần build sau. NuGet audit và npm audit được chạy lại, không báo advisory tại thời điểm kiểm tra. Module khác và việc triển khai GCP còn theo roadmap.
# Selective Gợi ý AI / Khung — 16/12/2026, v1.6.0

Baseline on main7a59f0c: existing unit suites and242API assertions passed before change. New review covers per-item add/replace/skip, owner-selected replacement target, before/after planned totals, one-item regeneration preserving other choices, retained/deferred originals and explicit review confirmation. Draft revision/fingerprint/24h plus SQLite write transaction protect stale data and concurrent apply. No schema or ledger changes; legacy pending draft arrays ask for regeneration instead of being silently applied.

Local: build0warnings/errors;32new selective-review/AI-handler assertions plus all existing money/migration/budget/itinerary/AI/import/Maps/outbox checks passed.292API/security/persistence checks include privacy, protected financial/booking/wallet targets, combined budget, partial selection, stale reroll, member restriction and simultaneous confirmation yielding one success/one conflict. Desktop/mobile review tests verify real rules reroll, target selection, preserved choices on a mocked provider failure, no mutations before confirmation and stale error; full browser gate recorded after completion. Real Gemini was not called by these feature tests.

Gemini diagnostic before this feature: authenticated model catalog returned HTTP200; one generic text probe on the existing Free Tier key returned HTTP200, modelVersion gemini-3.5-flash-lite. No trip data or images were sent by that diagnostic; this does not guarantee provider availability or validate live one-item regeneration.

All16Edge desktop/mobile flows passed, including existing budget, itinerary, Maps URLs, import, private wallet, offline policy and realtime scenarios. Replacement screenshots reviewed at1280×900 and390×844; no page overflow. Node syntax/Maps URL checks, targeted secret scan and npm high-severity audit passed (0 vulnerabilities). Feature details and pending-draft rollback guidance: PLAN_REVIEW. Remote CI/merge evidence is recorded in the PR after the gate. No Google Cloud resources created.

# Maps URLs follow-up — 16/12/2026, v1.5.1

Replaced the Maps SDK UI with local URL construction and user-opened Google Maps search/directions. No Maps key or Maps billing required for this flow. Legacy provider stays opt-in (`GoogleMaps__EnablePaidApi=false` by default), old browser keys are no longer exposed, and CSP no longer allows Google SDK/network exceptions. No schema/ledger changes.

Local gate: build 0 warnings/errors; 3,008 money, 22 migration, 17 budget, 36 itinerary, 19 AI, 35 import and 16 Maps provider assertions plus atomic-outbox checks passed. 242 HTTP/security/persistence checks passed with dummy leftover Maps keys and paid API disabled. URL tests cover encoding, fixed host, Place IDs, travel modes, missing stops, ordering, mobile waypoint and URL-length bounds. All 14 desktop/mobile browser flows passed using Edge, including mocked outbound search/directions popups, no provider requests, long-day/missing-address/empty-day states and unchanged itinerary data. Screenshots reviewed at 1280×900 and 390×844. Targeted secret scan, JS syntax and npm high-severity audit passed (0 vulnerabilities).

The first browser attempt exposed CSP blocking native external form submission. Search now opens its locally built URL synchronously on user submit; CSP remains strict. Automated Google destinations are intercepted by a local fixture; this is not a live Google API or real-device navigation test. Local restart also exposed Docker Desktop reporting its Windows bind via `/run/desktop/mnt/host/c/...`; fixture ownership checks now canonicalize that Windows mapping before comparing exact known paths. The image/path guard and named data volume remain intact; CI exercises broker fixture reuse. Remote CI/merge evidence is recorded in the PR after completion; no GCP resources created for this change.

# Travel toolkit / Maps local validation — 15/12/2026

MQTT follow-up: local Mosquitto 2.0.22 with real sockets/auth/topic ACL passed post-commit subscriber delivery, private checklist SSE isolation, event ordering, duplicate invalidation without duplicate ledger writes, broker downtime, app restart with pending outbox and reconnect drain. Unit tests verified atomic rollback/audience/nonrecursive publish. 12/12 browser tests passed desktop/mobile, including two member contexts without reload. Toolkit PR #5 merged after backend/browser/Ubuntu artifact+backup smoke succeeded; MQTT branch CI recorded at its completion. Neither is evidence of actual GCP deployment.

Baseline: build passed; 3.008 money, 20 migration, 17 budget, 36 itinerary, 19 AI retry and 35 import assertions; 207 API checks. Missing Playwright Chromium was environmental; used installed Edge via PLAYWRIGHT_CHANNEL=msedge. Existing import select accessible label failed on both sizes, corrected in UI and retained test.

Toolkit gate: build 0 errors/warnings; 3.008 money, 22 migration, 17 budget, 36 itinerary, 19 AI, 35 import and 14 Maps assertions. API suite reached 241 HTTP/security/persistence checks plus dedicated travel assertions. 10/10 browser tests passed desktop 1280×900/mobile 390×844 including all old flows, checklist, private upload, recap, no-key Maps and offline public-only cache. Final local build/API gate passed after linked-resource and privacy hardening.

Maps handlers are isolated tests, not live calls. PWA real device installation, Google APIs/Secret Manager/Compute Engine/HTTPS, GCS and MQTT are not validated here. Deployment scripts do not count as a real Cloud deployment. Feature scope/limits: [TRAVEL_TOOLKIT](TRAVEL_TOOLKIT.md), [Maps](GOOGLE_MAPS_SETUP.md), [checkpoint](CHECKPOINT_TRAVEL_TOOLKIT.md).
