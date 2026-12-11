---
name: pr-ready
description: Kiểm tra nhánh hiện tại trước khi tạo PR vào dev - chạy lint, unit test, e2e, độ phủ, i18n, build CSS, check-links, build Angular tùy phần đã sửa (backend, html, frontend), soát changelog và Postman, rồi soạn mô tả PR theo checklist của dự án. Dùng khi người dùng nói "chuẩn bị PR", "kiểm tra trước khi tạo PR", "xong chưa".
---

# Kiểm tra trước khi tạo PR

Skill này chỉ kiểm tra và soạn mô tả. Không commit, không push, không tạo PR trừ khi người dùng yêu cầu.

## 1. Xác định phạm vi

```bash
git status --short
git diff --name-only dev...HEAD
```

Từ danh sách file, xác định PR đụng `backend/`, `html/`, `frontend/` (một hay nhiều phần), và chỉ chạy phần kiểm tra tương ứng. Ghi nhận ngay nếu có file không nên commit (`.env`, `uploads/`, `coverage/`, `dist/`, `.angular/`), nhánh chưa có thay đổi mới nhất của `dev`, hoặc tên nhánh không theo `feature/be-|html-|fe-<phần>`.

## 2. Backend (khi có file trong `backend/`)

Chạy trong `backend/`, theo thứ tự, dừng lại báo khi một bước lỗi:

```bash
npm run lint
npm run test
npm run test:cov
npm run test:e2e
```

- `lint` tự sửa file: sau khi chạy xem `git status` có gì đổi thêm không.
- `test:e2e` cần Docker. `docker compose ps` cho thấy MySQL hoặc Redis chưa chạy thì báo người dùng, ghi là e2e chưa chạy, không coi là qua.
- Ghi lại phần trăm độ phủ của các service đã sửa.

Soát bằng cách đọc diff:

- Route mới có đủ trong `docs/phase-3-backend.md` mục 4, đúng method và đường dẫn.
- Thao tác ghi có transaction (khi ghi nhiều bảng) và có `cache.invalidate`.
- Response không lộ model thô.
- Route mới có request trong `docs/postman/blog-api.postman_collection.json`.
- PR có sửa `src/common/`, `src/infra/`, `database/migrations/` không. Có thì ghi rõ trong mô tả.

## 3. HTML (khi có file trong `html/`)

```bash
cd html
npm run build
npm run check-links
npm run i18n:check
```

- Sau `npm run build`, `css/main.css` còn thay đổi chưa commit nghĩa là CSS trong nhánh đang cũ.
- `i18n:check` lỗi: chạy `npm run i18n:extract`, dịch key thiếu `en` trong `html/i18n/en.json`, chạy lại.
- Sửa template dùng chung thì kiểm tra các trang chép lại header, footer, offcanvas đã được sửa theo.

## 4. Frontend (khi có file trong `frontend/`)

Chạy trong `frontend/`, theo thứ tự, dừng lại báo khi một bước lỗi:

```bash
npm run lint
npm run test
npm run build
npm run i18n:check
```

- `lint` tự sửa file: sau khi chạy xem `git status` có gì đổi thêm không.
- `build` là build production: lỗi template hoặc vượt budget của `angular.json` đều tính là lỗi.
- `i18n:check` lỗi: thêm key vào cả `public/i18n/vi.json` và `en.json` (dịch thật, không chép bản `vi`); key có ở `html/i18n/` mà thiếu thì chép sang. Cảnh báo "khác html/i18n" thì hỏi người dùng bản nào đúng, đừng tự chọn.

Sau đó test trình duyệt bằng Playwright (hướng dẫn: `frontend/e2e/README.md`):

```bash
npm run e2e
npm run e2e:screens
```

- Chỉ chạy với backend ở chế độ test trên `blog_test` vừa dựng lại từ seed (`docs/phase-3-backend.md` mục 6.4). **Không chạy với backend dev**: test tạo tài khoản `e2e-*` và bài "E2E ..." sẽ nằm lại trong `blog_dev`. Backend ở cổng 3000 thường là backend dev của người dùng: không tắt nó, mà hỏi người dùng có muốn tắt để bật backend test (theo đúng các bước ở mục 6.4, chạy nền) không. Không bật được backend test thì ghi e2e "chưa chạy", không coi là qua.
- Trước khi chạy, ghi nhận cổng 4200 có ai đang chạy không. Playwright tự bật `npm start` khi cổng trống, nhưng trên Windows có thể để sót tiến trình `ng serve`: sau khi xong, nếu lúc đầu cổng trống mà giờ vẫn còn tiến trình của `frontend/` giữ cổng 4200 thì tắt nó. Backend do mình bật cũng tắt khi xong.
- `auth.setup.ts` báo tài khoản sai role hoặc đăng nhập lỗi: thường do `blog_test` vừa bị `npm run test:e2e` xóa sạch. Dựng lại `blog_test` theo mục 6.4 rồi chạy lại. Không sửa dữ liệu `blog_dev`.
- Test lỗi: đọc `e2e/.output/<test>/error-context.md` (ảnh DOM lúc lỗi) để phân biệt lỗi giao diện với lỗi hết giờ do `ng serve` vừa bật còn build; hết giờ thì chạy lại một lần trước khi kết luận.
- Màn mới hoặc màn đã sửa phải có trong `SCREENS` của `frontend/e2e/screens.e2e.ts`; thiếu thì thêm (đường dẫn, role, selector chờ dữ liệu tải xong) rồi mới chạy `e2e:screens`. Luồng quan trọng mới (đăng nhập, lưu, xóa) chưa có test trong `frontend/e2e/` thì đề nghị thêm.

