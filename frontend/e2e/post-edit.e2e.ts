import { APIRequestContext, Page } from '@playwright/test';
import { expect, test } from './support/fixtures';
import { Owner, newOwner, unique } from './support/owners';

/**
 * Màn sửa bài `/admin/posts/:id/edit` (UC13, việc A5) với backend thật.
 * Mỗi test dùng một Blog Owner mới (email `e2e-post-edit-...`, e2e/support/owners.ts) và tạo bài qua API.
 * Tiêu đề có hậu tố riêng để các project chạy song song không trùng slug (409).
 * Dữ liệu seed cần ngôn ngữ English đang hoạt động, bài id 1 thuộc owner1 (không phải owner của test).
 */

interface SavedTranslation {
  code: string;
  title: string;
  slug: string;
  excerpt: string | null;
  content: string;
  status: string;
}

interface SavedPost {
  id: number;
  category: { id: number; name: string } | null;
  translations: SavedTranslation[];
}

const auth = (owner: Owner) => ({ Authorization: `Bearer ${owner.token}` });

/** Bài vi đã đăng; `en` thì thêm bản English nháp */
async function createPost(
  request: APIRequestContext,
  owner: Owner,
  { en = false } = {},
): Promise<{ id: number; viTitle: string; enTitle: string }> {
  const viTitle = `Ghi chép Hà Giang ${unique()}`;
  const enTitle = `Ha Giang notes ${unique()}`;
  const res = await request.post('/api/v1/admin/posts', {
    headers: auth(owner),
    data: {
      languageCode: 'vi',
      categoryId: owner.categoryId,
      translation: {
        title: viTitle,
        content: '<p>Xuất phát từ Hà Nội.</p>',
        status: 'published',
      },
    },
  });
  expect(res.ok(), `Tạo bài: ${res.status()} ${await res.text()}`).toBe(true);
  const { id } = ((await res.json()) as { data: SavedPost }).data;
  if (en) {
    const added = await request.post(`/api/v1/admin/posts/${id}/translations`, {
      headers: auth(owner),
      data: {
        languageCode: 'en',
        title: enTitle,
        content: '<p>We left Hanoi.</p>',
        status: 'draft',
      },
    });
    expect(
      added.ok(),
      `Thêm bản English: ${added.status()} ${await added.text()}`,
    ).toBe(true);
  }
  return { id, viTitle, enTitle };
}

async function readPost(
  request: APIRequestContext,
  owner: Owner,
  id: number,
): Promise<SavedPost> {
  const res = await request.get(`/api/v1/admin/posts/${id}`, {
    headers: auth(owner),
  });
  return ((await res.json()) as { data: SavedPost }).data;
}

/** Mở màn sửa bài, chờ bài và danh mục tải xong */
async function openEditor(page: Page, id: number): Promise<void> {
  await page.goto(`/admin/posts/${id}/edit`);
  await expect(page.locator('#postCategory option')).not.toHaveCount(1);
  await expect(
    page.locator('.translation-tabs .nav-link').first(),
  ).toBeVisible();
}

/** Ô nhập trong tab đang mở (mọi tab đều nằm trong DOM, tab ẩn có `display: none`) */
const pane = (page: Page) => page.locator('[role="tabpanel"]:visible');
const saveButton = (page: Page) =>
  page.locator('.editor-topbar button[form="postForm"]');
const tab = (page: Page, name: RegExp) => page.getByRole('tab', { name });
/**
 * Đóng các toast: toast nằm góc trên phải (như phase 2), đè lên nút Lưu, Xem trước của thanh trên
 * trong vài giây sau khi lưu
 */
async function closeToasts(page: Page): Promise<void> {
  const close = page.locator('.toast .btn-close');
  while ((await close.count()) > 0) await close.first().click();
}

const dialog = (page: Page) => page.locator('ngb-modal-window[role="dialog"]');

