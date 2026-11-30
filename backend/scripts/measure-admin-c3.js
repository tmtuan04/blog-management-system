'use strict';

require('dotenv').config({ quiet: true });

const mysql = require('mysql2/promise');
const { performance } = require('node:perf_hooks');
const fs = require('node:fs');

const BASE_URL = 'http://localhost:3001/api/v1';
const REPORT = 'D:/Downloads/blog-api-reports/c3-admin-perf.json';

async function main() {
  if (
    process.env.DB_NAME !== 'blog_c3_20261130' ||
    process.env.REDIS_DB !== '2'
  ) {
    throw new Error('DUNG: Cau hinh khong phai moi truong C3');
  }

  const db = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  });

  let email;

  try {
    const [[count]] = await db.query('SELECT COUNT(*) AS total FROM posts');

    if (Number(count.total) !== 10000) {
      throw new Error('Database chua du 10000 bai');
    }

    const [users] = await db.query(
      'SELECT email FROM users WHERE id = 2 LIMIT 1',
    );

    if (!users.length) {
      throw new Error('Khong tim thay tai khoan mau ID 2');
    }

    email = users[0].email;
  } finally {
    await db.end();
  }

  // Mat khau tai khoan mau tu Seeder cua du an.
  // Khong su dung tai khoan production.
  const password = process.env.C3_SEED_PASSWORD || 'Password123';

  const loginResponse = await fetch(`${BASE_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });

  const loginBody = await loginResponse.json();

  if (!loginResponse.ok) {
    throw new Error(`Dang nhap that bai: HTTP ${loginResponse.status}`);
  }

  const token = loginBody.data?.accessToken || loginBody.accessToken;

  if (!token) {
    throw new Error('Khong tim thay accessToken trong response');
  }

  console.log('Dang nhap tai khoan mau thanh cong');
  console.log('Bat dau do GET /admin/posts...');

  const start = performance.now();

  const response = await fetch(`${BASE_URL}/admin/posts?page=1&limit=10`, {
    headers: {
      Authorization: `Bearer ${token}`,
      'Accept-Language': 'vi',
    },
  });

  const result = await response.json();
  const elapsedMs = performance.now() - start;

  const summary = {
    api: 'GET /api/v1/admin/posts',
    database: 'blog_c3_20261130',
    numberOfPosts: 10000,
    httpStatus: response.status,
    success: result.success,
    returnedPosts: Array.isArray(result.data) ? result.data.length : null,
    pagination: result.meta || null,
    responseTimeMs: Number(elapsedMs.toFixed(3)),
    thresholdMs: 500,
    result:
      response.status === 200 &&
      result.success === true &&
      Array.isArray(result.data) &&
      elapsedMs < 500
        ? 'PASS'
        : 'FAIL',
  };

  fs.writeFileSync(REPORT, JSON.stringify(summary, null, 2), 'utf8');

  console.log('HTTP:', summary.httpStatus);
  console.log('So bai tra ve:', summary.returnedPosts);
  console.log('Thoi gian:', summary.responseTimeMs, 'ms');
  console.log('Ket qua:', summary.result);
  console.log('Da luu bao cao:', REPORT);
}

main().catch((error) => {
  console.error('LOI:', error.message);
  process.exitCode = 1;
});
