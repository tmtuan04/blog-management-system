import { expect, isMobile, test } from './support/fixtures';

/** Trang chủ (UC05, C2): dữ liệu seed có hơn 10 bài tiếng Việt nên có phân trang */
test.describe('trang chủ', () => {
  test('danh sách bài, sidebar, phân trang ghi lên URL', async ({ page }) => {
    // 3 lần tải trang (mở, trang 2, Back): chạy song song nhiều trình duyệt thì dễ quá 30 giây
    test.slow();
    await page.goto('/');

    const cards = page.locator('.post-list app-post-card');
    await expect(cards).toHaveCount(10);
    await expect(page.locator('main .category-chip').first()).toHaveText(
      'Tất cả',
    );

    // Sidebar chỉ hiện từ lg (như phase 2), dưới lg thì ẩn
    const mostRead = page.getByRole('heading', { name: 'Đọc nhiều nhất' });
    if (isMobile(page)) await expect(mostRead).toBeHidden();
    else await expect(mostRead).toBeVisible();

    await page.getByRole('link', { name: '2', exact: true }).click();
    await expect(page).toHaveURL('/?page=2');
    await expect(page.locator('.pagination-bar')).toContainText('11–');

    await page.goBack();
    await expect(page).toHaveURL('/');
    await expect(page.locator('.pagination-bar')).toContainText('1–10');
  });

  test('bấm thẻ bài thì mở trang chi tiết', async ({ page }) => {
    await page.goto('/');
    const title = page.locator('.post-list .post-card__title a').first();
    const text = (await title.textContent())?.trim() ?? '';

    await title.click();
    await expect(page).toHaveURL(/\/posts\//);
    await expect(page.locator('.post-detail__title')).toHaveText(text);
  });
});
