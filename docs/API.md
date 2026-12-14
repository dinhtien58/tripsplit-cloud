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

## Smart Itinerary

| Method | Path sau `/api/trips/{id}` | Quyền / payload |
| --- | --- | --- |
| GET | `/itinerary` | Thành viên; version, issues, source, strategies |
| POST | `/activities/{aid}/lock` | Chủ nhóm; `{locked,version}`; tăng Activity.Version |
| PUT | `/itinerary/order` | Thành viên; `{version,items:[{id,day}]}` đầy đủ mọi Activity; giữ giờ |
| POST | `/activities/{aid}/copy` | Thành viên; `{day,time,endTime,version}` với version lịch; bỏ booking/khóa/tài chính |
| POST | `/itinerary/proposals` | Thành viên; `{strategy}` economy/balanced/experience/relaxed/family; tạo preview, không đổi lịch |
| POST | `/itinerary/proposals/{pid}/apply` | Chỉ người tạo còn quyền chuyến; version/fingerprint/24h; áp dụng một lần |

Activity POST/PUT cũ thêm `endTime,travelMinutes,restMinutes,notes,bookingInfo,status,kind,fixedRole,locked,version,openingTime,closingTime,hoursSource,hoursConfirmed`. Trường mới có mặc định tương thích. Edit cần version hiện tại; client v1 chỉ được edit khi Activity.Version vẫn 1. Không đổi trạng thái khóa bằng PUT; dùng endpoint riêng. Trip GET trả ItineraryVersion và toàn bộ metadata mới. API ghi vẫn yêu cầu CSRF; đề xuất/apply giới hạn 60 request/5 phút/tài khoản, không dùng quota Gemini.

Chi tiết ràng buộc và giới hạn: [SMART_ITINERARY.md](SMART_ITINERARY.md). `/plan` cũ vẫn tạo thêm hoạt động, `/itinerary/proposals` sắp xếp các hoạt động đã có; cả hai cần xác nhận.
