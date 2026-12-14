# Thiết kế dữ liệu

SQLite lưu trên ổ đĩa VM, không nằm trong thư mục publish. EF Core truy vấn tham số hóa, bật khóa ngoại, WAL, unique indexes và giao dịch cho quyết toán / xác nhận draft.

```mermaid
erDiagram
    Account ||--o{ TripAccess : joins
    Trip ||--o{ TripAccess : permits
    Trip ||--o{ Traveler : includes
    Trip ||--o{ Activity : plans
    Activity ||--o{ Feedback : receives
    Trip ||--o{ Expense : records
    Expense ||--|{ ExpenseShare : splits
    Traveler ||--o{ ExpenseShare : bears
    Traveler ||--o{ Expense : pays
    Trip ||--o{ Settlement : settles
    Trip ||--o{ PlanDraft : previews
    Trip ||--o{ AuditEntry : logs
```

`Trip.OwnerId` là ID tài khoản chủ nhóm. Người đi (`Traveler`) và tài khoản (`Account`) tách riêng để phụ huynh có thể thêm hồ sơ trẻ em mà không phải tạo tài khoản cho trẻ. Bản v1 chưa có thư viện hồ sơ cá nhân dùng lại giữa các chuyến.

| Dữ liệu | Quy tắc |
| --- | --- |
| Email | Chuẩn hóa chữ thường; unique |
| Mật khẩu | Chỉ lưu PasswordHasher output, không lưu bản rõ |
| Mã mời | Ngẫu nhiên 12 byte, chủ nhóm mới được đọc mã qua API |
| Traveler | 0–120 tuổi, mức đi bộ 5–240 phút/lượt; chủ nhóm sửa |
| Activity | Ngày trong chuyến, giờ HH:mm, người tham gia thuộc chuyến |
| EstimatedCost | Tổng dự kiến toàn hoạt động, không cộng vào sổ chi thực |
| Expense.Amount | Số nguyên VND dương, tối đa 10^12 mỗi khoản |
| ExpenseShare | Tổng bằng khoản chi, mỗi người chỉ có một phần trong khoản |
| RequestId | Unique trong chuyến để tránh gửi lại tạo giao dịch trùng |
| Settlement | Người nợ chuyển cho người có số dư dương; không vượt số dư hiện tại |
| PlanDraft | Gắn người tạo và chuyến; xem trước, hết hiệu lực sau 24 giờ; áp dụng một lần |

## Công thức

Phần chia đều = thương nguyên; số VND dư được phân bổ từng đồng theo thứ tự ID ổn định. Tổng phần chia luôn bằng khoản chi. Người ứng tiền không nhất thiết tham gia chia khoản đó.

`Số dư = đã ứng − phần phải chịu + thanh toán đã chuyển − thanh toán đã nhận`.

Số dư dương là cần nhận, âm là còn phải trả. Ghép người nợ với người có số dư dương để gộp giao dịch; đây là thuật toán tham lam, không bảo đảm số giao dịch tối thiểu toàn cục.

## Lưu trữ và sao lưu

VM dùng `/var/lib/tripsplit/tripsplit.db`, khóa phiên trong `/var/lib/tripsplit/keys/`. Backup dùng SQLite online backup; không sao chép riêng file DB đang chạy mà bỏ qua WAL. Khóa phiên cũng được sao lưu để phiên có thể tiếp tục sau restart/restore.

Không xóa người đã có giao dịch. Không xóa hoạt động đã có khoản chi. Nếu đã có quyết toán, cần hoàn tác các ghi nhận thanh toán trước khi xóa khoản chi. Các thao tác hoàn tác không chuyển hoặc thu hồi tiền ngân hàng.

## Migration từ v1

`InitialV1` ghi lại chính xác schema cũ. `SmartBudget` thêm BudgetVersion, BudgetAllocations, CostPlans, category/day/scope/CostPlanId cho khoản chi và category hoạt động. Không sửa số tiền, phần chia, khoản thanh toán, tài khoản hay mật khẩu băm.

Khi khởi động, `SchemaUpgrader` kiểm tra DB. DB rỗng chạy migrations. DB v1 không có lịch sử EF phải khớp tên bảng, cột, kiểu, nullable và khóa chính của baseline; nếu không khớp thì dừng. Trước khi nhận diện v1 và trước mỗi đợt migration trên DB có dữ liệu, tạo SQLite online backup kèm integrity check trong `DataDirectory/migration-backups/`. Sau đó thiết lập lịch sử baseline và chạy các migration còn thiếu. Chạy lại khi không có migration mới không thay đổi dữ liệu hoặc tạo backup thừa.

Khoản chi cũ được phân loại `other`, `shared`, ngày 1; đây là mặc định tương thích, không suy đoán danh mục hoặc ngày từ tên. Activity cũ thuộc `activities`. Người dùng cần tự rà lại phân loại cũ nếu muốn thống kê chi tiết chính xác.

CostPlan là khoản dự kiến, không phải khoản nợ. Expense có thể gắn CostPlan; các payment statuses suy ra từ tổng Expense gắn plan. Khoản dự kiến gắn Activity thay thế estimate của Activity khi tính dashboard, tránh tính hai lần. Hạn mức theo ngày/người/danh mục là các chiều phân bổ độc lập, mỗi chiều không vượt tổng ngân sách.

Rollback ứng dụng về v1 có thể đọc các cột cũ và bỏ qua cột mới, nhưng không nên ghi dữ liệu bằng phiên bản cũ sau khi đã dùng chức năng mới. Rollback có dữ liệu phải dùng backup được kiểm tra trong môi trường riêng; không chạy `Down` hoặc xóa bảng để phục hồi tự động. Backup cùng VM không chống mất toàn bộ VM.

## Smart Itinerary migration

`20261214165942_SmartItinerary` thêm Trip.ItineraryVersion, metadata/thời gian/khóa/phiên bản của Activity, ItineraryProposals có index TripId + CreatedAt. Hoạt động cũ mặc định planned/activity/none/version 1/unlocked, chưa có giờ kết thúc và báo rõ khi dùng giả định 60 phút. Không sửa các bảng tiền. Test nâng trực tiếp v1 → hiện tại và SmartBudget → hiện tại giữ caps/CostPlan version/requestId, cùng online backup trước nâng cấp và restart.
