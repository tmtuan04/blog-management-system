import { ACCOUNTS, storageFile } from './support/accounts';
import { expect, prepare, test } from './support/fixtures';

/**
 * Màn đăng nhập `/login` (UC02) với backend thật.
 * Sai mật khẩu dùng email không tồn tại: backend đếm 5 lần sai / 15 phút theo IP + email,
 * thử sai bằng tài khoản seed sẽ khóa nó với các test khác.
 */
const PASSWORD = process.env['E2E_PASSWORD'] ?? 'Password123';

test.describe('đăng nhập', () => {
  test('thành công: về returnUrl, header đổi sang menu tài khoản', async ({
    page,
  }) => {
    await page.goto('/login?returnUrl=%2Fkhong-co%3Fpage%3D2');
    await expect(page).toHaveTitle('Đăng nhập · Inkwell');
    await page.getByLabel('Email').fill(ACCOUNTS.super_admin);
    await page.getByLabel('Mật khẩu').fill(PASSWORD);
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();

    await expect(page).toHaveURL('/khong-co?page=2');
    await expect(page.getByRole('button', { name: 'Tài khoản' })).toBeVisible();
  });

  test('sai thông tin: một câu chung, ở lại trang', async ({ page }) => {
    await page.goto('/login');
    await page
      .getByLabel('Email')
      .fill(`khong-ton-tai-${Date.now()}@blog.local`);
    await page.getByLabel('Mật khẩu').fill('Password123');
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();

    await expect(page.getByRole('alert')).toHaveText(
      'Email hoặc mật khẩu không đúng.',
    );
    await expect(page).toHaveURL('/login');
  });

  test('form trống: lỗi dưới ô, không gửi', async ({ page }) => {
    let sent = false;
    page.on('request', (req) => {
      if (req.url().includes('/auth/login')) sent = true;
    });
    await page.goto('/login');
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await expect(page.getByLabel('Email')).toBeFocused();
    await expect(page.locator('.invalid-feedback')).toHaveText([
      'Vui lòng nhập trường này.',
      'Vui lòng nhập trường này.',
    ]);
    expect(sent).toBe(false);
  });

  test('thông báo theo URL: hết phiên, đăng ký thành công (tiếng Anh)', async ({
    page,
  }) => {
    await page.goto('/login?sessionError=TOKEN_EXPIRED');
    await expect(page.getByRole('alert')).toHaveText(
      'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
    );

    await prepare(page, { lang: 'en' });
    await page.goto('/login?registered=1');
    await expect(page.getByRole('status')).toContainText('Sign in');
    await expect(page).toHaveTitle('Sign in · Inkwell');
  });

  test('link "Đăng nhập" trên header mở màn đăng nhập', async ({ page }) => {
    test.skip(
      (page.viewportSize()?.width ?? 0) < 576,
      'Dưới 576px header chỉ có nút "Bắt đầu"',
    );
    await page.goto('/');
    await page
      .locator('.site-header')
      .getByRole('link', { name: 'Đăng nhập' })
      .click();
    await expect(page).toHaveURL('/login');
    await expect(
      page.getByRole('heading', { name: 'Chào mừng trở lại' }),
    ).toBeVisible();
  });
});

test.describe('đã đăng nhập', () => {
  test.use({ storageState: storageFile('blog_owner') });

  test('mở /login thì về trang chủ (guestGuard)', async ({ page }) => {
    await page.goto('/login');
    await expect(page).toHaveURL('/');
    await expect(page.getByRole('button', { name: 'Tài khoản' })).toBeVisible();
  });
});
