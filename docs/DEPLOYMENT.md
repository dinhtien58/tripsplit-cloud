# Triển khai Google Cloud Compute Engine

## Các bước từ bản local đang phát triển

Không cần gửi token Cloud qua chat. Dùng tài khoản chính thức qua `gcloud auth login` hoặc Cloud Shell. Phiên này chưa tạo tài nguyên Google Cloud và chưa gọi Maps thật. Các bước tạo VM, IP, đĩa, Secret Manager và gọi API có thể tính phí; chỉ chạy sau khi bạn duyệt ngân sách trong project của mình.

### 1. Chạy local và nhập khóa sau

Trong thư mục `TripSplit` trên Windows:

```powershell
# Chỉ copy nếu chưa có .env.local; không ghi đè file cấu hình của bạn.
Copy-Item .env.example .env.local
notepad .env.local
powershell -ExecutionPolicy Bypass -File deploy/run-local.ps1
```

Gemini tùy chọn: điền sau dấu `=` của `Ai__ApiKey`. Bản đồ dùng Maps URLs, không cần key; để `GoogleMaps__EnablePaidApi=false`. Không điền token tài khoản Cloud vào source. Mở `http://127.0.0.1:5078`, tạo tài khoản rồi test ngân sách, lịch, bản đồ, checklist, ví và tổng kết. [Maps](GOOGLE_MAPS_SETUP.md) · [Gemini](GEMINI_SETUP.md).

### 2. Chọn project và tạo VM

