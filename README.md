# TripSplit

**Lên lịch theo từng người, cùng quyết định và chia tiền rõ ràng.**

Ứng dụng web cho nhóm du lịch: lưu hồ sơ sở thích và độ tuổi từng người, lập lịch thủ công hoặc xem trước gợi ý Gemini, góp ý hoạt động, ghi khoản chi, chia tiền chính xác đến đồng VND và theo dõi quyết toán.

## Trạng thái triển khai

- Source, kiểm thử và gói triển khai Linux: có trong repository / Releases.
- Checkpoint hiện tại: [v1.2.0](https://github.com/dinhtien58/tripsplit-cloud/releases/tag/v1.2.0), Smart Budget + Smart Itinerary đã merge; [tiến độ toàn phạm vi](docs/IMPLEMENTATION_ROADMAP.md).
- Google Cloud Compute Engine: **chưa xác nhận triển khai**. Cần Project ID, billing và quyền triển khai; không coi localhost hoặc GitHub là website cloud hoàn thiện.
- Gemini: tích hợp backend đã có; cần cấu hình API key và model còn được tài khoản hỗ trợ. Không có key thì giao diện ghi rõ chế độ theo quy tắc / tra cứu DB, không giả làm AI.
- MQTT: đã có outbox + Mosquitto có authentication/ACL + SSE relay và fallback DB/polling, đã test broker thật local; [cách chạy và demo](docs/MQTT_SETUP.md). Chưa kiểm chứng broker trên GCP.
- Checklist, ví hồ sơ riêng tư, recap/CSV/in PDF và PWA đã có kiểm thử local. Bản đồ dùng Maps URLs: mở tìm kiếm/địa điểm/chỉ đường bên Google Maps, không cần key hay billing Maps. Xem [checkpoint mới](docs/CHECKPOINT_TRAVEL_TOOLKIT.md).

## Chức năng

- Đăng ký / đăng nhập; mật khẩu được băm bằng ASP.NET PasswordHasher, phiên trong cookie HttpOnly.
- Chuyến đi riêng tư; chủ nhóm có thể sửa/xóa chuyến, thành viên tham gia bằng mã mời 96-bit có thể rời chuyến khỏi danh sách của mình.
- Hồ sơ từng người: tên, tuổi, sở thích, nhịp độ, giới hạn đi bộ, yêu cầu ăn uống và điều muốn tránh. Người đi không bắt buộc có tài khoản.
- Hoạt động theo ngày: chọn những người tham gia, chi phí dự kiến toàn hoạt động, sửa lịch và góp ý.
- Gợi ý AI / khung → chọn từng mục để thêm hoặc thay hoạt động cụ thể → gợi ý lại từng mục không thích → xác nhận. Bản cũ khi thay được giữ và tạm hoãn; mốc khóa/booking/tài chính được bảo vệ. [Cách dùng](docs/PLAN_REVIEW.md).
- Ghi chi phí từ hoạt động hoặc nhập riêng; chia đều có phần dư, hoặc nhập số tiền riêng từng người.
- Gộp thanh toán bằng thuật toán tham lam (không bảo đảm tối thiểu toàn cục); xác nhận/hoàn tác ghi nhận thanh toán; xuất CSV.
- Trợ lý đọc DB theo từ khóa, hoặc Gemini trả lời từ dữ liệu được phép xem. Trợ lý không tự viết SQL hoặc thay đổi giao dịch.
- Nhật ký thay đổi; tự tải cập nhật mỗi 15 giây khi không nhập liệu. Đây là polling, không phải SignalR.
- Smart Budget: phân bổ tổng/ngày/người/danh mục, tách chi chung/cá nhân, quản lý dự kiến và đặt cọc/thanh toán, cảnh báo và ước tính cuối chuyến bằng quy tắc xác định. Xem [công thức và giới hạn](docs/SMART_BUDGET.md).
- Smart Itinerary: Timeline/Lịch theo ngày/Danh sách, kéo thả và chuyển ngày, sao chép, giờ kết thúc/di chuyển/nghỉ, khóa mốc cố định, phát hiện xung đột và so sánh 5 phương án trước khi xác nhận. Dùng dữ liệu người dùng nhập, chưa có tuyến đường Maps. Xem [quy tắc và giới hạn](docs/SMART_ITINERARY.md).

## Chạy cục bộ

Cần .NET SDK 10, Node.js 24 cho kiểm thử API.

```bash
dotnet restore src/TripSplit.Web/TripSplit.Web.csproj --locked-mode
dotnet run --project src/TripSplit.Web/TripSplit.Web.csproj --urls http://127.0.0.1:5078
```

Mở `http://127.0.0.1:5078`, tạo tài khoản rồi bấm **Tạo chuyến đi mẫu**. Dữ liệu mẫu được tạo riêng trong tài khoản, không có mật khẩu mặc định hoặc nhóm công khai dùng chung.

Trên máy Windows hiện tại có thể dùng `powershell -ExecutionPolicy Bypass -File deploy/run-local.ps1` (tự tìm SDK trong PATH hoặc `.tools` cạnh repository). Bản đồ không cần khóa. Gemini tùy chọn: copy `.env.example` → `.env.local`, điền `Ai__ApiKey`, `Ai__Model` bằng trình soạn thảo riêng rồi chạy lại script. Để `GoogleMaps__EnablePaidApi=false`; key Maps cũ không tự kích hoạt API tính phí. Không cần gửi khóa qua chat. [Hướng dẫn Maps](docs/GOOGLE_MAPS_SETUP.md) · [Hướng dẫn Google Cloud từng bước](docs/DEPLOYMENT.md).

Để demo MQTT local, bật Docker Desktop rồi thêm `-LocalMqtt` vào lệnh chạy local. Script tự tạo broker loopback và credentials thử nghiệm, không yêu cầu key Google. Mở hai tài khoản cùng trip để test đồng bộ.

Mặc định DB và khóa bảo vệ phiên nằm trong `src/TripSplit.Web/data/`. Có thể đặt biến môi trường `DataDirectory` đến thư mục khác. Thư mục dữ liệu không được commit.

## Cấu hình Gemini

Khóa chỉ đặt trên backend. Không dán khóa vào frontend, commit Git, ảnh báo cáo hoặc cuộc trò chuyện.

```bash
export Ai__ApiKey='YOUR_KEY'
export Ai__Model='YOUR_SUPPORTED_GEMINI_MODEL_ID'
```

Ứng dụng dùng REST `generateContent` và JSON MIME cho đề xuất, sau đó kiểm tra ngày, giờ, người tham gia, chi phí và ngân sách bằng code. Kết quả được lưu thành draft; chọn từng mục để thêm/thay rồi xác nhận. Gợi ý lại một mục giữ các lựa chọn khác; nếu API lỗi hoặc dữ liệu không hợp lệ, bản nháp trước và lịch hiện tại được giữ.

Khi chọn dùng Gemini, hồ sơ nhóm, điểm đến, yêu cầu và phản hồi liên quan được gửi đến Gemini. UI nêu rõ việc này trước khi gọi. Không có dữ liệu bản đồ/giá thực tế: **không bảo đảm tối ưu đường đi, giá hoặc giờ mở cửa**.

## Kiểm thử

```bash
dotnet run --project tests/TripSplit.Checks/TripSplit.Checks.csproj
dotnet build src/TripSplit.Web/TripSplit.Web.csproj
node tests/integration.mjs
node --check src/TripSplit.Web/wwwroot/app.js
npm ci
npx playwright install chromium
npm run test:browser
```

Nếu `dotnet` không ở PATH, đặt `DOTNET_EXE` đến file thực thi trước khi chạy kiểm thử Node. Xem [kết quả và phạm vi kiểm chứng](docs/VALIDATION.md).

## Kiến trúc

```mermaid
flowchart LR
  Browser[Trình duyệt] --> FW[Firewall 80/443]
  subgraph VM[Google Compute Engine VM]
    FW --> Nginx[Nginx]
    Nginx --> App[ASP.NET Core / Kestrel 127.0.0.1:5000]
    Systemd[systemd] -. quản lý .-> App
    App --> DB[(SQLite /var/lib/tripsplit)]
    Backup[systemd timer / SQLite online backup] --> DB
  end
  App -->|người dùng chọn dùng| AI[Gemini API]
```

Đây là ASP.NET Core Minimal API + giao diện HTML/CSS/JS, không phải Razor MVC. Nó thực hiện mô hình web trên Kestrel theo hướng dẫn; nếu giảng viên yêu cầu chính xác Razor MVC, cần chuyển phần giao diện/routing sang MVC. Xem [thiết kế DB](docs/DATABASE.md), [triển khai GCP](docs/DEPLOYMENT.md), [bài thu hoạch](docs/BAI_THU_HOACH.md).

## Giới hạn

Bản demo một VM, chưa có HA/autoscaling, khôi phục tự động khi mất VM, đặt vé hoặc thanh toán ngân hàng. Nhập nguồn ảnh/PDF/Excel bằng AI có preview/xác nhận nhưng chưa phải scanner hóa đơn chia theo từng món. Maps URLs không lấy khoảng cách/thời gian về app hoặc tự tối ưu đường đi; provider API cũ được giữ nhưng tắt mặc định, chưa có minh chứng gọi thật. Lịch sử hội thoại chỉ tồn tại trong phiên giao diện; dữ liệu nghiệp vụ nằm trong DB. [Quyền riêng tư ví, checklist, recap và offline](docs/TRAVEL_TOOLKIT.md).

Schema được quản lý bằng EF migrations. DB v1 tạo bằng `EnsureCreated` chỉ được nhận diện sau khi kiểm tra cấu trúc; hệ thống sao lưu online trước khi ghi lịch sử baseline và nâng cấp. DB không khớp bị từ chối, không thay thế dữ liệu. Xem [quy trình migration](docs/DATABASE.md). Sao lưu cùng VM vẫn cần đưa ra nơi độc lập để chống mất VM.

## Nguồn kỹ thuật

- [Google Cloud: tạo VM Linux](https://docs.cloud.google.com/compute/docs/create-linux-vm-instance)
- [Google Cloud Free Tier](https://docs.cloud.google.com/free/docs/free-cloud-features)
- [Biểu phí mạng và external IP](https://cloud.google.com/vpc/network-pricing)
- [ASP.NET Core với Nginx / systemd](https://learn.microsoft.com/en-us/aspnet/core/host-and-deploy/linux-nginx)
- [Gemini structured output](https://ai.google.dev/gemini-api/docs/structured-output)

Tài liệu lớp do người dùng cung cấp được dùng để đối chiếu phạm vi, không đưa bản sao Word/slide lên repository công khai.
