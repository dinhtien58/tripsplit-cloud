# Gợi ý AI / Khung: chọn từng mục trước khi áp dụng

Từ v1.6.0, nút **Gợi ý AI / khung** ở tab Lịch trình tạo bản xem trước riêng tư của người yêu cầu. Nó khác **So sánh phương án**, vốn chỉ sắp xếp những hoạt động đã có.

## Cách dùng

1. Nhập yêu cầu, chọn Gemini nếu muốn rồi tạo bản xem trước. Gemini gửi hồ sơ nhóm, điểm đến, lịch hiện có và yêu cầu cho Google; khung theo quy tắc không gọi AI.
2. Chọn **Dùng gợi ý N** cho các mục muốn dùng. Mặc định chưa chọn mục nào; có nút chọn tất cả để thêm mới và bỏ chọn tất cả.
3. Với mỗi mục đã chọn, chọn **Thêm mới** hoặc **Thay một hoạt động**, rồi chọn rõ hoạt động hiện có. Xem ngày/giờ/tên/chi phí trước và sau. Thay hoạt động chỉ dành cho chủ nhóm.
4. Nếu không thích, mở **Không thích? Chọn gợi ý khác**. Gemini nhận thêm lý do mong muốn và tạo lại đúng mục đó, giữ ngày/giờ/người tham gia; mức dự kiến không được tăng. Các mục còn lại và lựa chọn thay/thêm vẫn giữ nguyên. Khung cung cấp một số lựa chọn thay thế theo quy tắc và không có ô yêu cầu tự nhiên.
5. Kiểm tra số mục chọn và tổng dự kiến sau áp dụng, đánh dấu đã rà soát rồi bấm xác nhận. Chưa xác nhận thì chưa sửa lịch. Mục không chọn được bỏ qua.

**Thay** nghĩa là giữ nguyên hoạt động cũ và chuyển nó sang **tạm hoãn**, rồi thêm gợi ý mới. Không xóa ghi chú/lịch sử cũ hoặc chuyển liên kết tài chính sang một hoạt động khác. Nếu muốn hủy hoàn toàn trước khi áp dụng, đóng hộp xem trước.

## Ranh giới

- Không thay hoạt động khóa, đã xác nhận/hoàn thành, mốc đến/rời, đã hủy/hoãn, có booking, hồ sơ ví hoặc Expense/CostPlan liên kết. Thành viên được thêm gợi ý của mình; chỉ chủ nhóm được xác nhận thay mục hiện có.
- Mỗi hoạt động chỉ được thay một lần trong một lần xác nhận. Backend lấy nội dung từ bản nháp đã lưu, không nhận nội dung hoạt động hoặc số tiền tùy ý từ payload xác nhận.
- Kiểm tra tổng dự kiến sau thao tác bằng công thức BudgetEngine; không vượt budget. Giới hạn 100 hoạt động bao gồm bản cũ giữ để đối chiếu. Không tạo khoản đã chi hay tự chuyển cọc thành chi phí.
- Bản nháp có revision, dấu vết dữ liệu chuyến đi và thời hạn 24 giờ. Thay lịch, hồ sơ, ngân sách, tiền hoặc hồ sơ ví liên quan làm bản xem trước cũ bị từ chối. Chọn lại/gợi ý lại ở tab khác cũng làm revision cũ không được xác nhận. Ghi một lần, trong transaction; chọn áp dụng được lưu lại trong JSON bản nháp.
- Tạo lại chỉ tác động bản nháp. Nếu Gemini lỗi/503/quota hoặc đưa gợi ý trùng, tăng mức dự kiến hay sai cấu trúc, giữ bản nháp trước và lựa chọn trên UI. Không tự đổi model/nguồn hoặc gửi lại vô hạn. Gemini tối đa 10 lần đổi/mục, khung có tối đa 4 phương án, còn chịu rate limit tạo/gợi ý lại 6 request/5 phút/tài khoản và retry Gemini hữu hạn đã mô tả trong GEMINI_SETUP.
- Chưa xác minh giá/giờ mở cửa/địa điểm/tuyến thực tế, chưa có tối ưu đường đi. Thay/Thêm dùng ngày giờ hiển thị trên gợi ý; người dùng xem lại cảnh báo lịch sau khi áp dụng.

## Dữ liệu và nâng cấp

Không đổi schema, migration hoặc sổ tiền. Metadata review/selection nằm trong JSON của PlanDraft. Bản nháp định dạng array trước v1.6.0 được từ chối với hướng dẫn tạo lại; không sửa dữ liệu lịch đang dùng. Khi rollback về bản cũ, không áp dụng các bản nháp mới đã tạo trong v1.6.0: đóng chúng và tạo lại đề xuất bằng bản đang chạy. Backup dữ liệu và keys như DEPLOYMENT trước khi thay bản triển khai.

Kiểm thử dùng rules thật và Gemini HTTP handler cô lập, không gửi dữ liệu người dùng tới Google. Unit kiểm tra payload một mục, anchors/budget/stale; API kiểm tra privacy, concurrency, chọn một phần, bảo toàn ledger; desktop/mobile kiểm tra chọn/thay/đổi một mục, giữ lựa chọn khi provider lỗi, xác nhận rõ và từ chối stale. Xem VALIDATION để biết gate/CI cuối.
