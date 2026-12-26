import { Page } from '@playwright/test';
import { Role, storageFile } from './support/accounts';
import { Theme, expect, isMobile, prepare, test } from './support/fixtures';

/**
 * Ảnh chụp cho mô tả PR: mỗi màn trong SCREENS × sáng/tối × 360px (chrome-360) và desktop (chrome).
 * Chạy: `npm run e2e:screens`, ảnh ở e2e/screens/<màn>-<project>-<theme>.png (không commit).
 *
 * Làm màn mới thì thêm một dòng vào SCREENS. `as`: role đăng nhập, bỏ trống là khách.
 * `ready`: selector chờ hiện trước khi chụp (dữ liệu đã tải xong, không còn skeleton).
 * `lang`: ngôn ngữ đã chọn khi mở trang, mặc định `vi`.
 * `open`: thao tác trước khi chụp cho trạng thái phải bấm mới thấy (menu đang mở).
 */
const SCREENS: {
  name: string;
  path: string;
  as?: Role;
  ready?: string;
  lang?: 'vi' | 'en';
  open?: (page: Page) => Promise<void>;
}[] = [
  // Trang chủ (UC05): chờ thẻ bài đầu tiên hiện, tức danh sách đã tải xong, không còn skeleton
  { name: 'home', path: '/', ready: '.post-list app-post-card:first-child' },
  {
    name: 'home-owner',
    path: '/',
    as: 'blog_owner',
    ready: '.post-list app-post-card:first-child',
  },
  {
    name: 'home-en',
    path: '/',
    lang: 'en',
    ready: '.post-list app-post-card:first-child',
  },
  // Bài theo danh mục (UC07): có bài, bản en, chưa có bài, slug sai
  {
    name: 'category',
    path: '/categories/lap-trinh',
    ready: '.post-list app-post-card:first-child',
  },
  {
    name: 'category-en',
    path: '/categories/programming',
    lang: 'en',
    ready: '.post-list app-post-card:first-child',
  },
  {
    name: 'category-empty',
    path: '/categories/tin-tuc',
    ready: '.empty-state',
  },
  {
    name: 'category-404',
    path: '/categories/khong-co-danh-muc-nay',
    ready: '.not-found',
  },
  // Tìm kiếm (UC19): có kết quả, bản en, không có kết quả, từ khóa quá ngắn
  {
    name: 'search',
    path: '/search?q=angular',
    ready: '.post-list app-post-card:first-child',
  },
  {
    name: 'search-en',
    path: '/search?q=angular',
    lang: 'en',
    ready: '.post-list app-post-card:first-child',
  },
  {
    name: 'search-empty',
    path: '/search?q=zzkhongcobainao',
    ready: '.empty-state',
  },
  { name: 'search-invalid', path: '/search?q=a', ready: '.invalid-feedback' },
  { name: 'login', path: '/login', ready: '.auth-card' },
  {
    name: 'login-registered',
    path: '/login?registered=1',
    ready: '.alert-inline',
  },
  {
    name: 'login-session-expired',
    path: '/login?sessionError=TOKEN_EXPIRED',
    ready: '.alert-inline',
  },
  // Đăng ký (UC01): lỗi 409 dưới ô email có trong auth.e2e.ts
  { name: 'register', path: '/register', ready: '.auth-card' },
  { name: 'register-en', path: '/register', lang: 'en', ready: '.auth-card' },
  // Quên / đặt lại mật khẩu (UC03): trạng thái "Kiểm tra hộp thư" có trong auth.e2e.ts
  { name: 'forgot-password', path: '/forgot-password', ready: '.auth-card' },
  {
    name: 'reset-password',
    path: '/reset-password?token=screens',
    ready: '.auth-card form',
  },
  {
    name: 'reset-password-expired',
    path: '/reset-password',
    ready: '.alert-inline',
  },
  { name: 'profile', path: '/profile', as: 'blog_owner', ready: '.profile' },
  {
    name: 'admin-posts',
    path: '/admin/posts',
    as: 'blog_owner',
    ready: '.post-table tbody:not(.placeholder-glow), .empty-state',
  },
  {
    name: 'admin-posts-super',
    path: '/admin/posts',
    as: 'super_admin',
    ready: '.post-table tbody:not(.placeholder-glow)',
  },
  {
    name: 'admin-posts-super-menu',
    path: '/admin/posts?status=published',
    as: 'super_admin',
    ready: '.post-table tbody:not(.placeholder-glow)',
    open: async (page) => {
      await page.getByRole('button', { name: 'Thao tác' }).first().click();
    },
  },
  {
    name: 'admin-posts-no-match',
    path: '/admin/posts?status=archived&q=khong-co-bai-nao',
    as: 'blog_owner',
    ready: '.empty-state',
  },
  // Màn viết bài (UC13, A5): danh mục đã tải, editor đã gắn
  {
    name: 'post-create',
    path: '/admin/posts/new',
    as: 'blog_owner',
    ready: '#postCategory:has(option + option)',
  },
  // Màn sửa bài: bài seed id 1 của owner1 (bản gốc vi, có bản English, ảnh bìa)
  {
    name: 'post-edit',
    path: '/admin/posts/1/edit',
    as: 'blog_owner',
    // Danh mục đã tải và bài đã tải (slug của tab gốc)
    ready:
      '#postForm:has(#postCategory option + option):has(.translation-meta__slug)',
  },
  // Bài seed có ảnh bìa, 2 ngôn ngữ, bình luận, bài cùng danh mục (UC06)
  {
    name: 'post-detail',
    path: '/posts/huong-dan-angular',
    ready: '.post-detail:not([aria-busy]) .post-detail__title',
  },
  {
    name: 'post-detail-en',
    path: '/posts/angular-tutorial',
    lang: 'en',
    ready: '.post-detail:not([aria-busy]) .post-detail__title',
  },
  {
    name: 'post-detail-404',
    path: '/posts/khong-co-bai-nay',
    ready: '.not-found',
  },
  {
    name: 'admin-categories',
    path: '/admin/categories',
    as: 'super_admin',
    ready: '.category-table tbody:not(.placeholder-glow), .empty-state',
  },
  {
    name: 'admin-users',
    path: '/admin/users',
    as: 'super_admin',
    ready: '.user-table tbody:not(.placeholder-glow), .empty-state',
  },
  {
    name: 'admin-languages',
    path: '/admin/languages',
    as: 'super_admin',
    ready: '.language-table tbody:not(.placeholder-glow)',
  },
  // Trang tĩnh (UC11, UC18)
  { name: 'page', path: '/pages/about', ready: '.static-page .prose' },
  {
    name: 'page-en',
    path: '/pages/about',
    lang: 'en',
    ready: '.static-page .prose',
  },
  { name: 'page-404', path: '/pages/khong-co', ready: '.not-found' },
  {
    name: 'admin-pages',
    path: '/admin/pages',
    as: 'super_admin',
    ready: '.page-table tbody:not(.placeholder-glow)',
  },
  {
    name: 'admin-page-edit',
    path: '/admin/pages/about/edit',
    as: 'super_admin',
    ready: '.tab-pane.active .editor__content',
  },
  {
    name: 'admin-page-edit-error',
    path: '/admin/pages/about/edit',
    as: 'super_admin',
    ready: '.tab-pane.active .editor__content',
    open: async (page) => {
      await page.locator('#pageTitle-vi').fill('');
      await page.locator('form.page-edit button[type=submit]').click();
      await expect(page.locator('form.page-edit .alert-inline')).toBeVisible();
    },
  },
  // Bộ chọn ngôn ngữ (UC09): menu trên header từ md, nhóm nút trong offcanvas dưới md
  {
    name: 'language-switcher',
    path: '/',
    ready: '.post-list app-post-card:first-child',
    open: openLanguageSwitcher,
  },
  {
    name: 'language-switcher-en',
    path: '/',
    lang: 'en',
    ready: '.post-list app-post-card:first-child',
    open: openLanguageSwitcher,
  },
  // Đổi ngôn ngữ ở bài không có bản en đã đăng: về trang chủ kèm toast info (UC06, UC09)
  {
    name: 'post-no-translation',
    path: '/posts/gioi-thieu-ve-git-va-github',
    ready: '.post-detail__title',
    open: async (page) => {
      await openLanguageSwitcher(page);
      const switcher = isMobile(page)
        ? page.locator('.public-offcanvas .btn-group')
        : page.locator('.site-header .dropdown-menu.show');
      await switcher.getByRole('button', { name: 'English' }).click();
      await expect(page.locator('.toast .toast__icon--info')).toBeVisible();
      await expect(
        page.locator('.post-list app-post-card:first-child'),
      ).toBeVisible();
    },
  },
  { name: '404', path: '/khong-co-trang-nay', ready: '.not-found' },
  { name: '403', path: '/403', ready: '.not-found' },
];

