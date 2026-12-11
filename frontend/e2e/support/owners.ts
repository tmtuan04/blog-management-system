import { APIRequestContext, Page, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { login } from './accounts';

/**
 * Blog Owner riêng cho từng test (e2e/README.md): Super Admin tạo qua `POST /admin/users`, bài của test chỉ
 * thuộc tài khoản này nên số đếm, danh sách không lẫn dữ liệu seed hay test khác.
 */
const PASSWORD = 'Password123';

export interface Owner {
  token: string;
  /** Danh mục đầu tiên của `GET /categories`, để tạo bài qua API */
  categoryId: number;
}

/** Hậu tố không trùng giữa các worker chạy song song (`Date.now()` + bộ đếm riêng mỗi worker vẫn trùng được) */
export const unique = () => randomUUID().slice(0, 8);

/**
 * Tạo Blog Owner mới (email `<prefix>-<hậu tố>@blog.local`), đăng nhập, đặt token vào localStorage của trang.
 * Sau đó `page.goto(...)` là đã đăng nhập.
 */
export async function newOwner(
  page: Page,
  request: APIRequestContext,
  prefix: string,
): Promise<Owner> {
  const admin = await login(request, 'super_admin');
  const email = `${prefix}-${unique()}@blog.local`;
  const created = await request.post('/api/v1/admin/users', {
    headers: { Authorization: `Bearer ${admin.accessToken}` },
    data: {
      fullName: 'Người Thử Bài Viết',
      email,
      password: PASSWORD,
      role: 'blog_owner',
    },
  });
  expect(
    created.ok(),
    `Tạo Blog Owner thử: ${created.status()} ${await created.text()}`,
  ).toBe(true);

  const res = await request.post('/api/v1/auth/login', {
    data: { email, password: PASSWORD },
  });
  const { data } = (await res.json()) as {
    data: { accessToken: string; refreshToken: string };
  };
  await page.goto('/khong-co-trang-nay');
  await page.evaluate((tokens) => {
    localStorage.setItem('auth.accessToken', tokens.accessToken);
    localStorage.setItem('auth.refreshToken', tokens.refreshToken);
  }, data);

  const categories = await request.get('/api/v1/categories');
  const [category] = ((await categories.json()) as { data: { id: number }[] })
    .data;
  return { token: data.accessToken, categoryId: category.id };
}
