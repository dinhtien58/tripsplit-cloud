# Checkpoint TripSplit — 15/12/2026

## Gợi ý AI / Khung chọn từng mục — 16/12/2026

v1.6.0: chọn add/replace/skip trước xác nhận; gợi ý lại đúng một mục, giữ các lựa chọn khác; thay giữ/tạm hoãn bản cũ. Bảo vệ owner, mốc khóa/booking/Expense/CostPlan/hồ sơ ví, ngân sách và stale fingerprint/revision. JSON PlanDraft có format/revision/selection, không đổi schema hoặc ledger. Đây là phần review của AI Travel Agent, chưa phải full agent/route optimization. [PLAN_REVIEW](PLAN_REVIEW.md); kết quả test/CI trong VALIDATION và PR.

## Maps URLs — 16/12/2026 (thay thế trạng thái Maps cũ bên dưới)

Theo lựa chọn của người dùng khi Maps Platform báo vùng Billing không hỗ trợ, v1.5.1 chuyển UI sang Google Maps URLs, không cần key/billing Maps. Tìm kiếm, mở địa điểm, chỉ đường theo ngày/từng chặng mở Google Maps ngoài app; không lấy dữ liệu để tự tối ưu lịch. Provider API cũ giữ lại nhưng tắt mặc định bằng `GoogleMaps__EnablePaidApi=false`, kể cả còn key. Không thay schema, ledger, hoạt động hoặc khóa. [Cách dùng và giới hạn](GOOGLE_MAPS_SETUP.md). Kết quả gate cuối ghi trong VALIDATION.

## Checkpoint MQTT tiếp theo (supersedes dòng MQTT/kiểm thử cũ bên dưới)

