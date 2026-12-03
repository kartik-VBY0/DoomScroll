/**
 * Generates synthetic data for load / query-plan testing. NEVER run against production.
 *   SEED_USERS=5000 SEED_VIDEOS=100000 SEED_LIKES=2000000 SEED_FOLLOWS=200000 npm run seed
 */
require("dotenv").config({ quiet: true });
const { Client } = require("pg");

const N = (k, d) => Number(process.env[k] || d);
const USERS = N("SEED_USERS", 2000);
const VIDEOS = N("SEED_VIDEOS", 20000);
const LIKES = N("SEED_LIKES", 200000);
const FOLLOWS = N("SEED_FOLLOWS", 40000);
const COMMENTS = N("SEED_COMMENTS", 50000);

async function main() {
  const url = process.env.SEED_DATABASE_URL || process.env.DATABASE_URL;
  if (!url) throw new Error("Set SEED_DATABASE_URL");
  if (!process.env.SEED_DATABASE_URL && !/localhost|127\.0\.0\.1/.test(url)) {
    throw new Error("Refusing to seed a non-local DATABASE_URL. Set SEED_DATABASE_URL explicitly.");
  }
  const db = new Client({ connectionString: url });
  await db.connect();
  const t = Date.now();
  const step = async (label, sql, params = []) => {
    const s = Date.now();
    const r = await db.query(sql, params);
    console.log(`${label}: ${r.rowCount ?? ""} (${Date.now() - s}ms)`);
  };

  await step(
    "users",
    `INSERT INTO users (email, username, password_hash)
     SELECT 'seed' || g || '@example.com', 'seed_user_' || g, NULL FROM generate_series(1, $1) g
     ON CONFLICT DO NOTHING`,
    [USERS]
  );
  // Random picks come from id arrays so every reference is valid (FK-safe) and O(n).
  const pick = (alias) => `${alias}.a[1 + floor(random() * cardinality(${alias}.a))::int]`;
  const U = "(SELECT array_agg(id) a FROM users WHERE email LIKE 'seed%')";
  const V = "(SELECT array_agg(id) a FROM videos WHERE cloudinary_public_id LIKE 'seed/%')";

  await step(
    "videos",
    `INSERT INTO videos (user_id, video_url, caption, cloudinary_public_id, created_at, duration_ms)
     SELECT ${pick("u")}, 'https://example.com/v/' || g || '.mp4', 'Seed reel ' || g || ' #seed',
            'seed/' || g, NOW() - (random() * INTERVAL '30 days'), (5000 + random() * 50000)::int
     FROM generate_series(1, $1) g, ${U} u
     ON CONFLICT DO NOTHING`,
    [VIDEOS]
  );
  await step(
    "likes",
    `INSERT INTO likes (user_id, video_id)
     SELECT ${pick("u")}, ${pick("v")} FROM generate_series(1, $1), ${U} u, ${V} v
     ON CONFLICT DO NOTHING`,
    [LIKES]
  );
  await step(
    "follows",
    `INSERT INTO follows (follower_id, followee_id)
     SELECT a, b FROM (
       SELECT ${pick("u")} a, ${pick("u")} b FROM generate_series(1, $1), ${U} u
     ) x WHERE a <> b
     ON CONFLICT DO NOTHING`,
    [FOLLOWS]
  );
  await step(
    "comments",
    `INSERT INTO comments (user_id, video_id, body)
     SELECT ${pick("u")}, ${pick("v")}, 'seed comment ' || g
     FROM generate_series(1, $1) g, ${U} u, ${V} v`,
    [COMMENTS]
  );
  await step(
    "views",
    `UPDATE videos SET view_count = like_count * (5 + floor(random() * 20))::int,
                       completion_count = like_count * floor(random() * 3)::int
     WHERE cloudinary_public_id LIKE 'seed/%'`
  );
  await step("analyze", "ANALYZE");
  await db.end();
  console.log(`done in ${Date.now() - t}ms`);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
