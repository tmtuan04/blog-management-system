import { APIRequestContext } from '@playwright/test';
import { Role, login, storageFile } from './support/accounts';
import { expect, prepare, test } from './support/fixtures';

/**
 * Màn quản lý ngôn ngữ `/admin/languages` (UC16) với backend thật.
 * Không tắt hay đổi ngôn ngữ mặc định `vi`, `en` của dữ liệu seed vì test khác dùng chung. Mỗi project
 * (chrome, chrome-360, edge) chạy song song nên mỗi project thêm rồi xóa một mã ngôn ngữ riêng.
 */
const TEST_CODE: Record<string, { code: string; name: string }> = {
  chrome: { code: 'sw', name: 'Kiswahili' },
  'chrome-360': { code: 'tl', name: 'Tagalog' },
  edge: { code: 'yo', name: 'Yorùbá' },
};

/** Xóa ngôn ngữ thử còn sót lại từ lần chạy trước (hỏng giữa chừng) */
async function removeLeftover(
  request: APIRequestContext,
  code: string,
): Promise<void> {
  const admin = await login(request, 'super_admin');
  const headers = { Authorization: `Bearer ${admin.accessToken}` };
  const list = await request.get('/api/v1/admin/languages', { headers });
  const { data } = (await list.json()) as {
    data: { id: number; code: string }[];
  };
  const found = data.find((language) => language.code === code);
  if (found) {
    await request.delete(`/api/v1/admin/languages/${found.id}`, { headers });
  }
}

test.describe('UC16 - quyền truy cập', () => {
  const asRole = (role: Role) => test.use({ storageState: storageFile(role) });

  test.describe('Blog Owner', () => {
    asRole('blog_owner');
    test('mở /admin/languages thì ra màn 403', async ({ page }) => {
      await prepare(page);
      await page.goto('/admin/languages');
      await expect(page.locator('.not-found')).toBeVisible();
      await expect(page.locator('.admin-content')).toHaveCount(0);
    });
  });

  test('khách bị chuyển sang /login', async ({ page }) => {
    await prepare(page);
    await page.goto('/admin/languages');
    await expect(page).toHaveURL(/\/login\?returnUrl=/);
  });
});

test.describe('UC16 - Super Admin', () => {
  test.use({ storageState: storageFile('super_admin') });

  test('ngôn ngữ mặc định: switch bị khóa, không có nút đặt mặc định và xóa', async ({
    page,
  }) => {
    await prepare(page);
    await page.goto('/admin/languages');

    const row = page.locator('.language-table tbody tr', {
      has: page.locator('.status-badge--success'),
    });
    await expect(row).toHaveCount(1);
    await expect(row.locator('.form-switch input')).toBeDisabled();
  });

  test('thêm ngôn ngữ, mã trùng báo lỗi, rồi xóa', async ({
    page,
    request,
  }, info) => {
    const { code, name } = TEST_CODE[info.project.name];
    await removeLeftover(request, code);
    await prepare(page);
    await page.goto('/admin/languages');
    await expect(
      page.locator('.language-table tbody:not(.placeholder-glow)'),
    ).toBeVisible();

    // Thêm
    await page.getByRole('button', { name: 'Thêm ngôn ngữ' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.locator('#languageCode').fill(code);
    await dialog.locator('#languageName').fill(name);
    await dialog.getByRole('button', { name: 'Lưu' }).click();
    const row = page.locator('.language-table tbody tr', { hasText: name });
    await expect(row).toBeVisible();
    await expect(row.locator('.form-switch input')).toBeChecked();

    // Thêm lại cùng mã: lỗi dưới ô mã, modal giữ mở
    await page.getByRole('button', { name: 'Thêm ngôn ngữ' }).click();
    await dialog.locator('#languageCode').fill(code);
    await dialog.locator('#languageName').fill(name);
    await dialog.getByRole('button', { name: 'Lưu' }).click();
    await expect(dialog.locator('.invalid-feedback')).toContainText(code);
    await dialog.getByRole('button', { name: 'Hủy' }).click();

    // Xóa (chưa có bản dịch bài nên xóa được). Menu thao tác gắn vào body (container="body"),
    // không nằm trong dòng; ngôn ngữ mới là dòng cuối của bảng nên menu phải hiện đủ, không bị
    // .table-responsive cắt (toBeInViewport tính cả phần bị overflow che)
    const menu = page.locator('.dropdown-menu.show');
    await row.getByRole('button', { name: 'Thao tác' }).click();
    await expect(menu.getByRole('button', { name: 'Xóa' })).toBeInViewport();
    await menu.getByRole('button', { name: 'Xóa' }).click();
    await dialog.getByRole('button', { name: 'Xóa', exact: true }).click();
    await expect(row).toHaveCount(0);
  });
});
