# Hướng dẫn deploy lên máy ảo Ubuntu

Làm theo từ trên xuống, từ máy ảo trống đến khi mở được blog ở `http://192.168.56.10`. Không cần đọc tài liệu khác. Lý do của từng lựa chọn nằm ở kế hoạch phase 5.

| Bước | Nội dung | Trạng thái |
| --- | --- | --- |
| 1 | Máy ảo | Đã chạy 16/12/2026 |
| 2 | Hệ điều hành, SSH, tường lửa | Đã chạy 16/12/2026, trừ mục 2.4 |
| 3 | MySQL | Đã chạy 16/12/2026 |
| 4 | Redis | Đã chạy 16/12/2026 |
| 5 | Backend | Đã chạy 16/12/2026 (có `SEED_DEMO=true`, không dùng mục 5.5) |
| 6 | Frontend | Đã chạy 16/12/2026 |
| 7 | Nginx | Đã chạy 16/12/2026 |
| 8 | Kiểm tra | Đã chạy 16/12/2026 |

Quy ước:

- **[Windows]**: chạy trong PowerShell trên máy thật. **[VM]**: chạy trong máy ảo, qua SSH bằng user `deploy`.
- `<...>` là chỗ phải thay. Mật khẩu và secret tạo mới trên từng máy ảo, lưu vào trình quản lý mật khẩu, không commit, không gửi qua chat.
- Tắt bộ gõ tiếng Việt khi gõ mật khẩu. Ô mật khẩu trên Linux không hiện gì khi gõ.

---

## Bước 1. Máy ảo

Cần: VirtualBox 7.x, khoảng 30 GB ổ cứng trống, 4 GB RAM trống. File ISO **Ubuntu Server 24.04 LTS, amd64** tải từ <https://ubuntu.com/download/server>.

### 1.1. Mạng Host-only

VirtualBox → **File → Tools → Network Manager** → tab **Host-only Networks** → chọn card có sẵn (chưa có thì **Create**):

- Tab **Adapter**: Configure Adapter Manually, IPv4 `192.168.56.1`, mask `255.255.255.0`.
- Tab **DHCP Server**: bỏ tick Enable.

**[Windows]** Kiểm tra: `ipconfig` có một card mang IP `192.168.56.1`.

### 1.2. Tạo máy ảo

**New**:

| Mục | Giá trị |
| --- | --- |
| Name | `blog-server` |
| ISO Image | file Ubuntu Server vừa tải |
| Unattended Installation | bỏ tick |
| RAM / CPU | 4096 MB / 2 |
| Ổ cứng | 25 GB, không tick Pre-allocate |

Trước khi bật máy, vào **Settings → Network**:

- Adapter 1: **NAT**.
- Adapter 2: tick Enable, **Host-only Adapter**, chọn card ở 1.1.

### 1.3. Cài Ubuntu

Bật máy, chọn **Try or Install Ubuntu Server**. Các màn không có trong bảng thì để mặc định.

| Màn | Chọn |
| --- | --- |
| Network | `enp0s3` để nguyên (DHCP). `enp0s8` → Edit IPv4 → Manual: Subnet `192.168.56.0/24`, Address `192.168.56.10`, **để trống** Gateway, Name servers, Search domains |
| Storage | Use an entire disk, **bỏ tick** Set up this disk as an LVM group |
| Profile | Server name `blog-server`, username **`deploy`**, mật khẩu mạnh |
| SSH | Tick **Install OpenSSH server** |
| Snaps | Không chọn gì |

`enp0s8` báo `autoconfiguration failed` trước khi đặt IP là bình thường, vì DHCP đã tắt ở 1.1. Để LVM thì phân vùng `/` chỉ được khoảng một nửa ổ.

Cài xong chọn **Reboot Now**, đợi dòng `blog-server login:`.

**[Windows]** Kiểm tra: `ssh deploy@192.168.56.10` (gõ `yes` ở lần đầu), rồi **[VM]**:

```bash
ip -br a                 # enp0s8 có 192.168.56.10/24
ping -c 3 ubuntu.com     # có trả lời
df -h /                  # khoảng 25G
id                       # có nhóm sudo
```

Lỡ đặt username khác `deploy` thì tạo thêm, rồi dùng `deploy` từ đây: `sudo adduser deploy && sudo usermod -aG sudo deploy`.

### 1.4. Lỗi hay gặp

