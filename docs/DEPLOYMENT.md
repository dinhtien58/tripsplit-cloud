# Triển khai Google Cloud Compute Engine

## Điều kiện thực hiện

Project được người dùng chọn, billing đã kích hoạt, quyền Compute Engine và ngân sách chấp thuận. Free Tier có điều kiện; external IPv4, vượt quota, sao lưu và AI có thể phát sinh phí. Budget alert không phải giới hạn chi phí cứng.

Không tạo billing account, nâng cấp thanh toán hoặc mở dịch vụ trả phí khi chưa có thông tin cần thiết. Không dùng nền tảng hosting khác rồi gọi đó là hoàn thành yêu cầu Compute Engine.

## Gói ứng dụng

Trên Windows:

```powershell
./deploy/publish.ps1
```

Gói `artifacts/tripsplit-linux-x64.tar.gz` chứa bản publish .NET tự chứa runtime và thư mục `deploy`. Không chứa DB, khóa phiên hoặc khóa AI. Đính kèm gói vào GitHub Release trước khi chạy startup script.

## Tạo VM

Chạy trong Cloud Shell tại thư mục repository:

```bash
export PROJECT_ID='YOUR_PROJECT_ID'
bash deploy/create-vm.sh
```

Cấu hình: `e2-micro`, `us-central1-a`, Ubuntu 24.04 LTS amd64, ổ `pd-standard` 30 GB. Script dùng network `default`; nếu dự án không có network này, cần tạo/chọn mạng riêng trước. VM không gắn service account vì ứng dụng v1 không cần truy cập tài nguyên GCP bằng IAM. Cổng 5000 và SQLite không được mở công khai.

`startup.sh` tải bản release, cài thư viện Linux, Nginx, service systemd, lịch backup; giữ dữ liệu và `/etc/tripsplit.env` khi chạy lại. Các release cũ vẫn nằm trong `/opt/tripsplit/releases/`.

## Kiểm tra trên VM

```bash
sudo systemctl status tripsplit nginx --no-pager
curl --fail http://127.0.0.1:5000/health
curl --fail http://127.0.0.1/health
sudo nginx -t
sudo journalctl -u tripsplit -n 100 --no-pager
sudo systemctl list-timers tripsplit-backup.timer
```

Sau khi External IP truy cập được, kiểm tra từ một mạng khác; tạo chuyến đi, hồ sơ, khoản chi. Reboot VM rồi kiểm tra lại URL và dữ liệu. Lưu ảnh thông số VM, trạng thái service, website qua IP và kết quả sau reboot.

## HTTPS

HTTP/IP phù hợp bước minh họa theo đề. Trước khi dùng mật khẩu hoặc hồ sơ thật trên Internet, cấu hình tên miền do người dùng kiểm soát và chứng chỉ hợp lệ tại Nginx. Mở cổng 443 không tự tạo HTTPS. Ứng dụng đọc forwarded headers từ reverse proxy loopback và đặt Secure cookie khi yêu cầu gốc là HTTPS.

Không bỏ qua cảnh báo chứng chỉ để tạo minh chứng hoàn thiện. Có thể dùng dữ liệu giả cho demo HTTP; không tái sử dụng mật khẩu thật.

## Gemini

Sửa riêng trên VM, không đưa key vào startup metadata hoặc GitHub:

```bash
sudoedit /etc/tripsplit.env
# Ai__ApiKey=...
# Ai__Model=...
sudo chmod 600 /etc/tripsplit.env
sudo systemctl restart tripsplit
```

Model phải còn hỗ trợ `generateContent` và JSON output trong tài khoản. Kiểm tra luồng tạo đề xuất thật; nếu chưa làm, báo trạng thái chưa kiểm chứng. Không nhập khóa vào chat hoặc ảnh chụp.

## Backup và phục hồi

```bash
sudo /usr/local/sbin/tripsplit-backup
```

Backup nằm trong `/var/backups/tripsplit/<UTC timestamp>/`; cần đưa bản sao ra nơi độc lập để chống mất VM. Phục hồi: dừng service, sao lưu hiện trạng, khôi phục DB và keys cùng bản backup, sửa ownership về `tripsplit`, khởi động service, kiểm tra integrity và nghiệp vụ. Không ghi đè DB sống hoặc chép file WAL cũ vào bản backup.

## Quản lý chi phí

Theo dõi Billing Reports, thời gian chạy VM, IP, ổ đĩa, egress và số yêu cầu AI. Mặc định giới hạn AI 6 yêu cầu / 5 phút / tài khoản, không phải trần chi phí nhà cung cấp. Dừng VM chưa xóa mọi tài nguyên có phí. Việc xóa tài nguyên hoặc backup cần quyết định riêng, không nằm trong startup script.
