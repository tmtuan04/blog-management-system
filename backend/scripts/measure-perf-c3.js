/**
 * C3 (Phase 3): đo thời gian 4 API danh sách với 10.000 bài (requirements 6.2, dưới 500 ms).
 * Tiêu chí ở docs/phase-3-backend.md mục 9: đo lần gọi đầu, chưa có cache. Vì vậy trước
 * mỗi lần gọi, script xóa toàn bộ key cache:* trong Redis DB mà server đang dùng.
 *
 * Cần: server đang chạy (npm run start:dev), đã chạy npm run db:seed rồi npm run db:seed:perf.
 * Biến tùy chọn: C3_RUNS (số lần đo mỗi API, mặc định 5), C3_SEARCH_Q (từ khóa, mặc định "backend"),
 * C3_API_URL, C3_REPORT_DIR, C3_SEED_PASSWORD.
 * Kết quả: bảng trên console và file backend/reports/c3-perf.json. API đạt khi lần chậm nhất < 500 ms.
 */
'use strict';

const { performance } = require('node:perf_hooks');
const {
  TARGET_POSTS,
  BASE_URL,
  assertSafeEnv,
  connectDb,
  connectRedis,
  clearCache,
  writeReport,
  countPosts,
  loginAs,
} = require('./c3-env');

const THRESHOLD_MS = 500;
const RUNS = Number(process.env.C3_RUNS || 5);
const SEARCH_Q = process.env.C3_SEARCH_Q || 'backend';
const OWNER_ID = 2;
const CATEGORY_ID = 1;

async function measureOnce(redis, route, token) {
  await clearCache(redis);

  const headers = { 'Accept-Language': 'vi' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const start = performance.now();
  const response = await fetch(`${BASE_URL}${route}`, { headers });
  const body = await response.json();
  const elapsedMs = performance.now() - start;

  const ok = response.ok && body.success === true && Array.isArray(body.data);
  if (!ok) throw new Error(`GET ${route}: HTTP ${response.status}`);

  return {
    elapsedMs,
    returned: body.data.length,
    total: body.meta?.total ?? null,
  };
}

const round = (ms) => Number(ms.toFixed(1));

async function main() {
  assertSafeEnv();

  const db = await connectDb();
  let token;
  let categorySlug;
  try {
    const total = await countPosts(db);
    if (total < TARGET_POSTS) {
      throw new Error(
        `Mới có ${total} bài, cần ít nhất ${TARGET_POSTS}. Chạy npm run db:seed:perf trước.`,
      );
    }

    const [[category]] = await db.query(
      `SELECT ct.slug FROM category_translations ct
       JOIN languages l ON l.id = ct.language_id
       WHERE ct.category_id = ? AND l.code = 'vi'`,
      [CATEGORY_ID],
    );
    if (!category)
      throw new Error(
        `Không tìm thấy bản dịch vi của danh mục id=${CATEGORY_ID}.`,
      );
    categorySlug = category.slug;

    token = await loginAs(db, OWNER_ID);
  } finally {
    await db.end();
  }

  const apis = [
    { name: 'GET /posts', route: '/posts?page=1&limit=10' },
    {
      name: 'GET /categories/:slug/posts',
      route: `/categories/${categorySlug}/posts?page=1&limit=10`,
    },
    {
      name: 'GET /search',
      route: `/search?q=${encodeURIComponent(SEARCH_Q)}&page=1&limit=10`,
    },
    {
      name: 'GET /admin/posts',
      route: '/admin/posts?page=1&limit=10',
      auth: true,
    },
  ];

  const redis = connectRedis();
  const results = [];
  try {
    for (const api of apis) {
      const samples = [];
      let last;
      for (let i = 0; i < RUNS; i++) {
        last = await measureOnce(
          redis,
          api.route,
          api.auth ? token : undefined,
        );
        samples.push(last.elapsedMs);
      }
      const maxMs = Math.max(...samples);
      results.push({
        api: api.name,
        route: api.route,
        returned: last.returned,
        total: last.total,
        samplesMs: samples.map(round),
        minMs: round(Math.min(...samples)),
        avgMs: round(samples.reduce((sum, ms) => sum + ms, 0) / samples.length),
        maxMs: round(maxMs),
        result: maxMs < THRESHOLD_MS ? 'PASS' : 'FAIL',
      });
    }
  } finally {
    await clearCache(redis);
    redis.disconnect();
  }

  console.table(
    results.map(({ api, total, minMs, avgMs, maxMs, result }) => ({
      api,
      total,
      minMs,
      avgMs,
      maxMs,
      result,
    })),
  );

  const report = writeReport('c3-perf.json', {
    database: process.env.DB_NAME,
    timestamp: new Date().toISOString(),
    runsPerApi: RUNS,
    cache: 'cleared before every request',
    thresholdMs: THRESHOLD_MS,
    results,
  });
  console.log('Đã lưu báo cáo:', report);

  if (results.some((r) => r.result !== 'PASS')) process.exitCode = 1;
}

main().catch((error) => {
  console.error('Lỗi đo hiệu năng:', error.message);
  process.exitCode = 1;
});
