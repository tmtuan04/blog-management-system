"use strict";

require("dotenv").config({ quiet: true });

const mysql = require("mysql2/promise");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const assert = require("node:assert/strict");

const BASE = "http://localhost:3001/api/v1";
const DATABASE = "blog_c3_20261130";
const REPORT = "D:/Downloads/blog-api-reports/c3-cache-invalidation.json";

const LIST_KEY = "cache:posts:list:vi:1:10";
const CATEGORY_POSTS_KEY = "cache:posts:category:vi:1:1:10";
const CATEGORY_LIST_KEY = "cache:categories:list:vi";

function redis(...args) {
  return execFileSync(
    "docker",
    ["exec", "blog-redis", "redis-cli", "-n", "2", ...args],
    { encoding: "utf8" },
  ).trim();
}

function ttl(key) {
  return Number(redis("TTL", key));
}

async function api(route, method = "GET", token, body) {
  const headers = {
    "Accept-Language": "vi",
    "Content-Type": "application/json",
  };

  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(`${BASE}${route}`, {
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

async function login(email) {
  const result = await api("/auth/login", "POST", null, {
    email,
    password: process.env.C3_SEED_PASSWORD || "Password123",
  });

  assert.ok(result.accessToken, "Missing access token");
  return result.accessToken;
}

async function warmCache() {
  await api("/posts?page=1&limit=10");
  await api("/categories/lap-trinh/posts?page=1&limit=10");
  await api("/categories");

  const keys = [LIST_KEY, CATEGORY_POSTS_KEY, CATEGORY_LIST_KEY];

  const result = Object.fromEntries(keys.map((key) => [key, ttl(key)]));

  for (const key of keys) {
    assert.ok(result[key] > 0, `Cache missing: ${key}`);
  }

  return result;
}

function checkInvalidation() {
  const keys = [LIST_KEY, CATEGORY_POSTS_KEY, CATEGORY_LIST_KEY];

  const result = Object.fromEntries(keys.map((key) => [key, ttl(key)]));

  for (const key of keys) {
    assert.equal(result[key], -2, `Cache not deleted: ${key}`);
  }

  return result;
}

async function main() {
  assert.equal(process.env.DB_NAME, DATABASE);
  assert.equal(process.env.REDIS_DB, "2");

  const db = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: DATABASE,
  });

  const report = {
    database: DATABASE,
    redisDb: 2,
    timestamp: new Date().toISOString(),
    post: { result: "NOT_RUN" },
    category: { result: "NOT_RUN" },
  };

  try {
    const [[count]] = await db.query("SELECT COUNT(*) AS total FROM posts");

    assert.equal(Number(count.total), 10000);

    const [[post]] = await db.query(
      `SELECT t.excerpt, t.slug
       FROM post_translations t
       JOIN languages l ON l.id = t.language_id
       JOIN posts p ON p.id = t.post_id
       WHERE p.id = 10000 AND p.user_id = 2
       AND l.code = 'vi'`,
    );

    assert.ok(post, "Missing test post");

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
      categories.find((row) => row.code === "vi")?.slug,
      "lap-trinh",
    );

    const [users] = await db.query(
      "SELECT id, email FROM users WHERE id IN (1, 2)",
    );

    const owner = await login(users.find((user) => user.id === 2).email);

    const admin = await login(users.find((user) => user.id === 1).email);

    // TEST 01: Post cache invalidation
    console.log("\nTEST 01: POST CACHE INVALIDATION");

    const postRoute = "/admin/posts/10000/translations/vi";
    const marker = "C3 cache invalidation test";

    try {
      report.post.before = await warmCache();

      await api(postRoute, "PATCH", owner, {
        excerpt: marker,
      });

      report.post.after = checkInvalidation();

      const posts = await api("/posts?page=1&limit=10");

      const updated = posts.find((item) => item.slug === post.slug);

      assert.equal(updated?.excerpt, marker);

      report.post.freshData = true;
      report.post.result = "PASS";

      console.log("POST CACHE: PASS");
    } finally {
      await api(postRoute, "PATCH", owner, {
        excerpt: post.excerpt ?? "",
      });

      const [[restored]] = await db.query(
        `SELECT t.excerpt
         FROM post_translations t
         JOIN languages l ON l.id = t.language_id
         WHERE t.post_id = 10000 AND l.code = 'vi'`,
      );

      report.post.restored = restored.excerpt === post.excerpt;
      assert.ok(report.post.restored, "Post restore failed");

      console.log("Original excerpt restored");
    }

    // TEST 02: Category cache invalidation
    console.log("\nTEST 02: CATEGORY CACHE INVALIDATION");

    const categoryRoute = "/admin/categories/1";
    const newName = "Lap trinh C3 Cache Test";

    try {
      report.category.before = await warmCache();

      await api(categoryRoute, "PATCH", admin, {
        names: {
          ...originalNames,
          vi: newName,
        },
      });

      report.category.after = checkInvalidation();

      const posts = await api("/posts?page=1&limit=10");

      const updated = posts.find((item) => item.slug === post.slug);

      assert.equal(updated?.category?.name, newName);

      report.category.freshData = true;
      report.category.result = "PASS";

      console.log("CATEGORY CACHE: PASS");
    } finally {
      await api(categoryRoute, "PATCH", admin, {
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

      assert.ok(report.category.restored, "Category restore failed");

      console.log("Original category restored");
    }
  } catch (error) {
    report.error = error.message;
    process.exitCode = 1;
    console.error("FAIL:", error.message);
  } finally {
    await db.end();

    fs.writeFileSync(REPORT, JSON.stringify(report, null, 2), "utf8");

    console.log("\nReport:", REPORT);
  }
}

main().catch((error) => {
  console.error("ERROR:", error.message);
  process.exitCode = 1;
});
