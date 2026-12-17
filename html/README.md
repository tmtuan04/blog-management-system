# Giao diện HTML (phase 2)

Quy định đầy đủ xem [docs/phase-2-html.md](../docs/phase-2-html.md). File này chỉ ghi cách chạy và đoạn code phải chép vào mỗi trang.

## Chạy

```bash
cd html
npm install
npm run watch   # build lại css/main.css mỗi khi sửa SCSS
```

Mở file HTML bằng Live Server của VS Code. Trước khi commit chạy `npm run build` và commit cả `css/main.css`.

```bash
npm run check-links   # báo link chết, sai hoa/thường, đường dẫn bắt đầu bằng "/"
npm run i18n:extract  # thêm / bỏ key data-i18n trong i18n/vi.json, i18n/en.json
npm run i18n:check    # báo key thiếu en hoặc file dịch lệch với HTML
```

Chữ tĩnh của giao diện nằm trong `i18n/vi.json`, `i18n/en.json` (requirements D5), phase 4 chép sang `src/assets/i18n/` của Angular. Sửa chữ hoặc thêm `data-i18n` thì chạy `npm run i18n:extract`, dịch các key thiếu `en` trong `i18n/en.json`, rồi chạy `npm run i18n:check`. Chữ có dữ liệu demo (số lượng, tên người) thì sửa tay giá trị trong cả hai file thành mẫu có tham số `{{ten}}` (xem comment đầu `scripts/extract-i18n.mjs`).

## Deploy

Bản deploy: <https://tmtuan04.github.io/blog-management-system/>, trang đầu là [index.html](index.html) (mục lục các màn).

- Mỗi lần merge vào `master` có thay đổi trong `html/`, workflow [deploy-pages.yml](../.github/workflows/deploy-pages.yml) tự build CSS, chạy `check-links` và deploy cả thư mục `html/` (trừ `node_modules`). Chạy tay được ở tab **Actions** → **Deploy GitHub Pages** → **Run workflow**.
- Hiện link chết chỉ hiện thành cảnh báo ở tab Actions, chưa chặn deploy vì còn màn chưa làm.
- Làm xong một màn: đổi dòng của màn đó trong `index.html` thành link.
- Chỉ dùng đường dẫn tương đối, đúng hoa/thường như tên file.

## Bắt đầu một trang mới

- Trang quản trị: copy [_templates/admin.html](_templates/admin.html) vào `admin/`, đổi `<title>`, chuyển `.is-active` + `aria-current="page"` sang mục sidebar của trang, viết nội dung trong `<main class="admin-content">`.
- Xem [admin/posts.html](admin/posts.html) làm mẫu: chia component bằng comment, `data-i18n`, trạng thái demo (bình thường, loading, rỗng, đang xóa), vai trò Blog Owner / Super Admin, bảng chuyển thành thẻ trên mobile.
- Trang public: copy [_templates/public.html](_templates/public.html) vào `public/`, đổi `<title>`, chuyển `.is-active` + `aria-current="page"` trong menu header và offcanvas sang mục của trang (trang không có trong menu thì bỏ), viết nội dung trong `<main class="site-body__main">`; trang không cần sidebar thì xóa `<aside>`. Header có 4 biến thể theo vai trò, xem bằng thanh demo.
- Trang tài khoản (đăng nhập, đăng ký, quên/đặt lại mật khẩu): copy [_templates/auth.html](_templates/auth.html) vào `public/`, sửa nội dung trong `.auth-card`. Mẫu đang là form đăng nhập có sẵn trạng thái lỗi và loading; comment đầu file ghi phần nào xóa cho trang nào.
- Header, footer, offcanvas chép giống nhau ở mọi trang: sửa ở template thì sửa ở mọi file trong `public/` trong cùng một PR.
- Trang tự dựng không theo template nào thì phần `<head>` dùng đoạn dưới đây.
- Tên blog "Inkwell" là tên tạm, gắn `data-i18n="common.site_name"`. Chốt tên thì thay ở mọi file.

## Khung `<head>` và cuối `<body>`

Đường dẫn dưới đây tính cho file nằm trong `public/` hoặc `admin/`.

