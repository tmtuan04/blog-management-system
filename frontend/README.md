# Frontend (Angular)

Giao diện người dùng và trang quản trị của blog, Angular 22 standalone. Quy ước đầy đủ ở [docs/phase-4-frontend.md](../docs/phase-4-frontend.md), từng bước làm một màn ở [docs/phase-4-huong-dan.md](../docs/phase-4-huong-dan.md).

## Chạy

Cần backend chạy song song (`docker compose up -d` ở gốc repo, rồi `npm run start:dev` trong `backend/`).

```bash
npm install
npm start          # http://localhost:4200, /api và /uploads chuyển sang localhost:3000 (proxy.conf.json)
```

| Lệnh                  | Làm gì                                                            |
| --------------------- | ----------------------------------------------------------------- |
| `npm start`           | Chạy dev, lưu file thì tự tải lại                                 |
| `npm run lint`        | ESLint + Prettier, tự sửa                                         |
| `npm run test`        | Unit test (Vitest)                                                |
| `npm run build`       | Build production, báo lỗi template và vượt budget                 |
| `npm run i18n:check`  | Kiểm tra `public/i18n/vi.json`, `en.json` với key dùng trong code |
| `npm run e2e`         | Test trình duyệt (Playwright), xem [e2e/README.md](e2e/README.md) |
| `npm run e2e:screens` | Chụp 360px / desktop, sáng / tối cho mô tả PR                     |

## Thư mục

| Thư mục             | Nội dung                                                                                                      |
| ------------------- | ------------------------------------------------------------------------------------------------------------- |
| `src/app/core/`     | Dùng một lần cho cả app, không có giao diện: gọi API, phiên đăng nhập, guard, đa ngôn ngữ, kiểu dữ liệu chung |
| `src/app/shared/`   | Component, pipe, form dùng ở nhiều màn                                                                        |
| `src/app/layouts/`  | 4 layout và menu tài khoản                                                                                    |
| `src/app/features/` | Màn hình theo khu vực, mỗi khu vực một thư mục                                                                |
| `src/styles/`       | SCSS chép từ `html/scss/`, sửa thì sửa cả hai nơi                                                             |
| `public/i18n/`      | File dịch chữ tĩnh, nguồn chuẩn của Angular                                                                   |

`core/`, `shared/`, `layouts/`, `src/styles/abstracts|themes|layouts` là phần nền: PR sửa vào cần người phụ trách khung (A) duyệt.

## Có sẵn để dùng

Đọc JSDoc ở đầu từng file để xem ví dụ đầy đủ.

### Gọi API, phiên, ngôn ngữ

| Thứ                | Cách dùng                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Gọi API            | Service viết `http.get<ApiResponse<T>>('/posts')` rồi `.pipe(unwrap())` hoặc `unwrapPage()` (`core/api`). Query string: `{ params: toParams(query) }` (`core/api`), tự bỏ giá trị `undefined`, `null`, `''`. Interceptor tự thêm `/api/v1`, token, `Accept-Language`, đổi lỗi thành `ApiError`                                                                                                                                    |
| Câu lỗi theo mã    | `errorKey(err.code)` → `error.<code>` (`core/i18n/error-key.ts`)                                                                                                                                                                                                                                                                                                                                                                  |
| Phiên đăng nhập    | `AuthService`: `user`, `isLoggedIn`, `role`, `canWrite`, `isSuperAdmin`, `login()`, `logout()`, `updateUser()`                                                                                                                                                                                                                                                                                                                    |
| Guard              | `authGuard`, `guestGuard`, `roleGuard` + `data: { roles: ['super_admin'] }` (`core/auth`)                                                                                                                                                                                                                                                                                                                                         |
| Ngôn ngữ           | `LanguageService`: `current`, `languages`, `defaultLanguage`, `use(code)`, `reload()`. Màn có dữ liệu theo ngôn ngữ: `toObservable(language.current)` + `switchMap`                                                                                                                                                                                                                                                               |
| Tiêu đề tab        | Route khai báo `title: 'key.dich'`; tiêu đề theo dữ liệu thì `inject(PageTitle).set(post.title)`                                                                                                                                                                                                                                                                                                                                  |
| Thông báo          | `ToastService`: `success(key, params?)`, `error(key, params?)`. Hiện ở góc phải trên, tự ẩn sau 5 giây (chuột hoặc focus ở trên toast thì dừng đếm), cùng một thông báo không hiện trùng mà đếm lại giờ. `<app-toast />` đã đặt sẵn trong `AppComponent`                                                                                                                                                                          |
| Upload ảnh         | `UploadService.uploadImage(file)` (`core/upload`): phát `{ type: 'progress', percent }` rồi `{ type: 'done', image: { path, url } }`, không toast lỗi. Kiểm tra trước khi gửi: `checkImageFile(file)` trả `'type'`, `'size'` hoặc `null` (jpg, png, webp, tối đa 2MB); `IMAGE_ACCEPT` cho thuộc tính `accept`. Câu lỗi: `imageFileError(problem, file, language.uiLang())`, `imageUploadFailure(err, file)` trả `{ key, params }` |
| Sáng/tối           | `ThemeService`: `theme`, `isDark`, `toggle()`, `set(theme)` (`core/theme`). Nút `<app-theme-toggle />`, biến thể công tắc `<app-theme-toggle variant="switch" />`                                                                                                                                                                                                                                                                 |
| Kiểu dữ liệu chung | `AuthUser`, `Language`, `PostCard` (`core/models`), `PageMeta`, `Paginated<T>`, `ApiError` (`core/api`)                                                                                                                                                                                                                                                                                                                           |

