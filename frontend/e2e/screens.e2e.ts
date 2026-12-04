import { Role, storageFile } from './support/accounts';
import { Theme, expect, prepare, test } from './support/fixtures';

/**
 * Ảnh chụp cho mô tả PR: mỗi màn trong SCREENS × sáng/tối × 360px (chrome-360) và desktop (chrome).
 * Chạy: `npm run e2e:screens`, ảnh ở e2e/screens/<màn>-<project>-<theme>.png (không commit).
 *
 * Làm màn mới thì thêm một dòng vào SCREENS. `as`: role đăng nhập, bỏ trống là khách.
 * `ready`: selector chờ hiện trước khi chụp (dữ liệu đã tải xong, không còn skeleton).
 */
const SCREENS: { name: string; path: string; as?: Role; ready?: string }[] = [
  { name: 'home', path: '/' },
  { name: 'home-owner', path: '/', as: 'blog_owner' },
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
  { name: 'profile', path: '/profile', as: 'blog_owner', ready: '.profile' },
  {
    name: 'admin-posts',
    path: '/admin/posts',
    as: 'blog_owner',
    ready: '.post-table tbody:not(.placeholder-glow), .empty-state',
  },
  {
    name: 'admin-posts-no-match',
    path: '/admin/posts?status=archived&q=khong-co-bai-nao',
    as: 'blog_owner',
    ready: '.empty-state',
  },
  { name: '404', path: '/khong-co-trang-nay', ready: '.not-found' },
  { name: '403', path: '/403', ready: '.not-found' },
];

for (const screen of SCREENS) {
  test.describe(`@screens ${screen.name}`, () => {
    if (screen.as) test.use({ storageState: storageFile(screen.as) });

    for (const theme of ['light', 'dark'] as Theme[]) {
      test(theme, async ({ page }, info) => {
        await prepare(page, { theme });
        await page.goto(screen.path);
        if (screen.ready)
          await expect(page.locator(screen.ready)).toBeVisible();
        await page.waitForLoadState('networkidle');
        await page.screenshot({
          path: `e2e/screens/${screen.name}-${info.project.name}-${theme}.png`,
          fullPage: true,
        });
      });
    }
  });
}