```html
<!doctype html>
<html lang="vi" data-bs-theme="light">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Tên trang · Tên blog</title>

  <!-- Gán theme trước khi tải CSS để không bị nháy màu. Không thêm defer/async. -->
  <script src="../js/theme.js"></script>

  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Source+Serif+4:ital,wght@0,400;0,700;1,400&display=swap">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.13.1/font/bootstrap-icons.min.css">
  <link rel="stylesheet" href="../css/main.css">
</head>
<body data-demo-states="normal error loading empty">

  ...

  <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.8/dist/js/bootstrap.bundle.min.js"></script>
  <script src="../js/demo-state.js"></script>
</body>
</html>
```

- Google Fonts tự tải bộ ký tự tiếng Việt khi trang có chữ có dấu, không cần thêm tham số `subset`.
- Phiên bản Bootstrap JS trên CDN phải trùng với bản `bootstrap` trong `package.json`.

## Có sẵn để dùng

| Thứ | Cách dùng |
| --- | --- |
| Màu | `var(--bl-text)`, `var(--bl-text-secondary)`, `var(--bl-border)`... xem [scss/themes/_light.scss](scss/themes/_light.scss) |
| Kích thước layout | `$header-height`, `$feed-max-width`, `$reading-max-width`, `$admin-sidebar-width`... xem [scss/abstracts/_variables.scss](scss/abstracts/_variables.scss) |
| Kiểu chữ | `.text-post-title`, `.text-page-title`, `.text-card-title`, `.text-excerpt`, `.text-meta`, `.prose` (nội dung rich text) |
| Cắt chữ | `@include line-clamp(2);` |
| Nút | `.btn-primary` (pill đen, chế độ tối thì pill sáng), `.btn-outline-secondary` (pill viền xám), `.btn-danger` |
| Nút chỉ có icon | `.icon-btn` (☰, ⋯, đổi theme), `.icon-btn.icon-btn--text` (chữ ngắn như "VI"). Luôn có `aria-label` |
| Logo chữ | `.brand` |
| Ảnh đại diện | `.avatar`, `.avatar--sm`, `.avatar--lg`, `.avatar--xl`; chưa có ảnh thì `.avatar.avatar--initials` |
| Badge trạng thái | `.status-badge` + `--success` / `--warning` / `--muted` / `--danger`, mã ngôn ngữ trong `.status-badge__code` |
| Tab lọc kiểu Medium | `.page-tabs`, `.page-tabs__link.is-active`, `.page-tabs__count` |
| Ô tìm kiếm có icon | `.search-input`, `.search-input__icon`, `.search-input__control` |
| Bảng | `.table` của Bootstrap đã chỉnh sẵn màu, kẻ ngang nhạt |
| Phân trang | `.pagination-bar` bọc dòng "Hiển thị..." và `.pagination` của Bootstrap |
| Trạng thái rỗng | `.empty-state`, `__icon`, `__title`, `__text` |
| Thẻ bài viết | `.post-card` (`__body`, `__author`, `__author-name`, `__category`, `__title`, `__excerpt`, `__meta`, `__thumb`); `--compact` cho sidebar (ảnh 80×53), `--skeleton` khi loading. Bài không có ảnh thì bỏ `__thumb`. Mẫu ở [public/index.html](public/index.html) |
| Thẻ bài dạng lưới | `.post-card--grid`: thumbnail lên trên, dùng trong `.row.row-cols-md-2` ("Bài viết cùng danh mục"). Mẫu ở [public/post-detail.html](public/post-detail.html) |
| Trang chi tiết bài | `.post-detail` (cột đọc 680px; `__title` kèm `.text-post-title`, `__subtitle`, `__author`, `__actions`, `__languages`, `__cover`, `__content` kèm `.prose`, `__tags`, `__section`, `__section-title`) |
| Bình luận | `.comment-form` (`__user`, `__input`, `__footer`, `__buttons`; `--reply` cho ô trả lời), `.comment-login` (khách), `.comment-list` > `.comment` (`__header`, `__author`, `__name`, `__badge`, `__content`, `__actions`, `__action`, `__replies`). Mẫu ở [public/post-detail.html](public/post-detail.html) |
| Trang hồ sơ | `.profile` (cột 680px; `__section`, `__section-title`, `__section-desc`, `__avatar`, `__avatar-hint`, `__avatar-error`). Mẫu ở [public/profile.html](public/profile.html) |
| Bảng ngôn ngữ | `.language-table` (`__code` chip mã ISO, `__count`, `__actions`). Mẫu ở [admin/languages.html](admin/languages.html) |
| Form sửa trang tĩnh | `.page-edit` (cột 680px; `__back`, `__info` + `__info-label` + `__code` cho key/URL chỉ đọc); tab ngôn ngữ dùng lại `.translation-tabs`. Mẫu ở [admin/page-edit.html](admin/page-edit.html) |
| Chip danh mục | `.category-chips` (một hàng cuộn ngang) hoặc `.category-chips--wrap`; `.category-chip`, `.is-active` + `aria-current="page"`, số bài trong `.category-chip__count` |
| Trang danh mục | `.category-head` (`__title`): tên danh mục lớn căn giữa + dòng số bài, đặt sau `.category-chips`. Mẫu ở [public/category.html](public/category.html) |
| Trang tìm kiếm | `.search-head` (`__form`, `__title`, `__prefix`), gợi ý khi không có kết quả `.search-tips`. Mẫu ở [public/search.html](public/search.html) |
| Trang tĩnh | `.static-page` (cột đọc 680px), `__title` + `.text-page-title`, `__meta` + `.text-meta`, nội dung `.prose`. Mẫu ở [public/page.html](public/page.html) |
| Trang 404 | `.not-found` (`__code`, `__title`, `__text`) |
| Khối sidebar public | `.aside-section`, `.aside-section__title`; dòng link nhỏ `.aside-links` |
| Dropdown, modal | Dùng thẳng của Bootstrap, màu đã theo theme |
| Layout admin | `.admin-layout`, `.admin-sidebar`, `.admin-topbar`, `.admin-content`, `.admin-page-header` |
| Layout public | `.site-header` (`__nav`, `__search`, `__actions`, `__write`, `__login`), `.site-search-bar`, `.site-body` (`__main`, `__aside`), `.site-footer`, `.public-offcanvas` |
| Layout auth | `.auth-layout` (`__header`, `__main`, `__footer`), `.auth-card` (`__title`, `__lead`, `__icon`, `__oauth`, `__oauth-icon`, `__switch`, `__legal`), `.auth-divider` |
| Layout soạn bài | `.editor-topbar` (`__status`, `__actions`), `.editor-page`: thanh trên tối giản, không có sidebar admin. Mẫu ở [admin/post-create.html](admin/post-create.html) |
| Xem trước bài viết | `.post-preview` (`__header`, `__title`, `__status`, `__language`, `__devices`, `__device`, `__body`, `__frame[data-device="desktop\|mobile"]`, `__iframe`): modal toàn màn hình, bài hiện như trang chi tiết trong iframe nên media query chạy theo khung (mobile 390px). Nút mở: `data-bs-toggle="modal" data-bs-target="#postPreview"`. Ô chọn ngôn ngữ xem trước `select[data-preview-language="<id thanh tab ngôn ngữ>"]` (không bắt buộc). Chép khối `<!-- component: post-preview -->` trong [admin/post-create.html](admin/post-create.html) và nhúng [js/post-preview.js](js/post-preview.js) trước `demo-state.js` |
| Rich text editor | `.editor` (`__toolbar`, `__tool`, `__sep`, `__content` dùng kèm `.prose`, `__upload`). Placeholder lấy từ `aria-placeholder`, vùng nhập phải rỗng hẳn mới hiện. Lỗi: `.is-invalid` trên `.editor` + `.invalid-feedback` ngay sau. Chép khối `<!-- component: rich-text-editor -->` trong [admin/post-create.html](admin/post-create.html) |
| Form bài viết | `.post-form__shared` (lưới phần dùng chung), `__shared-wide`, `__language`, `__head`, `__status`, `__title` (kèm `.text-post-title`), `__excerpt`, `__body` |
| Ô chọn nhiều có tìm kiếm | `.multi-select[data-multi-select][data-max-chips="3"]` kèm `.dropdown` (`__field` dùng kèm `.form-select`, `__value`, `__placeholder`, `__chips`, `__chip`, `__chip-remove`, `__more`, `__summary`, `__toggle`, `__menu`, `__search`, `__all`, `__options`, `__option`, `__empty`): dropdown checkbox có ô tìm (không phân biệt dấu) và "Chọn tất cả"; lựa chọn hiện thành chip trên một dòng, tối đa `data-max-chips` chip (ít hơn nếu khung hẹp), còn lại gộp vào "+N"; chọn hết thì hiện "Tất cả (N ngôn ngữ)". Checkbox `disabled` bị ẩn khỏi danh sách. Chép khối `<!-- component: multi-select -->` trong [admin/post-create.html](admin/post-create.html) và nhúng [js/multi-select.js](js/multi-select.js) |
| Chọn ngôn ngữ bản dịch (viết bài mới) | Ô "Bản dịch" là `.multi-select` có thêm `[data-translation-languages][data-original-select="postLanguage"][data-tabs="postLanguageTabs"][data-pane-template="postTranslationTemplate"]`, mỗi ngôn ngữ một checkbox `value="vi\|en\|..."`. Mỗi ngôn ngữ một tab `.translation-tabs` (`li[data-lang-tab]`, nhãn gốc `[data-tab-origin]`) và một form `section.tab-pane[data-lang-pane]` (chữ vai trò `[data-pane-role]`, ghi chú bản dịch `[data-translation-hint]`); ngôn ngữ chưa có markup thì JS dựng tab + form từ `<template id="postTranslationTemplate">`. Chép khối `<!-- component: multi-select -->` và `<!-- component: translation-tabs -->` trong [admin/post-create.html](admin/post-create.html), nhúng [js/translation-tabs.js](js/translation-tabs.js) và [js/post-language-select.js](js/post-language-select.js) (file sau nạp sau `multi-select.js`, trước `post-preview.js`) |
| Tab ngôn ngữ (sửa bài, sửa trang tĩnh) | `.nav-tabs.translation-tabs`, chấm trạng thái `.translation-tabs__dot` (`--published`, `--draft`, `--none`, `--error`), nhãn `.translation-tabs__origin` ("Gốc"); dòng thông tin bản dịch `.translation-meta` (`__item`, `__slug`, `__end`). Thanh tab cuộn ngang, nhúng [js/translation-tabs.js](js/translation-tabs.js) sau `bootstrap.bundle.min.js` để tab vừa mở tự cuộn vào giữa. Mẫu ở [admin/post-edit.html](admin/post-edit.html) |
| Chọn ảnh có xem trước | `.thumb-upload__input` (input file ẩn), `__drop` (khung kéo thả, `.is-invalid` khi lỗi), `__title`, `__hint`, `__preview` (khung 3:2), `__actions` (Đổi ảnh, Cắt lại, Xóa ảnh; "Cắt lại" mở khối `image-crop-dialog`) |
| Cắt ảnh trước khi tải lên | Hộp `.modal` + `.image-crop` (vùng ảnh, khung cắt giữ tỉ lệ 3:2 như `.post-card` và `.post-detail__cover`). Phase 2 dùng ảnh tĩnh `.image-crop__stage` + khung `.image-crop__frame`; phase 4 đặt `<image-cropper>` trong `.image-crop`. Chép khối `<!-- component: image-crop-dialog -->` trong [admin/post-create.html](admin/post-create.html) (trạng thái demo `crop`) |
| Thông báo trong form | `.alert-inline` (lỗi), `.alert-inline--success` |
| Toast | `.toast` của Bootstrap trong `.toast-container`, icon `.toast__icon` (thành công), `.toast__icon--error` (lỗi); demo: `data-demo-toast="<trạng thái>"`, mẫu ở cuối [admin/posts.html](admin/posts.html) |
| Tab nội dung | `.nav-tabs` của Bootstrap; demo: `data-demo-tab="<trạng thái>"` trên nút tab để tự chọn tab ở trạng thái đó (với `<select>`: `data-demo-select="<trạng thái>"` trên option) |
| Nút đổi theme | Xem comment đầu [js/theme.js](js/theme.js) |
| Trạng thái demo | Xem comment đầu [js/demo-state.js](js/demo-state.js). Mở trang với `?demo=empty&auth=super_admin` để vào thẳng một trạng thái |

Sửa component dùng chung (phân trang, trạng thái rỗng, hộp xác nhận...) thì báo người kia và kiểm tra lại các trang đang dùng nó.
