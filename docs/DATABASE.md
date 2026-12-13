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

`EnsureCreated` chỉ dùng khởi tạo schema v1; nâng cấp schema cần migration được kiểm thử trên bản sao DB. Backup cùng VM không chống mất toàn bộ VM.
