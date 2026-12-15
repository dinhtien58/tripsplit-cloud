# Đối chiếu bài tập cloud tại checkpoint 15/12/2026

Nguồn đã đọc: BaiTap_GoogleCloud.docx, PowerPoint bài tập 18 slide, tài liệu lý thuyết và ghi chú người dùng. File gốc nằm trong `../CloudComputing_Student/`, không đưa tài liệu lớp lên repository public. [REQUIREMENTS.md](REQUIREMENTS.md) là bảng yêu cầu gốc; bảng dưới ghi trạng thái nghiệm thu hiện tại.

| Tiêu chí | Đã có | Còn thiếu / trạng thái |
| --- | --- | --- |
| Compute Engine, Linux VM, External IP | create-vm.sh, startup.sh, cấu hình Ubuntu/Nginx/systemd | BLOCKED triển khai thật: chưa có project, xác thực và phê duyệt chi phí |
| Web deployment và IaaS | App .NET 10 tự chứa, v1.2.0 Linux release; [smoke Nginx/systemd/backup/restart](https://github.com/dinhtien58/tripsplit-cloud/actions/runs/49346874314) thành công | Chưa có URL VM, reboot/kiểm chứng External IP trên GCP |
| DB persistence | SQLite ngoài publish, migration có backup, dữ liệu và cookie sống qua restart | Có kiểm thử local/CI; chưa có minh chứng persistent disk GCP |
| Hai phương án lưu trữ | SQLite trên VM, phân tích managed DB trong bài thu hoạch | Chưa triển khai phương án managed; cần xác nhận có bắt buộc thực hành cả hai |
| MQTT Pub/Sub, telemetry | Chưa có triển khai | NOT STARTED; full Word có nội dung này, chưa thể tuyên bố hoàn thành toàn bộ |
| Razor MVC | Minimal API + HTML/JS hiện có | Chưa phải Razor MVC; cần xác nhận mức bắt buộc của giảng viên trước khi đổi nền tảng |
| Ý tưởng cá nhân hóa + tương tác DB | Hồ sơ, itinerary, locked activities, budget và ledger có phân quyền | Đáp ứng phần sản phẩm web; nâng cấp Maps/AI agent vẫn còn theo roadmap |
| AI | Gemini draft/read-only chat có cấu hình backend; không key vẫn dùng manual/rules | Chưa kiểm chứng provider thật; heuristic itinerary không phải AI |
| Kiến trúc, bài thu hoạch, demo, minh chứng | ARCHITECTURE, BAI_THU_HOACH, DEPLOYMENT, UAT_SCENARIOS, VALIDATION và test artifacts | Bổ sung ảnh/URL/GCP evidence thực tế sau triển khai, không tự tạo kết quả |

Ý tưởng đáp ứng hướng xây ứng dụng web có DB trên cloud. Để nộp như một bài đã hoàn thành triển khai, vẫn cần VM GCP hoạt động và các mục giảng viên xác nhận là bắt buộc. GitHub, bản Linux release và CI không thay thế minh chứng Google Cloud.

Demo có thể thực hiện cục bộ: tạo gia đình → budget/cost plan → mốc bay/hotel khóa → so sánh phương án → ghi chi/chia tiền → quyết toán → restart. Các giá/địa điểm/booking demo đều ghi chưa xác minh; mưa, voting nâng cao, wallet và MQTT chưa có luồng demo hoàn chỉnh.
# Bổ sung checkpoint travel toolkit

Checklist, ví file riêng tư, recap/CSV/in PDF, PWA và Maps abstraction/UI đã có code/test; xem CHECKPOINT_TRAVEL_TOOLKIT.md. Chưa có GCP URL/HTTPS/provider Maps thật/MQTT, không dùng các kiểm thử local hoặc Linux CI làm bằng chứng triển khai Google Cloud. Các nhận xét "chưa có wallet" bên dưới thuộc checkpoint trước.
