import { APIRequestContext, Page } from '@playwright/test';
import { expect, test } from './support/fixtures';
import { storageFile } from './support/accounts';
import { Owner, newOwner as createOwner, unique } from './support/owners';

/**
 * Màn danh sách bài viết admin `/admin/posts` (UC13) với backend thật.
 * Mỗi test dùng một Blog Owner mới (Super Admin tạo qua `POST /admin/users`, email `e2e-posts-...`) và
 * tạo bài qua API: danh sách, số đếm chỉ có bài của test đó, xóa bài không đụng dữ liệu seed.
 */
const newOwner = (page: Page, request: APIRequestContext) =>
  createOwner(page, request, 'e2e-posts');

/**
 * Tạo bài + bản gốc tiếng Việt qua API. Tiêu đề thêm hậu tố riêng của lần chạy: các project (chrome,
 * chrome-360, edge) chạy song song, tạo cùng tiêu đề cùng lúc thì backend trả 409 vì trùng slug
 * (generateUniqueSlug kiểm tra rồi mới ghi, hai request đến cùng lúc đều thấy slug còn trống).
 * Dòng trong bảng vẫn tìm được bằng tiêu đề gốc (`row()` lọc theo chuỗi con).
 */
async function createPost(
  request: APIRequestContext,
  owner: Owner,
  title: string,
  status: 'draft' | 'published' | 'archived',
): Promise<number> {
  const res = await request.post('/api/v1/admin/posts', {
    headers: { Authorization: `Bearer ${owner.token}` },
    data: {
      languageCode: 'vi',
      categoryId: owner.categoryId,
      translation: {
        title: `${title} ${unique()}`,
        content: '<p>Nội dung thử</p>',
        status,
      },
    },
  });
  expect(
    res.ok(),
    `Tạo bài "${title}": ${res.status()} ${await res.text()}`,
  ).toBe(true);
  return ((await res.json()) as { data: { id: number } }).data.id;
}

/** Dòng của bảng có tiêu đề này */
const row = (page: Page, title: string) =>
  page.locator('.post-table tbody tr').filter({ hasText: title });

