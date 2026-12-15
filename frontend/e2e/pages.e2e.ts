import { APIRequestContext } from '@playwright/test';
import { login, storageFile } from './support/accounts';
import { expect, isMobile, prepare, test } from './support/fixtures';

/**
 * Trang tĩnh (UC11, UC18) với backend thật. Danh sách trang cố định (không tạo trang riêng cho test được) và
 * các project chạy song song, nên test ghi chỉ chạy trên `chrome`, chỉ sửa trang `privacy` và trả lại như cũ.
 */
const PRIVACY = '/api/v1/admin/pages/privacy';

interface AdminPage {
  isVisible: boolean;
  translations: { code: string; title: string; content: string }[];
}

async function adminHeaders(request: APIRequestContext) {
  const { accessToken } = await login(request, 'super_admin');
  return { Authorization: `Bearer ${accessToken}` };
}

test.describe('UC11 - xem trang tĩnh', () => {
  test('mở từ footer, đổi sang English thì nội dung đổi theo', async ({
    page,
  }) => {
    await prepare(page);
    await page.goto('/');
    await page
      .locator('.site-footer')
      .getByRole('link', { name: 'Liên hệ' })
      .click();
    await expect(page).toHaveURL('/pages/contact');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Liên hệ' }),
    ).toBeVisible();
    await expect(page).toHaveTitle('Liên hệ · Inkwell');

    test.skip(isMobile(page), 'Bộ chọn trên header chỉ có từ md');
    await page
      .locator('.site-header app-language-switcher')
      .getByRole('button', { name: 'Ngôn ngữ' })
      .click();
    await page
      .locator('.site-header .dropdown-menu.show')
      .getByText('English')
      .click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Contact' }),
    ).toBeVisible();
    await expect(page).toHaveURL('/pages/contact');
  });

  test('key sai: màn 404, giữ URL', async ({ page }) => {
    await page.goto('/pages/khong-co');
    await expect(page.locator('.not-found__code')).toHaveText('404');
    await expect(page).toHaveURL('/pages/khong-co');
  });
});

test.describe('UC18 - Blog Owner', () => {
  test.use({ storageState: storageFile('blog_owner') });
  test('mở /admin/pages thì ra màn 403', async ({ page }) => {
    await page.goto('/admin/pages');
    await expect(page.locator('.not-found__code')).toHaveText('403');
  });
});

test.describe('UC18 - Super Admin', () => {
  test.use({ storageState: storageFile('super_admin') });

  test('thiếu nội dung ở tab English: mở tab đó, chấm đỏ, không lưu; rời màn thì hỏi lại', async ({
    page,
  }) => {
    await prepare(page);
    await page.goto('/admin/pages/about/edit');
    await page.getByRole('tab', { name: 'English' }).click();
    const english = page.getByRole('tabpanel', { name: 'English' });
    await english.getByRole('textbox', { name: 'Nội dung' }).click();
    await page.keyboard.press('ControlOrMeta+A');
    await page.keyboard.press('Delete');
    await page.getByRole('tab', { name: 'Tiếng Việt' }).click();
    await page.getByRole('button', { name: 'Lưu' }).click();

    await expect(english.locator('.invalid-feedback')).toHaveText(
      'Điền đủ cả tiêu đề và nội dung, hoặc để trống cả hai.',
    );
    await expect(page.locator('.translation-tabs__dot--error')).toHaveCount(1);

    await page.locator('.page-edit__back').click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText(
      'Các thay đổi chưa lưu ở trang này sẽ mất.',
    );
    await dialog.getByRole('button', { name: 'Rời trang' }).click();
    await expect(page).toHaveURL('/admin/pages');
  });

  test('sửa tiêu đề và ẩn trang: footer mất link, trang public 404, bật lại thì hiện', async ({
    page,
    request,
  }, info) => {
    test.skip(info.project.name !== 'chrome', 'Sửa dữ liệu dùng chung');
    const headers = await adminHeaders(request);
    const before = (
      (await (await request.get(PRIVACY, { headers })).json()) as {
        data: AdminPage;
      }
    ).data;

    try {
      await prepare(page);
      await page.goto('/admin/pages');
      const row = page.locator('.page-table tbody tr', {
        hasText: '/pages/privacy',
      });
      await row.getByRole('link', { name: 'Sửa' }).click();
      await page.locator('#pageTitle-vi').fill('Quyền riêng tư');
      await page.getByRole('switch', { name: /Hiển thị/ }).uncheck();
      await page.getByRole('button', { name: 'Lưu' }).click();
      await expect(page.locator('.toast')).toContainText(
        'Đã lưu trang Quyền riêng tư.',
      );

      await page.locator('.page-edit__back').click();
      await expect(row).toContainText('Quyền riêng tư');
      await expect(row).toContainText('Đang ẩn');

      await page.goto('/pages/privacy');
      await expect(page.locator('.not-found__code')).toHaveText('404');
      const footer = page.locator('.site-footer');
      await expect(footer.getByRole('link', { name: 'Liên hệ' })).toBeVisible();
      await expect(
        footer.getByRole('link', { name: 'Chính sách bảo mật' }),
      ).toHaveCount(0);

      await page.goto('/admin/pages/privacy/edit');
      await page.getByRole('switch', { name: /Hiển thị/ }).check();
      await page.getByRole('button', { name: 'Lưu' }).click();
      await expect(page.locator('.toast')).toBeVisible();
      await page.goto('/pages/privacy');
      await expect(
        page.getByRole('heading', { level: 1, name: 'Quyền riêng tư' }),
      ).toBeVisible();
    } finally {
      const restored = await request.put(PRIVACY, {
        headers,
        data: {
          isVisible: before.isVisible,
          translations: before.translations.map(({ code, title, content }) => ({
            code,
            title,
            content,
          })),
        },
      });
      expect(restored.ok()).toBe(true);
    }
  });
});