### Layout và route

| Thứ                                            | Cách dùng                                                                                                       |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Route                                          | Thêm route con vào đúng nhóm layout trong `app.routes.ts` (comment trong file ghi route nào của ai)             |
| `public-layout`, `auth-layout`, `admin-layout` | Gắn trên route. Màn con tự dựng phần thân: `.site-body` / `main.admin-content` / `.auth-card` (docs mục 3.6)    |
| `<app-editor-layout>`                          | Màn soạn bài tự bọc nội dung; gắn `editorStatus` lên trạng thái, `editorActions` lên nút để chèn vào thanh trên |
| `<app-error-page [code]="404" />`              | Màn 404 / 403 tại chỗ khi API trả lỗi lúc mở màn, URL giữ nguyên                                                |

### Component, pipe

| Thứ                                                                                 | Cách dùng                                                                                                 |
| ----------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `<app-post-card [post]="post" variant="default\|grid\|compact" />`                  | Thẻ bài viết. Đang tải: `<app-post-card-skeleton [count]="10" />`                                         |
| `<app-pagination [meta]="meta()" />`                                                | Phân trang qua `?page=` trên URL, giữ bộ lọc khác. `(pageChange)` khi cần làm thêm gì lúc bấm             |
| `<app-empty-state icon="bi-translate" title="key" text="key">nút</app-empty-state>` | Trạng thái rỗng                                                                                           |
| `ConfirmService.open({ title, message, subject, action })`                          | Hộp xác nhận, trả `Promise<boolean>`. Có `action` thì nút có spinner đến khi xong, lỗi 4xx hiện trong hộp |
| `<app-avatar [name]="..." [src]="..." size="sm\|md\|lg\|xl" decorative />`          | Ảnh đại diện, chưa có ảnh thì chữ cái đầu                                                                 |
| `<app-language-switcher />`                                                         | Bộ chọn ngôn ngữ trên header (khung; C4 làm hành vi)                                                      |
| `uploadUrl`                                                                         | `uploads/images/a.webp` → `/uploads/images/a.webp`; giữ nguyên URL đầy đủ                                 |
| `localDate`                                                                         | Ngày theo ngôn ngữ đang chọn: `{{ post.publishedAt \| localDate }}`, `\| localDate: 'datetime'`           |

### Màn danh sách public

Màn mẫu: trang chủ `/` (`features/home/`). Trang danh mục `/categories/:slug` (`features/categories/`, C3) làm theo cùng cách, thêm 404 tại chỗ và đổi slug khi đổi ngôn ngữ như chi tiết bài (A3); tìm kiếm (A7) làm theo trang chủ.

| Thứ             | Cách làm trong màn mẫu                                                                                                                                   |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Trang trên URL  | `pageFromParam(params.get('page'))` (`home-page.component.ts`, giá trị sai về 1); `combineLatest([page$, toObservable(language.current)])` + `switchMap` |
| Vượt trang cuối | Danh sách rỗng mà `meta.totalPages > 0` thì `router.navigate` về trang cuối với `replaceUrl: true`                                                       |
| Trạng thái      | `<app-post-card-skeleton>` khi tải; rỗng thì `app-empty-state` "Chưa có bài viết ở ngôn ngữ này"; lỗi 5xx không hiện gì (toast do interceptor)           |
| Sidebar         | "Đọc nhiều nhất" (`post-card` `variant="compact"`) và "Danh mục" có số bài; chỉ hiện từ lg như phase 2                                                   |
| Test            | Unit `home-page.component.spec.ts` (`RouterTestingHarness` + `HttpTestingController`), e2e `e2e/home.e2e.ts`                                             |

### Màn danh sách admin

Màn mẫu danh sách: [features/admin/posts/](src/app/features/admin/posts/) (`/admin/posts`, UC13). Màn danh sách admin khác (B2, B3, B4) copy theo cách làm ở đó:

| Thứ                    | Cách làm trong màn mẫu                                                                                                                                                                                                                     |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Bộ lọc, trang trên URL | Query string là nguồn duy nhất: `queryFromParams(params)` (`admin-posts.query.ts`, bỏ giá trị sai) rồi `switchMap` gọi API; thao tác chỉ `router.navigate([], { queryParams, queryParamsHandling: 'merge' })`, đổi bộ lọc thì `page: null` |
| Ô tìm                  | `Subject` + `debounceTime(300)`, Enter áp dụng ngay; ô theo URL khi Back bằng `linkedSignal`                                                                                                                                               |
| Trạng thái             | Skeleton `placeholder-glow` khi tải; rỗng thật và "lọc không ra" là hai `app-empty-state` khác nhau; lỗi 5xx không hiện cả hai (toast do interceptor)                                                                                      |
| Xóa                    | `ConfirmService.open({ ..., action })`, xong thì `toast.success()` và `reload$.next()` tải lại trang hiện tại; trang trống thì lùi một trang (`isPastLastPage`)                                                                            |
| Test                   | Unit `admin-posts-page.component.spec.ts` (`RouterTestingHarness` + `HttpTestingController`), e2e `e2e/admin-posts.e2e.ts`                                                                                                                 |

