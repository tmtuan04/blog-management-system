import { Page } from '@playwright/test';
import { expect, test } from './support/fixtures';
import { newOwner, unique } from './support/owners';

/**
 * Màn viết bài `/admin/posts/new` (UC13, việc A5) với backend thật.
 * Mỗi test dùng một Blog Owner mới (email `e2e-post-form-...`, e2e/support/owners.ts): bài tạo ra chỉ thuộc
 * tài khoản đó. Tiêu đề có hậu tố riêng để các project chạy song song không trùng slug (409).
 * Dữ liệu seed cần ngôn ngữ English đang hoạt động.
 */

/** Ô nhập trong tab đang mở (mọi tab đều nằm trong DOM, tab ẩn có `display: none`) */
const pane = (page: Page) => page.locator('[role="tabpanel"]:visible');

async function writeContent(page: Page, text: string): Promise<void> {
  await pane(page).locator('.ProseMirror').click();
  await page.keyboard.type(text);
}

async function addTranslation(page: Page, name: string): Promise<void> {
  await page.locator('.multi-select__toggle').click();
  await page
    .locator('.multi-select__option')
    .filter({ hasText: name })
    .locator('input')
    .check();
  await page.keyboard.press('Escape');
}

const saveButton = (page: Page) =>
  page.locator('.editor-topbar button[form="postForm"]');

