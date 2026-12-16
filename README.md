# Blog Management System

Hệ thống blog đa ngôn ngữ (vi / en): trang đọc blog cho người dùng và trang quản trị cho Blog Owner, Super Admin. Dự án chia 5 phase: cơ sở dữ liệu, giao diện HTML, backend, frontend, deploy lên máy ảo Linux.

## Link

- Giao diện HTML đã deploy: <https://tmtuan04.github.io/blog-management-system/>
- Repo: <https://github.com/tmtuan04/blog-management-system>

Khi chạy local (xem [backend/README.md](backend/README.md), [frontend/README.md](frontend/README.md)):

| Dịch vụ | Địa chỉ |
| --- | --- |
| Frontend (Angular) | <http://localhost:4200> |
| API | <http://localhost:3000/api/v1> |
| Swagger | <http://localhost:3000/api-docs> |
| Adminer (xem MySQL) | <http://localhost:8080> (server `mysql`, user / pass `blog` / `blog`) |
| RedisInsight (xem Redis) | <http://localhost:5540> (host `redis`, port `6379`) |

## Chạy nhanh

```bash
# MySQL, Redis, Adminer, RedisInsight
docker compose up -d

# Backend
cd backend
npm install
cp .env.example .env   # điền JWT_ACCESS_SECRET, JWT_REFRESH_SECRET, MAIL_*
npm run db:migrate
npm run db:seed
npm run start:dev
```

Sau lần cài đầu, chạy cả dự án bằng một lệnh ở gốc repo (cần bật Docker Desktop):

```bash
npm run setup     # cài gói cho gốc, backend/, frontend/ (làm 1 lần, hoặc khi package.json đổi)
npm run dev       # docker compose up (đợi MySQL, Redis sẵn sàng) rồi chạy backend :3000 + frontend :4200
```

Ctrl+C dừng cả backend lẫn frontend, container vẫn chạy (`npm run docker:down` để tắt). Lệnh lẻ: `dev:be`, `dev:fe`, `docker:up`, `db:migrate`, `db:seed`.

Giao diện HTML: `cd html && npm install && npm run watch`, rồi mở file HTML bằng Live Server.

Tài khoản mẫu sau khi seed: `admin@blog.local` (Super Admin), `owner1@blog.local` (Blog Owner), mật khẩu chung `Password123`. Danh sách đủ ở [backend/README.md](backend/README.md).

## Cấu trúc

```text
.github/workflows/   # Deploy html/ lên GitHub Pages
backend/             # NestJS API
docker/              # Script khởi tạo MySQL (tạo blog_dev, blog_test)
docs/                # Đặc tả, thiết kế DB, hướng dẫn từng phase, Postman
frontend/            # Ứng dụng Angular
html/                # Giao diện HTML tĩnh
deploy/              # Cấu hình mẫu Nginx, MySQL cho máy ảo (phase 5)
docker-compose.yml   # MySQL, Redis, Adminer, RedisInsight cho dev và test
```

## Tài liệu

| Tài liệu | Nội dung |
| --- | --- |
| [docs/requirements.md](docs/requirements.md) | Đặc tả yêu cầu, use case, kế hoạch theo phase |
| [docs/database.dbml](docs/database.dbml) | Thiết kế cơ sở dữ liệu (mở bằng [dbdiagram.io](https://dbdiagram.io)) |
| [docs/sample-data.md](docs/sample-data.md) | Dữ liệu mẫu dạng bảng |
| [docs/phase-2-html.md](docs/phase-2-html.md) | Quy định phase 2: danh sách màn, quy ước HTML / SCSS |
| [docs/phase-2-huong-dan.md](docs/phase-2-huong-dan.md) | Hướng dẫn từng bước làm phase 2 |
| [docs/phase-3-backend.md](docs/phase-3-backend.md) | Kế hoạch và quy ước phase 3, trạng thái từng việc |
| [docs/phase-3-huong-dan.md](docs/phase-3-huong-dan.md) | Hướng dẫn từng bước làm phase 3 (Docker, migrate, viết module, PR) |
| [docs/phase-4-frontend.md](docs/phase-4-frontend.md) | Kế hoạch và quy ước phase 4, danh sách màn, trạng thái từng việc |
| [docs/phase-4-huong-dan.md](docs/phase-4-huong-dan.md) | Hướng dẫn từng bước làm phase 4 (chạy frontend, làm một màn, PR) |
| [docs/deployment.md](docs/deployment.md) | Hướng dẫn deploy từng bước lên máy ảo Ubuntu |
| [docs/phase-5-deploy.md](docs/phase-5-deploy.md) | Kế hoạch phase 5: deploy lên máy ảo Linux (bản nháp) |
| [html/README.md](html/README.md) | Cách chạy, deploy giao diện HTML và bắt đầu một trang mới |
| [backend/README.md](backend/README.md) | Cách chạy backend, các lệnh, tài khoản mẫu, viết module mới |
| [frontend/README.md](frontend/README.md) | Cách chạy frontend, các lệnh, service và component có sẵn |
| [docs/postman/](docs/postman/) | Postman collection và environment local |
| [CHANGELOG.md](CHANGELOG.md) | Các thay đổi của dự án |
