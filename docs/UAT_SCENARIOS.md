# UAT Đà Lạt — dữ liệu riêng và giả lập rõ ràng

Các test tạo DB tạm và tài khoản `example.test`, không dùng dữ liệu người dùng thật. Mọi giờ bay, giá vé, giá khách sạn và địa điểm là demo chưa xác minh, không tạo đặt chỗ hoặc thanh toán thật.

| Kịch bản | Minh chứng hiện có | Giới hạn |
| --- | --- | --- |
| 01–03/01/2027, người trẻ 25 tuổi, bố 60, mẹ 58, nhịp thư thả | itinerary-scenarios.mjs và browser itinerary test | Chưa có bộ demo tổng hợp mọi module |
| Bay đi 06:00, về 13:50 ngày 3, chừa 90 phút trước chuyến về | Unit + API: mọi chiến lược giữ nguyên mốc | Giờ đến 08:00 là giả định demo, không tra hãng bay |
| Le Cherie, Langbiang, Trúc Lâm, Lạc Hư, ga, chợ đêm | API UAT; giữ hotel khóa, tạm hoãn hoạt động vượt budget | Không xác nhận địa chỉ, giá hoặc quãng đường |
| Chi chung/cá nhân, đặt cọc, chia đều/không đều, quyết toán | Budget scenarios + các regressions tài chính cũ | Các test là những chuyến riêng, không gọi ngân hàng |
| Kéo thả, copy không nhân booking, chuyển ngày, đề xuất không tự áp dụng | Desktop/mobile Playwright | Mobile dùng nút thay native drag |
| Đổi hồ sơ sau preview, áp dụng lặp, sửa phiên cũ, người ngoài truy cập | API 409/404/403 và restart | Chưa có tải lớn hoặc kiểm thử mất VM |
| Bình chọn có deadline/fairness | Chưa có; chỉ feedback like/change cũ | NOT STARTED đối với nâng cấp nhóm |
| Mưa hoặc trễ chuyến | Chưa có luồng adaptive | NOT STARTED |

Chạy `dotnet run --project tests/TripSplit.Checks`, `node tests/integration.mjs`, `npm run test:browser`. Browser reports/ảnh/trace nằm trong CI artifacts. Chưa có UAT GCP hoặc provider thật.
