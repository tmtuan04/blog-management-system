import { expect, prepare, test } from './support/fixtures';

/** Tìm kiếm (UC19, A7). Ô tìm trên header chuyển tới /search?q= đã có trong layout.e2e.ts */
test.describe('tìm kiếm', () => {
  test('có kết quả: từ khóa, số kết quả, mở được bài; Back về đúng kết quả', async ({
    page,
  }) => {
    test.slow();
    await page.goto('/search?q=angular');

    await expect(page).toHaveTitle(/Tìm kiếm/);
    await expect(
      page.getByRole('heading', { level: 1, name: 'Kết quả cho angular' }),
    ).toBeVisible();
    await expect(page.getByText('xếp theo độ liên quan')).toBeVisible();
    await page
      .locator('.post-list')
      .getByRole('link', { name: 'Hướng dẫn Angular', exact: true })
      .click();
    await expect(page).toHaveURL('/posts/huong-dan-angular');

    await page.goBack();
    await expect(page.locator('#searchQuery')).toHaveValue('angular');
    await expect(
      page.locator('.post-list app-post-card').first(),
    ).toBeVisible();
  });

  test('gõ không dấu vẫn ra bài có dấu', async ({ page }) => {
    await page.goto('/search?q=huong+dan+angular');

    await expect(
      page
        .locator('.post-list')
        .getByRole('link', { name: 'Hướng dẫn Angular', exact: true }),
    ).toBeVisible();
  });

  test('từ khóa 1 ký tự: lỗi dưới ô, không gọi API; sửa lại thì tìm được', async ({
    page,
  }) => {
    const calls: string[] = [];
    page.on('request', (req) => {
      if (req.url().includes('/api/v1/search')) calls.push(req.url());
    });
    await page.goto('/search?q=a');

    await expect(
      page.getByText('Từ khóa cần từ 2 đến 100 ký tự.'),
    ).toBeVisible();
    expect(calls).toEqual([]);

    await page.locator('#searchQuery').fill('angular');
    await page.locator('#searchQuery').press('Enter');
    await expect(page).toHaveURL('/search?q=angular');
    await expect(
      page.locator('.post-list app-post-card').first(),
    ).toBeVisible();
    await expect(page.locator('.invalid-feedback')).toHaveCount(0);
  });

  test('không có kết quả: gợi ý, nút về trang chủ', async ({ page }) => {
    await page.goto('/search?q=zzkhongcobainao');

    await expect(
      page.getByRole('heading', { name: 'Không tìm thấy bài viết nào' }),
    ).toBeVisible();
    await page.getByRole('link', { name: 'Về trang chủ' }).click();
    await expect(page).toHaveURL('/');
  });

  test('bản en: chỉ ra bài tiếng Anh', async ({ page }) => {
    await prepare(page, { lang: 'en' });
    await page.goto('/search?q=angular');

    await expect(
      page.locator('.post-list a[href="/posts/angular-tutorial"]').first(),
    ).toBeVisible();
    await expect(
      page.locator('.post-list a[href="/posts/huong-dan-angular"]'),
    ).toHaveCount(0);
  });
});
