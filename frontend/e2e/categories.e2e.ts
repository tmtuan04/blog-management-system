import { expect, test } from './support/fixtures';

/** Bài theo danh mục (UC07, C3). Dữ liệu seed: "Lập trình" có bài, "Tin tức" chưa có bài */
test.describe('trang danh mục', () => {
  test('bấm chip ở trang chủ: tên danh mục, chip được tô, thẻ bài, tiêu đề tab', async ({
    page,
  }) => {
    // 2 lần tải trang: chạy song song nhiều trình duyệt thì dễ quá 30 giây
    test.slow();
    await page.goto('/');
    await page.locator('main .category-chip', { hasText: 'Lập trình' }).click();

    await expect(page).toHaveURL('/categories/lap-trinh');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Lập trình' }),
    ).toBeVisible();
    await expect(
      page.locator('.category-chip[aria-current="page"]'),
    ).toHaveText('Lập trình');
    await expect(
      page.locator('.post-list app-post-card').first(),
    ).toBeVisible();
    await expect(page).toHaveTitle(/Lập trình/);
    // Sidebar như trang chủ (chỉ hiện từ lg, nên chỉ kiểm tra có trong trang)
    await expect(
      page.locator('aside.site-body__aside .category-chip', {
        hasText: 'Lập trình',
      }),
    ).toBeAttached();
  });

  test('danh mục chưa có bài: trạng thái rỗng, nút về trang chủ', async ({
    page,
  }) => {
    await page.goto('/categories/tin-tuc');

    await expect(
      page.getByRole('heading', { name: 'Danh mục này chưa có bài viết' }),
    ).toBeVisible();
    await page.getByRole('link', { name: 'Về trang chủ' }).click();
    await expect(page).toHaveURL('/');
  });

  test('slug không có: màn 404, URL giữ nguyên', async ({ page }) => {
    await page.goto('/categories/khong-co-danh-muc-nay');

    await expect(page.locator('.not-found')).toBeVisible();
    await expect(page).toHaveURL('/categories/khong-co-danh-muc-nay');
  });
});