### Form (`shared/forms`)

Màn mẫu form: [features/auth/login/](src/app/features/auth/login/) (validate, lỗi server, thông báo theo `code`, 429, loading, `returnUrl`). Màn có form khác copy theo cách làm ở đó.

| Thứ                                                                                                                                                                  | Cách dùng                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `AppValidators`                                                                                                                                                      | `required` (trim), `email`, `password` (8-72, có chữ và số), `length(min, max)`, `matchField('password')`. Giống DTO backend                                                                                                                                                                                                                                                                                                                                                                                             |
| `appInvalid`                                                                                                                                                         | Gắn lên ô có `formControlName`: `.is-invalid`, `aria-invalid` khi ô đã chạm mà sai                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `<app-field-error [control]="form.controls.email" [messages]="{ length: 'key' }" />`                                                                                 | Câu lỗi dưới ô (`validation.*`, lỗi server)                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `revealErrors(form, formEl)`                                                                                                                                         | Bấm gửi khi form sai: hiện mọi lỗi, focus ô lỗi đầu tiên; trả `true` nếu hợp lệ                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `setServerErrors(form, err, { keys })`                                                                                                                               | Lỗi 400 của backend dưới đúng ô, kể cả field lồng nhau (`translations.en.title`); trả `unmatched` để hiện thông báo chung                                                                                                                                                                                                                                                                                                                                                                                                |
| `<button type="submit" class="btn btn-primary" appSubmitButton [loading]="saving()">`                                                                                | Nút gửi có spinner, khóa khi đang gửi; `loadingText="auth.logging_in"` để đổi chữ                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `<app-rich-text-editor #editor formControlName="content" describedBy="contentError" />`                                                                              | Ô soạn rich text (Tiptap), chỉ cho định dạng backend giữ lại, upload ảnh ngay trong ô. Không cần `appInvalid`; giá trị rỗng là `''`. Khóa nút lưu khi `editor.uploading()`. Đổi chữ gợi ý: `placeholder="key"` (docs mục 3.8)                                                                                                                                                                                                                                                                                            |
| `<app-thumb-upload #thumb formControlName="thumbnail" labelledBy="labelId" />`                                                                                       | Ô ảnh thumbnail: khung kéo thả hoặc ảnh xem trước (khung 3:2) + Đổi ảnh / Cắt lại / Xóa ảnh. Chọn ảnh thì mở hộp cắt ảnh 3:2, bấm "Dùng ảnh này" là upload ảnh đã cắt (rộng tối đa 1600px), hủy thì giữ ảnh cũ; "Cắt lại" lấy ảnh đang dùng về (`UploadService.loadImage`) rồi mở cùng hộp, ảnh cắt được upload thành file mới; giá trị là đường dẫn `uploads/images/...`, `null` khi không có ảnh. Lỗi chọn/tải ảnh hiện dưới khung; lỗi backend của field dùng `app-field-error`. Khóa nút lưu khi `thumb.uploading()` |
| `ImageCropService.crop(file)`                                                                                                                                        | Mở hộp cắt ảnh 3:2 (`ImageCropDialogComponent`, `.image-crop` với `<image-cropper>` của `ngx-image-cropper`), trả `{ status: 'cropped', file }` (cùng tên, cùng định dạng, rộng tối đa 1600px), `'cancelled'` hoặc `'unreadable'` (file hỏng). Test thay service này thay vì mở hộp thật                                                                                                                                                                                                                                 |
| `staticFile()` (`core/api`)                                                                                                                                          | `HttpContext` cho request tới file tĩnh của backend (`/uploads/...`): `apiUrlInterceptor` không thêm `/api/v1`. Không thêm `/uploads/` vào danh sách prefix tĩnh vì `POST /uploads/images` là route API                                                                                                                                                                                                                                                                                                                  |
| `<app-multi-select formControlName="codes" [options]="[{ value, label }]" labelledBy="labelId" placeholder="key" searchLabel="key" noMatch="key" countUnit="key" />` | Ô chọn nhiều dạng dropdown có ô tìm (bỏ dấu), "Chọn tất cả", chip + "+N", "Tất cả (N ...)" khi chọn hết. Giá trị là mảng `value` theo thứ tự `options`. Tối đa chip: `[maxChips]` (mặc định 3)                                                                                                                                                                                                                                                                                                                           |

### Thêm component dùng chung

Đặt trong `shared/components/<tên>/`, viết JSDoc có ví dụ, thêm một dòng vào bảng trên. Class SCSS mới dùng ở nhiều màn thì thêm vào `src/styles/components/` và cả `html/scss/components/`.
