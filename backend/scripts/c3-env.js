/**
 * Cấu hình chung cho các script C3 (seed hiệu năng, đo thời gian, kiểm tra cache).
 * Đọc backend/.env giống server, nên script và server luôn dùng cùng database và Redis DB.
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const mysql = require('mysql2/promise');
const Redis = require('ioredis');

require('dotenv').config({
  path: path.join(__dirname, '..', '.env'),
  quiet: true,
});

const TARGET_POSTS = 10000;
const SEED_PASSWORD = process.env.C3_SEED_PASSWORD || 'Password123';
const BASE_URL =
  process.env.C3_API_URL ||
  `http://localhost:${process.env.PORT || 3000}/api/v1`;
const REPORT_DIR =
  process.env.C3_REPORT_DIR || path.join(__dirname, '..', 'reports');

/** Dừng nếu đang trỏ vào production hoặc thiếu cấu hình database. */
function assertSafeEnv() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Dừng: không chạy script C3 khi NODE_ENV=production.');
  }
  if (!process.env.DB_NAME) {
    throw new Error('Dừng: thiếu DB_NAME trong backend/.env.');
  }
  console.log(
    `Database: ${process.env.DB_NAME}; Redis DB: ${process.env.REDIS_DB || 0}; API: ${BASE_URL}`,
  );
}

function connectDb() {
  return mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    charset: 'utf8mb4',
  });
}

function connectRedis() {
  return new Redis({
    host: process.env.REDIS_HOST || '127.0.0.1',
    port: Number(process.env.REDIS_PORT || 6379),
    password: process.env.REDIS_PASSWORD || undefined,
    db: Number(process.env.REDIS_DB || 0),
  });
}

/** Xóa mọi key cache (cache:*) để lần gọi kế tiếp chắc chắn đọc từ MySQL. */
async function clearCache(redis) {
  let cursor = '0';
  let deleted = 0;
  do {
    const [next, keys] = await redis.scan(
      cursor,
      'MATCH',
      'cache:*',
      'COUNT',
      500,
    );
    if (keys.length) deleted += await redis.del(...keys);
    cursor = next;
  } while (cursor !== '0');
  return deleted;
}

/** Ghi báo cáo JSON vào backend/reports/ (hoặc C3_REPORT_DIR), trả về đường dẫn file. */
function writeReport(fileName, data) {
  fs.mkdirSync(REPORT_DIR, { recursive: true });
  const file = path.join(REPORT_DIR, fileName);
  fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf8');
  return file;
}

async function countPosts(db) {
  const [[{ total }]] = await db.query('SELECT COUNT(*) AS total FROM posts');
  return Number(total);
}

/** Đăng nhập bằng tài khoản seed theo id, trả về access token. */
async function loginAs(db, userId) {
  const [[user]] = await db.query('SELECT email FROM users WHERE id = ?', [
    userId,
  ]);
  if (!user) throw new Error(`Không tìm thấy tài khoản seed id=${userId}.`);

  const response = await fetch(`${BASE_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: user.email, password: SEED_PASSWORD }),
  });
  const body = await response.json();
  const token = body.data?.accessToken;
  if (!response.ok || !token) {
    throw new Error(
      `Đăng nhập tài khoản id=${userId} thất bại: HTTP ${response.status}.`,
    );
  }
  return token;
}

module.exports = {
  TARGET_POSTS,
  BASE_URL,
  assertSafeEnv,
  connectDb,
  connectRedis,
  clearCache,
  writeReport,
  countPosts,
  loginAs,
};
