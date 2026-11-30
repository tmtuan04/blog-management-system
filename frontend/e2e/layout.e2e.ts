import { login, storageFile } from './support/accounts';
import { expect, isMobile, prepare, test } from './support/fixtures';

/**
 * Kiểm tra khói phần nền A1: layout, header theo phiên, 404/403, đăng xuất (docs/phase-4-frontend.md mục 3.6).
 * Chạy ở desktop (chrome, edge) và 360px (chrome-360). Câu chữ theo `vi` (locale cố định trong config).
 * Khi A2 có /admin/posts: thêm test sidebar admin theo role và authGuard / roleGuard.
 */

test.describe('khách', () => {
  test('header: "Bắt đầu"; "Đăng nhập" chỉ từ 576px; không có "Viết bài"', async ({
    page,
  }) => {
    await page.goto('/');
    const header = page.locator('.site-header');
    await expect(header.getByRole('link', { name: 'Bắt đầu' })).toBeVisible();
    const login = header.getByRole('link', { name: 'Đăng nhập' });
    if ((page.viewportSize()?.width ?? 0) >= 576)
      await expect(login).toBeVisible();
    else await expect(login).toBeHidden();
    await expect(header.getByRole('link', { name: 'Viết bài' })).toHaveCount(0);
    await expect(header.getByRole('button', { name: 'Tài khoản' })).toHaveCount(
      0,
    );
  });

  test('tiếng Anh: chữ tĩnh theo file en.json, <html lang="en">', async ({
    page,
  }) => {
    await prepare(page, { lang: 'en' });
    await page.goto('/khong-co-trang-nay');
    await expect(
      page.getByRole('heading', { name: 'Page not found' }),
    ).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page).toHaveTitle('Page not found · Inkwell');
  });

  test('URL lạ: màn 404 trong layout public, URL giữ nguyên', async ({
    page,
  }) => {
    await page.goto('/khong-co/trang-nay');
    await expect(
      page.getByRole('heading', { name: 'Không tìm thấy trang' }),
    ).toBeVisible();
    await expect(page).toHaveURL('/khong-co/trang-nay');
    await expect(page).toHaveTitle('Không tìm thấy trang · Inkwell');
    await page.getByRole('link', { name: 'Về trang chủ' }).click();
    await expect(page).toHaveURL('/');
  });

  test('/403: khối .not-found với mã 403', async ({ page }) => {
    await page.goto('/403');
    await expect(page.locator('.not-found__code')).toHaveText('403');
    await expect(
      page.getByRole('heading', { name: 'Bạn không có quyền truy cập' }),
    ).toBeVisible();
  });

  test('ô tìm kiếm chuyển tới /search?q= (đã trim)', async ({ page }) => {
    await page.goto('/');
    if (isMobile(page)) {
      await page.getByRole('button', { name: 'Tìm kiếm' }).click();
      const input = page.locator('#mobileSearch');
      await expect(input).toBeFocused();
      await input.fill('  angular ');
      await input.press('Enter');
    } else {
      const input = page.locator('#siteSearch');
      await input.fill('  angular ');
      await input.press('Enter');
    }
    await expect(page).toHaveURL('/search?q=angular');
  });

  test('menu mobile: mở offcanvas, bấm mục thì chuyển trang và đóng', async ({
    page,
  }) => {
    test.skip(!isMobile(page), 'Chỉ có dưới 768px');
    await page.goto('/');
    await page.getByRole('button', { name: 'Mở menu' }).click();
    const menu = page.getByRole('dialog');
    await expect(menu).toBeVisible();
    await menu.getByRole('link', { name: 'Giới thiệu' }).click();
    await expect(page).toHaveURL('/pages/about');
    await expect(menu).toBeHidden();
  });
});

test.describe('blog_owner', () => {
  test.use({ storageState: storageFile('blog_owner') });

  test('"Viết bài" (từ 576px), menu tài khoản có "Quản lý bài viết", không có "Trang quản trị"', async ({
    page,
  }) => {
    await page.goto('/');
    const write = page.getByRole('link', { name: 'Viết bài' });
    if ((page.viewportSize()?.width ?? 0) >= 576) {
      await expect(write).toHaveAttribute('href', '/admin/posts/new');
    } else {
      await expect(write).toBeHidden();
    }
    await page.getByRole('button', { name: 'Tài khoản' }).click();
    await expect(
      page.getByRole('link', { name: 'Quản lý bài viết' }),
    ).toBeVisible();
    await expect(
      page.getByRole('link', { name: 'Trang quản trị' }),
    ).toHaveCount(0);
  });
});

test.describe('super_admin', () => {
  test.use({ storageState: storageFile('super_admin') });

  test('menu tài khoản có "Trang quản trị" trỏ /admin/users', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Tài khoản' }).click();
    await expect(
      page.getByRole('link', { name: 'Trang quản trị' }),
    ).toHaveAttribute('href', '/admin/users');
  });
});

test.describe('đăng xuất (UC04)', () => {
  test('về khách, xóa token, refresh token cũ bị thu hồi', async ({
    page,
    request,
  }) => {
    // Phiên riêng của test này: đăng xuất thu hồi refresh token, không đụng phiên dùng chung của setup
    const session = await login(request, 'blog_owner');
    await page.goto('/');
    await page.evaluate(
      ([access, refresh]) => {
        localStorage.setItem('auth.accessToken', access);
        localStorage.setItem('auth.refreshToken', refresh);
      },
      [session.accessToken, session.refreshToken],
    );
    await page.reload();

    await page.getByRole('button', { name: 'Tài khoản' }).click();
    await page.getByRole('button', { name: 'Đăng xuất' }).click();

    await expect(
      page.locator('.site-header').getByRole('link', { name: 'Bắt đầu' }),
    ).toBeVisible();
    await expect(page).toHaveURL('/');
    expect(
      await page.evaluate(() => localStorage.getItem('auth.refreshToken')),
    ).toBeNull();

    const refresh = await request.post('/api/v1/auth/refresh', {
      data: { refreshToken: session.refreshToken },
    });
    expect(refresh.status()).toBe(401);
  });
});
