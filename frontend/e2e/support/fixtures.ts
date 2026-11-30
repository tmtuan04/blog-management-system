import { Page, expect, test as base } from '@playwright/test';

export type Theme = 'light' | 'dark';

/**
 * `test` dùng chung cho mọi file *.e2e.ts:
 * - Trang có lỗi JavaScript hoặc `console.error` thì test hỏng (trừ request bị trình duyệt hủy khi chuyển trang).
 * - `prepare(page, { lang, theme })`: đặt ngôn ngữ, theme trước khi trang tải.
 */
export const test = base.extend<{ consoleGuard: void }>({
  consoleGuard: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
      page.on('console', (msg) => {
        if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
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