| Hiện tượng | Cách xử lý |
| --- | --- |
| `watchdog: BUG: soft lockup`, máy rất chậm | Windows thiếu RAM: tắt Docker Desktop, chạy `wsl --shutdown` |
| Khởi động lâu | Đợi ít nhất 5 phút: có lần MySQL và blog mất hơn 3 phút mới lên. Quá 5 phút mà màn hình vẫn đứng yên, chưa tới `login:` thì **Machine → Reset**. Bị thường xuyên thì giảm còn 1 CPU |
| SSH `Connection timed out` | Máy ảo chưa bật. Nó không tự bật cùng Windows |

Tắt máy ảo bằng `sudo poweroff`, không tắt ngang.

---

## Bước 2. Hệ điều hành

### 2.1. Cập nhật, múi giờ

**[VM]**

```bash
sudo timedatectl set-timezone Asia/Ho_Chi_Minh
sudo apt update && sudo apt upgrade -y
sudo reboot
```

### 2.2. SSH key

**[Windows]** Chưa có key thì tạo (hỏi nơi lưu thì Enter):

```powershell
ssh-keygen -t ed25519
```

Chép public key lên máy ảo:

```powershell
type $env:USERPROFILE\.ssh\id_ed25519.pub | ssh deploy@192.168.56.10 "mkdir -p ~/.ssh && chmod 700 ~/.ssh && cat >> ~/.ssh/authorized_keys && chmod 600 ~/.ssh/authorized_keys"
```

Kiểm tra: `ssh deploy@192.168.56.10` không hỏi mật khẩu của `deploy`. Có đặt passphrase cho key thì máy hỏi `Enter passphrase for key`, đó không phải mật khẩu của `deploy`.

### 2.3. Tường lửa

**[VM]** Cho phép cổng 22 trước khi bật, hỏi thì gõ `y`:

```bash
sudo ufw default deny incoming
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw enable
sudo ufw status          # active, chỉ có 22 và 80
```

### 2.4. Tắt đăng nhập SSH bằng mật khẩu

**Giữ cửa sổ SSH đang mở** cho tới khi kiểm tra xong. **[VM]**

```bash
printf 'PasswordAuthentication no\nKbdInteractiveAuthentication no\nPermitRootLogin no\n' | sudo tee /etc/ssh/sshd_config.d/00-blog.conf
sudo sshd -t && sudo systemctl restart ssh
sudo sshd -T | grep -Ei '^(passwordauthentication|permitrootlogin)'   # cả hai là no
```

Tên file bắt đầu bằng `00-` vì SSH lấy giá trị đọc được đầu tiên, và Ubuntu có thể đã có file khác trong thư mục này bật mật khẩu.

**[Windows]** Kiểm tra ở cửa sổ mới:

```powershell
ssh deploy@192.168.56.10                                # vào được
ssh -o PubkeyAuthentication=no deploy@192.168.56.10     # Permission denied (publickey)
```

### 2.5. Snapshot `base-os`

**[VM]** `sudo poweroff`, đợi VirtualBox hiện Powered Off, rồi **[Windows]**:

```powershell
& "C:\Program Files\Oracle\VirtualBox\VBoxManage.exe" snapshot "blog-server" take "base-os"
```

---

## Bước 3. MySQL

**[VM]** từ đây đến hết bước 7, trừ khi ghi khác.

### 3.1. Cài đặt và cấu hình

Làm trước khi tạo bảng: index tìm kiếm được tạo theo `ngram_token_size`.

```bash
sudo apt update && sudo apt install -y mysql-server
sudo tee /etc/mysql/mysql.conf.d/mysql-blog.cnf > /dev/null <<'CNF'
[mysqld]
bind-address = 127.0.0.1
mysqlx-bind-address = 127.0.0.1
ngram_token_size = 2
innodb_ft_enable_stopword = OFF
character-set-server = utf8mb4
collation-server = utf8mb4_unicode_ci
CNF
sudo systemctl restart mysql
```

Nội dung trên giống `deploy/mysql-blog.cnf` trong repo.

### 3.2. Database, user, mật khẩu root

Tạo hai mật khẩu bằng cách chạy lệnh này hai lần:

```bash
openssl rand -hex 16
```

Mở `sudo mysql`, thay hai chỗ `<...>` rồi chạy:

```sql
CREATE DATABASE blog_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'blog_app'@'localhost' IDENTIFIED BY '<mật khẩu blog_app>';
GRANT ALL PRIVILEGES ON blog_db.* TO 'blog_app'@'localhost';
ALTER USER 'root'@'localhost' IDENTIFIED WITH caching_sha2_password BY '<mật khẩu root>';
EXIT;
```

Dòng `ALTER USER` là bắt buộc: mặc định trên Ubuntu `sudo mysql` vào thẳng không cần mật khẩu.

