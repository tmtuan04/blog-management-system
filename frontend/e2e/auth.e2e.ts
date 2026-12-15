import { Page } from '@playwright/test';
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

test.describe('đăng ký (UC01)', () => {
  async function fillRegister(page: Page, email: string): Promise<void> {
    await page.goto('/register');
    await expect(page).toHaveTitle('Đăng ký · Inkwell');
    await page.getByLabel('Họ tên').fill('E2E Người Mới');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Mật khẩu', { exact: true }).fill(PASSWORD);
    await page.getByLabel('Xác nhận mật khẩu').fill(PASSWORD);
    await page.getByRole('button', { name: 'Đăng ký', exact: true }).click();
  }

  test('thành công: về /login có thông báo, đăng nhập được bằng tài khoản mới', async ({
    page,
  }) => {
    const email = `e2e-register-${Date.now()}-${Math.floor(Math.random() * 1e4)}@blog.local`;
    await fillRegister(page, email);

    await expect(page).toHaveURL('/login?registered=1');
    await expect(page.getByRole('status')).toHaveText(
      'Đăng ký thành công. Đăng nhập để bắt đầu.',
    );
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Mật khẩu').fill(PASSWORD);
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await expect(page).toHaveURL('/');
    await expect(page.getByRole('button', { name: 'Tài khoản' })).toBeVisible();
  });

  test('email đã có tài khoản: lỗi dưới ô email kèm link Đăng nhập', async ({
    page,
  }) => {
    await fillRegister(page, ACCOUNTS.blog_owner);

    await expect(page.locator('#regEmailError')).toHaveText(
      'Email này đã được đăng ký. Đăng nhập?',
    );
    await expect(page).toHaveURL('/register');
    await page.locator('#regEmailError').getByRole('link').click();
    await expect(page).toHaveURL('/login');
  });
});

test.describe('quên / đặt lại mật khẩu (UC03)', () => {
  test('quên mật khẩu: link từ màn đăng nhập, gửi xong hiện "Kiểm tra hộp thư"', async ({
    page,
  }, testInfo) => {
    // Backend giới hạn 3 lần / 15 phút / IP (lưu ở Redis): chỉ chạy một trình duyệt để chạy lại được.
    // Email không tồn tại: backend trả cùng câu nhưng không gửi mail
    test.skip(
      testInfo.project.name !== 'chrome',
      'Giới hạn 3 lần / 15 phút / IP',
    );
    await page.goto('/login');
    await page.getByRole('link', { name: 'Quên mật khẩu?' }).click();
    await expect(page).toHaveURL('/forgot-password');
    await expect(page).toHaveTitle('Quên mật khẩu · Inkwell');

    const email = `khong-ton-tai-${Date.now()}@blog.local`;
    await page.getByLabel('Email').fill(email);
    await page
      .getByRole('button', { name: 'Gửi link đặt lại mật khẩu' })
      .click();

    await expect(
      page.getByRole('heading', { name: 'Kiểm tra hộp thư' }),
    ).toBeVisible();
    await expect(page.locator('.auth-card__lead')).toContainText(email);
    await expect(page.locator('.auth-card__lead')).toContainText('15 phút');
  });

  test('đặt lại mật khẩu: thiếu token hoặc token sai thì hiện link hết hạn, nút gửi lại', async ({
    page,
  }) => {
    await page.goto('/reset-password');
    await expect(page).toHaveTitle('Đặt lại mật khẩu · Inkwell');
    await expect(page.getByRole('alert')).toHaveText(
      'Link đặt lại mật khẩu đã hết hạn hoặc không hợp lệ. Gửi lại yêu cầu để nhận link mới.',
    );

    await page.goto('/reset-password?token=khong-hop-le');
    await page.getByLabel('Mật khẩu mới', { exact: true }).fill('NewPass123');
    await page.getByLabel('Xác nhận mật khẩu mới').fill('NewPass123');
    await page.getByRole('button', { name: 'Lưu mật khẩu' }).click();
    await expect(page.getByRole('alert')).toContainText('đã hết hạn');
    await page.getByRole('link', { name: 'Gửi lại link' }).click();
    await expect(page).toHaveURL('/forgot-password');
  });
});

test.describe('OAuth callback (UC20)', () => {
  test('backend báo lỗi: về /login có câu lỗi', async ({ page }) => {
    await page.goto('/oauth/callback?error=OAUTH_NO_EMAIL');
    await expect(page).toHaveURL('/login?oauthError=OAUTH_NO_EMAIL');
    await expect(page.getByRole('alert')).toHaveText(
      'Tài khoản bạn chọn không có email đã xác minh. Hãy đăng nhập bằng cách khác.',
    );
  });

  test('mã sai hoặc đã dùng: về /login với OAUTH_CODE_INVALID', async ({
    page,
  }) => {
    await page.goto('/oauth/callback?code=khong-hop-le');
    await expect(page).toHaveURL('/login?oauthError=OAUTH_CODE_INVALID');
    await expect(page.getByRole('alert')).toHaveText(
      'Phiên đăng nhập đã hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại.',
    );
  });
});

test.describe('đã đăng nhập', () => {
  test.use({ storageState: storageFile('blog_owner') });

  test('mở /login, /register, /forgot-password, /reset-password thì về trang chủ (guestGuard)', async ({
    page,
  }) => {
    await page.goto('/login');
    await expect(page).toHaveURL('/');
    await expect(page.getByRole('button', { name: 'Tài khoản' })).toBeVisible();
    for (const path of [
      '/register',
      '/forgot-password',
      '/reset-password?token=x',
    ]) {
      await page.goto(path);
      await expect(page).toHaveURL('/');
    }
  });
});
