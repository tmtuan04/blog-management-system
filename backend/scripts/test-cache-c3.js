/**
 * C3 (Phase 3): kiểm tra cache invalidation (docs/phase-3-backend.md mục 9, "Sửa bài, danh mục thì
 * lần gọi danh sách tiếp theo thấy dữ liệu mới").
 * Kịch bản: làm nóng cache danh sách, sửa bài id=10000 (owner id=2) rồi danh mục id=1 (admin id=1),
 * kiểm tra key cache đã bị xóa và dữ liệu trả về là dữ liệu mới, cuối cùng trả lại dữ liệu gốc.
 *
 * Cần: server đang chạy, đã chạy npm run db:seed rồi npm run db:seed:perf.
 * Kết quả: file backend/reports/c3-cache-invalidation.json.
 */
'use strict';

const assert = require('node:assert/strict');
const {
  TARGET_POSTS,
  BASE_URL,
  assertSafeEnv,
  connectDb,
  connectRedis,
  writeReport,
  countPosts,
  loginAs,
} = require('./c3-env');

const LIST_KEY = 'cache:posts:list:vi:1:10';
const CATEGORY_POSTS_KEY = 'cache:posts:category:vi:1:1:10';
const CATEGORY_LIST_KEY = 'cache:categories:list:vi';
const KEYS = [LIST_KEY, CATEGORY_POSTS_KEY, CATEGORY_LIST_KEY];

const redis = connectRedis();

async function ttl(key) {
  return redis.ttl(key);
}

async function readTtls() {
  const values = await Promise.all(KEYS.map((key) => ttl(key)));
  return Object.fromEntries(KEYS.map((key, i) => [key, values[i]]));
}

async function api(route, method = 'GET', token, body) {
  const headers = {
    'Accept-Language': 'vi',
    'Content-Type': 'application/json',
  };

  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(`${BASE_URL}${route}`, {
    method,
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });

  const result = await response.json();

  if (!response.ok || result.success !== true) {
    throw new Error(`${method} ${route}: HTTP ${response.status}`);
  }

  return result.data;
}

async function warmCache() {
  await api('/posts?page=1&limit=10');
  await api('/categories/lap-trinh/posts?page=1&limit=10');
  await api('/categories');

  const result = await readTtls();

  for (const key of KEYS) {
    assert.ok(result[key] > 0, `Chưa có cache: ${key}`);
  }

  return result;
}

async function checkInvalidation() {
  const result = await readTtls();

  for (const key of KEYS) {
    assert.equal(result[key], -2, `Cache chưa bị xóa: ${key}`);
  }

  return result;
}

async function main() {
  assertSafeEnv();

  const db = await connectDb();

  const report = {
    database: process.env.DB_NAME,
    redisDb: Number(process.env.REDIS_DB || 0),
    timestamp: new Date().toISOString(),
    post: { result: 'NOT_RUN' },
    category: { result: 'NOT_RUN' },
  };

  try {
    assert.ok(
      (await countPosts(db)) >= TARGET_POSTS,
      `Cần ít nhất ${TARGET_POSTS} bài. Chạy npm run db:seed:perf trước.`,
    );

    const [[post]] = await db.query(
      `SELECT t.excerpt, t.slug
       FROM post_translations t
       JOIN languages l ON l.id = t.language_id
       JOIN posts p ON p.id = t.post_id
       WHERE p.id = 10000 AND p.user_id = 2
       AND l.code = 'vi'`,
    );

    assert.ok(post, 'Không tìm thấy bài id=10000 của owner id=2');

    const [categories] = await db.query(
      `SELECT l.code, ct.name, ct.slug
       FROM category_translations ct
       JOIN languages l ON l.id = ct.language_id
       WHERE ct.category_id = 1`,
    );

    const originalNames = Object.fromEntries(
      categories.map((row) => [row.code, row.name]),
    );

    assert.equal(
      categories.find((row) => row.code === 'vi')?.slug,
      'lap-trinh',
    );

    const owner = await loginAs(db, 2);

    const admin = await loginAs(db, 1);

    // TEST 01: Post cache invalidation
    console.log('\nTEST 01: POST CACHE INVALIDATION');

    const postRoute = '/admin/posts/10000/translations/vi';
    const marker = 'C3 cache invalidation test';

    try {
      report.post.before = await warmCache();

      await api(postRoute, 'PATCH', owner, {
        excerpt: marker,
      });

      report.post.after = await checkInvalidation();

      const posts = await api('/posts?page=1&limit=10');

      const updated = posts.find((item) => item.slug === post.slug);

      assert.equal(updated?.excerpt, marker);

      report.post.freshData = true;
      report.post.result = 'PASS';

      console.log('POST CACHE: PASS');
    } finally {
      await api(postRoute, 'PATCH', owner, {
        excerpt: post.excerpt ?? '',
      });

      const [[restored]] = await db.query(
        `SELECT t.excerpt
         FROM post_translations t
         JOIN languages l ON l.id = t.language_id
         WHERE t.post_id = 10000 AND l.code = 'vi'`,
      );

      report.post.restored = restored.excerpt === post.excerpt;
      assert.ok(report.post.restored, 'Không trả lại được excerpt gốc của bài');

      console.log('Original excerpt restored');
    }

    // TEST 02: Category cache invalidation
    console.log('\nTEST 02: CATEGORY CACHE INVALIDATION');

    const categoryRoute = '/admin/categories/1';
    const newName = 'Lap trinh C3 Cache Test';

    try {
      report.category.before = await warmCache();

      await api(categoryRoute, 'PATCH', admin, {
        names: {
          ...originalNames,
          vi: newName,
        },
      });

      report.category.after = await checkInvalidation();

      const posts = await api('/posts?page=1&limit=10');

      const updated = posts.find((item) => item.slug === post.slug);

      assert.equal(updated?.category?.name, newName);

      report.category.freshData = true;
      report.category.result = 'PASS';

      console.log('CATEGORY CACHE: PASS');
    } finally {
      await api(categoryRoute, 'PATCH', admin, {
        names: originalNames,
      });

      const [restored] = await db.query(
        `SELECT l.code, ct.name, ct.slug
         FROM category_translations ct
         JOIN languages l ON l.id = ct.language_id
         WHERE ct.category_id = 1`,
      );

      report.category.restored =
        restored.length === categories.length &&
        categories.every((original) =>
          restored.some(
            (row) =>
              row.code === original.code &&
              row.name === original.name &&
              row.slug === original.slug,
          ),
        );

      assert.ok(
        report.category.restored,
        'Không trả lại được tên gốc của danh mục',
      );

      console.log('Original category restored');
    }
  } catch (error) {
    report.error = error.message;
    process.exitCode = 1;
    console.error('FAIL:', error.message);
  } finally {
    await db.end();
    redis.disconnect();

    console.log(
      '\nĐã lưu báo cáo:',
      writeReport('c3-cache-invalidation.json', report),
    );
  }
}

main().catch((error) => {
  console.error('ERROR:', error.message);
  process.exitCode = 1;
});