```bash
sudo mysql_secure_installation
```

Nhập mật khẩu `root` vừa đặt. **VALIDATE PASSWORD** và **Change the password** chọn `n`, còn lại chọn `y`.

### 3.3. Kiểm tra

```bash
sudo mysql               # phải bị từ chối: Access denied
mysql -u blog_app -p blog_db -e "SHOW DATABASES; SHOW VARIABLES WHERE Variable_name IN ('ngram_token_size','innodb_ft_enable_stopword','bind_address');"
sudo ss -tlnp | grep 3306    # chỉ có 127.0.0.1
```

Lệnh giữa phải thấy `blog_db`, `ngram_token_size` = 2, `innodb_ft_enable_stopword` = OFF, `bind_address` = 127.0.0.1.

---

## Bước 4. Redis

```bash
sudo apt install -y redis-server
sudo sed -i '/^requirepass/d' /etc/redis/redis.conf
P=$(openssl rand -hex 16)
echo "requirepass $P" | sudo tee -a /etc/redis/redis.conf > /dev/null
echo "Mật khẩu Redis: $P"
```

Lưu mật khẩu vừa hiện, rồi:

```bash
unset P
sudo systemctl restart redis-server
sudo systemctl enable redis-server
```

Kiểm tra:

```bash
redis-cli ping               # NOAUTH Authentication required.
redis-cli --askpass ping     # nhập mật khẩu, trả PONG
sudo ss -tlnp | grep 6379    # chỉ có 127.0.0.1 và [::1]
```

Redis không khởi động, log báo `'requirepass' wrong number of arguments`: dòng mật khẩu bị trống, làm lại từ lệnh `sed`.

Nên tắt máy và chụp snapshot `mysql-redis` như 2.5.

---

## Bước 5. Backend

### 5.1. Node.js, PM2

```bash
sudo apt install -y curl git build-essential
curl -fsSL https://deb.nodesource.com/setup_24.x -o nodesource_setup.sh
sudo bash nodesource_setup.sh
sudo apt install -y nodejs
sudo npm install -g pm2
node -v                      # v24.x
```

### 5.2. Lấy source

```bash
git clone --branch master https://github.com/tmtuan04/blog-management-system.git ~/blog
cd ~/blog/backend
```

### 5.3. File `.env`

```bash
cp .env.example .env
chmod 600 .env
openssl rand -hex 32         # JWT_ACCESS_SECRET
openssl rand -hex 32         # JWT_REFRESH_SECRET
nano .env
```

Sửa các dòng sau, còn lại giữ nguyên:

| Biến | Giá trị |
| --- | --- |
| `NODE_ENV` | `production` |
| `HOST` | `127.0.0.1` |
| `FRONTEND_URL` | `http://192.168.56.10` |
| `DB_PORT` | `3306` |
| `DB_NAME`, `DB_USER` | `blog_db`, `blog_app` |
| `DB_PASSWORD` | mật khẩu `blog_app` ở 3.2 |
| `REDIS_PORT` | `6379` |
| `REDIS_PASSWORD` | mật khẩu Redis ở bước 4 |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | hai chuỗi vừa tạo |
| `MAIL_USER`, `MAIL_PASSWORD` | tài khoản Ethereal hoặc Mailtrap (đổi cả `MAIL_HOST`, `MAIL_PORT` nếu dùng Mailtrap) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | để trống: Google không nhận callback là địa chỉ IP |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | của OAuth App riêng cho máy ảo |
| `GITHUB_CALLBACK_URL` | `http://192.168.56.10/api/v1/auth/github/callback` |

Tạo OAuth App cho máy ảo ở GitHub → Settings → Developer settings → OAuth Apps: Homepage `http://192.168.56.10`, callback như dòng cuối bảng. Không dùng chung app của `localhost`, vì mỗi app chỉ có một callback.

Muốn có sẵn khoảng 30 bài viết để demo thì đặt thêm `SEED_DEMO=true` và `SEED_DEMO_PASSWORD=<mật khẩu riêng>` **trước khi** chạy seed lần đầu. Seeder đã chạy rồi thì không chạy lại, nên bật sau sẽ không có tác dụng.

### 5.4. Build, tạo bảng, nạp dữ liệu

Không `export NODE_ENV=production` trước `npm ci`: npm sẽ bỏ qua các gói cần để build.

```bash
npm ci
npm run build
NODE_ENV=production npm run db:migrate
NODE_ENV=production npm run db:seed
```

Không bật `SEED_DEMO` thì seeder báo `bỏ qua dữ liệu demo` ở 4 file, đó là đúng.

