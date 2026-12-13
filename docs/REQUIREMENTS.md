# Đối chiếu yêu cầu bài tập

Nguồn phạm vi: BaiTap_GoogleCloud.docx, PowerPoint cùng tên và ghi chú buổi học người dùng cung cấp. Ghi chú yêu cầu deploy web trên cloud, có thể thêm DB, hoàn thành bài thu hoạch gắn lý thuyết với sản phẩm thực hành.

| Hạng mục | TripSplit thực hiện | Trạng thái / minh chứng cần có |
| --- | --- | --- |
| VM Compute Engine e2-micro, Linux, ổ chuẩn | `deploy/create-vm.sh`, Ubuntu 24.04, pd-standard 30 GB | Script đã chuẩn bị; chỉ xác nhận khi có VM thật |
| Cài môi trường và deploy web | Bản .NET tự chứa runtime, Kestrel sau Nginx, service systemd | Có code và release; cần kiểm tra Linux và URL VM |
| Truy cập External IP | Nginx cổng 80; firewall chỉ mở web | Chưa có URL cloud được kiểm chứng |
| Chạy ngầm, tự khởi động | `tripsplit.service`, restart và enable | Cần kiểm chứng reboot trên VM |
| Ứng dụng có lưu trữ | SQLite, EF Core, quan hệ, khóa ngoại, WAL, online backup | Đã kiểm chứng lưu dữ liệu qua restart cục bộ |
| Hai cách lưu trữ | Thực hiện cùng VM; phân tích phương án managed DB | Chưa triển khai Cloud SQL hoặc Cloud Storage |
| IaaS và kiến trúc | Tài liệu logic, triển khai, trách nhiệm vận hành | Có bài thu hoạch và sơ đồ |
| Pub/sub MQTT và telemetry | Chưa có | Nếu bắt buộc mọi mục file Word thì chưa đáp ứng đầy đủ |
| Ý tưởng cá nhân hóa | Hồ sơ từng người, sở thích, tuổi, mức đi bộ, yêu cầu riêng | Có giao diện và DB |
| AI đề xuất và điều chỉnh | Gemini nhận hồ sơ + lịch hiện tại + phản hồi, tạo draft | Cần key và chạy kiểm thử API thật trước khi xác nhận |
| Người dùng tương tác DB | Form có kiểm tra; trò chuyện chỉ đọc | Có phân quyền chuyến đi |
| Chia tiền nhóm | Tiền nguyên VND, phần dư, tham gia riêng, thanh toán | Có kiểm thử tính đúng và các ca biên |

## Kết luận về độ phù hợp

Ý tưởng TripSplit phù hợp yêu cầu web cloud trong ghi chú và phần mở rộng DB. Tích hợp AI tăng giá trị sản phẩm nhưng không thay thế việc tạo VM, triển khai web và chứng minh vận hành. Chỉ đẩy code GitHub hoặc chạy localhost chưa hoàn thành phần cloud.

Không tuyên bố hoàn thành toàn bộ file Word khi chưa có MQTT. Không coi Minimal API + SPA là Razor MVC; nếu MVC là ràng buộc chấm điểm thì cần chuyển phần web phù hợp. Phiên bản .NET được thống nhất trên bản build/run; tránh mâu thuẫn .NET 6/8 trong mẫu.
