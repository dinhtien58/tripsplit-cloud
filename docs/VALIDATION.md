# Kiểm chứng bản v1

Ngày kiểm tra: 14/12/2026, Asia/Saigon.

| Kiểm tra | Kết quả đã quan sát |
| --- | --- |
| Build ASP.NET Core | Thành công, không có lỗi hoặc warning compiler |
| Cú pháp JavaScript | `node --check` thành công |
| Logic tiền | 3.008 assertions; gồm 1.000 bộ dữ liệu ngẫu nhiên |
| API / quyền / persistence | 61 checks đã qua, gồm lần chạy lại sau khi sửa xử lý lỗi và request trùng |
| UI Chrome | Trang chủ và biểu mẫu đăng ký hiển thị, có kiểm tra ảnh thực tế |
| Linux self-contained publish | Tạo thành công gói linux-x64 trên Windows |

API test tạo DB tạm riêng, kiểm tra đăng ký, CSRF, phân quyền chuyến đi, mã mời, quyền chủ nhóm, phản hồi, draft cần xác nhận, chặn áp dụng hai lần, thiếu cấu hình AI, chia không đều VND, thành viên không hợp lệ, tổng phần chia sai, request lặp, giới hạn quyết toán, bảo vệ xóa giao dịch, tra cứu DB và restart ứng dụng.

Kiểm thử tiền kiểm tra bảo toàn tổng, chênh lệch phần chia đều tối đa 1 đồng, phân bổ dư ổn định, số dư kỳ vọng theo ví dụ nhiều người ứng tiền và quyết toán đưa tất cả số dư về 0.

## Chưa được kiểm chứng

- Chạy gói trên VM Linux thật, Nginx, firewall, reboot VM, backup/restore trên VM.
- Gọi Gemini thật (chưa có key được cấu hình).
- Độ chính xác giá/giờ mở cửa, hiệu năng tải đông người hoặc khả năng chịu lỗi mất VM.
- Toàn bộ màn hình bên trong bằng UI end-to-end; các luồng nghiệp vụ đã kiểm qua API.

Không dùng kết quả publish chéo kiến trúc thay cho kết quả chạy trên Linux. Không ghi pass cho deployment hoặc AI thật khi chưa có bằng chứng.
