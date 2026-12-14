# Smart Budget

## Quy tắc tài chính

- Tổng ngân sách nằm trên Trip; chỉ chủ nhóm được đổi tổng và phân bổ.
- Phân bổ theo ngày, người, danh mục là ba chiều độc lập. Tổng trong từng chiều không vượt ngân sách; để trống nghĩa là chưa đặt hạn mức, khác với hạn mức 0.
- Tất cả khoản nghiệp vụ là số nguyên VND; mức trần 10^12 cho từng khoản. Phần chia cũ và công thức quyết toán được giữ nguyên.
- Expense là tiền đã trả thực tế. CostPlan là tiền dự kiến; không tạo phần chia hoặc công nợ cho đến khi một Expense được xác nhận qua form.
- Expense gắn CostPlan phải khớp ngày phân bổ, danh mục, scope, hoạt động và người cùng chia. Người ứng trả có thể là một người khác trong chuyến.
- Scope `personal` có đúng một người chịu chi phí; `shared` là khoản nhóm. Tổng dashboard bao gồm cả hai, có số tách riêng. Quyết toán không phải chi phí mới.
- Ngày thứ là ngày phân bổ trong chuyến, không phải ngày thực hiện thanh toán ngân hàng. Thời điểm ghi nhận vẫn được lưu ở Expense.CreatedAt.

## Trạng thái thanh toán

`paid = sum(Expense.Amount where Expense.CostPlanId == plan.Id)`.

| Điều kiện | Trạng thái |
| --- | --- |
| paid = 0 | Chưa thanh toán |
| 0 < paid < planned | Đã đặt cọc |
| paid = planned | Đã thanh toán |
| paid > planned | Đã trả vượt dự kiến |

`remaining = max(0, planned − paid)`. Khoản thanh toán vượt dự kiến vẫn phải được ghi nhận đúng thực tế, không bị cắt hoặc làm tròn về dự kiến.

Sau khi có thanh toán, chỉ sửa tên/số dự kiến/ghi chú của CostPlan; không thay những người cùng chia, scope, ngày, danh mục hoặc hoạt động. Không xóa CostPlan đã có thanh toán. Chủ nhóm hoặc người tạo được sửa/xóa CostPlan chưa có payment.

## Dashboard

Tổng planned = các Activity.EstimatedCost chưa có CostPlan liên kết + các CostPlan.Amount. Nhờ vậy chuyển một estimate hoạt động thành dự kiến booking không cộng trùng.

Actual = tổng Expense.Amount, không bao gồm Settlement. Remaining budget = total − actual, có thể âm. Outstanding là tổng phần chưa trả của CostPlans; ước tính hoạt động chưa chuyển thành CostPlan không được gọi là công nợ.

Chi dự kiến theo người và phần dự kiến còn lại được chia đều, bảo toàn tổng đến từng đồng, để lập kế hoạch; thực chi theo người dùng ExpenseShares đã xác nhận, có thể không đều. Số bình quân theo người/ngày làm tròn đến VND cho hiển thị, không ghi trở lại sổ tiền.

Forecast = max(planned, actual + outstanding commitments, ceil(actual / distinct days with expenses × trip days)). Đây là giả định mức chi các ngày tương tự nhau; không dùng ngày hiện tại hoặc giả vờ dự báo AI. Không có dữ liệu chi thì thành phần projection bằng 0.

## Cảnh báo giải thích được

- 80% ≤ actual/limit < 100%: gần hết ngân sách.
- actual = limit > 0: dùng hết ngân sách.
- actual > limit: vượt ngân sách, kể cả limit bằng 0.
- Các quy tắc áp dụng cho tổng và từng phân bổ đã đặt.
- Planned và forecast vượt tổng có cảnh báo riêng, không thay đổi actual.
- Bất thường: một khoản lớn hơn 3 lần trung vị ít nhất 3 khoản khác cùng category/scope, đồng thời trên 100.000đ. Đây là cờ kiểm tra, không phải kết luận gian lận.
- Gợi ý tiết kiệm dựa trên phần chưa trả của các danh mục linh hoạt; không tự hủy booking hay sửa khoản đã thanh toán.

## Concurrency và kiểm thử

BudgetVersion và CostPlan.Version chống ghi đè lặng lẽ. SQLite immediate transactions tuần tự hóa các thao tác đọc-kiểm tra-ghi. RequestId unique tránh tạo lại Expense/CostPlan khi retry; UI giữ cùng mã trong một lần xác nhận. Hủy form có `type=button`, không submit ngầm.

Các kiểm tra gồm ranh giới cảnh báo, số lẻ, phân loại cá nhân, chống tính trùng estimate, deposit/paid/overpaid, tổng từng chiều, phân quyền và IDOR, stale version, retry đồng thời, nâng cấp DB v1 có dữ liệu, restart, và luồng trình duyệt desktop/mobile.
