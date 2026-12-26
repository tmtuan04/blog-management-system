# Phase 3 - Xây dựng backend (NestJS)

| Mục | Nội dung |
| --- | --- |
| Phiên bản | 1.2 (theo requirements 2.2) |
| Ngày tạo | 23/10/2026, cập nhật 27/10/2026 (chia lại việc, mục 8), 05/11/2026 (thứ tự theo đợt và trạng thái việc, mục 8.2), 22/11/2026 (bỏ UC17, chữ tĩnh chuyển sang file dịch của frontend) |
| Thời gian | ~2,5 tuần (13 ngày làm việc, 26/10 - 11/11/2026) |
| Phân công | A ~50%, B ~35%, C ~15% (mục 8) |
| Đầu vào | [requirements.md](requirements.md) (mục 1.5 - Phase 3, mục 3 - 7), [database.dbml](database.dbml), [sample-data.md](sample-data.md), các màn HTML của phase 2 (danh sách field, trạng thái lỗi, key `data-i18n`) |
| Đầu ra | Thư mục `backend/`: API dưới `/api/v1`, Swagger tại `/api-docs`, test Jest + Supertest; Postman collection trong `docs/postman/` |

---

## 1. Mục tiêu và phạm vi

### 1.1. Mục tiêu

- Có đủ API cho mọi use case Must (mục 3 của requirements), làm thêm Should (UC12, UC19, UC20) nếu còn thời gian. UC10 chỉ có ở frontend.
- Mọi API theo đúng chuẩn ở requirements mục 6.4: prefix `/api/v1`, format response chung, mã HTTP đúng.
- Validate, phân quyền, lọc XSS, rate limit, cache Redis theo requirements mục 6.1 và 6.2.
- Test chạy qua hết, độ phủ tầng service tối thiểu 70%.
- Phase 4 nối Angular vào API mà không phải sửa backend: mỗi màn HTML của phase 2 có đủ API cho mọi trạng thái của màn đó.

### 1.2. Bắt đầu sớm khi phase 2 chưa đóng

Phase 2 còn B5 (`ui-translations`, `page-edit`), C3 (kiểm tra tổng) và A6 (sửa lỗi phần dùng chung). Để không mất thêm thời gian:

- A bắt đầu A1 (khung backend) từ 26/10. A6 của phase 2 làm xen vào khi C3 báo lỗi.
- B và C làm nốt B5 và C3 trong lúc chờ A1 merge. Đằng nào B và C cũng phải chờ A1 mới viết được API. (Cập nhật 27/10: A1 và B5 đã xong ngày 26/10, B bắt đầu B1 từ 27/10.)
- Phase 2 vẫn phải đạt hết điều kiện hoàn thành của nó. Phase 3 chỉ được tính là xong sau khi phase 2 đã xong.

### 1.3. Migrations và seeders của phase 1

Repo hiện chưa có source backend, nên migrations và seeders của phase 1 chưa có ở dạng code. Phase 3 viết chúng trong `backend/` và lấy [database.dbml](database.dbml) làm chuẩn:

- A viết migrations trong A1, kể cả FULLTEXT index `ngram`.
- B viết seeders trong B1.
- C chạy thử migrate, seed và rollback trên database trống trong C1, đúng như điều kiện hoàn thành của phase 1.

Nếu migrations đã có ở chỗ khác thì chuyển vào `backend/database/` và đối chiếu lại với ERD.

---

## 2. Công cụ và cấu trúc thư mục

### 2.1. Công cụ

| Thành phần | Lựa chọn |
| --- | --- |
| Framework | NestJS 11, TypeScript strict, NodeJS LTS |
| ORM | Sequelize qua `@nestjs/sequelize` + `sequelize-typescript`. Migrations và seeders chạy bằng `sequelize-cli` (file `.js` trong `database/`) |
| Database | MySQL 8, `utf8mb4` / `utf8mb4_unicode_ci`. Database `blog_dev`, `blog_test` (requirements 6.5) |
| Redis | `ioredis`. Dev dùng db 0, test dùng db 1 |
| Môi trường dev | `docker-compose.yml` ở gốc repo: `mysql:8.4` (cổng 3306), `redis:7` (cổng 6379) |
| Validate | `class-validator`, `class-transformer`, `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`, `transform`) |
| Xác thực | `@nestjs/jwt`, `@nestjs/passport` (`passport-jwt`, `passport-google-oauth20`, `passport-github2`), `bcrypt` (cost 10) |
| Bảo mật | `helmet`, CORS theo `FRONTEND_URL`, `@nestjs/throttler` lưu bộ đếm trong Redis |
| Lọc HTML | `sanitize-html` với danh sách thẻ khớp với toolbar editor (mục 3.7) |
| Upload | `multer` (có sẵn trong `@nestjs/platform-express`), kiểm tra MIME bằng `file-type` (đọc magic bytes) |
| Email | `nodemailer`. Dev dùng Mailtrap hoặc Ethereal (requirements mục 9) |
| Slug | `slugify` cùng bảng chuyển `đ → d`, bỏ dấu tiếng Việt |
| Tài liệu API | `@nestjs/swagger`, mở tại `/api-docs` |
| Test | Jest, Supertest. `npm run test` (unit), `npm run test:e2e` (integration), `npm run test:cov` |
| Kiểm thử thủ công | Postman. Chạy cả collection bằng Postman CLI: `postman collection run` |
| Code style | ESLint + Prettier (cấu hình mặc định của Nest CLI) |

### 2.2. Cấu trúc thư mục

```text
docker-compose.yml               # MySQL + Redis cho dev và test
backend/
├── .env.example                 # Danh sách biến môi trường, không có giá trị thật
├── .sequelizerc                 # Trỏ sequelize-cli tới database/
├── package.json
├── database/
│   ├── config.js                # 3 môi trường development, test, production, đọc từ .env
│   ├── migrations/              # Mỗi bảng một file, theo thứ tự khóa ngoại trong ERD
│   └── seeders/                 # Theo requirements 6.6 + sample-data.md
├── src/
│   ├── main.ts                  # helmet, CORS, prefix /api/v1, ValidationPipe, Swagger
│   ├── app.module.ts
│   ├── config/                  # Đọc và validate biến môi trường (@nestjs/config + Joi)
│   ├── common/
│   │   ├── decorators/          # @Public, @Roles, @CurrentUser, @CurrentLanguage, @ResponseMessage
│   │   ├── guards/              # JwtAuthGuard (global), RolesGuard
│   │   ├── interceptors/        # TransformInterceptor: bọc response theo format 6.4
│   │   ├── filters/             # AllExceptionsFilter: bọc lỗi theo format 6.4
│   │   ├── middleware/          # LanguageMiddleware: đọc Accept-Language
│   │   ├── dto/                 # PaginationQueryDto
│   │   └── utils/               # slug, paginate, html-sanitize, redis-keys
│   ├── infra/
│   │   ├── redis/               # RedisModule + CacheService (get/set/invalidate theo prefix)
│   │   ├── upload/              # UploadModule: lưu ảnh vào uploads/, kiểm tra đuôi + MIME + 2MB
│   │   └── mail/                # MailModule
│   └── modules/
│       ├── auth/                # UC01-UC04, UC20
│       ├── users/               # UC14 + model User, Role, OauthAccount
│       ├── profile/             # UC12
│       ├── languages/           # UC16
│       ├── categories/          # UC15 (admin), UC07 (public)
│       ├── posts/               # UC13 (admin), UC05, UC06, UC07, UC19 (public)
│       ├── comments/            # UC08
│       └── pages/               # UC11, UC18
├── test/
│   ├── helpers/                 # Tạo app test, reset DB, tạo token cho từng role
│   └── *.e2e-spec.ts            # Mỗi module một file
└── uploads/                     # Ảnh upload (gitignore, chỉ giữ .gitkeep)
docs/postman/
├── blog-api.postman_collection.json
└── local.postman_environment.json
```

Mỗi module có module file, controller, service, DTO, model và test (requirements 6.5):

```text
modules/categories/
├── categories.module.ts
├── categories.controller.ts         # Route public
├── admin-categories.controller.ts   # Route /admin/... (nếu module có cả hai)
├── categories.service.ts
├── categories.service.spec.ts       # Unit test
├── dto/
└── models/
```

---

## 3. Khung backend (A phụ trách, việc A1)

Các phần trong mục này là phần nền. Sửa phần nền thì A phải duyệt PR.

