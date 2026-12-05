/**
 * C3 (Phase 3): tạo dữ liệu đo hiệu năng, KHÔNG chạy cùng db:seed thông thường.
 * Chạy trên database đang khai báo ở DB_NAME của backend/.env (dừng nếu NODE_ENV=production).
 * Sau khi chạy: tổng cộng chính xác 10.000 bản ghi trong bảng posts.
 * Các bài thêm có một bản dịch tiếng Việt đã published để kiểm tra
 * GET /posts, /categories/:slug/posts, /search và /admin/posts.
 */
'use strict';

const {
  TARGET_POSTS,
  assertSafeEnv,
  connectDb,
  countPosts,
} = require('./c3-env');

const BATCH_SIZE = 250;

async function main() {
  assertSafeEnv();
  const db = await connectDb();

  try {
    const total = await countPosts(db);
    const remaining = TARGET_POSTS - total;
    console.log(`Số bài hiện có: ${total}; mục tiêu: ${TARGET_POSTS}`);
    if (remaining < 0) {
      throw new Error(
        `Số bài đã vượt ${TARGET_POSTS}. Script không xóa dữ liệu, hãy kiểm tra lại database.`,
      );
    }
    if (remaining === 0) {
      console.log(`Đã đủ ${TARGET_POSTS} bài, không thêm.`);
      return;
    }

    const [[language]] = await db.query(
      "SELECT id FROM languages WHERE code='vi' LIMIT 1",
    );
    const [[author]] = await db.query(
      'SELECT id FROM users WHERE id=2 LIMIT 1',
    );
    const [[category]] = await db.query(
      'SELECT id FROM categories WHERE id=1 LIMIT 1',
    );
    if (!language || !author || !category) {
      throw new Error(
        'Thiếu dữ liệu seed: languages (vi), users (id=2) hoặc categories (id=1). Chạy npm run db:seed trước.',
      );
    }

    const [[{ maxPostId }]] = await db.query(
      'SELECT COALESCE(MAX(id),0) AS maxPostId FROM posts',
    );
    const [[{ maxTranslationId }]] = await db.query(
      'SELECT COALESCE(MAX(id),0) AS maxTranslationId FROM post_translations',
    );
    let postId = Number(maxPostId);
    let translationId = Number(maxTranslationId);
    const timestamp = '2026-11-29 08:00:00';
    const content =
      '<p>Bai viet kiem thu hieu nang C3 ve lap trinh, backend, MySQL, Redis va kiem thu phan tan.</p>';

    for (let offset = 0; offset < remaining; offset += BATCH_SIZE) {
      const count = Math.min(BATCH_SIZE, remaining - offset);
      const posts = [];
      const translations = [];

      for (let i = 0; i < count; i++) {
        const id = ++postId;
        const translationPk = ++translationId;
        const title = `Bai viet kiem thu hieu nang C3 ${id}`;
        posts.push([
          id,
          author.id,
          language.id,
          category.id,
          null,
          timestamp,
          timestamp,
        ]);
        translations.push([
          translationPk,
          id,
          language.id,
          title,
          `c3-perf-${id}`,
          `Du lieu mau de do hieu nang backend, bai so ${id}.`,
          content,
          'published',
          id % 1000,
          timestamp,
          timestamp,
          timestamp,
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
      console.log(
        `Đã thêm ${Math.min(offset + count, remaining)}/${remaining} bài`,
      );
    }

    const finalPosts = await countPosts(db);
    console.log(`Hoàn thành: ${finalPosts} bài trong ${process.env.DB_NAME}`);
    if (finalPosts !== TARGET_POSTS) process.exitCode = 1;
  } finally {
    await db.end();
  }
}

main().catch((error) => {
  console.error('Lỗi seed hiệu năng:', error.message);
  process.exitCode = 1;
});
