# Security status

## Existing protections retained

PasswordHasher, cookie HttpOnly/SameSite, Secure on HTTPS, CSRF on API writes, parameterized EF Core queries, trip scope checks, owner role checks, encoded UI text, restrictive CSP, and login/AI rate limits remain in place.

## Smart Budget hardening

New APIs authenticate and scope queries through `TripQueries`. Owner-only budget configuration is tested separately from member collaboration. Related activities, people and CostPlans must belong to the same trip. Personal costs have one responsible person. API version checks prevent lost updates. SQLite immediate transactions prevent parallel budget edits or duplicate payment requests from corrupting totals. Deleting an expense is now serialized with settlement creation to avoid a check/write race.

Form helper buttons explicitly use `type=button`; Cancel cannot accidentally submit a payment. Request IDs work on localhost/HTTPS and HTTP demo IP through cryptographic random bytes; no Math.random fallback is used for money operations.

## Checks

- Cross-trip and role checks in API regressions.
- Parallel retry/conflict checks and legacy migration preservation tests.
- Targeted secret pattern scan of tracked source. This is not comprehensive secret detection.
- NuGet vulnerable-package audit and npm audit were run; results are recorded in VALIDATION. Re-run audits as advisory databases change.
- Public/private caches are not introduced by Smart Budget; PWA is tracked separately.

## Remaining limitations

HTTPS/domain and GCP deployment are unconfigured. No account recovery, MFA, invite revocation/rotation, or global abuse controls have been claimed. Existing full-trip endpoints are bounded by per-trip limits but not paginated. AI privacy minimization and broader agent capabilities remain separate work. Do not use absence of current audit findings as a guarantee that all security issues are resolved.
## Itinerary extension

Membership được kiểm tra trước mọi itinerary route. Chỉ owner khóa/mở khóa; proposal gắn trip + creator, hết hạn và có fingerprint chống áp dụng từ trạng thái cũ. Giao dịch BEGIN IMMEDIATE và revision chặn ghi đè đồng thời. Nội dung ghi chú/booking/nguồn được escape khi hiển thị; giờ mở cửa chỉ chấp nhận nguồn HTTPS khi xác nhận. Đây không phải bộ xác minh nội dung URL. Không fetch URL người dùng nên không thêm SSRF surface. Proposal được giữ tối đa 50/người/chuyến, rate limit 60/5 phút.

Generated draft bị giới hạn lại các trường mô tả trước khi lưu và áp dụng. AI không thể tự gửi `locked`, `confirmed`, booking, mốc đến/rời hoặc nguồn giờ mở cửa được xác nhận qua mass assignment các trường mới. Unit regression bao phủ metadata không đáng tin này; chưa phải kiểm thử Gemini thật.
# Bổ sung travel toolkit / Maps

MQTT: broker local bind 127.0.0.1 qua Docker, authentication và topic ACL bắt buộc; remote TCP yêu cầu TLS và xác minh chứng chỉ. Backend gửi metadata ID/trip/type, subscriber xác minh event DB trước khi relay. Browser không giữ credentials, SSE kiểm tra membership mỗi vòng, lọc personal AudienceId và nối lại xác thực sau 5 phút. Mọi packet là invalidation, không tạo/chỉnh khoản chi. DB transaction rollback đồng thời bỏ outbox. Xem MQTT_SETUP về kiểm chứng broker thật và giới hạn retention/HA.

- Private wallet nằm ngoài wwwroot; tên opaque do server sinh, MIME từ chữ ký PDF/PNG/JPEG, tối đa 8 MB. Membership kiểm tra trước đọc/tải/xóa; creator/owner mới ghi. PDF ép download với sandbox CSP. File chưa quét malware; không tuyên bố xác minh toàn bộ định dạng từ magic bytes.
- Checklist personal lọc theo creator ở mọi GET/PUT/DELETE; audit không ghi nội dung task cá nhân. Template chung chống thêm lặp và giới hạn 500 mục/trip.
- Revision và SQLite transaction ngăn cập nhật cũ cho checklist/wallet/Place ID. File không ghi vào ledger. Liên kết metadata phải thuộc trip; chặn xóa đối tượng khi ví/checklist còn liên kết.
- API no-store; SW allowlist không chứa API hoặc file. Đăng xuất xóa draft và dữ liệu UI trong bộ nhớ. Chưa lưu lịch cá nhân offline.
- Maps server key không có trong JSON phía browser. Khóa browser luôn công khai theo thiết kế và phải có referrer/API restrictions. CSP chỉ mở domain Maps khi có browser key; style inline được mở cho Google Maps. Chưa live-validate CSP trên provider thật.
- `.env.local` chỉ được loader PowerShell đọc dạng NAME=value, không eval; không commit. VM env root 0600 hoặc dùng Secret Manager theo DEPLOYMENT. Không log provider error body hoặc key.
