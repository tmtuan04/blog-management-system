import { APIRequestContext, Page } from '@playwright/test';
import { expect, isMobile, test } from './support/fixtures';

/**
 * Màn hồ sơ `/profile` (UC12) với backend thật.
 * Mỗi test đăng ký một tài khoản mới (role user, email `e2e-profile-...`) rồi sửa trên tài khoản đó:
 * đổi tên, avatar, mật khẩu trên tài khoản seed sẽ làm hỏng các test khác (avatar cũ bị xóa file,
 * mật khẩu đổi thì không đăng nhập được, refresh token bị thu hồi).
 */
const PASSWORD = 'Password123';
const NEW_PASSWORD = 'Matkhaumoi456';

/** PNG 1x1 hợp lệ: backend đọc magic bytes nên phải là ảnh thật */
const PNG_1PX = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);

interface FreshUser {
  email: string;
  fullName: string;
}

let seq = 0;

/** Đăng ký tài khoản mới qua API, đăng nhập, đặt token vào localStorage rồi mở `/profile` */
async function openAsNewUser(
  page: Page,
  request: APIRequestContext,
): Promise<FreshUser> {
  const email = `e2e-profile-${Date.now()}-${seq++}@blog.local`;
  const fullName = 'Người Thử Hồ Sơ';
  const registered = await request.post('/api/v1/auth/register', {
    data: { fullName, email, password: PASSWORD, confirmPassword: PASSWORD },
  });
  expect(registered.ok(), 'Đăng ký tài khoản thử').toBe(true);
  const res = await request.post('/api/v1/auth/login', {
    data: { email, password: PASSWORD },
  });
  const { data } = (await res.json()) as {
    data: { accessToken: string; refreshToken: string };
  };

  await page.goto('/khong-co-trang-nay');
  await page.evaluate((tokens) => {
    localStorage.setItem('auth.accessToken', tokens.accessToken);
    localStorage.setItem('auth.refreshToken', tokens.refreshToken);
  }, data);
  await page.goto('/profile');
  await expect(page.getByLabel('Email')).toHaveValue(email);
  return { email, fullName };
}

test.describe('hồ sơ cá nhân', () => {
  test('khách mở /profile: về đăng nhập kèm returnUrl', async ({ page }) => {
    await page.goto('/profile');
    await expect(page).toHaveURL('/login?returnUrl=%2Fprofile');
  });

  test('hiện dữ liệu, sửa họ tên: báo đã lưu, header đổi theo', async ({
    page,
    request,
  }) => {
    const user = await openAsNewUser(page, request);
    await expect(page).toHaveTitle('Hồ sơ · Inkwell');
    await expect(page.getByLabel('Họ tên')).toHaveValue(user.fullName);
    await expect(page.getByLabel('Vai trò')).toHaveValue('Người dùng');

    // Sai: dưới 2 ký tự
    await page.getByLabel('Họ tên').fill('A');
    await page.getByRole('button', { name: 'Lưu thay đổi' }).click();
    await expect(page.getByLabel('Họ tên')).toHaveClass(/is-invalid/);
    await expect(page.getByLabel('Họ tên')).toBeFocused();

    await page.getByLabel('Họ tên').fill('Tên Đã Sửa');
    await page.getByRole('button', { name: 'Lưu thay đổi' }).click();
    await expect(page.getByRole('status')).toHaveText('Đã lưu thay đổi.');

    if (!isMobile(page)) {
      await page.getByRole('button', { name: 'Tài khoản' }).click();
      await expect(page.getByText('Tên Đã Sửa', { exact: true })).toBeVisible();
    }
    await page.reload();
    await expect(page.getByLabel('Họ tên')).toHaveValue('Tên Đã Sửa');
  });

  test('avatar: sai định dạng báo lỗi không gửi; ảnh đúng thì upload ngay', async ({
    page,
    request,
  }) => {
    await openAsNewUser(page, request);
    let uploads = 0;
    page.on('request', (req) => {
      if (req.url().includes('/profile/avatar')) uploads++;
    });
    const input = page.locator('#profileAvatarInput');

    await input.setInputFiles({
      name: 'avatar.gif',
      mimeType: 'image/gif',
      buffer: Buffer.from('GIF89a'),
    });
    await expect(page.getByRole('alert')).toContainText('avatar.gif');
    expect(uploads).toBe(0);

    await input.setInputFiles({
      name: 'avatar.png',
      mimeType: 'image/png',
      buffer: PNG_1PX,
    });
    await expect(page.getByRole('status')).toHaveText('Đã lưu thay đổi.');
    await expect(page.locator('.profile__avatar img.avatar')).toHaveAttribute(
      'src',
      /\/uploads\/avatars\/.+\.png$/,
    );
    await expect(page.getByRole('alert')).toHaveCount(0);
  });

  test('đổi mật khẩu: sai mật khẩu cũ báo dưới ô; đúng thì đăng xuất, đăng nhập lại bằng mật khẩu mới', async ({
    page,
    request,
  }) => {
    const user = await openAsNewUser(page, request);
    const current = page.getByLabel('Mật khẩu hiện tại');
    const fresh = page.getByLabel('Mật khẩu mới', { exact: true });
    const confirm = page.getByLabel('Xác nhận mật khẩu mới');
    const submit = page.getByRole('button', { name: 'Đổi mật khẩu' });

    // Xác nhận không khớp: chặn ở frontend
    await current.fill(PASSWORD);
    await fresh.fill(NEW_PASSWORD);
    await confirm.fill('KhacHoanToan1');
    await submit.click();
    await expect(page.getByText('Mật khẩu xác nhận không khớp.')).toBeVisible();

    // Sửa ô mật khẩu mới cho khớp: ô xác nhận tự hết lỗi
    await fresh.fill('KhacHoanToan1');
    await expect(page.getByText('Mật khẩu xác nhận không khớp.')).toHaveCount(
      0,
    );

    // Mật khẩu cũ sai: lỗi từ backend, hiện dưới ô
    await current.fill('SaiMatKhau1');
    await fresh.fill(NEW_PASSWORD);
    await confirm.fill(NEW_PASSWORD);
    await submit.click();
    await expect(page.getByText('Mật khẩu hiện tại không đúng.')).toBeVisible();

    await current.fill(PASSWORD);
    await submit.click();
    await expect(page).toHaveURL('/login');

    await page.getByLabel('Email').fill(user.email);
    await page.getByLabel('Mật khẩu').fill(NEW_PASSWORD);
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await expect(page).toHaveURL('/');
  });
});
