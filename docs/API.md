# API chuyến đi và Smart Budget

## Chuyến đi

| Method | Path | Quyền / hành vi |
| --- | --- | --- |
| GET | `/api/trips` | Danh sách chuyến của tài khoản; trường `isOwner` phân biệt chủ nhóm và thành viên |
| POST | `/api/trips` | Tạo chuyến mới; tài khoản đăng nhập là chủ nhóm |
| PUT | `/api/trips/{id}` | Chủ nhóm; sửa tên, điểm đến, ngày khởi hành, số ngày và ngân sách; từ chối giảm số ngày/ngân sách gây xung đột dữ liệu |
| DELETE | `/api/trips/{id}` | Chủ nhóm; xóa chuyến và dữ liệu liên quan |
| DELETE | `/api/trips/{id}/membership` | Thành viên cộng tác; rời chuyến khỏi danh sách cá nhân, không xóa dữ liệu chuyến |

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

Chi tiết ràng buộc và giới hạn: [SMART_ITINERARY.md](SMART_ITINERARY.md). `/itinerary/proposals` sắp xếp các hoạt động đã có. `/plan` từ v1.6.0 có review chọn từng mục như bên dưới; cả hai cần xác nhận.

## Gợi ý AI / Khung theo từng mục

Các path sau nằm dưới `/api/trips/{id}`. Mọi bản nháp chỉ người tạo còn là thành viên được đọc/đổi/xác nhận; chỉ chủ nhóm được thay hoạt động.

| Method | Path | Hành vi / payload |
| --- | --- | --- |
| POST | `/plan` | `{useAi,instructions}`; trả `id,source,revision,items:[{id,activity,rerollCount}],targets,budget,basePlanned,notice`; tạo nháp, không sửa lịch |
| GET | `/plan/{draftId}` | Xem nháp còn mới; từ chối đã áp dụng/hết 24h/dữ liệu chuyến đi đổi |
| POST | `/plan/{draftId}/reroll` | `{revision,itemId,feedback}`; tạo lại đúng một mục; trả nháp với revision mới |
| POST | `/plan/{draftId}/apply` | `{revision,acknowledged:true,choices:[{itemId,action:"add"}]}` hoặc `action:"replace",replaceActivityId:"..."`; chỉ mục được chọn, atomic một lần |

Không truyền lại nội dung/số tiền activity trong apply. Thay giữ bản cũ ở `deferred` và thêm mục mới. Kiểm tra owner, anchors, wallet links, budget, giới hạn hoạt động, revision và fingerprint trong transaction. GET/apply bản cũ/stale/đã áp dụng trả 409; lựa chọn sai/không rà soát/over-budget trả 400; thay bởi thành viên trả 403; không sở hữu bản nháp trả 404. Tạo và reroll giới hạn 6 request/5 phút/tài khoản; rules reroll không gọi Gemini. [Chi tiết](PLAN_REVIEW.md).
# Travel toolkit / Maps API bổ sung

Realtime bổ sung: GET `/api/trips/{id}/sync` trả mqttEnabled/mqttConnected/pending cho trip được phép xem; GET `/api/trips/{id}/events` là SSE cookie-auth, tối đa 6 stream/tài khoản. Hỗ trợ Last-Event-ID hoặc `?since=N`, event ready/trip-update, chỉ gửi ID/type, lọc AudienceId của task cá nhân, heartbeat và renew mỗi 5 phút. Không cache API/stream. SSE replay từ DB không phải lệnh ghi dữ liệu.

Tất cả endpoint dưới đây nằm trong `/api/trips/{id}`, yêu cầu cookie đăng nhập và quyền vào chuyến đi. POST/PUT/DELETE yêu cầu `X-CSRF-TOKEN`. JSON/file responses `Cache-Control: no-store`. Không trả Server Maps key hoặc đường dẫn private storage.

| Endpoint | Nội dung |
| --- | --- |
| GET /checklist | items, completed, total, templates; lọc công việc cá nhân theo tài khoản |
| POST /checklist | ChecklistInput: title, category task/packing, visibility shared/personal, assignedTo nullable traveler ID, deadline yyyy-MM-dd, priority low/normal/high, completed |
| PUT /checklist/{itemId} | Cùng payload + version; 409 nếu stale; chỉ người tạo đổi visibility |
| DELETE /checklist/{itemId}?version=N | Chỉ người tạo/chủ nhóm, công việc cá nhân vẫn chỉ người tạo |
| POST /checklist/templates | `{ "template": "family" }`; friends/international/beach/resort/adventure cũng hỗ trợ |
| GET, POST /wallet | Danh sách hoặc tạo metadata; title bắt buộc, category, bookingCode, checkIn/checkOut yyyy-MM-ddTHH:mm, paymentStatus, notes, activityId/travelerId/expenseId nullable |
| PUT /wallet/{docId} | Metadata + version; creator/owner |
| POST /wallet/{docId}/file?version=N | Multipart một file `file`, PDF/PNG/JPEG tối đa 8 MB; creator/owner |
| GET /wallet/{docId}/file | Kiểm tra membership mỗi lần; ảnh preview, PDF download; `?download=1` tải ảnh |
| DELETE /wallet/{docId}?version=N | Creator/owner; xóa metadata rồi file, bảo toàn dữ liệu tài chính |
| GET /recap | budget report, balances, transfers, completedActivities, visitedPlaces, journal; distanceMeters nullable |
| GET /recap.csv | Báo cáo planned/actual theo ngày/người/danh mục; UTF-8 CSV chống formula injection |
| GET /maps/config | mode=`urls`, browserConfigured=false, browserApiKey rỗng; không gửi key xuống UI |
| POST /maps/search | `{ "query": "quán cà phê Đà Lạt" }`; tối đa 8 kết quả Places New |
| PUT /activities/{aid}/place | `{ "placeId": "GOOGLE_PLACE_ID", "version": 1 }`; khóa cần mở trước, Place ID rỗng để bỏ liên kết |
| POST /maps/day | `{ "day": 1, "mode": "DRIVE" }`; DRIVE/WALK/BICYCLE, 1–12 hoạt động đều cần Place ID |
| POST /maps/optimize | Cùng payload, 2–10 điểm; previewOnly=true hoặc 422 nếu chưa có phương án khả thi |

Tab Bản đồ dựng Maps URLs ngay trên máy, không gọi các endpoint provider phía trên. API Places/Routes cũ bị tắt mặc định, kể cả nếu còn key; chỉ bật lại khi chủ vận hành đặt rõ `GoogleMaps__EnablePaidApi=true` và có key/quyền/duyệt chi phí phù hợp. Chế độ URLs không cần bật tùy chọn này. API cũ giới hạn 20 yêu cầu/5 phút/tài khoản; bị tắt/thiếu cấu hình 503, quota 429, provider upstream lỗi 502, timeout 504. Chưa gọi API Google thật trong kiểm thử tự động. Provider results không được persist.