### 3.1. Format response

`TransformInterceptor` bọc mọi response thành công:

```json
{ "success": true, "message": "Lấy danh sách bài viết thành công", "data": [], "meta": { "page": 1, "limit": 10, "total": 125, "totalPages": 13 } }
```

- Controller đặt message bằng `@ResponseMessage('...')`. Không có message thì dùng `"Thành công"`.
- Service trả `{ items, meta }` qua helper `paginate()`. Interceptor tách `items` vào `data` và `meta` vào `meta`. API không phân trang thì không có `meta`.

`AllExceptionsFilter` bọc mọi lỗi:

```json
{ "success": false, "code": "VALIDATION_ERROR", "message": "Dữ liệu không hợp lệ", "errors": [{ "field": "email", "message": "Email đã tồn tại" }] }
```

- `ValidationPipe` có `exceptionFactory` chuyển lỗi của `class-validator` thành `errors[]`. Field lồng nhau viết dạng `translations.0.title`.
- `code` là phần thêm vào format 6.4 (quyết định Q2 ở mục 10). Phase 4 dựa vào `code` để hiện thông báo theo ngôn ngữ đang chọn. Danh sách mã đặt trong `common/errors.ts`, ví dụ: `VALIDATION_ERROR`, `UNAUTHORIZED`, `TOKEN_EXPIRED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `TOO_MANY_REQUESTS`, `INVALID_CREDENTIALS`, `ACCOUNT_LOCKED`, `RESET_TOKEN_INVALID`, `OAUTH_NO_EMAIL`, `OAUTH_FAILED`, `OAUTH_CODE_INVALID`, `LANGUAGE_IN_USE`, `CATEGORY_IN_USE`, `LAST_SUPER_ADMIN`.
- Lỗi 500 chỉ trả `"Lỗi hệ thống"`, không trả stack. Chi tiết ghi vào log.
- Lỗi unique của Sequelize (`SequelizeUniqueConstraintError`) đổi thành 409. Lỗi khóa ngoại RESTRICT đổi thành 409, kèm mã lỗi theo ngữ cảnh do service tự ném.

### 3.2. Xác thực và phân quyền

- `JwtAuthGuard` gắn global. Route public đánh dấu `@Public()`. Route public nhưng cần biết ai đang xem (chi tiết bài để biết quyền xóa bình luận) dùng `@Public({ optionalAuth: true })`.
- `RolesGuard` + `@Roles('blog_owner', 'super_admin')`. Kế thừa role (requirements mục 2) được xử lý trong guard: `super_admin` qua được mọi `@Roles`, `blog_owner` qua được `@Roles('user')`.
- Access token chứa `sub` (user id), `role` (code), `jti`; hạn 15 phút. Mỗi request kiểm tra `is_active` của user (cache Redis 60 giây) để tài khoản vừa bị khóa không dùng tiếp access token cũ.
- `@CurrentUser()` lấy user từ request.
- `test/helpers/auth.ts` có `tokenFor(role)` để B và C test API admin mà không phải chờ A2 làm xong đăng nhập.

### 3.3. Ngôn ngữ của request

- `LanguageMiddleware` đọc `Accept-Language` (lấy mã đầu tiên, ví dụ `en-US,en;q=0.9` → `en`), tìm trong danh sách ngôn ngữ đang hoạt động (cache Redis). Không có thì dùng ngôn ngữ mặc định.
- `@CurrentLanguage()` trả `{ id, code, isDefault }`. Mọi API public dùng ngôn ngữ này, không nhận `?lang=`. Ngoại lệ là các API admin có tham số ngôn ngữ riêng.

### 3.4. Phân trang

- `PaginationQueryDto`: `page` (mặc định 1, ≥ 1), `limit` (mặc định 10, từ 1 đến 50). Quá 50 thì báo lỗi 400, không tự cắt (requirements 6.2).
- `meta`: `page`, `limit`, `total`, `totalPages`.

### 3.5. Redis

Tên key đặt trong `common/utils/redis-keys.ts`, không viết chuỗi key rải rác trong service.

| Key | Giá trị | TTL | Dùng ở |
| --- | --- | --- | --- |
| `auth:refresh:{jti}` | `userId` | 7 ngày | UC02, UC04 |
| `auth:user-refresh:{userId}` | Set các `jti` | 7 ngày | Thu hồi mọi phiên (UC03, UC14) |
| `auth:reset:{token}` | `userId` | 15 phút | UC03, xóa ngay sau khi dùng |
| `auth:login-fail:{ip}:{email}` | Số lần sai | 15 phút | UC02, quá 5 lần thì 429 |
| `auth:oauth-code:{code}` | `userId` | 60 giây | UC20, đổi lấy token |
| `auth:user-active:{userId}` | `1` / `0` | 60 giây | Guard, xóa khi khóa tài khoản |
| `view:{translationId}:{ip}` | `1` | 1 giờ | UC06 |
| `cache:posts:*` | JSON response | 5 phút | UC05, UC07, bài đọc nhiều |
| `cache:categories:*` | JSON response | 10 phút | Danh sách danh mục public |
| `cache:languages:active` | JSON | 10 phút | Middleware, bộ chọn ngôn ngữ |
| `throttle:*` | Bộ đếm của `@nestjs/throttler` | Theo rule | Rate limit |

Cache bị xóa khi dữ liệu liên quan thay đổi (requirements 6.2). `CacheService.invalidate('cache:posts:')` xóa theo prefix bằng `SCAN`, không dùng `KEYS`:

| Dữ liệu đổi | Xóa prefix |
| --- | --- |
| Bài viết, bản dịch bài (thêm, sửa, xóa, đổi trạng thái) | `cache:posts:`, `cache:categories:` (vì số bài theo danh mục đổi) |
| Danh mục | `cache:categories:`, `cache:posts:` (vì tên danh mục nằm trong thẻ bài) |
| Ngôn ngữ | `cache:` (toàn bộ) |
| Họ tên, avatar của tài khoản (UC12) | `cache:posts:` (vì thẻ bài có `author { fullName, avatar }`, avatar cũ bị xóa file) |
| Khóa tài khoản | `auth:user-active:{userId}` |

Lượt xem không xóa cache: số lượt xem trên thẻ bài được phép trễ tối đa 5 phút.

### 3.6. Upload

- `POST /api/v1/uploads/images` (Blog Owner, Super Admin): nhận 1 file field `file`, trả `{ path: "uploads/images/<uuid>.webp", url }`. Dùng cho thumbnail và ảnh chèn trong editor (UC13, UC18).
- Avatar dùng route riêng ở module profile (mục 4.4), lưu vào `uploads/avatars/`.
- Kiểm tra: đuôi `.jpg/.jpeg/.png/.webp`, MIME thật đọc từ nội dung file trùng với đuôi, tối đa 2MB. Tên file đổi thành UUID (requirements 6.1).
- Thư mục `uploads/` phục vụ tĩnh tại `/uploads` (dev dùng `ServeStaticModule`, phase 5 do Nginx chuyển tiếp).
- Trường `thumbnail` trong DTO chỉ nhận đường dẫn khớp `^uploads/images/[0-9a-f-]{36}\.(jpg|png|webp)$` và file phải tồn tại.
- Đổi hoặc xóa thumbnail, đổi avatar, xóa bài: xóa file cũ. Ảnh trong nội dung bài không dọn (mục 11).

### 3.7. Lọc HTML

`sanitizeRichText(html)` dùng chung cho nội dung bài (UC13) và trang tĩnh (UC18):

- Thẻ cho phép: `p, h2, h3, strong, b, em, i, u, ul, ol, li, blockquote, a, img, figure, figcaption, pre, code, br`.
- Thuộc tính: `a[href, target, rel]`, `img[src, alt]`. `href` chỉ nhận `http`, `https`, `mailto`. `img src` chỉ nhận `/uploads/...` hoặc `http(s)`. Mọi `a` được thêm `rel="noopener noreferrer"`.
- Bỏ `script`, `style`, `iframe`, mọi thuộc tính `on*` và `style`.
- Sau khi lọc mà không còn chữ hay ảnh thì báo lỗi "Nội dung là bắt buộc".

Bình luận (UC08) là văn bản thuần: nội dung có thẻ HTML thì báo lỗi validate, không lọc rồi lưu.

### 3.8. Slug

`generateUniqueSlug(text, languageId, model)`: bỏ dấu (`đ → d`), chữ thường, nối bằng `-`, cắt còn 250 ký tự. Trùng trong cùng ngôn ngữ thì thêm `-2`, `-3`... Dùng cho bản dịch bài (UC13) và tên danh mục (UC15). Sửa tiêu đề thì sinh lại slug (Q4, mục 10).

### 3.9. Swagger

- Mở tại `/api-docs`. Có nút Authorize kiểu Bearer.
- Mỗi controller có `@ApiTags`, mỗi route có `@ApiOperation` (ghi mã UC) và `@ApiResponse` cho các mã lỗi có thể xảy ra. DTO dùng plugin `@nestjs/swagger` của Nest CLI để không phải viết `@ApiProperty` bằng tay.
- Có `ApiPaginatedResponse(Dto)` để mô tả đúng format có `meta`.

---

## 4. Danh sách API

Mọi route có prefix `/api/v1`. Cột "Quyền": `public` (không cần đăng nhập), `auth` (mọi tài khoản đã đăng nhập), `owner` (Blog Owner, Super Admin), `admin` (Super Admin). Cột "Màn" là file HTML của phase 2 dùng API đó.

### 4.1. Xác thực (A)

| Method | Route | Quyền | UC | Màn | Ghi chú |
| --- | --- | --- | --- | --- | --- |
| POST | `/auth/register` | public | UC01 | `register` | 201. Email trùng → 409 kèm `errors[{field: "email"}]`. Role `user` |
| POST | `/auth/login` | public | UC02 | `login` | Trả `{ accessToken, refreshToken, user }`. Sai → 401 `INVALID_CREDENTIALS` (một thông báo chung). Bị khóa → 403 `ACCOUNT_LOCKED`. Quá 5 lần sai / 15 phút theo IP + email → 429. Đăng nhập đúng thì xóa bộ đếm |
| POST | `/auth/refresh` | public | UC02 | (interceptor phase 4) | Body `{ refreshToken }`. Xoay vòng: xóa `jti` cũ, cấp cặp token mới. Không hợp lệ hoặc hết hạn → 401 `TOKEN_EXPIRED` |
| POST | `/auth/logout` | auth | UC04 | header | Body `{ refreshToken }`. Xóa `jti` khỏi Redis |
| POST | `/auth/forgot-password` | public | UC03 | `forgot-password` | Luôn 200 với cùng một message. Có email thì gửi link `${FRONTEND_URL}/reset-password?token=...`. Rate limit 3 lần / 15 phút / IP |
| POST | `/auth/reset-password` | public | UC03 | `reset-password` | Body `{ token, password, confirmPassword }`. Token sai hoặc hết hạn → 400 `RESET_TOKEN_INVALID`. Thành công: xóa token, thu hồi mọi refresh token |
| GET | `/auth/me` | auth | UC02 | header | Thông tin user + role, để frontend hiện menu theo role |
| GET | `/auth/google`, `/auth/github` | public | UC20 | `login`, `register` | Chuyển hướng sang provider. Cả hai thêm `prompt=select_account` để luôn hiện màn chọn tài khoản. Google chỉ chạy với callback `localhost` (requirements mục 9) |
| GET | `/auth/google/callback`, `/auth/github/callback` | public | UC20 | | Xử lý theo UC20 rồi chuyển hướng về `${FRONTEND_URL}/oauth/callback?code=...`. Chỉ nhận email **đã xác minh** bên provider (liên kết theo email nên email chưa xác minh cho phép chiếm tài khoản). Lỗi thì `?error=`: `OAUTH_NO_EMAIL` (không có email đã xác minh), `ACCOUNT_LOCKED`, `OAUTH_FAILED` (người dùng hủy, provider lỗi, hoặc tài khoản trùng email đã liên kết một tài khoản khác của cùng provider) |
| POST | `/auth/oauth/exchange` | public | UC20 | | Body `{ code }`. Đổi mã dùng một lần (60 giây) lấy `{ accessToken, refreshToken, user }` như login. Không đưa token lên URL. Mã sai, hết hạn hoặc đã dùng → 400 `OAUTH_CODE_INVALID`. Bị khóa → 403 `ACCOUNT_LOCKED` |

### 4.2. Trang đọc blog

| Method | Route | Quyền | UC | Người | Màn | Ghi chú |
| --- | --- | --- | --- | --- | --- | --- |
| GET | `/posts` | public | UC05 | C | `index` | Bản dịch `published` ở ngôn ngữ đang chọn, mới nhất trước, 10 bài / trang. Mỗi thẻ: `slug`, `title`, `excerpt`, `thumbnail`, `category { name, slug }` (tên theo ngôn ngữ đang chọn, thiếu thì dùng tên ngôn ngữ mặc định), `author { fullName, avatar }`, `publishedAt`, `viewCount`, `readingMinutes`. Cache |
| GET | `/posts/popular` | public | UC05 | C | sidebar | `?limit=` (mặc định 5, tối đa 10), theo `viewCount`. Cache |
| GET | `/posts/:slug` | public (optionalAuth) | UC06 | A | `post-detail` | Chi tiết bản dịch: nội dung, tác giả, danh mục, `translationId`, `commentCount`, `availableLanguages [{ code, name, slug }]` (chỉ ngôn ngữ đang hoạt động có bản `published`), `canDeleteComments` (người đang xem là tác giả bài hoặc Super Admin). Không có hoặc chưa đăng → 404. Tăng lượt xem theo mục 3.5 |
| GET | `/posts/:slug/related` | public | UC06 | A | `post-detail` | Tối đa 4 bài cùng danh mục, cùng ngôn ngữ, bỏ bài đang xem |
| GET | `/categories` | public | UC07 | C | sidebar, chip | Mọi danh mục, tên và slug theo ngôn ngữ đang chọn, `postCount` (số bản dịch `published` ở ngôn ngữ đó). Cache |
| GET | `/categories/:slug` | public | UC07 | C | `category` | Danh mục theo slug ở ngôn ngữ đang chọn + `postCount` + `translations [{ code, slug }]` để phase 4 đổi slug khi đổi ngôn ngữ (UC09). Thiếu tên ở ngôn ngữ đang chọn thì dùng slug của ngôn ngữ mặc định. Không có → 404 |
| GET | `/categories/:slug/posts` | public | UC07 | C | `category` | Như `GET /posts`, lọc theo danh mục. Cache |
| GET | `/search` | public | UC19 | A | `search` | `?q=` 2-100 ký tự (trim trước khi kiểm tra), sai → 400. `MATCH ... AGAINST (? IN BOOLEAN MODE)` trên FULLTEXT `ngram`, sắp theo độ liên quan, phân trang. Chỉ bản `published` ở ngôn ngữ đang chọn. Nhiều từ thì kết quả phải chứa đủ mọi từ (mỗi từ thêm `+`); tách từ ở mọi ký tự không phải chữ hoặc số nên toán tử BOOLEAN MODE bị bỏ; từ 1 ký tự bị bỏ vì ngắn hơn `ngram_token_size`. Gõ không dấu vẫn khớp bài có dấu (collation `utf8mb4_unicode_ci`). Không cache. Index không dùng stopword (mục 11) |
| GET | `/languages` | public | UC09, UC16 | B | header | Ngôn ngữ đang hoạt động: `code`, `name`, `isDefault`. Cache |
| GET | `/pages` | public | UC11 | B | footer, header | Trang đang hiển thị: `key`, `title` theo ngôn ngữ đang chọn (thiếu thì dùng ngôn ngữ mặc định) |
| GET | `/pages/:key` | public | UC11 | B | `page` | Tiêu đề + nội dung theo ngôn ngữ đang chọn, thiếu thì dùng ngôn ngữ mặc định. Trang ẩn hoặc key không có → 404 |

`readingMinutes` = số chữ trong nội dung đã bỏ thẻ / 200, làm tròn lên, tối thiểu 1. Thẻ bài trong phase 2 có hiện thời gian đọc nên tính ở backend.

### 4.3. Bình luận (B)

| Method | Route | Quyền | UC | Ghi chú |
| --- | --- | --- | --- | --- |
| GET | `/post-translations/:id/comments` | public (optionalAuth) | UC08 | Bình luận gốc, mới nhất trước, 20 / trang, mỗi bình luận kèm toàn bộ trả lời (cũ nhất trước). Mỗi bình luận có `canDelete` tính theo người đang xem. Bản dịch chưa đăng → 404 |
| POST | `/post-translations/:id/comments` | auth | UC08 | Body `{ content, parentId? }`. `content` 1-1000 ký tự sau khi trim, không chứa thẻ HTML. `parentId` phải là bình luận gốc (`parent_id = NULL`) và cùng bản dịch, sai → 400. Bản dịch chưa đăng → 404. 201, trả bình luận vừa tạo |
| DELETE | `/comments/:id` | auth | UC08 | Người viết, tác giả bài, Super Admin. Không có quyền → 403. Xóa luôn các trả lời (cascade) |

### 4.4. Hồ sơ cá nhân (A)

| Method | Route | Quyền | UC | Ghi chú |
| --- | --- | --- | --- | --- |
| GET | `/profile` | auth | UC12 | `fullName`, `email`, `avatar`, `role`, `hasPassword` (false thì phase 4 ẩn ô mật khẩu cũ) |
| PATCH | `/profile` | auth | UC12 | Body `{ fullName }`. DTO không có `email`, `role` nên `whitelist` tự chặn: gửi kèm thì 400 ở field đó (`forbidNonWhitelisted`). Trả hồ sơ sau khi sửa |
| POST | `/profile/avatar` | auth | UC12 | Multipart, field `file`. Theo mục 3.6. 200, trả `{ path, url }`. Xóa ảnh cũ |
| PATCH | `/profile/password` | auth | UC12 | Body `{ currentPassword?, newPassword, confirmPassword }`. Có mật khẩu thì `currentPassword` bắt buộc và phải đúng (sai → 400 kèm `errors[{field: "currentPassword"}]`). Mật khẩu mới theo ràng buộc UC01. Thành công thì thu hồi mọi refresh token như UC03 |

### 4.5. Quản lý bài viết (A)

Mọi route có quyền `owner`, trừ `/authors` và `/:id/archive` là `admin`. Blog Owner chỉ làm việc với bài của mình. Super Admin (UC13) còn xem danh sách, gỡ, xóa được bài của người khác nếu bài có ít nhất một bản dịch không phải nháp; tạo, xem chi tiết, sửa vẫn chỉ với bài của mình. Bản nháp của người khác không có trong response và không ảnh hưởng tìm kiếm, lọc ngôn ngữ. Ngoài phạm vi đó → 403. Bài không tồn tại → 404.

| Method | Route | Ghi chú |
| --- | --- | --- |
| GET | `/admin/posts` | `?status=` (theo bản gốc), `?language=` (có bản dịch ở ngôn ngữ đó), `?categoryId=`, `?authorId=`, `?q=` (tìm `LIKE` trong tiêu đề mọi bản dịch), phân trang. Mỗi dòng: `id`, tiêu đề + ngôn ngữ gốc, `author { id, fullName }`, danh mục, `thumbnail`, `translations [{ code, status, slug }]` (`slug` cho link "Xem trên blog" của màn danh sách), `updatedAt` (lớn nhất giữa bài và các bản dịch) |
| GET | `/admin/posts/counts` | Số bài theo trạng thái bản gốc `{ all, draft, published, archived }`, cho số đếm trên tab của màn danh sách (phase 4). Nhận `?language=`, `?categoryId=`, `?authorId=`, `?q=` như `GET /admin/posts`; không nhận `status`, `page`, `limit` (gửi → 400), để số đếm không đổi theo tab đang chọn. Khai báo trước `GET /admin/posts/:id` |
| GET | `/admin/posts/authors` | `admin`. `[{ id, fullName }]`: tác giả có bài trong danh sách của Super Admin, xếp theo tên, cho ô lọc tác giả |
| POST | `/admin/posts` | Body: `languageCode`, `categoryId`, `thumbnail?`, `translation { title, excerpt?, content, status }`. Tạo bài và bản gốc trong cùng một transaction, lỗi ghi field dạng `translation.title`. Ngôn ngữ gốc phải đang hoạt động, danh mục phải tồn tại. 201. Không nhận bản dịch (gửi `translations` → 400): màn viết bài lưu bài + bản gốc trước, rồi gọi `POST /admin/posts/:id/translations` cho từng tab bản dịch, để một bản lỗi chỉ báo lỗi ở tab đó và không làm mất bài cùng các bản đã lưu (góp ý của mentor, xem CHANGELOG) |
| GET | `/admin/posts/:id` | Phần dùng chung + mọi bản dịch (kể cả bản dịch ở ngôn ngữ đã tắt) + `slug`, `viewCount`, `publishedAt` của từng bản dịch. Dùng cho màn sửa bài |
| PATCH | `/admin/posts/:id` | Body `{ categoryId?, thumbnail? }` (`thumbnail: null` là bỏ ảnh). Không nhận `languageCode` |
| PATCH | `/admin/posts/:id/archive` | `admin`. Gỡ bài: mọi bản dịch `published` chuyển sang `archived`, bản nháp giữ nguyên. `data: null` |
| DELETE | `/admin/posts/:id` | Xóa bài, mọi bản dịch, bình luận (cascade) và file thumbnail |
| POST | `/admin/posts/:id/translations` | Body `{ languageCode, title, excerpt?, content, status }`. Ngôn ngữ phải đang hoạt động; đã có bản dịch ở ngôn ngữ đó → 409 |
| PATCH | `/admin/posts/:id/translations/:code` | Sửa một bản dịch. Lần đầu chuyển sang `published` thì ghi `published_at`, các lần sau giữ nguyên. Sửa tiêu đề thì sinh lại slug |
| DELETE | `/admin/posts/:id/translations/:code` | Xóa bản dịch và bình luận của nó. Bản gốc → 400 |

Mọi API thay đổi dữ liệu ở bảng này đều xóa cache theo mục 3.5. Nội dung luôn qua `sanitizeRichText`.

Luồng "Lưu" ở màn viết bài (phase 4): gọi `POST /admin/posts`; lỗi thì đánh dấu tab bản gốc, chưa tạo gì. Thành công thì gọi `POST /admin/posts/:id/translations` cho từng tab bản dịch, rồi chuyển sang màn sửa bài (`/admin/posts/:id/edit`). Bản dịch nào lỗi thì giữ nội dung, đánh dấu tab đó và báo "Đã lưu bài, N bản dịch chưa lưu được" để người dùng sửa và lưu lại ở màn sửa bài.

### 4.6. Quản trị hệ thống (B)

Mọi route có quyền `admin`.

**Người dùng (UC14)**

| Method | Route | Ghi chú |
| --- | --- | --- |
| GET | `/admin/users` | `?q=` (tên hoặc email), `?role=`, `?isActive=`, phân trang. Trả thêm `isSelf` để phase 4 vô hiệu nút ở hàng của chính mình, `postCount` (số bài là tác giả, mọi trạng thái) |
| POST | `/admin/users` | Body `{ fullName, email, password, role }`. Ràng buộc giống UC01. 201 |
| PATCH | `/admin/users/:id/role` | Body `{ role }`. Tự hạ quyền chính mình → 400. Hạ quyền Super Admin hoạt động cuối cùng → 409 `LAST_SUPER_ADMIN` |
| PATCH | `/admin/users/:id/status` | Body `{ isActive }`. Tự khóa mình → 400. Khóa Super Admin hoạt động cuối cùng → 409. Khóa thì thu hồi mọi refresh token và xóa `auth:user-active` |

**Danh mục (UC15)**

| Method | Route | Ghi chú |
| --- | --- | --- |
| GET | `/admin/categories` | Mọi danh mục: `translations [{ code, name, slug }]` theo mọi ngôn ngữ (mặc định đứng đầu), `postCount` (mọi trạng thái). `?q=` tìm `LIKE` trong tên ở mọi ngôn ngữ (ô tìm của màn `admin/categories.html`). Có phân trang |
| POST | `/admin/categories` | Body `{ names: { vi: "...", en: "" } }`. Tên ngôn ngữ mặc định bắt buộc (2-150 ký tự). Tên rỗng thì không tạo dòng `category_translations`. Slug tự sinh |
| PATCH | `/admin/categories/:id` | Như POST. Ngôn ngữ không có trong `names` thì giữ nguyên. Xóa tên của ngôn ngữ không mặc định thì xóa dòng bản dịch đó. Đổi tên thì sinh lại slug. Lỗi ghi field dạng `names.vi` |
| DELETE | `/admin/categories/:id` | Còn bài → 409 `CATEGORY_IN_USE` |

**Ngôn ngữ (UC16)**

| Method | Route | Ghi chú |
| --- | --- | --- |
| GET | `/admin/languages` | Mọi ngôn ngữ + `postTranslationCount` |
| POST | `/admin/languages` | Body `{ code, name, isActive }` (`name` tối đa 50 ký tự, `isActive` không gửi thì là `true`). `code` theo ISO 639-1 (kiểm tra bằng danh sách mã trong `common/iso-639-1.ts`), trùng → 409 |
| PATCH | `/admin/languages/:id` | Body `{ name?, isActive? }`. Không đổi `code`. Tắt ngôn ngữ mặc định → 400 |
| PATCH | `/admin/languages/:id/default` | Đặt làm mặc định, bỏ mặc định ngôn ngữ cũ trong cùng transaction. Ngôn ngữ đang tắt → 400 |
| DELETE | `/admin/languages/:id` | Ngôn ngữ mặc định → 400. Đang có bản dịch bài (kể cả là ngôn ngữ gốc) → 409 `LANGUAGE_IN_USE`. Xóa được thì cascade `category_translations`, `page_translations` |

**Bản dịch giao diện (UC17)**: đã bỏ ở 1.2 (requirements 2.2, quyết định D5). Không còn bảng `ui_translations`, route `GET /ui-translations/:code`, `/admin/ui-translations` và key Redis `cache:ui:`. Chữ tĩnh nằm trong `html/i18n/<code>.json`, phase 4 chép sang `src/assets/i18n/` của Angular.

**Trang tĩnh (UC18)**

| Method | Route | Ghi chú |
| --- | --- | --- |
| GET | `/admin/pages` | Mọi trang: `key`, tiêu đề theo ngôn ngữ mặc định, `languages` đã có nội dung, `isVisible`, `updatedAt`. Không phân trang |
| GET | `/admin/pages/:key` | `isVisible` + nội dung của mọi ngôn ngữ |
| PUT | `/admin/pages/:key` | Body `{ isVisible, translations: [{ code, title, content }] }`. Lưu mọi tab trong một transaction. Ngôn ngữ mặc định: bắt buộc cả hai trường. Ngôn ngữ khác: có đủ cả hai hoặc trống cả hai (trống thì xóa dòng). Lỗi ghi field dạng `translations.en.title` để phase 4 đánh dấu tab có lỗi. Nội dung qua `sanitizeRichText` |

---

## 5. Seeders (B phụ trách, việc B1)

Theo requirements 6.6 và [sample-data.md](sample-data.md). Chạy bằng `npm run db:seed`, rollback bằng `npm run db:seed:undo`.

| Seeder | Nội dung |
| --- | --- |
| `01-roles` | 3 role `user`, `blog_owner`, `super_admin` |
| `02-languages` | `vi` (mặc định), `en` |
| `03-users` | 1 Super Admin, 2 Blog Owner, 1 User (tài khoản OAuth Github, `password_hash = NULL`). Mật khẩu chung `Password123` ghi trong README backend, băm lúc chạy seeder |
| `04-categories` | 5 danh mục, có tên `vi` và `en` (1 danh mục chỉ có tên `vi` để test việc dùng tên mặc định) |
| `05-posts` | ~30 bài: gốc `vi` và gốc `en`, một phần có bản dịch sang ngôn ngữ còn lại, có bản dịch `draft` và `archived`. Nội dung có đủ các định dạng của editor. Thumbnail copy từ `html/assets/img/` vào `uploads/images/` |
| `06-comments` | Bình luận và trả lời 1 cấp trên vài bản dịch, cả `vi` lẫn `en` |
| `08-pages` | `about`, `contact`, `privacy` có nội dung `vi` và `en` |

Seeder `07-ui-translations` đã bỏ ở 1.2. Chữ tĩnh nằm trong `html/i18n/vi.json`, `html/i18n/en.json`; `npm run i18n:extract` thêm key `data-i18n` mới vào các file này (giá trị `vi` lấy từ chữ trong HTML), `npm run i18n:check` báo key thiếu hoặc thừa.

Seeder hiệu năng riêng `npm run db:seed:perf` (C viết ở C3): sinh 10.000 bài để đo yêu cầu "dưới 500ms" ở requirements 6.2. Không chạy chung với seeder thường. Chạy trên database ở `DB_NAME` của `backend/.env`, sau `npm run db:seed`. Khi server đang chạy: `npm run perf:measure` đo 4 API danh sách của C3 (xóa cache trước mỗi lần gọi), `npm run perf:cache` kiểm tra cache bị xóa sau khi sửa bài và danh mục. Báo cáo JSON ghi vào `backend/reports/` (không commit).

---

## 6. Kiểm thử

### 6.1. Unit test (tầng service)

- File `*.service.spec.ts` nằm cạnh service. Mock model Sequelize, `CacheService`, `RedisService`, `MailService`.
- Mỗi ràng buộc trong requirements có ít nhất một test. Ví dụ: slug trùng thêm `-2`; không xóa được bản gốc; ghi `published_at` chỉ lần đầu; không hạ quyền Super Admin cuối cùng; trả lời bình luận chỉ 1 cấp; rate limit lần sai thứ 6 bị 429.
- Độ phủ tối thiểu 70% với `src/**/*.service.ts` (cấu hình `collectCoverageFrom` và `coverageThreshold` trong Jest để `npm run test:cov` báo lỗi nếu thấp hơn).

### 6.2. Integration test (Supertest)

- Chạy với database `blog_test` và Redis db 1 trong `docker-compose`. Trước mỗi file test: chạy migrations, nạp dữ liệu nhỏ riêng cho test (không dùng seeder demo), xóa sạch Redis db 1.
- Mỗi module một file `test/<module>.e2e-spec.ts`. Ít nhất kiểm tra: đường thành công, lỗi validate (đúng format `errors[]`), 401 khi không có token, 403 khi sai role hoặc không phải chủ bài, 404, 409.
- Một file `test/response-format.e2e-spec.ts` kiểm tra format 6.4 cho một API thành công, một API phân trang và một API lỗi của mỗi module.
- Gửi email: dùng mock `MailService`, kiểm tra có gọi gửi và link chứa token.

### 6.3. Postman

- `docs/postman/blog-api.postman_collection.json`: mỗi module một folder, đặt tên request kèm mã UC, ví dụ `UC02 - Đăng nhập`.
- `docs/postman/local.postman_environment.json`: `baseUrl`, `lang`, `accessToken`, `refreshToken`, `adminAccessToken`, `ownerAccessToken`. Không chứa mật khẩu thật.
- Folder `00 - Auth` chạy đầu tiên, có script lưu token vào biến môi trường. Mọi request khác dùng `Bearer {{accessToken}}` và gửi `Accept-Language: {{lang}}`.
- Mỗi request có test script kiểm tra mã HTTP và `success`.
- Chạy cả collection bằng Postman CLI, với backend ở chế độ test trên `blog_test` vừa dựng lại (mục 6.4), không chạy với backend dev:

  ```bash
  postman collection run docs/postman/blog-api.postman_collection.json -e docs/postman/local.postman_environment.json
  ```

- Mỗi người thêm request cho API của mình trong cùng PR với API đó. Để tránh conflict file JSON: chỉ sửa folder của module mình, export lại cả collection rồi commit; ai merge sau thì rebase và export lại.

### 6.4. Database cho test

Mọi loại test tự động chỉ chạy trên database `blog_test` và Redis db 1, **không chạy trên `blog_dev`**. `blog_dev` để xem giao diện và làm demo: mỗi lần chạy, test tạo thêm tài khoản `e2e-*`, `postman-*` và bài "E2E ...", và chúng sẽ hiện ngay trên trang chủ.

| Test | Database |
| --- | --- |
| `npm run test:e2e` (backend) | Tự dùng `blog_test`: `test/helpers/setup-env.ts` đặt `NODE_ENV=test`. Không cần làm gì thêm |
| `npm run e2e`, `npm run e2e:screens` (Playwright, `frontend/`), `postman collection run` | Gọi API qua HTTP nên ghi vào database của backend đang chạy. Phải bật backend ở chế độ test theo các bước dưới đây |

Các bước cho Playwright và Postman (chạy trong `backend/`):

1. Tắt backend dev (Ctrl+C ở terminal `npm run start:dev` hoặc `npm run dev`). Backend test dùng cùng cổng 3000 để proxy của `ng serve` và `baseUrl` của Postman không phải đổi.
2. Dựng lại `blog_test` từ seed. Bước này xóa sạch dữ liệu test cũ, kể cả dữ liệu do `npm run test:e2e` để lại:

   ```bash
   docker exec blog-mysql mysql -ublog -pblog -e "DROP DATABASE IF EXISTS blog_test; CREATE DATABASE blog_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
   docker exec blog-redis redis-cli -n 1 FLUSHDB
   npm run db:test:migrate
   ```

   Sau đó nạp seed vào `blog_test`, ảnh mẫu chép vào `uploads/test/`:

   ```bash
   # Git Bash
   UPLOAD_DIR=uploads/test npm run db:seed -- --env test
   ```

   ```powershell
   # PowerShell
   $env:UPLOAD_DIR='uploads/test'; npm run db:seed -- --env test
   ```

   Phải xóa cả database chứ không dùng `db:seed:undo`: `npm run test:e2e` `TRUNCATE` các bảng nhưng giữ bảng `sequelize_data`, nên seeder tưởng đã chạy rồi và bỏ qua.

3. Bật backend ở chế độ test: `NODE_ENV=test` chọn `DB_TEST_NAME` (`blog_test`) và `REDIS_TEST_DB` (db 1) (`src/config/configuration.ts`). `UPLOAD_DIR=uploads/test` để ảnh test upload lên không lẫn vào `uploads/` của dev (`uploads/*` đã có trong `.gitignore`).

   ```bash
   # Git Bash
   NODE_ENV=test UPLOAD_DIR=uploads/test npm run start:dev
   ```

   ```powershell
   # PowerShell
   $env:NODE_ENV='test'; $env:UPLOAD_DIR='uploads/test'; npm run start:dev
   ```

4. Chạy `npm run e2e` / `npm run e2e:screens` trong `frontend/`, hoặc `postman collection run` ở gốc repo.
5. Xong thì Ctrl+C. Trên PowerShell, biến môi trường vẫn còn trong terminal đó: đóng terminal, hoặc chạy `Remove-Item Env:NODE_ENV, Env:UPLOAD_DIR` trước khi bật lại backend dev. Nếu không, `npm run start:dev` vẫn chạy trên `blog_test`.

Lưu ý:

- Không chạy `npm run test:e2e` cùng lúc với Playwright hoặc Postman: suite backend `TRUNCATE` `blog_test` và xóa Redis db 1 trước mỗi file. Chạy xong `test:e2e` thì làm lại bước 2 trước khi chạy Playwright.
- Kiểm tra nhanh backend đang chạy trên database nào: `docker exec blog-mysql mysql -ublog -pblog blog_test -e "SELECT COUNT(*) FROM users"`. Số tài khoản phải tăng sau khi Playwright chạy.
- Lỡ chạy test với backend dev thì dọn `blog_dev`: xóa bài của tài khoản `e2e-%@blog.local`, rồi xóa tài khoản `e2e-%@blog.local`, `postman-%@test.local` (bản dịch bài xóa theo `ON DELETE CASCADE`), rồi xóa Redis `cache:posts:*`, `cache:categories:*`. Ảnh upload của các tài khoản đó vẫn nằm trong `uploads/`.

---

## 7. Quy ước code

### 7.1. Đặt tên

- Route dạng kebab-case, danh từ số nhiều: `/admin/categories`, `/post-translations/:id/comments`.
- JSON dạng camelCase (`fullName`, `publishedAt`). Model map sang cột snake_case bằng `underscored: true`.
- Ngôn ngữ trong route và body dùng `code` (`vi`, `en`), không dùng `id`. Phase 4 chỉ cần biết mã ngôn ngữ.
- Ngày giờ trả theo ISO 8601 UTC (`2026-09-01T01:00:00.000Z`). Sequelize đặt `timezone: '+00:00'`.

### 7.2. Controller, service, DTO

- Controller chỉ nhận request, gọi service và đặt `@ResponseMessage`. Không truy vấn database trong controller.
- Thao tác ghi nhiều bảng chạy trong `sequelize.transaction()`: tạo bài + bản gốc, đổi ngôn ngữ mặc định, lưu trang tĩnh.
- Mỗi DTO có message lỗi tiếng Việt cho từng ràng buộc. Câu chữ lấy theo `invalid-feedback` của màn HTML tương ứng để phase 4 hiện giống phase 2.
- Không trả model thô: `password_hash` và các cột nội bộ không bao giờ có trong response. Dùng hàm map hoặc `ClassSerializerInterceptor` + `@Exclude`.
- Truy vấn danh sách không có N+1: dùng `include` hoặc truy vấn gộp, kiểm tra bằng log SQL khi dev.

### 7.3. Biến môi trường

`.env.example` gồm: `NODE_ENV`, `PORT`, `HOST`, `FRONTEND_URL`, `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `REDIS_HOST`, `REDIS_PORT`, `REDIS_PASSWORD`, `REDIS_DB`, `JWT_ACCESS_SECRET`, `JWT_ACCESS_TTL`, `JWT_REFRESH_SECRET`, `JWT_REFRESH_TTL`, `MAIL_HOST`, `MAIL_PORT`, `MAIL_USER`, `MAIL_PASSWORD`, `MAIL_FROM`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_CALLBACK_URL`, `UPLOAD_DIR`, `UPLOAD_MAX_SIZE`, `SEED_DEMO`, `SEED_DEMO_PASSWORD` (hai biến cuối chỉ seeder đọc, khi `NODE_ENV=production`). Ứng dụng validate biến lúc khởi động, thiếu biến thì dừng và báo tên biến.

### 7.4. Git

- Nhánh `feature/be-<phần>` tạo từ `dev`, ví dụ `feature/be-starter`, `feature/be-auth`, `feature/be-categories`.
- Commit theo Conventional Commits với scope `api`: `feat(api): add category endpoints`, `test(api): cover post translation rules`.
- Merge vào `dev` qua PR, review theo requirements 1.4. Sửa `src/common/`, `src/infra/`, `database/migrations/` thì A phải duyệt.
- Trước khi tạo PR: `npm run lint`, `npm run test`, `npm run test:e2e` đều qua; Swagger có route mới; Postman có request mới. Mô tả PR ghi danh sách route và kết quả `test:cov` của module.
- Cuối phase merge `dev` vào `master`. Requirements 6.5 ghi `main`, nhưng repo dùng `master` (Q5, mục 10).

---

## 8. Thứ tự làm

Cách đọc các bảng trong mục này:

- Mỗi việc (A1, B1...) là một nhánh và một PR. Mỗi người làm theo thứ tự số trong bảng của mình (mục 8.3).
- Trạng thái ghi ngay sau mã việc: (**đã xong**) là đã merge vào `dev`; (**đang làm**) là đã có nhánh nhưng chưa merge; không ghi là chưa bắt đầu. PR nào thì sửa trạng thái dòng của việc đó ngay trong PR, như phase 2.
- Cột "Chờ" ghi việc phải **merge** xong thì mới bắt đầu được (có nhánh hay đang review chưa tính).
- Đến lượt mà việc phải chờ chưa merge thì làm trước việc tiếp theo không phải chờ, rồi quay lại sau.

### 8.1. Tỉ lệ phân công

| Người | Khối lượng | Phần việc |
| --- | --- | --- |
| A | ~50% | Khung backend, xác thực (UC01-UC04), quản lý bài viết (UC13), chi tiết bài (UC06), tìm kiếm (UC19), hồ sơ cá nhân (UC12), OAuth (UC20), hoàn thiện cuối phase |
| B | ~35% | Seeders, ngôn ngữ (UC16), danh mục (UC15), bình luận (UC08), người dùng (UC14), trang tĩnh (UC11, UC18) |
| C | ~15% | Chạy thử migrate/seed/rollback, trang chủ (UC05), bài theo danh mục (UC07), kiểm tra tổng và đo hiệu năng |

So với bản 1.0 (A ~45%, B ~40%), hồ sơ cá nhân UC12 chuyển từ B sang A (việc A6). UC12 dùng lại nhiều phần của A: upload ảnh (A1), đổi mật khẩu theo ràng buộc UC01 (A2), `hasPassword` cho tài khoản OAuth (A7). A1, A2 đã merge ngày 26/10, sớm hơn lịch 3 ngày, nên A còn thời gian nhận thêm.

Tỉ lệ này chỉ áp dụng cho phase 3. Requirements mục 1.4 (tỉ lệ chung của dự án) giữ nguyên.

### 8.2. Thứ tự chung theo đợt

Gộp cột "Chờ" của cả ba người. Việc trong cùng một đợt làm song song được; một việc bắt đầu được ngay khi các việc nó chờ đã merge, không phải đợi cả đợt trước xong. Cột "Mở đường cho" cho biết việc nào đang chặn người khác, nên ưu tiên review và merge sớm.

| Đợt | Việc | Bắt đầu được khi | Mở đường cho |
| --- | --- | --- | --- |
| 1 | A1 (**đã xong**) | Ngay từ đầu | Mọi việc còn lại |
| 2 | A2 (**đã xong**), A3 (**đã xong**), B1 (**đã xong**), B2 (**đã xong**), B3 (**đã xong**), B6 (**đã xong**) | A1 đã merge | A2 → A6, A7, B5. A3 → A4, A5. B1 → B4, C1. B3 → C2. B6 → C3 |
| 3 | A4 (**đã xong**), A5 (**đã xong**), A6 (**đã xong**), A7 (**đã xong**), B4 (**đã xong**), B5 (**đã xong**), C1 (**đã xong**) | A4, A5 chờ A3. A6, A7, B5 chờ A2. B4, C1 chờ B1 | A4 → C3. C1 → C2 |
| 4 | C2 (**đã xong**) | B3 và C1 đã merge | |
| 5 | C3 (**đã xong**) | A4 và B6 đã merge. Nên đợi mọi việc Must khác merge để kiểm tra một lần | A8, các PR sửa lỗi của A và B |
| 6 | A8 | C3 đã merge | Kết thúc phase: merge `dev` → `master` |

Cập nhật 05/11: B1 đã merge nên B4 và C1 bắt đầu được.

Cập nhật 14/11: A3 đã merge xong (PR bản dịch #48, #49 ngày 07/11, #50 ngày 11/11) nên A4, A5 bắt đầu được. Việc đang chặn nhiều người nhất là **A4** (chặn C3) và **B3** (chặn C2).

Cập nhật 15/11: A4 xong, C3 chỉ còn chờ B6. Việc đang chặn nhiều người nhất là **B3** (chặn C2) và **B6** (chặn C3).

Cập nhật 16/11: B3 xong nên C2 bắt đầu được. Việc đang chặn nhiều người nhất còn **B6** (chặn C3).

Cập nhật 17/11: A5 xong. Việc đang chặn nhiều người nhất vẫn là **B6** (chặn C3).

Cập nhật 20/11: C2 xong, C chỉ còn C3. Việc đang chặn nhiều người nhất vẫn là **B6** (chặn C3).

Cập nhật 21/11: A6 xong. Việc đang chặn nhiều người nhất vẫn là **B6** (chặn C3).

Cập nhật 22/11: theo góp ý của mentor, bỏ UC17 (requirements 2.2, D5). Xóa module `ui-translations` (phần B2), bảng `ui_translations`, seeder `07-ui-translations`; chữ tĩnh chuyển sang `html/i18n/*.json`. Không ảnh hưởng việc nào đang làm.

Cập nhật 24/11: ghi lại trạng thái B4 (đã merge ngày 21/11, PR #59) và A5 ở bảng đợt. Việc chưa xong: A7, B5, B6, C3, A8. Việc đang chặn nhiều người nhất vẫn là **B6** (chặn C3, qua đó chặn A8).

Cập nhật 26/11: A7 xong (GitHub PR #65 merge 25/11, Google PR #67 merge 26/11), B5 xong (PR #64 merge 25/11; folder Postman `12 - Admin Users` bổ sung sau). Việc chưa xong: B6, C3, A8. B6 chưa có nhánh, vẫn là việc đang chặn nhiều người nhất (chặn C3, qua đó chặn A8); đã quá mốc 09/11 ở mục 8.4 nên A có thể nhận B6.

Cập nhật 28/11: B6 xong (PR #72 merge 28/11, làm lại PR #71 trên `dev` mới nhất) nên C3 bắt đầu được. Việc chưa xong: C3, A8. Việc đang chặn nhiều người nhất là **C3** (chặn A8).

Cập nhật 05/12: C3 xong (kiểm tra tổng, đo hiệu năng với 10.000 bài, kiểm tra cache invalidation) nên A8 bắt đầu được. Việc chưa xong: A8.

### 8.3. Việc của từng người

#### A

| # | Việc | Chờ | Ghi chú |
| --- | --- | --- | --- |
| A1 (**đã xong**) | Khung backend: `docker-compose.yml`, project NestJS, config 3 môi trường, migrations đủ 12 bảng (gồm FULLTEXT `ngram`), model; mọi phần ở mục 3 (response, exception filter, guard, language middleware, phân trang, Redis + cache, throttler, upload, lọc HTML, slug, Swagger, helmet, CORS); Jest + helper test (`tokenFor(role)`); khung Postman collection. Module mẫu `languages` (chỉ `GET /languages`) để B, C copy | | **Merge sớm** (mục tiêu 28/10) vì mọi việc khác cần. Module mẫu có đủ controller, service, DTO, test unit và e2e |
| A2 (**đã xong**) | Auth UC01-UC04: register, login + rate limit, refresh xoay vòng, logout, forgot/reset password + email, `/auth/me` | A1 | Merge sớm để Postman có token thật |
| A3 (**đã xong**: PR bài + bản gốc merge 02/11, PR bản dịch merge 07/11 và 11/11) | Quản lý bài viết UC13 (mục 4.5), xóa cache bài viết | A1 | Phần lớn nhất của phase. Tách 2 PR: bài + bản gốc, rồi bản dịch. Test e2e dùng dữ liệu riêng nên không phải chờ B1; B1 chỉ cần khi thử bằng Postman |
| A4 (**đã xong**) | Chi tiết bài UC06: `/posts/:slug`, `/related`, tăng lượt xem | A3 | `/related` trả 404 khi slug không có ở ngôn ngữ đang chọn, giống `/posts/:slug` |
| A5 (**đã xong**) | Tìm kiếm UC19 (Should) | A3 | Test với cả từ khóa tiếng Việt có dấu |
| A6 (**đã xong**) | Hồ sơ cá nhân UC12 (Should, mục 4.4) | A2 | Chuyển từ B sang ở bản 1.1. Avatar dùng lại `UploadModule` |
| A7 (**đã xong**: GitHub PR #65 merge 25/11, Google PR #67 merge 26/11) | OAuth UC20 Google, Github (Should) | A2 | Cần đăng ký app OAuth (requirements mục 9) trước ngày làm |
| A8 | Duyệt lỗi C báo ở C3 thuộc phần nền, hoàn thiện Swagger, kiểm tra độ phủ chung, merge `dev` → `master` | C3 | |

#### B

| # | Việc | Chờ | Ghi chú |
| --- | --- | --- | --- |
| B1 (**đã xong**) | Seeders (mục 5), script `extract-i18n.mjs` | A1 | **Merge sớm** vì A3, C1 cần dữ liệu |
| B2 (**đã xong**) | Ngôn ngữ UC16 (admin, mở rộng module mẫu) + bản dịch giao diện UC17 (admin + `GET /ui-translations/:code`) | A1 | UC17 bỏ ở 1.2 (requirements 2.2): đã xóa module `ui-translations` |
| B3 (**đã xong**) | Danh mục UC15 (admin) | A1 | Tạo module `categories`. C2 thêm route public vào đây |
| B4 (**đã xong**) | Bình luận UC08 | A1, B1 | Quyền xóa cần biết tác giả bài qua `post_translations → posts.user_id` |
| B5 (**đã xong**: PR #64 merge 25/11) | Người dùng UC14 | A2 | Thu hồi refresh token dùng hàm của A2 |
| B6 (**đã xong**: PR #72 merge 28/11) | Trang tĩnh UC11 + UC18 | A1 | |

#### C

| # | Việc | Chờ | Ghi chú |
| --- | --- | --- | --- |
| C1 (**đã xong**) | Chạy thử migrate, seed, rollback trên database trống (việc còn lại của phase 1), báo lỗi cho A và B. Sau đó làm `GET /posts`, `GET /posts/popular` (UC05) có cache | A1, B1 | Copy cách làm của module mẫu. Gặp chỗ chưa rõ thì hỏi A trước khi làm |
| C2 (**đã xong**) | `GET /categories`, `/categories/:slug`, `/categories/:slug/posts` (UC07) có cache | B3, C1 | Dùng lại hàm truy vấn thẻ bài của C1 |
| C3 (**đã xong**) | Kiểm tra tổng: chạy cả Postman collection bằng Postman CLI trên dữ liệu vừa seed; đối chiếu từng API với format 6.4 và bảng mục 4; viết `db:seed:perf` và đo `GET /posts`, `/categories/:slug/posts`, `/search`, `/admin/posts` với 10.000 bài; ghi lỗi thành danh sách, lỗi trong một module chuyển người làm module đó, lỗi phần nền chuyển A | A4, B6 | Làm sau cùng. Ghi danh sách lỗi và số đo thời gian vào mô tả PR |

Hướng dẫn từng bước (cài máy, chạy backend, quy trình làm một module, test, Postman, Git): [phase-3-huong-dan.md](phase-3-huong-dan.md).

### 8.4. Lịch dự kiến

| Ngày | A | B | C |
| --- | --- | --- | --- |
| 26/10 | A1, A2 (đã merge) | B5 phase 2 (đã xong), review A2 | C3 phase 2 |
| 27/10 - 28/10 | A3 (bài + bản gốc) | B1 | C3 phase 2 |
| 29/10 - 30/10 | A3 (bản dịch) | B2 | C1 (chạy thử migrate/seed) |
| 02/11 - 03/11 | A4 | B3 | C1 (`/posts`) |
| 04/11 - 05/11 | A5, A6 | B4 | C1, C2 |
| 06/11 | A7 | B5 | C2 |
| 09/11 - 10/11 | Dự phòng, review, sửa lỗi C3 phần nền | B6, sửa lỗi C3 | C3 |
| 11/11 | A8 | Sửa lỗi C3 | Chạy lại Postman CLI sau khi sửa |

Nếu đến 05/11 mà A3 hoặc A4 chưa merge thì lùi A5, A6, A7 (Should) sang đầu phase 4 và dành thời gian cho Must. B6 là việc Must cuối của B: nếu đến 09/11 B còn chậm thì A nhận B6 trong 2 ngày dự phòng.

---

## 9. Điều kiện hoàn thành

Phase 3 kết thúc khi đạt hết các mục sau (mở rộng từ requirements mục 1.5):

**Đủ API**

- [ ] Có đủ API ở mục 4 cho mọi use case Must: UC01-UC09, UC11, UC13-UC18.
- [ ] Mỗi trạng thái bắt buộc của các màn ở phase 2 (danh sách ở phase 2 doc mục 5) có API hoặc mã lỗi tương ứng.
- [ ] Chạy migrate, seed, rollback trên database trống không lỗi.

**Chuẩn API**

- [ ] Mọi response đúng format requirements 6.4 (thành công, phân trang, lỗi), đúng mã HTTP.
- [ ] Lỗi validate có `field` khớp tên field trong request.
- [ ] Mọi API danh sách có phân trang, `limit` tối đa 50.
- [ ] Swagger tại `/api-docs` có đủ mọi route, có mô tả lỗi, gọi thử được bằng Authorize.
- [ ] Postman collection có đủ mọi route, `postman collection run` qua hết trên `blog_test` vừa dựng lại (mục 6.4).

**Bảo mật**

- [ ] Mỗi route admin trả 401 khi không có token và 403 khi sai role (có test e2e).
- [ ] Blog Owner không xem, sửa, xóa được bài của người khác (403).
- [ ] Gửi `<script>` và `onerror=` trong nội dung bài, trang tĩnh thì bị lọc; bình luận có thẻ HTML thì bị từ chối.
- [ ] Upload file `.php` đổi tên thành `.jpg`, hoặc file lớn hơn 2MB, bị từ chối.
- [ ] Đăng nhập sai lần thứ 6 trong 15 phút nhận 429.
- [ ] Khóa tài khoản thì refresh token cũ không dùng được; access token cũ bị chặn trong vòng 60 giây.
- [ ] Không có `password_hash` trong bất kỳ response nào. Không commit `.env`.

**Hiệu năng**

- [ ] Với 10.000 bài (`db:seed:perf`), các API danh sách ở C3 trả về dưới 500ms (đo lần gọi đầu, chưa có cache).
- [ ] Sửa bài, danh mục thì lần gọi danh sách tiếp theo thấy dữ liệu mới (cache đã xóa).

**Test và code**

- [ ] `npm run test`, `npm run test:e2e` qua hết. `npm run test:cov` đạt ≥ 70% ở tầng service.
- [ ] `npm run lint` không lỗi.
- [ ] Mọi PR đã được review theo requirements 1.4 và merge vào `dev`; `dev` đã merge vào `master`.

---

## 10. Các quyết định cần thống nhất

Cả nhóm chốt các mục này trước khi bắt đầu A1. Cột "Đề xuất" là phương án tài liệu này đang dùng.

| # | Vấn đề | Đề xuất | Lý do |
| --- | --- | --- | --- |
| Q1 | Refresh token gửi qua body hay cookie httpOnly? | Body + frontend lưu `localStorage` | Đúng với requirements UC04 ("xóa token đang lưu ở frontend"); không phải xử lý CSRF và cookie khi phase 5 truy cập bằng IP không có HTTPS. Đổi lại phải lọc XSS kỹ (mục 3.7) |
| Q2 | Message lỗi theo ngôn ngữ nào? | `message` tiếng Việt như ví dụ ở 6.4, thêm trường `code` vào response lỗi | Swagger và Postman dễ đọc; phase 4 hiện thông báo theo ngôn ngữ đang chọn bằng cách map `code` sang key `error.*` trong file dịch của frontend. Cần sửa requirements 6.4 để ghi thêm `code` |
| Q3 | Thumbnail upload cùng form bài viết hay upload riêng? | Upload riêng (`POST /uploads/images`), bài viết chỉ nhận đường dẫn | Editor cũng cần chèn ảnh (UC13, UC18), dùng chung một API; form bài viết vẫn là JSON |
| Q4 | Sửa tiêu đề thì có đổi slug không? | Có, sinh lại slug | Requirements ghi slug "tự sinh từ tiêu đề". Link cũ sẽ ra 404; giữ slug cũ hoặc redirect thì nằm ngoài phạm vi |
| Q5 | Nhánh chính tên `main` (requirements 6.5) hay `master`? | Giữ `master` + `dev` như phase 2, sửa requirements 6.5 | Repo và GitHub Pages đang chạy trên `master` |

---

## 11. Ngoài phạm vi phase 3

- Giao diện Angular và việc nối API vào giao diện (phase 4).
- Facebook OAuth (requirements UC20 ghi "làm nếu còn thời gian").
- Tham số `state` của OAuth (chống CSRF lúc đăng nhập: kẻ xấu đăng nhập nạn nhân vào tài khoản của kẻ xấu). `state: true` của passport cần session mà backend không dùng session; muốn làm thì viết state store bằng Redis.
- Dọn ảnh không còn dùng: ảnh trong nội dung bài, ảnh đã upload nhưng không lưu bài.
- Giữ slug cũ hoặc redirect khi đổi tiêu đề.
- Ghi log ra file, monitoring. Chỉ log ra console.
- Cấu hình production: PM2, Nginx, MySQL user riêng (phase 5). Phase 3 chỉ cần `.env.example` đủ biến.
- `trust proxy` theo vị trí của Nginx (phase 5). `app.setup.ts` đang đặt `'loopback'`: chỉ tin `X-Forwarded-For` khi request đến từ 127.0.0.1. Nginx chạy ở container hoặc máy khác thì `req.ip` luôn là IP của Nginx, khi đó lượt xem UC06 (`view:{translationId}:{ip}`) chỉ tính 1 lần / giờ / bản dịch cho cả trang, và rate limit đăng nhập (`auth:login-fail:{ip}:{email}`) dồn mọi người vào chung một IP. Phase 5 phải đặt `trust proxy` theo dải mạng của proxy.
- MySQL của server (phase 5) phải chạy với `ngram_token_size=2` và `innodb_ft_enable_stopword=OFF` như `docker-compose.yml`. Với parser `ngram`, MySQL bỏ khỏi FULLTEXT mọi token chứa stopword; danh sách mặc định có `a`, `i` và collation không phân biệt dấu nên mất mọi cụm có a, à, ậ, i, ì... (tìm "REST API", "lap trinh" không ra bài). Migration `20261117000001` đã dựng lại index không stopword, nhưng `TRUNCATE`, `OPTIMIZE TABLE` hoặc `ALTER` dựng lại bảng `post_translations` sẽ lấy theo cấu hình server.
- Các chức năng ở requirements mục 8.
