# Smart Itinerary

Một lịch chính thức, nhiều bản so sánh. Không gọi Maps/Gemini trong module này. Các địa điểm, giá, booking và số phút di chuyển do người dùng nhập chưa được hệ thống xác minh. Không tuyên bố tối ưu quãng đường hoặc đưa ra giờ bay thật.

## Thao tác và ràng buộc

- Timeline và lịch theo ngày dùng giờ; danh sách dùng thứ tự riêng. Kéo thả desktop, nút Lên/Xuống và Chuyển ngày trên mobile chỉ thay đổi thứ tự/ngày, giữ nguyên giờ. Cần xem lại cảnh báo sau khi đổi ngày.
- Chủ nhóm khóa/mở khóa. API ngăn đổi ngày, giờ, địa điểm, thời gian di chuyển/nghỉ, loại/mốc và người tham gia của hoạt động đang khóa; ngăn xóa. Thành viên vẫn sửa ghi chú, dự kiến và ghi hoàn thành, giống mô hình cộng tác hiện có. Không hủy/tạm hoãn khi còn khóa.
- Mốc đến/rời dùng cho flight/train/bus. Người dùng tự nhập giờ đến, giờ về và thời gian cần đến sân bay/ga. Thuật toán không tự dời các mốc này.
- Sao chép giữ nội dung/estimate/người tham gia, tạo hoạt động dự kiến mới; không sao chép booking, khóa, mốc đến/rời, phản hồi, dữ liệu giờ mở cửa hay khoản thanh toán. Estimate mới làm tăng ngân sách dự kiến.
- Hoạt động có tài chính liên kết không được chuyển ngày. Muốn chỉnh lịch khác phải giải quyết dữ liệu liên kết một cách có chủ đích; không tự sửa ngày hạch toán.
- Giờ kết thúc sau giờ bắt đầu trong cùng ngày. Dữ liệu cũ chưa có giờ kết thúc vẫn đọc được; khi so sánh giả định tối đa 60 phút và ghi rõ thông báo. Chưa hỗ trợ hoạt động qua đêm.

## Phát hiện xung đột

Trùng giờ chỉ khi có người tham gia chung; thiếu khoảng nghỉ/di chuyển theo số phút nhập; lịch dày theo nhịp độ; ngày ngoài chuyến; nằm ngoài giờ mở cửa người dùng xác nhận. Nguồn giờ mở cửa cần URL HTTPS và đánh dấu xác nhận cho ngày hoạt động. Đây không phải xác minh trực tuyến hay dữ liệu Maps được cấp phép.

Đổi ngày thủ công có thể tạo xung đột và trả lại danh sách cảnh báo để người dùng xử lý. Các cảnh báo hiện chưa chặn việc nhập những tình huống cố ý chồng lấn. Bản đề xuất không được áp dụng khi còn trùng giờ, ngoài ngày hoặc ngoài giờ mở cửa đã xác nhận.

## Năm phương án

Tiết kiệm: ưu tiên giá thấp, tối đa 2 hoạt động tham quan/tour mỗi ngày. Cân bằng: 3 nếu có người nhịp thư thả, nếu không 4. Trải nghiệm: tối đa 5. Nghỉ dưỡng và gia đình: tối đa 2, khoảng nghỉ tối thiểu 45 phút thay vì 20. Số phút nghỉ đã nhập lớn hơn luôn được tôn trọng. Đây là heuristic có thể giải thích, không phải nghiệm tối ưu toàn cục hoặc chứng nhận sức khỏe/phù hợp độ tuổi.

Giữ nguyên hoạt động khóa, đã xác nhận/hoàn thành, mốc đến/rời, hoạt động có Expense/CostPlan. Xếp hoạt động tùy chọn vào khoảng 08:30–20:30, chừa khoảng di chuyển/nghỉ, tránh mốc cố định, tôn trọng nguồn giờ đã nhập và tổng budget. Không đủ giờ/tiền thì đề xuất `deferred` và giữ lại dữ liệu. Không tự tạo địa điểm mới. Trước khi áp dụng, xem chi phí trước/sau và từng thay đổi; không tạo Expense từ estimate.

Các mốc cố định đang xung đột bắt buộc phải được giải quyết trước. Nếu chính mốc cố định vượt budget, hệ thống vẫn giữ mốc và dashboard báo vượt; không giả vờ có thể giảm chi phí đã cam kết.

## Đồng thời, quyền và dữ liệu

Activity.Version và Trip.ItineraryVersion chống ghi đè phiên cũ; SQLite BEGIN IMMEDIATE tuần tự hóa thao tác thay đổi. Proposal gắn trip và người tạo, hết hạn 24 giờ, chỉ áp dụng một lần. Fingerprint gồm lịch, budget, hồ sơ, CostPlan và Expense: thay đổi dữ liệu liên quan yêu cầu tạo lại. Giữ tối đa 50 proposal gần nhất cho mỗi người/chuyến. Tạo và áp dụng dùng limiter 60 request/5 phút/tài khoản, độc lập quota Gemini.

Migration `20261214165942_SmartItinerary` thêm metadata và bảng ItineraryProposals, không sửa tiền cũ. Trước migration có online backup; thử nâng từ v1 và từ SmartBudget có dữ liệu. Không dùng migration Down trên dữ liệu thật để rollback; phục hồi backup đã xác minh trong môi trường riêng.

## Minh chứng

36 assertions về mốc/chiến lược/ràng buộc/công thức; 32 itinerary UAT assertions và HTTP authorization/version checks trong bộ 170 API checks; 2 bài itinerary browser trên desktop/mobile, gồm kéo thả desktop, form metadata, sao chép sạch, chuyển ngày, preview không đổi lịch, xác nhận và reload. Budget và 3.008 money regressions vẫn được giữ.
