/**
 * C3 (Phase 3): tạo dữ liệu đo hiệu năng, KHÔNG chạy cùng db:seed thông thường.
 * Chỉ hoạt động trên database blog_c3_20261130.
 * Sau khi chạy: tổng cộng chính xác 10.000 bản ghi trong bảng posts.
 * Các bài thêm có một bản dịch tiếng Việt đã published để kiểm tra
 * GET /posts, /categories/:slug/posts, /search và /admin/posts.
 */
const path = require('node:path');
const mysql = require('mysql2/promise');
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });

const DATABASE = 'blog_c3_20261130';
const TARGET_POSTS = 10000;
const BATCH_SIZE = 250;

async function main() {
  if (process.env.DB_NAME !== DATABASE) {
    throw new Error(`DUNG: DB_NAME phai la ${DATABASE}, hien tai: ${process.env.DB_NAME || '(trong)'}`);
  }

  const db = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: DATABASE,
    charset: 'utf8mb4',
  });

  try {
    const [[{ dbName }]] = await db.query('SELECT DATABASE() AS dbName');
    if (dbName !== DATABASE) throw new Error('Ket noi nham database!');

    const [[{ total }]] = await db.query('SELECT COUNT(*) AS total FROM posts');
    const remaining = TARGET_POSTS - Number(total);
    console.log(`Database: ${dbName}; posts hien co: ${total}; muc tieu: ${TARGET_POSTS}`);
    if (remaining < 0) {
      throw new Error('So bai da vuot 10000. Dung lai de kiem tra; script khong xoa du lieu.');
    }
    if (remaining === 0) {
      console.log('Da co du 10000 posts. Khong them trung.');
      return;
    }

    const [[language]] = await db.query("SELECT id FROM languages WHERE code='vi' LIMIT 1");
    const [[author]] = await db.query('SELECT id FROM users WHERE id=2 LIMIT 1');
    const [[category]] = await db.query('SELECT id FROM categories WHERE id=1 LIMIT 1');
    if (!language || !author || !category) {
      throw new Error('Thieu seed mau: languages(vi), users(id=2) hoac categories(id=1).');
    }

    const [[{ maxPostId }]] = await db.query('SELECT COALESCE(MAX(id),0) AS maxPostId FROM posts');
    const [[{ maxTranslationId }]] = await db.query(
      'SELECT COALESCE(MAX(id),0) AS maxTranslationId FROM post_translations',
    );
    let postId = Number(maxPostId);
    let translationId = Number(maxTranslationId);
    const timestamp = '2026-11-29 08:00:00';
    const content = '<p>Bai viet kiem thu hieu nang C3 ve lap trinh, backend, MySQL, Redis va kiem thu phan tan.</p>';

    for (let offset = 0; offset < remaining; offset += BATCH_SIZE) {
      const count = Math.min(BATCH_SIZE, remaining - offset);
      const posts = [];
      const translations = [];

      for (let i = 0; i < count; i++) {
        const id = ++postId;
        const translationPk = ++translationId;
        const title = `Bai viet kiem thu hieu nang C3 ${id}`;
        posts.push([id, author.id, language.id, category.id, null, timestamp, timestamp]);
        translations.push([
          translationPk, id, language.id, title, `c3-perf-${id}`,
          `Du lieu mau de do hieu nang backend, bai so ${id}.`, content,
          'published', id % 1000, timestamp, timestamp, timestamp,
        ]);
      }

      await db.beginTransaction();
      try {
        await db.query(
          'INSERT INTO posts (id,user_id,language_id,category_id,thumbnail,created_at,updated_at) VALUES ?',
          [posts],
        );
        await db.query(
          'INSERT INTO post_translations (id,post_id,language_id,title,slug,excerpt,content,status,view_count,published_at,created_at,updated_at) VALUES ?',
          [translations],
        );
        await db.commit();
      } catch (error) {
        await db.rollback();
        throw error;
      }
      console.log(`Da them ${Math.min(offset + count, remaining)}/${remaining} bai`);
    }

    const [[{ finalPosts }]] = await db.query('SELECT COUNT(*) AS finalPosts FROM posts');
    console.log(`HOAN THANH: ${finalPosts} posts trong ${DATABASE}`);
    if (Number(finalPosts) !== TARGET_POSTS) process.exitCode = 1;
  } finally {
    await db.end();
  }
}

main().catch((error) => {
  console.error('LOI seed performance:', error.code || error.message);
  process.exitCode = 1;
});