test.describe('sửa bài', () => {
  test('đổi danh mục và bản English: lưu từng phần, slug cập nhật; bấm Lưu lần nữa không gửi gì', async ({
    page,
    request,
  }) => {
    test.slow();
    const owner = await newOwner(page, request, 'e2e-post-edit');
    const { id } = await createPost(request, owner, { en: true });
    await openEditor(page, id);

    const writes: string[] = [];
    page.on('request', (req) => {
      if (req.method() !== 'GET' && req.url().includes('/api/v1/admin/posts/'))
        writes.push(`${req.method()} ${new URL(req.url()).pathname}`);
    });

    // Giá trị option là của ngValue ("1: 3"), so theo tên danh mục
    const categoryName = (
      await page.locator('#postCategory option').nth(2).textContent()
    )?.trim();
    await page.locator('#postCategory').selectOption({ index: 2 });
    await tab(page, /English/).click();
    const newTitle = `Ha Giang travel notes ${unique()}`;
    await page.locator('#postTitle-en').fill(newTitle);
    await pane(page).locator('.ProseMirror').click();
    await page.keyboard.press('End');
    await page.keyboard.type(' At 5 am.');

    await saveButton(page).click();
    await expect(page.locator('.toast')).toContainText('Đã lưu bài viết.');
    expect(writes).toEqual([
      `PATCH /api/v1/admin/posts/${id}`,
      `PATCH /api/v1/admin/posts/${id}/translations/en`,
    ]);

    const saved = await readPost(request, owner, id);
    expect(saved.category?.name).toBe(categoryName);
    const en = saved.translations.find((t) => t.code === 'en')!;
    expect([en.title, en.content]).toEqual([
      newTitle,
      '<p>We left Hanoi. At 5 am.</p>',
    ]);
    // Slug chỉ đọc cập nhật từ response
    await expect(pane(page).locator('.translation-meta__slug')).toHaveText(
      en.slug,
    );

    // Không sửa gì thêm: không gọi API, vẫn báo đã lưu
    writes.length = 0;
    await closeToasts(page);
    await saveButton(page).click();
    await expect(page.locator('.toast').last()).toContainText(
      'Đã lưu bài viết.',
    );
    expect(writes).toEqual([]);

    // Đã lưu hết: rời màn không hỏi
    // Ở 360px toast phủ cả nút quay lại
    await closeToasts(page);
    await page.getByRole('link', { name: 'Về danh sách bài viết' }).click();
    await expect(page).toHaveURL(/\/admin\/posts$/);
  });

  test('xóa bản dịch rồi thêm lại: điền sẵn nội dung bản gốc, lưu bằng POST', async ({
    page,
    request,
  }) => {
    test.slow();
    const owner = await newOwner(page, request, 'e2e-post-edit');
    const { id, viTitle, enTitle } = await createPost(request, owner, {
      en: true,
    });
    await openEditor(page, id);

    // Tab bản gốc không có nút xóa
    await expect(
      pane(page).getByRole('button', { name: 'Xóa bản dịch' }),
    ).toHaveCount(0);
    await tab(page, /English/).click();
    await pane(page).getByRole('button', { name: 'Xóa bản dịch' }).click();
    await expect(dialog(page)).toContainText('Xóa bản dịch English?');
    await expect(dialog(page)).toContainText(enTitle);
    await dialog(page).getByRole('button', { name: 'Xóa bản dịch' }).click();
    await expect(page.locator('.toast')).toContainText(
      'Đã xóa bản dịch English.',
    );
    await expect(tab(page, /English/)).toContainText('Chưa có');
    expect(
      (await readPost(request, owner, id)).translations.map((t) => t.code),
    ).toEqual(['vi']);

    await pane(page).getByRole('button', { name: 'Thêm bản dịch' }).click();
    await expect(page.locator('#postTitle-en')).toHaveValue(viTitle);
    const newTitle = `Ha Giang again ${unique()}`;
    await page.locator('#postTitle-en').fill(newTitle);
    await closeToasts(page);
    await saveButton(page).click();
    await expect(page.locator('.toast').last()).toContainText(
      'Đã lưu bài viết.',
    );
    await expect(pane(page).locator('.translation-meta__slug')).toBeVisible();

    const en = (await readPost(request, owner, id)).translations.find(
      (t) => t.code === 'en',
    );
    expect([en?.title, en?.content, en?.status]).toEqual([
      newTitle,
      '<p>Xuất phát từ Hà Nội.</p>',
      'draft',
    ]);
  });

  test('rời màn khi chưa lưu: hỏi lại; Hủy thì ở lại, Rời trang thì đi', async ({
    page,
    request,
  }) => {
    // Tạo tài khoản, tạo bài, hai lần chuyển màn: ba project chạy song song thì dễ quá 30 giây
    test.slow();
    const owner = await newOwner(page, request, 'e2e-post-edit');
    const { id } = await createPost(request, owner);
    await openEditor(page, id);

    await page.locator('#postTitle-vi').fill(`Tiêu đề chưa lưu ${unique()}`);
    const back = page.getByRole('link', {
      name: 'Về danh sách bài viết',
    });
    await back.click();
    await expect(dialog(page)).toContainText('Rời trang khi chưa lưu?');
    await dialog(page).getByRole('button', { name: 'Hủy' }).click();
    await expect(dialog(page)).toBeHidden();
    await expect(page).toHaveURL(new RegExp(`/admin/posts/${id}/edit$`));

    await back.click();
    await dialog(page).getByRole('button', { name: 'Rời trang' }).click();
    await expect(page).toHaveURL(/\/admin\/posts$/);
  });

  test('bài của người khác: màn 403 tại chỗ, giữ URL', async ({
    page,
    request,
  }) => {
    await newOwner(page, request, 'e2e-post-edit');
    await page.goto('/admin/posts/1/edit');
    await expect(page.locator('.not-found__code')).toHaveText('403');
    await expect(page).toHaveURL(/\/admin\/posts\/1\/edit$/);
  });
});
