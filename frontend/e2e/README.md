# Test trình duyệt (Playwright)

Hai việc: kiểm tra khói phần nền trên trình duyệt thật (`npm run e2e`), và chụp ảnh 360px / desktop, sáng / tối cho mô tả PR (`npm run e2e:screens`). Không thay unit test: logic vẫn test bằng `npm run test`.

## Chạy

1. Bật MySQL, Redis và backend với dữ liệu seed: `docker compose up -d` ở gốc repo, rồi trong `backend/`: `npm run db:seed` (nếu chưa), `npm run start:dev`.
2. Trong `frontend/`:

| Lệnh | Làm gì |
| --- | --- |
| `npm run e2e` | Chạy `*.e2e.ts` trên Chrome desktop, Chrome 360px, Edge desktop |
| `npm run e2e -- --project=chrome` | Chỉ một trình duyệt. Thêm `--headed` để xem trình duyệt chạy, `--ui` để chạy từng test |
| `npm run e2e:screens` | Chụp các màn trong `SCREENS` của `screens.e2e.ts` vào `e2e/screens/` |
| `npm run e2e:report` | Mở báo cáo HTML của lần chạy trước (có trace khi test lỗi) |

`ng serve` chưa chạy thì Playwright tự bật và tắt sau khi xong; đang chạy thì dùng luôn. Lượt đầu sau khi bật chậm (dev server build dần từng trang).

Dùng Chrome và Edge cài sẵn trên máy (`channel`), không cần `npx playwright install`. Máy không có Edge thì chạy `--project=chrome --project=chrome-360`.

## Tài khoản

`auth.setup.ts` đăng nhập mỗi role một lần qua API rồi lưu token vào `e2e/.auth/<role>.json` (không commit). Test cần đăng nhập thì khai báo:

```ts
test.use({ storageState: storageFile('blog_owner') });
```

Mặc định `owner1@blog.local` (`blog_owner`) và `admin@blog.local` (`super_admin`), mật khẩu `Password123`. Setup kiểm tra role và dừng với thông báo rõ nếu dữ liệu máy bạn khác seed. Khi đó seed lại, hoặc đặt biến môi trường:

```bash
E2E_OWNER_EMAIL=owner2@blog.local npm run e2e
```

Test làm thay đổi phiên (đăng xuất, đổi mật khẩu) phải tự đăng nhập bằng `login(request, role)` để không thu hồi phiên dùng chung.

## Viết test

- File `e2e/<khu vực>.e2e.ts`, import `test`, `expect` từ `./support/fixtures` (không import thẳng `@playwright/test`): test tự hỏng khi trang có `console.error` hoặc lỗi JavaScript.
- Tìm phần tử theo vai trò và câu chữ người dùng thấy: `page.getByRole('button', { name: 'Đăng xuất' })`. Câu chữ theo `vi` (config cố định `locale: 'vi-VN'`); cần `en` hoặc theme tối thì gọi `prepare(page, { lang: 'en', theme: 'dark' })` trước `page.goto`.
- Phần chỉ có ở mobile hoặc desktop: `isMobile(page)`, `test.skip(...)`.
- Không dùng `page.waitForTimeout`: `expect(...)` tự chờ tới 15 giây.
- Test tạo dữ liệu (tài khoản, bài, danh mục) thì tạo dữ liệu riêng qua API và đặt tên có hậu tố ngẫu nhiên (`randomUUID().slice(0, 8)`), không sửa dữ liệu seed. Ba project chạy song song: tên dựng từ `Date.now()` + bộ đếm vẫn trùng giữa các worker, và tạo bài cùng tiêu đề cùng lúc thì backend trả 409 vì trùng slug. Cần Blog Owner riêng thì dùng `newOwner(page, request, '<tiền tố email>')` và `unique()` trong `support/owners.ts` (Super Admin tạo tài khoản bằng `POST /admin/users`, đặt token vào trang). Mẫu: `admin-posts.e2e.ts`, `post-create.e2e.ts`.
- Mục trong menu `ngbDropdown` là `link` hoặc `button`, không có role `menuitem`: `row.getByRole('button', { name: 'Xóa' })`. Tên link trùng một phần với chữ khác trong dòng thì thêm `exact: true`.

## Chụp ảnh cho PR

Làm màn mới thì thêm một dòng vào `SCREENS` trong `screens.e2e.ts` (đường dẫn, role, selector chờ dữ liệu tải xong), chạy `npm run e2e:screens`, đính kèm ảnh `e2e/screens/<màn>-chrome-360-light.png`, `-dark`, `<màn>-chrome-light.png`, `-dark` vào mô tả PR. Trạng thái cần thao tác (modal, lỗi validate) thì vẫn chụp tay.
