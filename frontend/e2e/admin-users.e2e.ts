import { storageFile } from './support/accounts';
import { expect, prepare, test } from './support/fixtures';

/**
 * Màn quản lý người dùng `/admin/users` (UC14) với backend thật.
 * Không đổi vai trò hay khóa tài khoản seed vì test khác dùng chung. Người dùng không xóa cứng được,
 * nên mỗi lần chạy tạo một tài khoản có email riêng (theo project và thời gian) rồi khóa nó khi xong.
 */
test.describe('UC14 - quyền truy cập', () => {
  test.describe('Blog Owner', () => {
    test.use({ storageState: storageFile('blog_owner') });
    test('mở /admin/users thì ra màn 403', async ({ page }) => {
      await prepare(page);
      await page.goto('/admin/users');
      await expect(page.locator('.not-found')).toBeVisible();
      await expect(page.locator('.user-table')).toHaveCount(0);
    });
  });

  test('khách bị chuyển sang /login', async ({ page }) => {
    await prepare(page);
    await page.goto('/admin/users');
    await expect(page).toHaveURL(/\/login\?returnUrl=/);
  });
});

test.describe('UC14 - Super Admin', () => {
  test.use({ storageState: storageFile('super_admin') });

  test('hàng của chính mình: có "(Bạn)" và nút thao tác bị khóa', async ({
    page,
  }) => {
    await prepare(page);
    // Tìm theo email: danh sách xếp mới nhất trước, tài khoản của các test khác đẩy admin khỏi trang 1
    await page.goto('/admin/users?q=admin@blog.local');

    const self = page.locator('.user-table tbody tr', {
      has: page.locator('.user-table__self'),
    });
    await expect(self).toHaveCount(1);
    await expect(self.getByRole('button', { name: 'Thao tác' })).toBeDisabled();
  });

  test('lọc theo vai trò, tạo tài khoản (email trùng báo lỗi), đổi vai trò, khóa rồi mở khóa', async ({
    page,
  }, info) => {
    const email = `e2e-${info.project.name}-${Date.now()}@blog.local`;
    const name = `E2E ${info.project.name}`;
    await prepare(page);
    await page.goto('/admin/users');
    await expect(
      page.locator('.user-table tbody:not(.placeholder-glow)'),
    ).toBeVisible();

    // Lọc: chỉ Super Admin, ai cũng là Super Admin
    await page.locator('#userRoleFilter').selectOption('super_admin');
    await expect(page).toHaveURL(/role=super_admin/);
    await expect(
      page.locator('.user-table__role:not(.user-table__role--admin)'),
    ).toHaveCount(0);
    await page.locator('#userRoleFilter').selectOption('');

    // Tạo: thiếu thông tin thì báo lỗi, modal giữ mở
    await page.getByRole('button', { name: 'Tạo tài khoản' }).first().click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Tạo tài khoản' }).click();
    await expect(dialog.locator('.invalid-feedback').first()).toBeVisible();

    await dialog.locator('#createUserName').fill(name);
    await dialog.locator('#createUserEmail').fill(email);
    await dialog.locator('#createUserPassword').fill('Password123');
    await dialog.getByRole('button', { name: 'Tạo tài khoản' }).click();
    await expect(dialog).toHaveCount(0);

    // Tìm đúng tài khoản vừa tạo
    await page.getByRole('searchbox').fill(email);
    const row = page.locator('.user-table tbody tr', { hasText: email });
    await expect(row).toBeVisible();
    await expect(row.locator('.status-badge--success')).toBeVisible();

    // Tạo lại cùng email: lỗi dưới ô email
    await page.getByRole('button', { name: 'Tạo tài khoản' }).first().click();
    await dialog.locator('#createUserName').fill(name);
    await dialog.locator('#createUserEmail').fill(email);
    await dialog.locator('#createUserPassword').fill('Password123');
    await dialog.getByRole('button', { name: 'Tạo tài khoản' }).click();
    await expect(dialog.locator('#createUserEmailError')).toBeVisible();
    await dialog.getByRole('button', { name: 'Hủy' }).click();

    // Đổi vai trò sang Blog Owner
    await row.getByRole('button', { name: 'Thao tác' }).click();
    await page.getByRole('button', { name: 'Blog Owner' }).click();
    await expect(row.locator('.user-table__role')).toHaveText('Blog Owner');

    // Khóa qua hộp xác nhận
    await row.getByRole('button', { name: 'Thao tác' }).click();
    await page.getByRole('button', { name: 'Khóa tài khoản' }).click();
    await dialog.getByRole('button', { name: 'Khóa tài khoản' }).click();
    await expect(row.locator('.status-badge--danger')).toBeVisible();

    // Mở khóa, không cần xác nhận
    await row.getByRole('button', { name: 'Thao tác' }).click();
    await page.getByRole('button', { name: 'Mở khóa' }).click();
    await expect(row.locator('.status-badge--success')).toBeVisible();

    // Khóa lại để không để tài khoản thử hoạt động
    await row.getByRole('button', { name: 'Thao tác' }).click();
    await page.getByRole('button', { name: 'Khóa tài khoản' }).click();
    await dialog.getByRole('button', { name: 'Khóa tài khoản' }).click();
    await expect(row.locator('.status-badge--danger')).toBeVisible();
  });
});