test.describe('viết bài mới', () => {
  test('lưu bản gốc rồi bản dịch, sang màn sửa bài; Back không về form trống', async ({
    page,
    request,
  }) => {
    // Tạo tài khoản, đăng nhập, rồi hai request lưu nối nhau: ba project chạy song song thì dễ quá 30 giây
    test.slow();
    const owner = await newOwner(page, request, 'e2e-post-form');
    await page.goto('/admin/posts/new');
    await expect(page.locator('#postCategory option')).not.toHaveCount(1);

    const viTitle = `Ghi chép Hà Giang ${unique()}`;
    const enTitle = `Ha Giang notes ${unique()}`;
    await page.locator('#postCategory').selectOption({ index: 1 });
    await page.locator('#postTitle-vi').fill(viTitle);
    await page.locator('#postExcerpt-vi').fill('Bốn ngày trên cung đường đèo.');
    await writeContent(page, 'Xuất phát từ Hà Nội lúc 5 giờ sáng.');

    await addTranslation(page, 'English');
    await expect(
      page.locator('.translation-tabs .nav-link.active'),
    ).toContainText('English');
    await page.locator('#postTitle-en').fill(enTitle);
    await writeContent(page, 'We left Hanoi at 5 am.');

    await saveButton(page).click();
    // Tạo bài rồi lưu bản dịch: hai request nối nhau, backend chậm khi nhiều project chạy cùng lúc
    await expect(page).toHaveURL(/\/admin\/posts\/\d+\/edit$/, {
      timeout: 30_000,
    });
    await expect(page.locator('.toast')).toContainText('Đã lưu bài viết.');

    const id = /posts\/(\d+)\/edit/.exec(page.url())![1];
    const res = await request.get(`/api/v1/admin/posts/${id}`, {
      headers: { Authorization: `Bearer ${owner.token}` },
    });
    const { data } = (await res.json()) as {
      data: {
        languageCode: string;
        translations: {
          code: string;
          title: string;
          excerpt: string | null;
          content: string;
          status: string;
        }[];
      };
    };
    expect(data.languageCode).toBe('vi');
    expect(
      data.translations.map((t) => [t.code, t.title, t.content, t.status]),
    ).toEqual([
      ['vi', viTitle, '<p>Xuất phát từ Hà Nội lúc 5 giờ sáng.</p>', 'draft'],
      ['en', enTitle, '<p>We left Hanoi at 5 am.</p>', 'draft'],
    ]);
    expect(data.translations[0].excerpt).toBe('Bốn ngày trên cung đường đèo.');

    // replaceUrl: Back về trang trước màn viết bài, không về form trống
    await page.goBack();
    await expect(page).not.toHaveURL(/\/admin\/posts\/new$/);
  });

  test('form sai: không gọi API, báo lỗi, mở tab có lỗi và focus ô lỗi', async ({
    page,
    request,
  }) => {
    await newOwner(page, request, 'e2e-post-form');
    const creates: string[] = [];
    page.on('request', (req) => {
      if (req.method() === 'POST' && req.url().endsWith('/api/v1/admin/posts'))
        creates.push(req.url());
    });
    await page.goto('/admin/posts/new');
    await expect(page.locator('#postCategory option')).not.toHaveCount(1);

    // Form trống: ô danh mục là ô lỗi đầu tiên
    await saveButton(page).click();
    await expect(page.locator('#postForm > .alert-inline')).toHaveText(
      'Chưa lưu được bài viết. Kiểm tra các ô báo đỏ bên dưới.',
    );
    await expect(page.locator('#postCategory')).toBeFocused();
    await expect(page.locator('#postCategoryError')).toHaveText(
      'Chọn danh mục cho bài viết.',
    );

    // Bản gốc đủ, tab English nhập dở: mở tab English, focus tiêu đề
    await page.locator('#postCategory').selectOption({ index: 1 });
    await page.locator('#postTitle-vi').fill(`Ghi chép Hà Giang ${unique()}`);
    await writeContent(page, 'Nội dung bản gốc.');
    await addTranslation(page, 'English');
    await page.locator('#postTitle-en').fill('Ha');
    await page.getByRole('tab', { name: /Tiếng Việt/ }).click();

    await saveButton(page).click();
    await expect(page.locator('#postForm > .alert-inline')).toHaveText(
      'Chưa lưu được bài viết. Kiểm tra các ô báo đỏ trong tab có chấm đỏ.',
    );
    const enTab = page.getByRole('tab', { name: /English/ });
    await expect(enTab).toHaveClass(/active/);
    await expect(enTab.locator('.translation-tabs__dot--error')).toBeVisible();
    await expect(page.locator('#postTitle-en')).toBeFocused();
    expect(creates).toEqual([]);
    await expect(page).toHaveURL(/\/admin\/posts\/new$/);
  });

  test('xem trước: bài như trang chi tiết, đổi ngôn ngữ trong hộp thì tab trên form đổi theo', async ({
    page,
    request,
  }) => {
    await newOwner(page, request, 'e2e-post-form');
    await page.goto('/admin/posts/new');
    await expect(page.locator('#postCategory option')).not.toHaveCount(1);

    await page.locator('#postTitle-vi').fill('Ghi chép Hà Giang');
    await writeContent(page, 'Xuất phát từ Hà Nội.');
    await addTranslation(page, 'English');

    await page.getByRole('button', { name: 'Xem trước' }).click();
    const preview = page.locator('ngb-modal-window.post-preview');
    await expect(preview).toBeVisible();
    // Mở từ tab English còn trống
    await expect(preview.locator('.post-detail__title')).toHaveText(
      'Chưa có tiêu đề',
    );
    await expect(preview.locator('.post-detail__content')).toHaveText(
      'Chưa có nội dung.',
    );

    await preview.locator('#postPreviewLanguage').selectOption({
      label: 'Tiếng Việt · Bản gốc',
    });
    await expect(preview.locator('.post-detail__title')).toHaveText(
      'Ghi chép Hà Giang',
    );
    await expect(preview.locator('.post-detail__content')).toHaveText(
      'Xuất phát từ Hà Nội.',
    );
    await expect(preview.locator('.post-preview__page')).toHaveAttribute(
      'lang',
      'vi',
    );

    await page.keyboard.press('Escape');
    await expect(preview).toBeHidden();
    await expect(
      page.locator('.translation-tabs .nav-link.active'),
    ).toContainText('Tiếng Việt');
  });
});