Mở [Google Cloud Console](https://console.cloud.google.com/), chọn/tạo project, lưu Project ID, liên kết billing khi cần và đặt budget alert. Không cam kết miễn phí: Free Tier có điều kiện theo region/loại tài nguyên, IPv4/đĩa/egress có thể tính phí; alert không tự chặn chi phí.

Trong Cloud Shell, tại tài khoản/project bạn muốn dùng:

```bash
gcloud config set project YOUR_PROJECT_ID
git clone https://github.com/dinhtien58/tripsplit-cloud.git
cd tripsplit-cloud
export PROJECT_ID='YOUR_PROJECT_ID'
export ZONE='us-central1-a'
export INSTANCE='tripsplit-vm'
# Tạo VM/firewall; chỉ chạy khi đã chấp thuận chi phí:
bash deploy/create-vm.sh
```

Script tạo e2-micro, Ubuntu 24.04, pd-standard 30 GB trên default network. Không mở cổng 5000 hoặc SQLite. Nếu project không có default network, chọn/tạo network trước. Mặc định không gắn service account.

**Startup tải release đã phát hành mới nhất, không tự build source của nhánh.** v1.2.0 không chứa toolkit/Maps. Dùng gói ở bước 3 để cài đúng source vừa kiểm thử, kể cả khi release mới chưa phát hành.

### 3. Publish và upload đúng gói local

Windows, cần SDK .NET 10 và Google Cloud CLI (hoặc upload gói qua Cloud Shell):

```powershell
./deploy/publish.ps1 -Dotnet '../.tools/dotnet/dotnet.exe'
gcloud auth login
gcloud config set project YOUR_PROJECT_ID
gcloud compute scp artifacts/tripsplit-linux-x64.tar.gz tripsplit-vm:/tmp/tripsplit-linux-x64.tar.gz --zone=us-central1-a
gcloud compute ssh tripsplit-vm --zone=us-central1-a
```

Trên VM SSH, chạy script từ chính artifact mới:

```bash
mkdir -p /tmp/tripsplit-install
tar -xzf /tmp/tripsplit-linux-x64.tar.gz -C /tmp/tripsplit-install deploy
sudo TRIPSPLIT_ARCHIVE=/tmp/tripsplit-linux-x64.tar.gz bash /tmp/tripsplit-install/deploy/startup.sh
sudo systemctl status tripsplit nginx --no-pager
curl --fail http://127.0.0.1:5000/health
curl --fail http://127.0.0.1/health
```

Chỉ dùng artifact do bạn build hoặc release tin cậy. Cài lại giữ `/var/lib/tripsplit` và `/etc/tripsplit.env`; schema backup trước upgrade. Trước update máy đang có người dùng, chạy backup và đưa bản sao ra ngoài VM.

### 4. HTTPS và khóa runtime

Lấy External IP trong VM instances, trỏ DNS A của domain bạn sở hữu vào IP. Sửa `server_name` trong `/etc/nginx/sites-available/tripsplit` sang domain rồi:

```bash
sudo apt-get update
sudo apt-get install -y certbot python3-certbot-nginx
sudo nginx -t
sudo certbot --nginx -d YOUR_DOMAIN
sudo certbot renew --dry-run
sudoedit /etc/tripsplit.env
# Gemini tùy chọn: Ai__ApiKey=...; bản đồ không cần key, GoogleMaps__EnablePaidApi=false
sudo chmod 600 /etc/tripsplit.env
sudo systemctl restart tripsplit
```

Cổng 443 mở không tự tạo chứng chỉ. Nếu chỉ demo HTTP/IP, dùng dữ liệu giả và mật khẩu riêng. Dùng HTTPS để cài PWA ngoài localhost. IP động có thể đổi sau stop/start; cân nhắc IP tĩnh sau khi xem giá. Maps URLs không cần key/referrer/IP restriction hoặc bật billing Maps. Việc chạy máy chủ Cloud vẫn có chi phí riêng, không trở thành miễn phí vì bản đồ không dùng API.

### 5. Secret Manager tùy chọn

Tạo secret `tripsplit-runtime` trong Console; nội dung là các dòng `NAME=value` như `.env.example`, không có cú pháp shell. Không đưa khóa vào Git, startup metadata hoặc command history. Cấp `roles/secretmanager.secretAccessor` trên **secret này** cho service account riêng. VM phải gắn service account và scope `cloud-platform`; trước khi tạo VM, script hỗ trợ `export SERVICE_ACCOUNT='NAME@PROJECT_ID.iam.gserviceaccount.com'`.

Khi có Google Cloud CLI trên VM và IAM phù hợp, nạp secret vào env root 0600, không in nội dung:

```bash
sudo PROJECT_ID='YOUR_PROJECT_ID' SECRET_ID='tripsplit-runtime' bash /opt/tripsplit/current/deploy/load-secrets.sh
```

Script kiểm tra allowlist tên biến, thay env rồi restart, không eval dữ liệu. Chưa chạy với Secret Manager thật. Đổi khóa bằng version mới, chạy lại, test rồi disable version cũ. [Tài liệu Secret Manager](https://docs.cloud.google.com/secret-manager/docs/access-secret-version) xác nhận quyền IAM và scope cần thiết.

### 6. Nghiệm thu và phục hồi

Mở URL HTTPS từ mạng khác. Test đăng ký, trip, khoản chi lẻ VND, đặt cọc → trả nốt, hoạt động khóa, checklist cá nhân, upload/download chỉ đúng nhóm, recap, restart/reboot và dữ liệu còn nguyên. Khi có khóa, kiểm thử riêng Places/Routes/Matrix/Gemini; mock không chứng minh dịch vụ thật.

```bash
sudo /usr/local/sbin/tripsplit-backup
sudo journalctl -u tripsplit -n 100 --no-pager
sudo systemctl list-timers tripsplit-backup.timer
```

Backup mới gồm DB nhất quán, keys và private-wallet khi giữ khóa ghi DB. Đưa bản sao ra thiết bị/bucket riêng có IAM; **ứng dụng chưa có GCS adapter**. Restore: dừng service → backup hiện trạng → khôi phục ba phần cùng snapshot → sửa owner tripsplit/quyền → dùng binary tương thích schema → kiểm tra health, đăng nhập, ledger, tải file. Không chép đè DB sống hoặc tự chạy migration Down. Xem [TRAVEL_TOOLKIT](TRAVEL_TOOLKIT.md).

Nguồn đối chiếu: [Linux VM](https://docs.cloud.google.com/compute/docs/create-linux-vm-instance), [Free Tier](https://docs.cloud.google.com/free/docs/free-cloud-features), [network/IP pricing](https://cloud.google.com/vpc/network-pricing). Kiểm tra biểu phí trong project trước khi thực hiện.

---

## Ghi chú vận hành nền tảng

MQTT mới: sau cài artifact có `deploy/setup-mqtt.sh`, chạy script opt-in và cấu hình env theo [MQTT_SETUP](MQTT_SETUP.md). Broker chỉ bind loopback, không thêm firewall 1883 ra Internet. Local runner hỗ trợ `-LocalMqtt` với Docker để test không cần key Google. MQTT đã test local, chưa kiểm chứng trên GCP.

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
