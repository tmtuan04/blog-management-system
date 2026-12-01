import { Page, expect, test as base } from '@playwright/test';

export type Theme = 'light' | 'dark';

/**
 * Trình duyệt tự in dòng này cho mọi response 4xx. Màn xử lý 4xx là chuyện bình thường (sai mật khẩu → 401,
 * slug sai → 404), nên không tính là lỗi trang. 5xx vẫn tính.
 */
const EXPECTED_4XX =
  /^Failed to load resource: the server responded with a status of 4\d\d\b/;

/**
 * `test` dùng chung cho mọi file *.e2e.ts:
 * - Trang có lỗi JavaScript hoặc `console.error` thì test hỏng (trừ log mạng của response 4xx).
 * - `prepare(page, { lang, theme })`: đặt ngôn ngữ, theme trước khi trang tải.
 */
export const test = base.extend<{ consoleGuard: void }>({
  consoleGuard: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
      page.on('console', (msg) => {
        if (msg.type() !== 'error' || EXPECTED_4XX.test(msg.text())) return;
        errors.push(`console.error: ${msg.text()}`);
      });
      await use();
      expect(errors, 'Lỗi trên trang').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

/**
 * Ghi `lang`, `theme` vào localStorage trước khi app khởi động (cùng key với LanguageService, ThemeService).
 * Theme tối còn đặt thẳng `data-bs-theme` sau khi tải, cho đến khi C1 có script chặn trong index.html.
 */
export async function prepare(
  page: Page,
  { lang = 'vi', theme = 'light' }: { lang?: 'vi' | 'en'; theme?: Theme } = {},
): Promise<void> {
  await page.addInitScript(
    ([l, t]) => {
      localStorage.setItem('lang', l);
      localStorage.setItem('theme', t);
      document.addEventListener('DOMContentLoaded', () =>
        document.documentElement.setAttribute('data-bs-theme', t),
      );
    },
    [lang, theme] as const,
  );
}

/** Chiều rộng viewport hẹp hơn md (768px): header mobile */
export function isMobile(page: Page): boolean {
  return (page.viewportSize()?.width ?? 1280) < 768;
}
