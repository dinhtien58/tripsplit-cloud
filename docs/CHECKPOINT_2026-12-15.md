# TripSplit — checkpoint nghiệm thu 15/12/2026

Đã hoàn thành Audit, Smart Budget và Smart Itinerary theo từng module, kiểm thử và merge vào main. **Chưa hoàn thành toàn bộ 17 phase và chưa triển khai Google Cloud.** Không tạo tài nguyên tính phí hoặc gọi Maps/Gemini thật. Đây là checkpoint theo điều khoản cho phép hoàn thành từng module trong yêu cầu, không phải bàn giao toàn sản phẩm.

## A. Tiến độ

| Module | Trước | Sau | Trạng thái | Minh chứng / còn thiếu |
| --- | --- | --- | --- | --- |
| 0 Audit | Chưa có | Baseline, audit, roadmap | DONE | AUDIT, baseline 3.008 money + 69 API checks |
| 1 Smart Budget | Chỉ tổng budget/estimate | Phân bổ, planned/actual, deposit/paid, dashboard/alerts | DONE | PR #1, SMART_BUDGET, API + browser |
| 2 Smart Itinerary | CRUD hoạt động theo ngày | 3 views, khóa, copy/move, conflicts, 5 proposals | DONE | PR #2, SMART_ITINERARY, API + browser |
| 3 Maps | Chưa có | Chưa triển khai abstraction/UI/provider | NOT STARTED | Đây là module tiếp theo; code/mock không cần đợi key |
| 4 AI Agent | Gemini draft/chat | Giữ chức năng, chặn generated metadata tự khóa/booking | PARTIAL | Agent/tool workflow chưa làm; draft provider chờ cấu hình và live validation |
| 5 Receipt Scanner | Chưa có | Chưa có | NOT STARTED | Upload/OCR/confirmation/duplicate còn thiếu |
| 6 Adaptive/Weather | Chưa có | Chưa có | NOT STARTED | Chưa có cả manual scenario workflow |
| 7 Group Decision | Like/change feedback | Giữ nguyên | PARTIAL | Chưa vote deadline/fairness/mandatory constraints |
| 8 Travel Wallet | Chưa có | Booking text trong activity, chưa phải wallet | NOT STARTED | Chưa có private upload/storage abstraction |
| 9 Checklist | Chưa có | Chưa có | NOT STARTED | Templates/assignment/deadline/privacy còn thiếu |
| 10 Recap | Settlement CSV | Giữ nguyên CSV | PARTIAL | Chưa có recap dashboard/diary/PDF |
| 11 MQTT | Chưa có | Chưa có | NOT STARTED | Broker/ACL/outbox/events/telemetry còn thiếu |
| 12 UI/PWA | Responsive UI | Budget/itinerary E2E desktop/mobile | PARTIAL | Chưa manifest/SW/offline và đầy đủ màn hình |
| 13 Security/performance | Auth/CSRF/ledger checks | Migration, revisions, concurrency, input hardening, secret/audit CI | PARTIAL | Chưa pagination toàn sổ, upload hardening, invite revocation, load tests |
| 14 Cloud readiness | startup/systemd/Nginx/backup | v1.2.0 smoke + sửa publish lặp | PARTIAL | Chưa update/rollback/restore automation/Secret Manager/GCS |
| 15 CI/CD | Backend CI + Linux smoke | Backend/browser/migrations/security/artifact CI | PARTIAL | Chưa WIF/CD deployment |
| 16 Bài tập | Mapping/bài thu hoạch cũ | Đối chiếu lại, bổ sung kiến trúc và bằng chứng | PARTIAL | Chưa GCP/MQTT; cần xác nhận MVC và hai phương án DB |
| Triển khai GCP thật | Chưa có | Chưa có VM/External IP/HTTPS | BLOCKED | Thiếu Project ID, quyền xác thực và phê duyệt chi phí |

READY FOR CONFIGURATION chỉ áp dụng cho đường gọi Gemini draft/chat đã tồn tại, chưa phải toàn AI Agent. Không dùng trạng thái đó cho các module chưa viết code.

## B. Kỹ thuật và kiểm chứng

File chính Smart Budget: Models, Budget, BudgetEndpoints, TripQueries, SchemaUpgrader, DesignTimeDbFactory, budget.js; migrations InitialV1 và SmartBudget. File chính Itinerary: ItineraryEngine, ItineraryEndpoints, Models/Program/Planner, itinerary.js, app.js/styles.css và SmartItinerary migration/snapshot. Tests mới nằm trong TripSplit.Checks, budget-scenarios, itinerary-scenarios và tests/browser. Thay đổi CI ở `.github/workflows/ci.yml`; sửa publish lặp ở `deploy/publish.ps1`. Các diff đầy đủ nằm trong PR liên kết bên dưới.

API mới: GET/PUT budget; POST/PUT/DELETE cost-plans; GET itinerary; POST activity lock/copy; PUT itinerary order; POST proposals và proposal apply. Tất cả có authentication, trip scope, CSRF khi ghi; owner configuration và creator proposal được kiểm tra. Payload và status codes ở [API.md](API.md).

