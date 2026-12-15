import { APIRequestContext } from '@playwright/test';

export type Role = 'blog_owner' | 'super_admin';

/** Tài khoản seed (backend/README.md), mật khẩu chung. Đổi email bằng biến môi trường nếu dữ liệu máy bạn khác. */
export const ACCOUNTS: Record<Role, string> = {
  blog_owner: process.env['E2E_OWNER_EMAIL'] ?? 'owner1@blog.local',
  super_admin: process.env['E2E_ADMIN_EMAIL'] ?? 'admin@blog.local',
};
const PASSWORD = process.env['E2E_PASSWORD'] ?? 'Password123';

/** File phiên đăng nhập do `auth.setup.ts` ghi, dùng làm `storageState` của test */
export const storageFile = (role: Role) => `e2e/.auth/${role}.json`;

export interface Session {
  accessToken: string;
  refreshToken: string;
  user: { fullName: string; email: string; role: string };
}

/** Đăng nhập qua API (đi qua proxy của `ng serve`), kiểm tra đúng role để lỗi dữ liệu seed báo rõ ràng. */
export async function login(
  request: APIRequestContext,
  role: Role,
): Promise<Session> {
  const email = ACCOUNTS[role];
  const res = await request.post('/api/v1/auth/login', {
    data: { email, password: PASSWORD },
  });
  const body = (await res.json()) as { data?: Session; code?: string };
  if (!res.ok() || !body.data) {
    throw new Error(
      `Đăng nhập ${email} lỗi (${res.status()} ${body.code ?? ''}). ` +
        'Đã dựng lại blog_test từ seed và bật backend với NODE_ENV=test chưa? (docs/phase-3-backend.md mục 6.4)',
    );
  }
  if (body.data.user.role !== role) {
    throw new Error(
      `${email} đang có role "${body.data.user.role}", test cần "${role}". ` +
        'Dựng lại blog_test từ seed (docs/phase-3-backend.md mục 6.4), hoặc đặt biến E2E_OWNER_EMAIL / E2E_ADMIN_EMAIL.',
    );
  }
  return body.data;
}

/** `storageState` chứa token trong localStorage, đúng key của TokenStorage */
export function stateOf(session: Session, origin: string) {
  return {
    cookies: [],
    origins: [
      {
        origin,
        localStorage: [
          { name: 'auth.accessToken', value: session.accessToken },
          { name: 'auth.refreshToken', value: session.refreshToken },
        ],
      },
    ],
  };
}
