# Bài thu hoạch: TripSplit trên Google Cloud

Đây là phần thuyết minh kỹ thuật theo sản phẩm đã xây dựng. Phần thực nghiệm cloud đang chờ triển khai; các chỗ thiếu minh chứng được nêu rõ, không điền giả IP hoặc kết quả.

## 1. Bài toán và mục tiêu

Nhóm du lịch có thành viên khác nhau về tuổi, sở thích, nhịp độ và ngân sách. Lịch trình cần cho phép cả nhóm góp ý; khoản chi cần chia đúng người thực sự tham gia, phân biệt tiền dự kiến và tiền đã trả.

TripSplit lưu hồ sơ từng người, lập lịch và phản hồi, hỗ trợ bản đề xuất Gemini có xem trước, ghi chi phí và quyết toán. Trợ lý đọc dữ liệu chuyến đi qua backend có phân quyền. Tiền được tính bằng thuật toán xác định; AI không quyết định số dư.

## 2. Cơ sở lý thuyết

Compute Engine cung cấp máy ảo theo mô hình IaaS. Google quản lý phần cứng, hạ tầng trung tâm dữ liệu và lớp ảo hóa; người triển khai quản lý hệ điều hành khách, bản vá, cấu hình mạng được cấp, runtime, Nginx, ứng dụng và dữ liệu trên VM.

Triển khai dự kiến là public cloud. Tạo tài nguyên khi cần thể hiện tự phục vụ theo nhu cầu; truy cập qua trình duyệt thể hiện truy cập mạng rộng; Billing và tài nguyên sử dụng thể hiện dịch vụ đo đếm. Bản một VM chưa chứng minh tự động co giãn hoặc khả dụng cao; không quy các đặc tính của nền tảng thành năng lực tự động của ứng dụng.

## 3. Kiến trúc logic

Giao diện → API xác thực và phân quyền → nghiệp vụ hồ sơ/lịch/chi tiêu → EF Core → SQLite. Planner gọi Gemini khi người dùng chọn dùng; output được kiểm tra trước khi lưu draft. Hội thoại chỉ đọc bản dữ liệu đã được backend chọn cho chuyến đi được phép xem.

Hoạt động có danh sách người tham gia. Khi ghi chi từ hoạt động, form kế thừa tiêu đề và người tham gia nhưng yêu cầu xác nhận số tiền thực tế. Dữ liệu dự kiến không được tự động cộng vào sổ thực chi.

## 4. Kiến trúc triển khai

Trình duyệt → firewall TCP 80/443 → Nginx → Kestrel loopback 5000. systemd quản lý tiến trình. DB và khóa bảo vệ phiên trong `/var/lib/tripsplit`; bản ứng dụng nằm ở `/opt/tripsplit/current`. Release Linux tự chứa .NET runtime, VM không cần SDK.

Nginx tập trung tiếp nhận truy cập và cấu hình TLS; systemd giữ tiến trình chạy và khởi động lại. Hai thành phần có trách nhiệm khác nhau. Mở firewall không thay thế cấu hình listener hoặc chứng chỉ.

Mã dùng ASP.NET Core Minimal API và HTML/CSS/JS; không dùng Razor MVC. Mô hình thực thi vẫn Kestrel + Nginx theo phần triển khai của bài. Nếu Razor MVC là yêu cầu bắt buộc, phải chuyển kiến trúc web tương ứng trước khi nộp.

## 5. Lưu trữ

SQLite cùng VM giảm số dịch vụ cần vận hành, phù hợp thử nghiệm nhỏ. Khóa ngoại, unique indexes, giao dịch, WAL và online backup giúp bảo toàn liên kết và dữ liệu. Người đi và tài khoản được tách biệt. Nâng cấp schema v1 cần migration, chưa được tự động hóa.

Phương án managed DB tách database khỏi VM: giảm việc vận hành database tại máy ứng dụng, đổi lại cần cấu hình kết nối, IAM hoặc tài khoản DB và chi phí. Cloud Storage lưu tệp đối tượng, không trực tiếp thay cơ sở dữ liệu quan hệ. Bản v1 chưa triển khai hai dịch vụ này.

## 6. Kết quả đã kiểm chứng

Xem `VALIDATION.md`: build thành công, kiểm thử tính tiền và API, dữ liệu cùng phiên đăng nhập sống qua restart ứng dụng. Bản publish linux-x64 đã chạy qua kiểm thử triển khai Ubuntu 24.04 trên GitHub Actions: Nginx, systemd, health, backup và restart. Đây chưa phải VM Google Cloud.

Chưa có URL VM, Project ID, ảnh thông số VM, log startup, kết quả Nginx hoặc reboot VM. Không thể kết luận phần thực hành cloud hoàn thành cho đến khi có các minh chứng này. Gemini thật chưa được kiểm chứng do chưa cấu hình key; nguồn gợi ý theo quy tắc được hiển thị riêng.

## 7. Kịch bản nghiệm thu sau triển khai

1. Mở URL VM từ laptop, tạo tài khoản và chuyến đi.
2. Thêm hồ sơ nhiều độ tuổi với nhu cầu cụ thể.
3. Tạo draft; xác nhận trước khi thêm lịch; sửa một hoạt động và ghi phản hồi.
4. Dùng tài khoản khác tham gia bằng mã, xác nhận đọc/cộng tác đúng chuyến.
5. Ghi khoản chi 100.000đ chia ba người; kiểm tra tổng không lệch.
6. Ghi thêm khoản chi có một người không tham gia; kiểm tra số dư.
7. Ghi nhận thanh toán, kiểm tra số dư giảm; xuất CSV.
8. Restart app và reboot VM, mở lại dữ liệu.
9. Chạy online backup và kiểm tra phục hồi trên bản sao.
10. Nếu cấu hình Gemini: tạo đề xuất thật, kiểm tra source, output hợp lệ và không làm thay đổi lịch khi API thất bại.

## 8. Hạn chế và phạm vi chưa đáp ứng

Một VM là điểm lỗi chung; backup cùng máy không chống mất toàn bộ VM. Chưa có autoscaling, HA, kiểm thử tải, xác minh bản đồ/giá thực tế, upload hóa đơn hoặc giao dịch ngân hàng. Cập nhật nhóm dùng polling 15 giây.

Mục MQTT/IoT telemetry trong tài liệu chưa được triển khai. Theo ghi chú lớp, trọng tâm là web cloud và DB mở rộng; nếu giảng viên yêu cầu toàn bộ bốn mục file Word thì sản phẩm còn thiếu MQTT. AI không thay thế mục đó.

## 9. Nguồn tham khảo

Slide lớp về IaaS, các lớp dịch vụ và phân biệt kiến trúc logic/triển khai; hướng dẫn BaiTap_GoogleCloud do người dùng cung cấp. Nguồn kỹ thuật công khai và lệnh vận hành được dẫn ở README và DEPLOYMENT.md.
