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
# 1.4.0 — Travel toolkit checkpoint

- Giữ và kiểm thử tiếp thay đổi freeform import từ phiên trước; sửa accessible label cho select để rà soát/chuyển loại dòng trên desktop/mobile.
- Checklist task/hành lý, privacy cá nhân, assignment/deadline/priority, progress và sáu mẫu chống lặp.
- Travel wallet metadata/liên kết, private server file storage, upload/download/delete có authorization, ảnh preview và tìm kiếm/lọc.
- Recap deterministic, CSV chống formula injection và in/lưu PDF bằng trình duyệt.
- PWA manifest/icons/public-only shell cache/offline fallback/install/update prompt.
- Places New/Routes/Matrix integration, browser/server key isolation, Place ID links và feasible route comparison preview. Live Maps chưa kiểm chứng.
- Versioned migrations giữ dữ liệu cũ, .env.example/local loader và hướng dẫn Google Cloud.
# 1.5.0 — MQTT / TripSync

- Atomic DB outbox captures trip events; publish after commit through MQTTnet/Mosquitto with authentication, ACL and QoS1 retry. Broker outage/restart preserves ledger and pending events.
- Authorized SSE replay with personal audience filtering, event cursors, deduplication and polling fallback. Browser refresh waits for active input/modal interactions to finish.
- Real local broker fault/authorization tests, two-account desktop/mobile browser coverage and a dedicated CI MQTT job. Loopback local runner and opt-in Ubuntu broker setup; remote connection requires TLS.
- Deployment packaging now includes nested MQTT configuration without nesting deploy/deploy on repeated runs.
