# Kiến trúc hiện tại

ASP.NET Core 10 Minimal API phục vụ HTML/CSS/JavaScript cùng origin, cookie authentication và CSRF. Frontend không giữ API key hay tính số dư chính thức. Không đổi sang MVC/Razor khi chưa xác nhận tiêu chí giảng viên.

```mermaid
flowchart LR
  UI[Browser: app / budget / itinerary] --> API[ASP.NET authentication + CSRF]
  API --> Query[TripQueries: membership scope]
  Query --> DB[(SQLite persistent data)]
  API --> Money[Money: exact integer VND]
  API --> Budget[BudgetEngine: planned vs actual]
  API --> Schedule[ItineraryEngine: entered-time constraints]
  API --> Planner[Planner: optional Gemini / labeled rules]
  Planner --> Draft[Draft preview then explicit apply]
  Schedule --> Draft
  Draft --> DB
```

Accounts là tài khoản đăng nhập; Travelers là hồ sơ người đi, kể cả trẻ em/người không có tài khoản. TripAccess và owner kiểm soát truy cập. TripQueries.Load dùng truy vấn có scope, rồi split queries cho tập quan hệ, tránh nhân bản tích các collection trong một JOIN. Số hoạt động tối đa 100, ngày tối đa 14; chưa có pagination cho toàn bộ sổ chi tiêu; audit trả tối đa 50 mục gần nhất.

Expense + Shares là sổ chi thực, Settlement thay đổi công nợ nhưng không tăng chi phí. CostPlan và Activity.EstimatedCost là dự kiến. BudgetEngine và ItineraryEngine là code xác định độc lập AI, kiểm thử trực tiếp. Money.cs giữ nguyên qua các nâng cấp này.

SchemaUpgrader nhận diện baseline v1, sao lưu và chạy EF migrations có phiên bản. DB/keys nằm ngoài publish. Mục tiêu cloud: Compute Engine Ubuntu, Nginx → Kestrel loopback, systemd, persistent disk. Script Linux và smoke CI hiện có không chứng minh đã có VM Google Cloud.

Maps, weather, receipts, wallet, checklist và MQTT chưa triển khai ở checkpoint này; xem roadmap. Không có service worker, không cache API. Provider chưa cấu hình không được gắn nhãn tích hợp thật.
