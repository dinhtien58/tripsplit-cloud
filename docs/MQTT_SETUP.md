# MQTT / TripSync — local và Compute Engine

## Chạy local

Cần Docker Engine đang chạy (Docker Desktop trên Windows), .NET 10 và Node 24. Tại root TripSplit:

```powershell
node tests/mqtt-local.mjs
powershell -ExecutionPolicy Bypass -File deploy/run-local.ps1 -LocalMqtt
```

Script dùng Eclipse Mosquitto 2.0.22, cổng **127.0.0.1:18883**, authentication bắt buộc và topic ACL. Mật khẩu thử nghiệm ngẫu nhiên nằm trong `.tools/mqtt-local/credentials.json` (Git ignored), không in ra terminal hoặc frontend. `-LocalMqtt` đọc trực tiếp credentials này vào môi trường của process; không cần copy mật khẩu qua chat. Broker container `tripsplit-mqtt-local`, volume `tripsplit-mqtt-local-data`. Dừng broker bằng `docker stop tripsplit-mqtt-local`; lệnh này không xóa volume.

Hoặc tự vận hành broker và điền `.env.local`:

```dotenv
Mqtt__Enabled=true
Mqtt__Host=127.0.0.1
Mqtt__Port=1883
Mqtt__Username=tripsplit-app
Mqtt__Password=YOUR_PRIVATE_PASSWORD
Mqtt__UseTls=false
```

TCP không TLS chỉ được chấp nhận với literal loopback/localhost. Broker ở máy khác phải `Mqtt__UseTls=true`, chứng chỉ hợp lệ và cổng phù hợp (thường 8883); không có tùy chọn bỏ xác minh chứng chỉ. Thay cấu hình cần restart ứng dụng. Enabled=false vẫn có SSE đọc DB/fallback polling, không giả làm MQTT.

## Publish/Subscribe và quyền truy cập

```mermaid
sequenceDiagram
  participant A as Thành viên A
  participant API as Backend
  participant DB as SQLite
  participant M as Mosquitto
  participant B as Thành viên B
  B->>API: SSE /trips/id/events (cookie, membership)
  A->>API: Ghi Expense (CSRF, validate, membership)
  API->>DB: Expense + Shares + TripEvent trong cùng transaction
  DB-->>API: Commit thành công
  API-->>A: Lưu thành công
  API->>M: Publish QoS1 tripsplit/trips/id/events
  M-->>API: Subscriber nhận invalidation / PUBACK
  API->>DB: Kiểm tra event đã commit
  API-->>B: SSE event ID + loại sự kiện
  B->>API: GET dữ liệu được phép xem
```

Outbox bắt ExpenseCreated/Updated/Deleted, ItineraryUpdated, BudgetUpdated, MemberJoined/Updated, VoteUpdated, ChecklistUpdated, SettlementCompleted/Reverted và WalletUpdated. Chỉ gửi Id, TripId, Type qua MQTT, không gửi hóa đơn, số tiền, tên hay nội dung checklist. Broker chỉ cấp credentials cho backend và observer kiểm thử nội bộ; browser không kết nối trực tiếp broker.

Topic ACL: backend đọc/ghi `tripsplit/trips/+/events`; observer test chỉ đọc. Quyền từng thành viên được kiểm tra ở relay HTTP mỗi lần đọc DB, không dựa vào TripId từ browser. Checklist cá nhân có AudienceId, SSE chỉ gửi cho creator, kể cả chủ nhóm khác không được xem. Mọi event chỉ là yêu cầu tải lại DB, không phải lệnh tạo giao dịch.

## Khi mất kết nối

- DB giữ outbox kể cả broker tắt hoặc process restart; chỉ đánh dấu PublishedAt sau PUBACK thành công.
- Retry 1, 2, 4… tối đa 30 giây. Gửi lại cùng ID sau crash là hợp lệ. SSE đọc theo cursor ID tăng dần; frontend bỏ event cũ/trùng. Không chạy lại phép ghi tài chính từ packet.
- Khi broker chưa chạy/tắt cấu hình: SSE query DB mỗi tối đa 5 giây, browser polling 15 giây khi stream không mở. Hộp nhập/modal và hai giây sau thao tác được giữ; cập nhật chờ đến khi an toàn. Map/import/assistant không tự render lại để giữ nội dung đang thao tác.
- SSE có heartbeat, membership được kiểm tra mỗi vòng; stream kết thúc sau 5 phút để browser xác thực lại. Chuyển trip, rời trang hoặc logout đóng stream. Nginx tắt buffering riêng qua X-Accel-Buffering.
- `GET /api/trips/{id}/sync` báo enabled/connected/pending, không lộ credentials. Các event hiện chưa tự xóa; cần chính sách retention/giám sát dung lượng cho triển khai dài hạn. Đây vẫn là thiết kế một backend/SQLite VM, chưa chứng minh HA hoặc hiệu năng tải lớn.

## Demo và kiểm thử thật

Mở hai browser profile/tài khoản, tạo trip rồi mời thành viên thứ hai. Cùng xem Checklist hoặc Chi tiêu. A thêm task chung/expense: B nhận thay đổi không reload. Task cá nhân A không xuất hiện ở B. Tắt broker → thêm expense → kiểm tra vẫn lưu; bật broker → pending về 0; tổng tiền không tăng vì phát lại.

```powershell
# Đặt DOTNET_EXE nếu dotnet chưa có trong PATH:
$env:DOTNET_EXE = (Resolve-Path ../.tools/dotnet/dotnet.exe).Path
node tests/mqtt-integration.mjs
```

Test broker thực tế đã qua local: từ chối anonymous, observer không được publish, subscriber nhận event sau commit, SSE privacy/order, duplicate không thêm expense, broker downtime + app restart giữ outbox, reconnect drain. Unit test xác nhận rollback không tạo event, audience cá nhân, cập nhật PublishedAt không sinh event đệ quy. CI có job MQTT với broker Docker thật, tách khỏi test mock Maps/Gemini. Không coi đây là bằng chứng MQTT trên Google Cloud.

## Google Compute Engine

Trên VM đã chấp thuận chi phí/cài ứng dụng, chạy:

```bash
sudo bash /opt/tripsplit/current/deploy/setup-mqtt.sh
# Nhập mật khẩu khi mosquitto_passwd hỏi; không dùng mật khẩu trên command line.
sudoedit /etc/tripsplit.env
# Mqtt__Enabled=true; Host=127.0.0.1; Port=1883; Username=tripsplit-app; Password=...; UseTls=false
# Mỗi biến một dòng, tên đầy đủ Mqtt__Host, Mqtt__Port... như ví dụ trên.
sudo chmod 600 /etc/tripsplit.env
sudo systemctl restart tripsplit
sudo systemctl status mosquitto tripsplit --no-pager
```

Không mở 1883 ra Internet; broker native bind 127.0.0.1. Nếu VM đã có Mosquitto dùng mục đích khác, rà soát cấu hình listener/ACL hiện tại trước khi chạy script; script thiết lập riêng user tripsplit-app và file tripsplit.*. Đổi mật khẩu bằng mosquitto_passwd tương tác, reload/restart broker và cập nhật env/Secret Manager rồi restart app. Không log hoặc gửi password qua chat.

Nguồn: [Mosquitto authentication](https://www.mosquitto.org/documentation/authentication-methods/), [MQTTnet samples](https://github.com/dotnet/MQTTnet/tree/master/Samples/Client). Đề bài Word gốc có MQTT/PubSub; đây là phần triển khai phục vụ demo, chưa phải minh chứng broker GCP.