### 5.5. Tạo Super Admin

```bash
npm run admin:create
```

Nhập họ tên, email, mật khẩu (ít nhất 8 ký tự, có cả chữ và số). Chạy **sau** `db:seed`. Email đã có thì lệnh báo lỗi, không ghi đè.

Có `SEED_DEMO=true` thì đã có sẵn `admin@blog.local` với mật khẩu `SEED_DEMO_PASSWORD`, bước này không bắt buộc.

### 5.6. Chạy bằng PM2

```bash
pm2 start ecosystem.config.js --env production
pm2 save
pm2 startup systemd -u deploy --hp /home/deploy
```

Lệnh cuối in ra một lệnh bắt đầu bằng `sudo`: **copy và chạy lệnh đó**, nếu không PM2 sẽ không tự bật cùng máy. Rồi:

```bash
pm2 install pm2-logrotate
```

Kiểm tra:

```bash
pm2 status                                            # blog-api: online
curl -s http://127.0.0.1:3000/api/v1/languages        # "success":true
sudo ss -tlnp | grep 3000                             # chỉ có 127.0.0.1
pm2 logs blog-api --lines 30 --nostream               # không có lỗi MySQL, Redis
```

---

## Bước 6. Frontend

```bash
cd ~/blog/frontend
npm ci
npm run build
sudo mkdir -p /var/www/blog
sudo chown deploy:deploy /var/www/blog
rsync -a --delete dist/frontend/browser/ /var/www/blog/
ls /var/www/blog             # có index.html
```

---

## Bước 7. Nginx

```bash
sudo apt install -y nginx
sudo cp ~/blog/deploy/nginx.conf /etc/nginx/sites-available/blog
sudo ln -sf /etc/nginx/sites-available/blog /etc/nginx/sites-enabled/blog
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t                # syntax is ok, test is successful
sudo systemctl reload nginx
```

Kiểm tra:

```bash
curl -sI http://127.0.0.1/ | head -1                           # 200
curl -sI http://127.0.0.1/posts/abc | head -1                  # 200, không phải 404
curl -s http://127.0.0.1/api/v1/languages                      # "success":true
```

**[Windows]** Mở `http://192.168.56.10`.

---

## Bước 8. Kiểm tra

- [ ] Đăng ký, đăng nhập, Super Admin cấp quyền Blog Owner, viết bài có ảnh, thêm bản dịch, đăng bài, bình luận, đổi ngôn ngữ.
- [ ] Tải lại trang ở `/posts/<slug>`, `/admin/posts`, `/pages/about` không bị 404 của Nginx.
- [ ] Đăng nhập GitHub được. Nút Google quay về màn đăng nhập kèm thông báo lỗi.
- [ ] Email quên mật khẩu có link bắt đầu bằng `http://192.168.56.10/reset-password`.
- [ ] Ảnh 2 MB tải lên được; ảnh 3 MB bị từ chối bằng thông báo của blog, không phải trang 413 của Nginx.
- [ ] `sudo reboot`, đợi khoảng 5 phút, không làm gì thêm, trang vẫn chạy.
- [ ] `sudo mysql` bị từ chối.
- [ ] `ls -l ~/blog/backend/.env` là `-rw-------`; `ps -o user= -p $(pgrep -f dist/main.js)` là `deploy`.
- [ ] **[Windows]** Chỉ cổng 22 và 80 mở:

```powershell
22,80,3000,3306,6379 | % { "$_ " + (Test-NetConnection 192.168.56.10 -Port $_ -WarningAction SilentlyContinue).TcpTestSucceeded }
```

---

## Cập nhật phiên bản mới

```bash
cd ~/blog && git pull
cd backend && npm ci && npm run build
NODE_ENV=production npm run db:migrate
pm2 reload blog-api
cd ../frontend && npm ci && npm run build
rsync -a --delete dist/frontend/browser/ /var/www/blog/
```

Không chạy lại `db:seed`. `deploy/nginx.conf` có thay đổi thì copy lại như bước 7 rồi `sudo nginx -t && sudo systemctl reload nginx`.

---

## Khi trang không chạy

| Hiện tượng | Xem |
| --- | --- |
| Trình duyệt báo timeout | Máy ảo đã bật chưa, `sudo ufw status` |
| Bị từ chối kết nối | `systemctl status nginx` |
| 502 Bad Gateway | `pm2 status`, `pm2 logs blog-api` |
| Lỗi 500 từ API | `pm2 logs blog-api` |
| Backend dừng ngay khi bật | `pm2 logs blog-api`: thiếu biến trong `.env` thì log ghi tên biến |
