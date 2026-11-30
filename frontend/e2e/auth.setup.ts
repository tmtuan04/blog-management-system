import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { test as setup } from '@playwright/test';
import { Role, login, stateOf, storageFile } from './support/accounts';

/**
 * Đăng nhập mỗi role một lần cho cả lượt chạy, ghi phiên vào e2e/.auth/<role>.json.
 * Test dùng: `test.use({ storageState: storageFile('blog_owner') })`.
 */
for (const role of ['blog_owner', 'super_admin'] as Role[]) {
  setup(`đăng nhập ${role}`, async ({ request, baseURL }) => {
    const session = await login(request, role);
    const file = storageFile(role);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify(stateOf(session, baseURL!), null, 2));
  });
}