Toolkit commit `c71984e`, [PR #5](https://github.com/dinhtien58/tripsplit-cloud/pull/5) đã merge `1d93a1d` sau 6 checks backend/browser/linux-smoke thành công. [CI PR](https://github.com/dinhtien58/tripsplit-cloud/actions/runs/49544113616) kiểm chứng cài đúng artifact/Nginx/private-file backup/restart trên Ubuntu, không phải GCP.

Module tiếp: nhánh `feature/mqtt-realtime`, outbox/Mosquitto authenticated ACL/SSE + DB fallback đã triển khai; versioned migration RealtimeOutbox. Local unit test rollback/audience/nonrecursive publish, broker thật local test auth/ACL/commit/SSE privacy/order/dedup/broker downtime/restart/reconnect đều đã qua. Browser tăng lên 12/12 desktop/mobile, có hai tài khoản cập nhật checklist và expense không reload. Bộ regression backend vẫn giữ 3.008 money, 22 migration, 17 budget, 36 itinerary, 19 AI retry, 35 import, 14 Maps assertions và 241 API checks. Git/CI cho MQTT được ghi khi hoàn tất gate.

Commit chức năng MQTT `0ed4e2e`, [PR #6](https://github.com/dinhtien58/tripsplit-cloud/pull/6). CI Ubuntu lần đầu phát hiện file password do container root tạo khiến runner không chmod được; sửa bằng helper container đặt owner host/group broker và mode 0640, thêm chờ listener sẵn sàng. Không bỏ test hay bỏ authentication để qua CI. HEAD mới phải qua verify/browser/linux-smoke/mqtt trước merge.

CI tại `b2b6bcb` đã qua đủ 8 checks (push + PR), gồm broker thật Ubuntu, browser và Linux smoke: [run](https://github.com/dinhtien58/tripsplit-cloud/actions/runs/49548550086). Bổ sung tiếp tính tương thích quyền file Windows và kiểm tra readiness bằng authenticated QoS1 publish; sửa snapshot/subscribe race bằng reconcile khi SSE ready, có browser test cố ý trì hoãn subscribe. Các patch tiếp theo vẫn phải chạy lại CI trước merge.

| Chức năng | Trạng thái trước | Hiện tại | Kết quả test | Commit / PR | Blocker hoặc phần còn thiếu |
| --- | --- | --- | --- | --- | --- |
| Smart Budget | DONE | DONE | Money/budget/API/browser regression qua | Giữ main + c71984e | Không có blocker mới |
| Smart Itinerary | DONE | DONE phạm vi đã nghiệm thu | Lock/copy/move/proposal qua | Giữ main + c71984e | Maps apply workflow riêng còn thiếu |
| Google Maps | NOT STARTED | READY FOR CONFIGURATION, tối ưu PARTIAL | 14 provider/feasibility checks, no-key browser/API | c71984e / #5 | Cần 2 key cho live; photos và route apply chưa làm |
| AI Travel Agent | PARTIAL | PARTIAL | Gemini retry/import mock và no-key regression qua | c71984e / #5 | Chưa full tool orchestration/structured agent proposals |
| AI Receipt Scanner | NOT STARTED | PARTIAL | Freeform ảnh/PDF/Excel review/confirm qua | c71984e / #5 | Chưa line items/tax/discount/manual receipt/split theo món |
| Travel Wallet | NOT STARTED | PARTIAL | Auth/private upload/stale/link/search/ảnh qua | c71984e, 0ed4e2e / #5, #6 | Chưa GCS/PDF viewer; PDF download được |
| Travel Checklist | NOT STARTED | DONE cơ bản | Privacy/assignment/templates/progress/browser qua | c71984e / #5 | Nhắc quá hạn ở UI, chưa push notification |
| Trip Recap | PARTIAL | PARTIAL | Stats/CSV/in PDF và ledger regression qua | c71984e / #5 | Chưa album/AI recap; không giả dữ liệu quãng đường |
| MQTT | NOT STARTED | DONE local một backend | Broker thật, auth/ACL/outage/restart/replay + 2-user UI qua | 0ed4e2e + fixes / #6 | Chưa GCP broker/HA/load/retention tự động |
| PWA | NOT STARTED | PARTIAL | Manifest/icon/public-only offline cache/update UI qua | c71984e / #5 | Chưa cài trên thiết bị thật/HTTPS cloud hoặc private itinerary offline |

MQTT được coi DONE trong phạm vi một backend/SQLite với local broker, chưa chứng minh GCP/HA/load/retention tự động. Trạng thái đầy đủ của Wallet/Recap/Maps/Agent/Receipt/PWA bên dưới vẫn áp dụng. Tiếp theo là receipt line-item/manual entry và AI proposal/tool workflow.

Chạy demo local đủ MQTT: `powershell -ExecutionPolicy Bypass -File deploy/run-local.ps1 -LocalMqtt`, cần Docker Engine đang chạy. Tài liệu [MQTT_SETUP](MQTT_SETUP.md). Credentials broker thử nghiệm tự sinh, không gửi qua chat.

Tiếp tục source main `0c59558` và giữ toàn bộ thay đổi freeform import chưa commit từ phiên trước. Không tạo tài nguyên GCP hoặc gọi Maps/Gemini thật trong checkpoint này. Không có key nào cần gửi qua chat.

| Chức năng | Trước | Hiện tại | Kiểm chứng / giới hạn |
| --- | --- | --- | --- |
| Smart Budget | DONE | DONE, giữ nguyên | Money/Budget/API/browser regression |
| Smart Itinerary | DONE | DONE, giữ nguyên | Lock/copy/move/proposal regression; thêm liên kết Place ID riêng |
| Google Maps | NOT STARTED | READY FOR CONFIGURATION cho Search/Details/Route/Matrix/UI | Mock provider, permission/no-key tests; chưa live; photos chưa làm |
| Route Optimization | NOT STARTED | PARTIAL | Same-day pair-swap preview, feasibility/anchors/walk/budget; chưa apply pipeline/multi-day/hotel ngoài lịch |
| AI Travel Agent | PARTIAL | PARTIAL | Giữ Gemini draft/read-only chat; chưa agent orchestration/tool workflow |
| AI Receipt Scanner | NOT STARTED | PARTIAL | Import ảnh/PDF/Excel tự do có review/confirm; chưa receipt line-item/tax/discount/split |
| Travel Wallet | NOT STARTED | PARTIAL | Metadata/upload/authorized image preview/download/search/link; PDF tải về, chưa GCS adapter |
| Travel Checklist | NOT STARTED | DONE trong phạm vi cơ bản | Task/packing/privacy/assignment/deadline/priority/progress/6 templates; overdue tại UI, không push notification |
| Trip Recap | PARTIAL (settlement CSV) | PARTIAL | Stats/chi phí/công nợ/notes/CSV/in PDF; chưa album/AI recap |
| MQTT | NOT STARTED | NOT STARTED | Docker CLI có nhưng Docker Engine chưa chạy; chưa có broker/relay/outbox |
| PWA | NOT STARTED | PARTIAL | Manifest/icons/install/update/public-only SW/offline tested; chưa lưu lịch cá nhân offline hoặc cài trên máy thật/HTTPS |
| Google Cloud | PARTIAL readiness | PARTIAL readiness, live BLOCKED | Local runner/env sample/Secret Manager loader/manual artifact deployment/backup file; cần project/login/billing/chi phí/domain cho live |

## Kiểm chứng tại checkpoint

Baseline trước sửa: build không warning/error; 3.008 money, 20 migration, 17 budget, 36 itinerary, 19 AI, 35 import assertions; 207 API checks. Browser thiếu Chromium matching nên chuyển `PLAYWRIGHT_CHANNEL=msedge`, phát hiện lỗi accessible label của import rồi sửa (không xóa test).

Sau toolkit + Maps: build 0 warning/error; 3.008 money, 22 migration, 17 budget, 36 itinerary, 19 AI, 35 import, 14 Maps mock/feasibility assertions. API run trước hardening cuối: 241 checks, thêm travel privacy/upload/stale/templates/CSV scenarios. Browser: 10/10 desktop/mobile, bao gồm offline không cache API/booking, Maps thiếu khóa, checklist/wallet/recap. Cập nhật kết quả gate cuối ở VALIDATION nếu thay đổi.

Không tính mock provider là bằng chứng Google thật. Chưa load test, malware scan, GCS/live Cloud/HTTPS validation. Backup mới cần Linux smoke CI; kết quả CI/commit/PR ghi khi hoàn tất Git gate. Không đánh dấu toàn bộ 10 chức năng DONE.

## Chỗ nhập khóa và cách chạy

Copy `.env.example` thành `.env.local` tại root TripSplit nếu file chưa tồn tại. Điền `Ai__ApiKey`, `Ai__Model`, `GoogleMaps__BrowserApiKey`, `GoogleMaps__ServerApiKey`; để trống vẫn chạy cơ bản. Dùng `powershell -ExecutionPolicy Bypass -File deploy/run-local.ps1`, mở http://127.0.0.1:5078. Script không in secret. [Maps setup](GOOGLE_MAPS_SETUP.md), [Gemini setup](GEMINI_SETUP.md), [GCP từng bước](DEPLOYMENT.md).

## Tiếp tục từ đây

1. Hoàn thành MQTT: authenticated Mosquitto/ACL, durable post-commit outbox, browser relay, dedupe/order/reconnect/poll fallback; test broker thật local hoặc CI.
2. Receipt schema/line items/manual entry/tax/discount/split/duplicate/confirmed Expense dùng Money hiện tại.
3. AI agent structured proposal/tool scopes, route apply có stale checks, full Wallet/GCS và recap album/AI theo roadmap.
4. Sau credentials và chi phí được chấp thuận, test Google provider/GCP/HTTPS thật; không coi thiếu credential là blocker viết code.

Người dùng yêu cầu tạm dừng khi ngữ cảnh còn khoảng 10%, chỉ tiếp tục sau tin nhắn tiếp theo. Nếu cần checkpoint thêm, cập nhật file này với branch/commit/test/blocker thực tế.