test.describe('danh sách bài viết admin', () => {
  test('khách mở /admin/posts: về đăng nhập kèm returnUrl', async ({
    page,
  }) => {
    await page.goto('/admin/posts?status=draft');
    await expect(page).toHaveURL(
      '/login?returnUrl=%2Fadmin%2Fposts%3Fstatus%3Ddraft',
    );
  });

  test('chưa có bài: empty-state có nút viết bài đầu tiên', async ({
    page,
    request,
  }) => {
    await newOwner(page, request);
    await page.goto('/admin/posts');

    await expect(page).toHaveTitle('Bài viết của bạn · Inkwell');
    await expect(
      page.getByRole('heading', { name: 'Bạn chưa có bài viết nào' }),
    ).toBeVisible();
    await expect(
      page.getByRole('link', { name: 'Viết bài đầu tiên' }),
    ).toHaveAttribute('href', '/admin/posts/new');
  });

  test('tab trạng thái có số đếm, lọc và tìm ghi lên URL, Back giữ đúng bộ lọc', async ({
    page,
    request,
  }) => {
    // Nhiều bước điều hướng, mỗi bước chờ API: 30 giây không đủ khi chạy song song nhiều project
    test.slow();
    const owner = await newOwner(page, request);
    await createPost(request, owner, 'E2E bài nháp thứ nhất', 'draft');
    await createPost(request, owner, 'E2E bài nháp thứ hai', 'draft');
    await createPost(request, owner, 'E2E bài đã đăng', 'published');
    await page.goto('/admin/posts');

    const tabs = page.locator('.page-tabs__link');
    await expect(tabs).toHaveText(['Tất cả3', 'Nháp2', 'Đã đăng1', 'Lưu trữ0']);
    await expect(page.locator('.post-table tbody tr')).toHaveCount(3);

    await tabs.filter({ hasText: 'Nháp' }).click();
    await expect(page).toHaveURL('/admin/posts?status=draft');
    await expect(tabs.nth(1)).toHaveAttribute('aria-current', 'page');
    await expect(page.locator('.post-table tbody tr')).toHaveCount(2);

    // Gõ tìm: chờ debounce rồi mới đổi URL; giữ tab đang chọn
    await page.getByLabel('Tìm theo tiêu đề').fill('thứ hai');
    await expect(page).toHaveURL(
      '/admin/posts?status=draft&q=th%E1%BB%A9%20hai',
    );
    await expect(page.locator('.post-table tbody tr')).toHaveCount(1);
    await expect(row(page, 'E2E bài nháp thứ hai')).toBeVisible();
    // Số đếm theo từ khóa, không theo tab
    await expect(tabs).toHaveText(['Tất cả1', 'Nháp1', 'Đã đăng0', 'Lưu trữ0']);

    // Không khớp: empty-state riêng, "Xóa bộ lọc" bỏ hết
    await tabs.filter({ hasText: 'Đã đăng' }).click();
    await expect(
      page.getByRole('heading', { name: 'Không tìm thấy bài viết nào' }),
    ).toBeVisible();

    await page.goBack();
    await expect(page).toHaveURL(
      '/admin/posts?status=draft&q=th%E1%BB%A9%20hai',
    );
    await expect(page.getByLabel('Tìm theo tiêu đề')).toHaveValue('thứ hai');

    await tabs.filter({ hasText: 'Đã đăng' }).click();
    await page.getByRole('button', { name: 'Xóa bộ lọc' }).click();
    await expect(page).toHaveURL('/admin/posts');
    await expect(page.getByLabel('Tìm theo tiêu đề')).toHaveValue('');
    await expect(page.locator('.post-table tbody tr')).toHaveCount(3);
  });

  test('xóa bài: hộp xác nhận có tên bài, xong thì dòng mất, số đếm giảm', async ({
    page,
    request,
  }) => {
    const owner = await newOwner(page, request);
    await createPost(request, owner, 'E2E bài giữ lại', 'published');
    await createPost(request, owner, 'E2E bài sẽ xóa', 'draft');
    await page.goto('/admin/posts');

    // Menu thao tác gắn vào body (container="body"), không nằm trong dòng. Bảng chỉ có 2 dòng:
    // menu phải hiện đủ, không bị .table-responsive cắt (toBeInViewport tính cả phần bị overflow che)
    const menu = page.locator('.dropdown-menu.show');
    const target = row(page, 'E2E bài sẽ xóa');
    await target.getByRole('button', { name: 'Thao tác' }).click();
    await expect(menu.getByRole('button', { name: 'Xóa' })).toBeInViewport();
    await menu.getByRole('button', { name: 'Xóa' }).click();

    const dialog = page.getByRole('dialog');
    await expect(
      dialog.getByRole('heading', { name: 'Xóa bài viết?' }),
    ).toBeVisible();
    await expect(dialog).toContainText('E2E bài sẽ xóa');

    // Hủy: không xóa
    await dialog.getByRole('button', { name: 'Hủy' }).click();
    await expect(dialog).toBeHidden();
    await expect(target).toBeVisible();

    await target.getByRole('button', { name: 'Thao tác' }).click();
    await menu.getByRole('button', { name: 'Xóa' }).click();
    await dialog.getByRole('button', { name: 'Xóa' }).click();

    await expect(dialog).toBeHidden();
    await expect(page.getByText('Đã xóa bài viết.')).toBeVisible();
    await expect(target).toHaveCount(0);
    await expect(row(page, 'E2E bài giữ lại')).toBeVisible();
    await expect(page.locator('.page-tabs__link').first()).toHaveText(
      'Tất cả1',
    );
  });

  test('"Xem trên blog" mở bản dịch đã đăng ở ngôn ngữ đang chọn', async ({
    page,
    request,
  }) => {
    const owner = await newOwner(page, request);
    await createPost(request, owner, 'E2E bài để xem trên blog', 'published');
    await createPost(request, owner, 'E2E bài nháp không xem được', 'draft');
    await page.goto('/admin/posts');

    // Menu thao tác gắn vào body (container="body"), không nằm trong dòng
    const menu = page.locator('.dropdown-menu.show');

    const published = row(page, 'E2E bài để xem trên blog');
    await published.getByRole('button', { name: 'Thao tác' }).click();
    await expect(
      menu.getByRole('link', { name: 'Xem trên blog', exact: true }),
    ).toHaveAttribute('href', /^\/posts\/e2e-bai-de-xem-tren-blog/);
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);

    const draft = row(page, 'E2E bài nháp không xem được');
    await draft.getByRole('button', { name: 'Thao tác' }).click();
    await expect(menu.getByRole('button', { name: 'Xóa' })).toBeVisible();
    await expect(
      menu.getByRole('link', { name: 'Xem trên blog', exact: true }),
    ).toHaveCount(0);
  });

  test('Super Admin gỡ rồi xóa bài của người khác, không thấy bản nháp', async ({
    page,
    request,
    browser,
  }) => {
    test.slow();
    const owner = await newOwner(page, request);
    const key = unique();
    await createPost(request, owner, `E2E gỡ ${key} đã đăng`, 'published');
    await createPost(request, owner, `E2E gỡ ${key} còn nháp`, 'draft');

    const context = await browser.newContext({
      storageState: storageFile('super_admin'),
      viewport: page.viewportSize(),
    });
    const admin = await context.newPage();
    await admin.goto(`/admin/posts?q=${key}`);
    await expect(
      admin.getByRole('heading', { name: 'Tất cả bài viết' }),
    ).toBeVisible();
    await expect(admin.locator('.post-table tbody tr')).toHaveCount(1);
    const target = row(admin, 'đã đăng');
    await expect(target).toContainText('Người Thử Bài Viết');
    await expect(target.getByRole('link')).toHaveCount(0);

    const menu = admin.locator('.dropdown-menu.show');
    const dialog = admin.getByRole('dialog');
    await target.getByRole('button', { name: 'Thao tác' }).click();
    await menu.getByRole('button', { name: 'Gỡ bài' }).click();
    await dialog.getByRole('button', { name: 'Gỡ bài' }).click();
    await expect(admin.getByText('Đã gỡ bài viết.')).toBeVisible();
    await expect(target).toContainText('Lưu trữ');

    await target.getByRole('button', { name: 'Thao tác' }).click();
    await expect(menu.getByRole('button', { name: 'Gỡ bài' })).toHaveCount(0);
    await menu.getByRole('button', { name: 'Xóa' }).click();
    await dialog.getByRole('button', { name: 'Xóa' }).click();
    await expect(admin.getByText('Đã xóa bài viết.')).toBeVisible();
    await expect(target).toHaveCount(0);
    await context.close();
  });
});
