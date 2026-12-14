# Changelog

## 1.1 — Smart Budget

- Added total/day/member/category allocation and a deterministic budget dashboard with planned/actual/outstanding separation, payment statuses, explainable alerts, shared/personal costs and forecast.
- Added CostPlans linked to activities, preventing double counting, with confirmed payments using the existing expense ledger.
- Introduced EF migrations, verified v1 EnsureCreated adoption, online pre-upgrade backups and populated-data upgrade tests.
- Preserved existing money/settlement/CSV behavior and added concurrency, permission and desktop/mobile browser tests.
- Fixed Cancel buttons submitting forms and serialized expense deletion with settlement checks.
- Extended CI with browser coverage, pattern secret scan, npm audit and Linux publish artifact. Live cloud/provider validation is not implied.
# Smart Itinerary checkpoint

- Thêm timeline/calendar/list, kéo thả/chuyển ngày/copy, metadata thời gian và booking, owner lock và conflict detection.
- So sánh 5 phương án dựa trên dữ liệu nhập, preview/apply có revision/fingerprint, giữ nguyên mốc cố định và ledger.
- Thêm migration an toàn, kiểm thử nâng DB budget hiện có, 36 assertions lịch trình, 32 UAT assertions và desktop/mobile E2E.
- Chưa có Google Maps, weather, Wallet hoặc MQTT; không gọi provider thật trong thay đổi này.
