import { APIRequestContext } from '@playwright/test';
import { login, storageFile } from './support/accounts';
import { expect, prepare, test } from './support/fixtures';

/**
 * Màn quản lý danh mục `/admin/categories` (UC15) với backend thật.
 * Không đụng danh mục seed: mỗi project (chrome, chrome-360, edge) chạy song song nên mỗi project tạo,
 * sửa rồi xóa một danh mục có tên riêng.
 */
const NAME: Record<string, string> = {
  chrome: 'E2E Danh mục chrome',
  'chrome-360': 'E2E Danh mục mobile',
  edge: 'E2E Danh mục edge',
};

/** Xóa danh mục thử còn sót lại từ lần chạy trước (hỏng giữa chừng) */
async function removeLeftover(
  request: APIRequestContext,
  name: string,
): Promise<void> {
  const admin = await login(request, 'super_admin');
  const headers = { Authorization: `Bearer ${admin.accessToken}` };
  const res = await request.get(
    `/api/v1/admin/categories?q=${encodeURIComponent(name)}&limit=50`,
    { headers },
  );
  const { data } = (await res.json()) as { data: { id: number }[] };
  for (const category of data) {
    await request.delete(`/api/v1/admin/categories/${category.id}`, {
      headers,
    });
  }
}

test.describe('UC15 - quyền truy cập', () => {
  test.describe('Blog Owner', () => {
    test.use({ storageState: storageFile('blog_owner') });
    test('mở /admin/categories thì ra màn 403', async ({ page }) => {
      await prepare(page);
      await page.goto('/admin/categories');
      await expect(page.locator('.not-found')).toBeVisible();
      await expect(page.locator('.category-table')).toHaveCount(0);
    });
  });

  test('khách bị chuyển sang /login', async ({ page }) => {
    await prepare(page);
    await page.goto('/admin/categories');
    await expect(page).toHaveURL(/\/login\?returnUrl=/);
  });
});

test.describe('UC15 - Super Admin', () => {
  test.use({ storageState: storageFile('super_admin') });

  test('thiếu tên mặc định báo lỗi, thêm danh mục chỉ có tên tiếng Việt, sửa thêm tên tiếng Anh, rồi xóa', async ({
    page,
    request,
  }, info) => {
    const name = NAME[info.project.name];
    await removeLeftover(request, name);
    await prepare(page);
    await page.goto('/admin/categories');
    await expect(
      page.locator('.category-table tbody:not(.placeholder-glow)'),
    ).toBeVisible();

    // Thiếu tên ngôn ngữ mặc định: lỗi dưới ô, modal giữ mở
    await page.getByRole('button', { name: 'Thêm danh mục' }).first().click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Lưu' }).click();
    await expect(dialog.locator('.invalid-feedback').first()).toBeVisible();

    // Thêm
    await dialog.locator('#categoryName-vi').fill(name);
    await dialog.getByRole('button', { name: 'Lưu' }).click();
    await expect(dialog).toHaveCount(0);
    await page.getByRole('searchbox').fill(name);
    const row = page.locator('.category-table tbody tr', { hasText: name });
    await expect(row).toBeVisible();
    await expect(row.locator('.category-table__fallback')).toBeVisible();

    // Menu thao tác gắn vào body (container="body"), không nằm trong dòng. Bảng đang lọc còn 1 dòng:
    // menu phải hiện đủ, không bị .table-responsive cắt (toBeInViewport tính cả phần bị overflow che)
    const menu = page.locator('.dropdown-menu.show');

    // Sửa: thêm tên tiếng Anh
    await row.getByRole('button', { name: 'Thao tác' }).click();
    await expect(menu.getByRole('button', { name: 'Xóa' })).toBeInViewport();
    await menu.getByRole('button', { name: 'Sửa' }).click();
    await dialog.locator('#categoryName-en').fill(`${name} EN`);
    await dialog.getByRole('button', { name: 'Lưu' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(row.locator('.category-table__fallback')).toHaveCount(0);

    // Xóa (chưa có bài nên xóa được)
    await row.getByRole('button', { name: 'Thao tác' }).click();
    await menu.getByRole('button', { name: 'Xóa' }).click();
    await dialog.getByRole('button', { name: 'Xóa', exact: true }).click();
    await expect(row).toHaveCount(0);
  });
});
