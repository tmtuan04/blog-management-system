import { Page } from '@playwright/test';
import { expect, isMobile, test } from './support/fixtures';

/**
 * Bộ chọn ngôn ngữ (UC09, C4): menu `[VI ▾]` trên header từ md, nhóm nút trong offcanvas dưới md.
 * Ngôn ngữ đầu tiên là `vi` theo locale của config. Không dùng `prepare()`: script đó ghi lại `lang` mỗi lần
 * tải trang, nên test "tải lại vẫn giữ ngôn ngữ" sẽ sai.
 *
 * Dữ liệu seed: "Lập trình" (`lap-trinh`) có bản en `programming`; bài 1 có cả hai bản đã đăng
 * (`huong-dan-angular` / `angular-tutorial`); bài "Giới thiệu về Git và GitHub" chỉ có bản en nháp.
 */

/** Đổi ngôn ngữ bằng bộ chọn đang hiện ở kích thước này. */
async function switchTo(page: Page, name: string): Promise<void> {
  if (isMobile(page)) {
    await page.getByRole('button', { name: 'Mở menu' }).click();
    await page
      .locator('.public-offcanvas')
      .getByRole('group', { name: 'Ngôn ngữ' })
      .getByRole('button', { name })
      .click();
  } else {
    await page
      .locator('.site-header')
      .getByRole('button', { name: 'Ngôn ngữ' })
      .click();
    await page
      .locator('.site-header .dropdown-menu')
      .getByRole('button', { name })
      .click();
  }
}

test.describe('bộ chọn ngôn ngữ', () => {
  test('header: đổi sang English, chữ tĩnh đổi, tải lại vẫn giữ', async ({
    page,
  }) => {
    test.skip(isMobile(page), 'Header chỉ có bộ chọn từ md');
    await page.goto('/');
    const header = page.locator('.site-header');
    const toggle = header.getByRole('button', { name: 'Ngôn ngữ' });
    await expect(toggle).toHaveText('VI');

    await toggle.click();
    const menu = header.locator('.dropdown-menu');
    await expect(
      menu.getByRole('button', { name: 'Tiếng Việt' }),
    ).toHaveAttribute('aria-current', 'true');
    await menu.getByRole('button', { name: 'English' }).click();

    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(header.getByRole('link', { name: 'Home' })).toBeVisible();
    const enToggle = header.getByRole('button', { name: 'Language' });
    await expect(enToggle).toHaveText('EN');
    // Menu tự đóng sau khi chọn
    await expect(page.locator('.dropdown-menu.show')).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem('lang'))).toBe('en');

    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(enToggle).toHaveText('EN');
  });

  test('offcanvas: nhóm nút, nút được chọn có aria-pressed, menu vẫn mở', async ({
    page,
  }) => {
    test.skip(!isMobile(page), 'Offcanvas chỉ dùng dưới md');
    await page.goto('/');
    await page.getByRole('button', { name: 'Mở menu' }).click();
    const offcanvas = page.locator('.public-offcanvas');
    const group = offcanvas.getByRole('group', { name: 'Ngôn ngữ' });
    await expect(
      group.getByRole('button', { name: 'Tiếng Việt' }),
    ).toHaveAttribute('aria-pressed', 'true');

    await group.getByRole('button', { name: 'English' }).click();

    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    const enGroup = offcanvas.getByRole('group', { name: 'Language' });
    await expect(
      enGroup.getByRole('button', { name: 'English' }),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(
      enGroup.getByRole('button', { name: 'Tiếng Việt' }),
    ).toHaveAttribute('aria-pressed', 'false');
    await expect(offcanvas.getByRole('link', { name: 'Home' })).toBeVisible();
  });

  test('trang danh mục: chuyển sang slug của danh mục ở ngôn ngữ mới', async ({
    page,
  }) => {
    await page.goto('/categories/lap-trinh');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Lập trình' }),
    ).toBeVisible();

    await switchTo(page, 'English');

    await expect(page).toHaveURL('/categories/programming');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Programming' }),
    ).toBeVisible();
  });

  test('chi tiết bài có bản dịch đã đăng: chuyển sang slug của bản dịch', async ({
    page,
  }) => {
    await page.goto('/posts/huong-dan-angular');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Hướng dẫn Angular' }),
    ).toBeVisible();

    await switchTo(page, 'English');

    await expect(page).toHaveURL('/posts/angular-tutorial');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Angular tutorial' }),
    ).toBeVisible();
  });

  test('chi tiết bài không có bản dịch đã đăng: về trang chủ kèm toast', async ({
    page,
  }) => {
    await page.goto('/posts/gioi-thieu-ve-git-va-github');
    await expect(
      page.getByRole('heading', {
        level: 1,
        name: 'Giới thiệu về Git và GitHub',
      }),
    ).toBeVisible();

    await switchTo(page, 'English');

    await expect(page).toHaveURL('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    const toast = page.locator('.toast', { hasText: 'Notice' });
    await expect(toast).toContainText(
      'This post is not available in English yet, so you have been taken to the home page.',
    );
    await expect(toast.locator('.toast__icon--info')).toBeVisible();
  });
});