Migrations: `20261214163119_InitialV1`, `20261214163600_SmartBudget`, `20261214165942_SmartItinerary`. Có backup trước upgrade, nhận diện v1 không có lịch sử, giữ password hash/ledger/share/settlement, thử nâng từ budget schema có dữ liệu. Không tự chạy Down hoặc xóa DB.

| Kiểm chứng | Kết quả |
| --- | --- |
| Build local và Ubuntu | 0 compiler errors/warnings |
| Money regression | 3.008 assertions, gồm 1.000 bộ ngẫu nhiên; Money.cs giữ nguyên |
| Migration | 20 checks v1/budget upgrade, backup, integrity, restart, unknown schema |
| Budget formulas | 17 assertions |
| Itinerary logic | 36 assertions, gồm khóa, budget, mốc bay, nghỉ và untrusted generated metadata |
| Nghiệp vụ API | 16 budget + 32 itinerary assertions; 173 HTTP/status/security/persistence checks |
| Browser | 4/4 desktop/mobile: budget và itinerary; có drag/drop desktop, lock/unlock, copy/move, preview/apply/reload |
| Dependencies | NuGet transitive + npm audit: không báo advisory tại thời điểm kiểm tra |
| Secrets | Targeted pattern scan; không thay thế bảo vệ secret phía provider |
| Linux release | Nginx/Kestrel health, systemd enable, online backup và restart đều qua |
| Packaging | Publish hai lần trong checkout riêng, layout phẳng, có UI/config và không chứa DB/keys |

Security findings đã xử lý: EnsureCreated không có upgrade path; stale edits và concurrent financial writes; Cancel form có thể submit; cryptographic request ID trên HTTP demo; generated AI fields không được tự xác nhận booking/khóa/nguồn giờ; repeated packaging lồng thư mục. Chưa tuyên bố full security audit hoặc performance benchmark. AsSplitQuery tránh nhân bản JOIN collections; chưa có pagination ledger dài hạn.

Thời gian/giá/địa điểm demo chưa được xác minh. Thuật toán itinerary là heuristic từ số phút nhập, không phải routing Maps hay chứng nhận phù hợp sức khỏe. Xem [UAT_SCENARIOS](UAT_SCENARIOS.md), [VALIDATION](VALIDATION.md), [USER_GUIDE](USER_GUIDE.md).

## C. GitHub

Repository public: https://github.com/dinhtien58/tripsplit-cloud.

| Branch | Commit chức năng | PR / kết quả |
| --- | --- | --- |
| feature/smart-budget | `4c1f664` | [PR #1](https://github.com/dinhtien58/tripsplit-cloud/pull/1), merge `33c76c8`, verify/browser pass |
| feature/smart-itinerary | `668d56a`, `b02e68b`, `3f41d84` | [PR #2](https://github.com/dinhtien58/tripsplit-cloud/pull/2), merge `79e675b`, verify/browser pass |

[CI PR #2](https://github.com/dinhtien58/tripsplit-cloud/actions/runs/49346220170), [CI main](https://github.com/dinhtien58/tripsplit-cloud/actions/runs/49346699146), [Linux release smoke](https://github.com/dinhtien58/tripsplit-cloud/actions/runs/49346874314), [v1.2.0 release](https://github.com/dinhtien58/tripsplit-cloud/releases/tag/v1.2.0). Gói release gắn application merge `79e675b`; bản sửa publish lặp áp dụng cho build sau. Không force push, xóa lịch sử hoặc bypass protections.

## D. Thông tin thực sự cần người dùng

Để triển khai GCP: Project ID có quyền sử dụng, xác thực tài khoản qua luồng Google chính thức và phê duyệt tài nguyên/chi phí trước khi tạo. Không cần gửi mật khẩu hay key qua chat. CLI gcloud chưa được tìm thấy trong PATH/các vị trí cài thông thường khi kiểm tra. Chưa suy ra người dùng không có tài khoản GCP từ việc thiếu CLI.

Để xác minh provider thật sau khi code tương ứng sẵn sàng: credentials Gemini/Maps có giới hạn phù hợp và phạm vi gọi được chấp thuận. Việc thiếu các key không ngăn viết module/test độc lập. Không yêu cầu người dùng tự xử lý những phần code còn lại.

Giảng viên cần xác nhận: Razor MVC có bắt buộc không; có bắt buộc triển khai cả hai phương án DB không; MQTT/telemetry có chấm bắt buộc toàn bộ Word không.

## E. Khả năng nộp và demo

Ý tưởng phù hợp web + DB + cá nhân hóa và có thể demo cục bộ các module đã hoàn thành. Có code, tests, Linux release, bài thu hoạch, kiến trúc và script IaaS. Chưa thể gọi là hoàn thành bài thực hành cloud: chưa VM Google Cloud, External IP, reboot GCP, HTTPS hay MQTT. [CLOUD_ASSIGNMENT_MAPPING](CLOUD_ASSIGNMENT_MAPPING.md) ghi rõ từng tiêu chí.

Checkpoint tiếp theo bắt đầu Maps abstraction/configuration/UI/mock provider tests, rồi AI agent và các phase còn lại theo roadmap. Không đánh dấu chức năng chưa triển khai thành DONE và không dùng kết quả CI làm minh chứng GCP.
