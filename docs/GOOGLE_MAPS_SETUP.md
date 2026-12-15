# Bản đồ không cần API key — Maps URLs

Từ v1.5.1, TripSplit mở địa điểm và chỉ đường bằng liên kết Google Maps. Không cần tạo key, bật Maps JavaScript/Places/Routes, thêm thẻ hoặc bật billing Maps để dùng tab này. Việc triển khai máy chủ Google Cloud và Gemini là các dịch vụ riêng, vẫn cần xem chi phí của chúng.

## Dùng local

1. Chạy `powershell -ExecutionPolicy Bypass -File deploy/run-local.ps1` (`-LocalMqtt` nếu cần broker local).
2. Mở http://127.0.0.1:5078, vào chuyến đi → **Lịch trình**, nhập tên/địa chỉ cụ thể cho trường địa điểm của hoạt động.
3. Vào **Bản đồ**. Tìm kiếm mở Google Maps ở tab mới/app trên thiết bị; kết quả không được lấy về TripSplit.
4. Chọn ngày và phương tiện. **Xem địa điểm**, **Chỉ đường cả ngày** hoặc **Chỉ đường chặng N** mở Google Maps; không tự chỉnh sửa lịch, thời gian hoặc tiền.
5. Kiểm tra đúng địa điểm và thời gian bên Google Maps. Chỉnh lại số phút di chuyển thủ công trong lịch nếu muốn dùng khi so sánh lịch.

Không cần điền `GoogleMaps__BrowserApiKey` hoặc `GoogleMaps__ServerApiKey`. Nếu đã có key cũ, chúng không tự bật API. Giữ cấu hình:

```dotenv
GoogleMaps__EnablePaidApi=false
```

## Hành vi và giới hạn

- Lấy hoạt động theo giờ trong ngày, bỏ hoạt động đã hủy/tạm hoãn; giữ dữ liệu và mốc khóa.
- Tuyến cả ngày có 2–5 điểm để phù hợp giới hạn tối đa 3 điểm trung gian trên mobile browser. Một số sản phẩm Google không hỗ trợ điểm trung gian; từng chặng hai điểm vẫn có để đối chiếu. Ngày hơn 5 điểm hiển thị đủ các chặng, không cắt bỏ phần sau.
- Hoạt động thiếu địa điểm vẫn hiển thị và có nút Sửa; không bỏ qua nó để ghép một tuyến khác. Place ID đã có được giữ và dùng trong liên kết nếu hợp lệ; không cần Place ID cho địa chỉ tự nhập.
- URL được mã hóa, chỉ trỏ đến `https://www.google.com/maps/`, giới hạn 2.048 ký tự. Nếu địa chỉ quá dài, UI yêu cầu rút gọn thay vì gửi một tuyến thiếu điểm.
- Không nhúng bản đồ/SDK, không gọi Places/Routes/Matrix, không lấy rating/giờ mở cửa/khoảng cách, không tự tối ưu theo dữ liệu Google hoặc lưu kết quả Google vào DB/offline.
- Chỉ chia sẻ địa điểm khi người dùng mở liên kết hoặc gửi form tìm kiếm; không kèm tài khoản, hồ sơ nhóm, booking, dữ liệu tài chính hay URL chuyến đi. Link/tab mới dùng `noopener noreferrer`.

Nguồn: [Maps URLs chính thức](https://developers.google.com/maps/documentation/urls/get-started). Maps Platform API có điều kiện vùng thanh toán riêng; Google hiện liệt kê Việt Nam trong [khu vực không hỗ trợ](https://cloud.google.com/maps-platform/terms/maps-prohibited-territories). Maps URLs không kích hoạt các API đó.

## Provider API cũ

Backend Search/Details/Routes/Matrix và optimizer preview được giữ để tránh xóa công việc cũ, nhưng **tắt mặc định**. `/maps/config` trả mode `urls`, không trả browser key. Chỉ vận hành provider cũ khi có vùng billing hợp lệ, khóa giới hạn phù hợp và duyệt chi phí, rồi chủ vận hành chủ động đặt `GoogleMaps__EnablePaidApi=true` cùng server key. Tab Bản đồ vẫn dùng URLs; không có UI gọi provider cũ.

Test provider cũ dùng HTTP handler cô lập, không chứng minh Google API hoạt động thật. Test URLs kiểm tra mã hóa/thứ tự/điểm thiếu/giới hạn URL, popup/form, desktop/mobile và không có request SDK/Places/Routes. Popup trong test được chặn bằng fixture, không gửi địa điểm demo ra Google.
