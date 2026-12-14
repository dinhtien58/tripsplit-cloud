# API additions — Smart Budget

Tất cả API dưới đây yêu cầu đăng nhập và quyền xem chuyến đi. Ghi dữ liệu cần cookie phiên và header `X-CSRF-TOKEN` lấy từ `/api/session`. TripId không cấp quyền truy cập.

| Method | Path | Quyền / hành vi |
| --- | --- | --- |
| GET | `/api/trips/{id}/budget` | Thành viên; snapshot dashboard, cảnh báo, phân bổ và CostPlans |
| PUT | `/api/trips/{id}/budget` | Chủ nhóm; `{total, version, allocations:[{dimension,key,amount}]}` |
| POST | `/api/trips/{id}/cost-plans` | Thành viên; `{title,amount,day,category,scope,participantIds,activityId,notes,requestId}` |
| PUT | `/api/trips/{id}/cost-plans/{pid}` | Chủ nhóm/người tạo; dữ liệu như POST và `version` hiện tại |
| DELETE | `/api/trips/{id}/cost-plans/{pid}` | Chủ nhóm/người tạo; chỉ khi không có Expense liên kết |

Expense POST cũ được giữ. Các trường tùy chọn mới: `category` mặc định `other`, `day` mặc định 1, `scope` mặc định `shared`, `costPlanId` mặc định null. Ghi thanh toán một CostPlan dùng chính Expense API, không tạo một sổ tiền thứ hai.

Activity API thêm `category` tùy chọn, mặc định `activities`. Trip GET thêm BudgetVersion/budgetState để polling nhận ra thay đổi ngân sách; không đổi công thức balances/transfers hoặc CSV cũ.

Danh mục: `transport`, `lodging`, `food`, `activities`, `shopping`, `other`. Scope: `shared`, `personal`. Dimension: `day` (key là số ngày dạng chuỗi), `member` (Traveler ID), `category` (mã danh mục).

HTTP 400: input sai; 401: chưa đăng nhập; 403: sai vai trò; 404: chuyến/tài nguyên không tồn tại hoặc không được xem; 409: stale version hoặc thay đổi vi phạm liên kết dữ liệu.
