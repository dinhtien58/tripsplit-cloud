# Checklist, Travel Wallet, Recap và PWA

## Checklist

Chuyến đi → Checklist: tạo task/hành lý, chỉ định người đi, deadline theo ngày, ưu tiên, hoàn thành và sáu mẫu gia đình/bạn bè/nước ngoài/biển/nghỉ dưỡng/khám phá. Mẫu cùng tên không tự thêm lặp. Công việc cá nhân chỉ tài khoản tạo đọc/sửa/xóa được, kể cả chủ nhóm khác. Công việc chung cả nhóm có thể cập nhật; chỉ người tạo/chủ nhóm được xóa. Chỉ người tạo được đổi phạm vi riêng tư. Dữ liệu cập nhật có revision, từ chối bản cũ bằng 409. Deadline quá hạn được đánh dấu khi xem; chưa có push/email notification.

## Ví hồ sơ

Lưu vé, booking, mã đặt chỗ, check-in/out (giờ địa phương người dùng nhập), thanh toán và ghi chú. Liên kết người đi/hoạt động/khoản chi phải thuộc cùng chuyến đi. Trạng thái thanh toán chỉ là metadata, không tự ghi sổ chi tiêu. Bỏ liên kết trước khi xóa người đi/hoạt động/khoản chi.

File PDF/PNG/JPEG tối đa 8 MB. Kiểm tra chữ ký file, giới hạn Kestrel, CSRF, quyền thành viên trước khi upload/download. Tên file do server sinh; file nằm ở `DataDirectory/private-wallet/`, không thuộc wwwroot. Không công khai StorageKey. Cả nhóm có quyền đọc; người tạo hoặc chủ nhóm mới sửa/xóa. Đây là hồ sơ **chung của chuyến đi**, không phải két cá nhân. Không tải giấy tờ bạn không muốn thành viên khác đọc.

Ảnh xem trước trong thẻ. PDF tải về để cách ly nội dung chủ động, chưa có PDF viewer. Một file mỗi hồ sơ; tạo hồ sơ mới để thay. Có tìm kiếm/lọc. Storage abstraction `IPrivateStorage` hiện chỉ triển khai local; **chưa có GCS adapter**. Backup phải gồm DB, keys và private-wallet. Magic bytes không thay thế quét malware hoặc bộ giải mã định dạng đầy đủ.

## Recap

Tính từ DB: ngày/người, hoạt động hoàn thành, số địa điểm text phân biệt đã đi, planned vs actual, ngày/người/danh mục, ngân sách còn/vượt và công nợ. Chỉ hoạt động được người dùng đánh dấu hoàn thành mới tính đã đi. Không suy đoán quãng đường khi chưa có dữ liệu; không lưu tuyến Google làm thống kê dài hạn. Nhật ký dùng ghi chú hoạt động; chưa có album hoặc AI recap riêng.

**Xuất CSV** có BOM UTF-8 và chặn công thức từ nhãn người dùng. **In / lưu PDF** mở hộp thoại in của trình duyệt, chọn Save as PDF; không phải API tạo PDF phía server.

## PWA

Có manifest, icon PNG 192/512/maskable, service worker, màn hình mất kết nối, nút cài trên trình duyệt hỗ trợ, thông báo phiên bản mới và xác nhận tải lại. Android Chrome/Edge: dùng Cài TripSplit khi xuất hiện. iPhone Safari: Share → Add to Home Screen. Cần HTTPS trên cloud; localhost là ngoại lệ phát triển.

Chỉ cache allowlist asset công khai. API, file ví, tài chính, provider Maps và mutation luôn qua mạng. Không lưu bản lịch cá nhân offline, không có hàng đợi giao dịch offline. Sau đăng xuất xóa draft và dữ liệu UI trong bộ nhớ. Test desktop/mobile xác nhận cache không chứa `/api`, mất mạng không hiện booking và không báo ghi thành công. Cài trên thiết bị thật/HTTPS production chưa kiểm chứng.

## Migration và rollback

`TravelToolkit` thêm bảng Checklist/Wallet; `GooglePlaceLinks` thêm Place ID rỗng vào activity cũ. SchemaUpgrader sao lưu online trước upgrade, giữ ledger, account/password/session keys. Test nâng v1 và budget schema, restart và metadata mới. Không tự downgrade DB.

Rollback: dừng service → sao lưu toàn bộ DataDirectory hiện tại → dùng DB/keys/private-wallet từ cùng snapshot trước upgrade và binary tương ứng → phục hồi ownership/quyền → khởi động và kiểm tra health, đăng nhập, ledger và tải file. Không chạy migration Down trực tiếp trên dữ liệu thật. Backup DB tự động trước migration chưa bao gồm file; operator cần backup toàn bộ DataDirectory trước phát hành.
