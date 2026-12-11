import { defineConfig, devices } from '@playwright/test';

/**
 * Test trình duyệt (e2e) và chụp màn hình cho PR. Hướng dẫn: e2e/README.md.
 *
 * Cần backend chạy ở chế độ test trên `blog_test` vừa seed (`NODE_ENV=test`, docs/phase-3-backend.md mục 6.4),
 * không chạy với backend dev: test tạo tài khoản, bài thử sẽ nằm lại trong `blog_dev`. Frontend thì Playwright tự
 * bật `npm start` nếu cổng 4200 chưa có ai chạy.
 * Trình duyệt dùng Chrome, Edge cài sẵn trên máy (`channel`), không tải bộ trình duyệt của Playwright.
 */
const BASE_URL = 'http://localhost:4200';

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.e2e.ts',
  outputDir: './e2e/.output',
  globalSetup: './e2e/global-setup.ts',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  // `ng serve` vừa bật còn build dần từng phần: lượt đầu một trang có thể mất 10-20 giây
  expect: { timeout: 15_000 },
  reporter: [
    ['list'],
    ['html', { outputFolder: 'e2e/.report', open: 'never' }],
  ],
  use: {
    baseURL: BASE_URL,
    // Ngôn ngữ trình duyệt quyết định ngôn ngữ lần đầu (UC09): cố định `vi` để câu chữ trong test ổn định
    locale: 'vi-VN',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'setup', testMatch: 'auth.setup.ts' },
    {
      name: 'chrome',
      use: { ...devices['Desktop Chrome'], channel: 'chrome' },
      dependencies: ['setup'],
    },
    {
      // 360px như checklist PR (docs/phase-4-huong-dan.md mục 6)
      name: 'chrome-360',
      use: {
        ...devices['Desktop Chrome'],
        channel: 'chrome',
        viewport: { width: 360, height: 740 },
        hasTouch: true,
      },
      dependencies: ['setup'],
    },
    {
      name: 'edge',
      use: { ...devices['Desktop Edge'], channel: 'msedge' },
      dependencies: ['setup'],
    },
  ],
  webServer: {
    command: 'npm start',
    url: BASE_URL,
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