Soát bằng cách đọc diff, theo `.claude/rules/frontend.md`:

- Route mới có trong `docs/phase-4-frontend.md` mục 4, đúng guard và `data.roles`.
- Không gọi `HttpClient` trong component, không gọi thẳng `http://localhost:3000`, không tự thêm `Authorization` / `Accept-Language`.
- Không có chữ tĩnh viết thẳng trong template; key mới có ở cả `vi.json` và `en.json`.
- Không còn `data-demo*`, dữ liệu giả, `data-bs-toggle`; không `bootstrap.bundle.js`.
- Không có `bypassSecurityTrust*`; bình luận và dữ liệu người dùng nhập không hiện bằng `innerHTML`.
- `localStorage` chỉ dùng 4 key đã quy định.
- Sửa markup, câu chữ, SCSS dùng chung có từ phase 2 thì `html/` cũng được sửa theo (khi đó chạy luôn phần 3).
- PR có sửa `src/app/core|shared|layouts`, `src/styles/abstracts|themes|layouts` không. Có thì ghi rõ trong mô tả.

Giao diện: không coi là đã kiểm tra nếu chưa xem ảnh. Mở các ảnh `frontend/e2e/screens/<màn>-chrome-360-{light,dark}.png`, `<màn>-chrome-{light,dark}.png` của màn đã sửa và so với file HTML phase 2 tương ứng (bố cục, class, câu chữ, theme tối). `e2e:screens` chỉ chụp trạng thái khi vừa mở trang; trạng thái cần thao tác (modal, lỗi validate, rỗng, `en`, role khác) chưa có ảnh thì ghi "chưa kiểm tra bằng mắt" và đưa danh sách cho người dùng. Không chạy được Playwright thì ghi cả phần giao diện là chưa kiểm tra.

## 5. Changelog

Đọc phần `[Unreleased]` của `CHANGELOG.md` (chỉ phần đầu file) và đối chiếu với diff. Thiếu thì bổ sung.

Trạng thái việc: tìm mã việc của nhánh (A2, B1...) trong `docs/phase-4-frontend.md` mục 8.3 (frontend) hoặc `docs/phase-3-backend.md` mục 8 (backend). Nếu `git diff dev...HEAD -- <file đó>` chưa sửa dòng của việc thì sửa theo `.claude/rules/git-workflow.md` mục "Trạng thái việc": PR cuối của việc ghi `(**đã xong**)`, PR giữa ghi `(**đang làm**: còn <phần>)`. Không rõ nhánh thuộc việc nào hay đây có phải PR cuối thì hỏi người dùng. Ghi kết quả bước này vào báo cáo.

## 6. Báo cáo và mô tả PR

Báo kết quả từng bước: qua, lỗi (kèm đoạn output), hay chưa chạy được (kèm lý do). Không gộp thành "đã ổn" khi còn bước chưa chạy.

Sau đó soạn mô tả PR bằng tiếng Việt, base `dev`:

- Backend: dùng checklist ở `docs/phase-3-huong-dan.md` mục 6, đánh dấu đúng theo kết quả thật, kèm danh sách route và phần trăm độ phủ.
- HTML: dùng checklist ở `docs/phase-2-huong-dan.md` mục 7, nhắc người dùng đính kèm ảnh chụp 360px và desktop, sáng và tối.
- Frontend: dùng checklist ở `docs/phase-4-huong-dan.md` mục 6, đánh dấu đúng theo kết quả thật (mục kiểm tra trên trình duyệt chỉ đánh dấu khi đã thật sự xem), kèm danh sách route đã làm và số test `npm run e2e` qua trên từng project; liệt kê đường dẫn các ảnh trong `frontend/e2e/screens/` để người dùng kéo vào mô tả PR (ảnh không commit).
- PR đụng nhiều phần thì gộp các checklist tương ứng.