async function openLanguageSwitcher(page: Page): Promise<void> {
  if (isMobile(page)) {
    await page
      .locator('.site-header')
      .getByRole('button', { name: /^(Mở menu|Open menu)$/ })
      .click();
    await expect(page.locator('.public-offcanvas .btn-group')).toBeVisible();
  } else {
    await page.locator('.site-header app-language-switcher button').click();
    await expect(
      page.locator('.site-header .dropdown-menu.show'),
    ).toBeVisible();
  }
}

for (const screen of SCREENS) {
  test.describe(`@screens ${screen.name}`, () => {
    if (screen.as) test.use({ storageState: storageFile(screen.as) });

    for (const theme of ['light', 'dark'] as Theme[]) {
      test(theme, async ({ page }, info) => {
        await prepare(page, { theme, lang: screen.lang });
        await page.goto(screen.path);
        if (screen.ready)
          await expect(page.locator(screen.ready)).toBeVisible();
        await page.waitForLoadState('networkidle');
        if (screen.open) await screen.open(page);
        // Ảnh `loading="lazy"` dưới màn hình đầu chưa tải vì fullPage không cuộn: cho tải ngay rồi chờ
        // tải xong (networkidle đã qua từ trước nên không chờ được các request mới này)
        await page.evaluate(() =>
          Promise.all(
            Array.from(document.images, (img) => {
              img.loading = 'eager';
              return img.complete
                ? undefined
                : img.decode().catch(() => undefined);
            }),
          ),
        );
        await page.screenshot({
          path: `e2e/screens/${screen.name}-${info.project.name}-${theme}.png`,
          fullPage: true,
        });
      });
    }
  });
}
