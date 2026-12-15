# Cấu hình Google Maps

Code Places API (New), Maps JavaScript API, Compute Routes và Compute Route Matrix đã có. Test dùng HTTP handler cô lập, **chưa gọi Google thật trong checkpoint này**. Không cần khóa để khởi động ứng dụng hoặc dùng ngân sách, lịch, checklist, ví hồ sơ và recap.

## Nhập khóa ở đâu

1. Tại thư mục `TripSplit`, sao chép `.env.example` thành `.env.local` (đã bị Git bỏ qua).
2. Mở `.env.local` trên máy bạn, điền sau dấu `=`; không dùng dấu nháy hoặc cú pháp `export`:

```dotenv
GoogleMaps__BrowserApiKey=YOUR_BROWSER_KEY
GoogleMaps__ServerApiKey=YOUR_SERVER_KEY
```

3. Chạy `powershell -ExecutionPolicy Bypass -File deploy/run-local.ps1`. Nếu đang chạy, Ctrl+C rồi chạy lại.
4. Mở chuyến đi → **Bản đồ**. Khi cả hai khóa có cấu hình, các nút được bật. Trạng thái cấu hình chỉ kiểm tra có giá trị, chưa chứng minh khóa hợp lệ.
5. Bấm **Mở bản đồ Google**, tìm một địa điểm rồi liên kết Place ID với hoạt động. Mở khóa hoạt động trước nếu cần đổi địa điểm. Liên kết mọi hoạt động của một ngày, chọn ngày và **Xem tuyến đường**. Lỗi quyền/quota được báo riêng; lịch không bị sửa.

## Tạo và giới hạn khóa

Trong Google Cloud Console, chọn project có billing → APIs & Services → Enable APIs: **Maps JavaScript API**, **Places API (New)**, **Routes API**. Credentials → Create API key hai lần.

- Browser Key: Application restriction **Websites / HTTP referrers**, thêm `http://127.0.0.1:5078/*`, `http://localhost:5078/*` và tên miền HTTPS production. API restriction: chỉ Maps JavaScript API. Đây là khóa công khai có giới hạn, được gửi xuống browser theo thiết kế.
- Server Key: chỉ Places API (New), Routes API; trên VM giới hạn IP egress phù hợp. Local thường không có IP tĩnh: dùng khóa development riêng, quota nhỏ và thu hồi sau test. Không gửi khóa này xuống frontend.
- Đặt quota/budget alert trước khi gọi thật. Một thao tác **So sánh tối ưu** có thể yêu cầu tối đa 100 phần tử ma trận, không phải một đơn vị tuyến đường.

## Giới hạn hiện tại

Kết quả Google chỉ dùng trong request và giao diện đang mở. DB chỉ lưu Place ID miễn trừ lưu trữ, không lưu tọa độ/đánh giá/giờ mở cửa/polyline/ma trận. Không cache provider trong service worker. Kết quả địa điểm hiển thị cạnh Google Map và attribution bên thứ ba nếu có. Không tải ảnh/review nên chưa có luồng Place Photos.

So sánh tối ưu giữ điểm đầu/cuối, mốc khóa/xác nhận/đã có dữ liệu tài chính; kiểm tra khung giờ, thời lượng bắt buộc, khoảng nghỉ, ngân sách dự kiến và giới hạn đi bộ. Dùng heuristic đổi cặp trong cùng ngày, không bảo đảm cực tiểu toàn cục. Không thay đổi lịch. Người dùng đối chiếu rồi sửa lịch qua biểu mẫu hiện có. Giờ mở cửa dùng ràng buộc đã được người dùng xác nhận; chưa tự diễn giải ngày lễ/múi giờ hoặc thêm khách sạn ngoài danh sách. Đây là **PARTIAL** của engine tối ưu toàn phạm vi.

## Cloud, thay và thu hồi khóa

VM: `sudoedit /etc/tripsplit.env`, điền cùng tên biến, `sudo chmod 600 /etc/tripsplit.env`, `sudo systemctl restart tripsplit`. Xem [DEPLOYMENT](DEPLOYMENT.md) để dùng Secret Manager.

Thay khóa: tạo khóa mới với cùng giới hạn → cập nhật local/VM → restart → test tìm kiếm và tuyến → xóa/disable khóa cũ trong Credentials. Nếu lộ khóa, thu hồi ngay và kiểm tra usage. Không chụp khóa trong ảnh báo cáo hoặc gửi qua chat.

Nguồn chính thức đã đối chiếu: [Text Search New](https://developers.google.com/maps/documentation/places/web-service/text-search), [Route Matrix](https://developers.google.com/maps/documentation/routes/compute_route_matrix), [chính sách lưu trữ và attribution](https://developers.google.com/maps/documentation/places/web-service/policies). Trước khi mở dịch vụ công khai, công bố điều khoản sử dụng và chính sách riêng tư của đơn vị vận hành, cùng các liên kết Google theo chính sách.
