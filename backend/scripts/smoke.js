/**
 * End-to-end API smoke test against a running server and a LOCAL test database.
 *   SMOKE_API=http://localhost:5000 SMOKE_DATABASE_URL=postgres://... npm run smoke
 * Creates throwaway users/videos (videos inserted directly; Cloudinary is not called).
 */
require("dotenv").config({ quiet: true });
const assert = require("assert/strict");
const { Client } = require("pg");

const API = process.env.SMOKE_API || "http://localhost:5000";
const DB_URL = process.env.SMOKE_DATABASE_URL;
if (!DB_URL || !/localhost|127\.0\.0\.1/.test(DB_URL)) {
  console.error("Set SMOKE_DATABASE_URL to a local test database");
  process.exit(1);
}

const run = Date.now().toString(36);
let passed = 0;

async function call(method, path, { token, body, cookie } = {}) {
  const res = await fetch(API + path, {
    method,
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return { status: res.status, json, setCookie: res.headers.get("set-cookie") };
}

async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`  ok  ${name}`);
  } catch (err) {
    console.error(`  FAIL ${name}\n       ${err.message}`);
    process.exitCode = 1;
  }
}

const cookieFrom = (setCookie) => (setCookie || "").split(";")[0];

(async () => {
  const db = new Client({ connectionString: DB_URL });
  await db.connect();
  const ctx = {};

  await test("health and readiness", async () => {
    assert.equal((await call("GET", "/health")).status, 200);
    assert.equal((await call("GET", "/ready")).status, 200);
  });

  await test("signup validates input", async () => {
    const r = await call("POST", "/api/auth/signup", { body: { email: "bad", username: "x", password: "1" } });
    assert.equal(r.status, 400);
  });

  await test("signup two users", async () => {
    const a = await call("POST", "/api/auth/signup", {
      body: { email: `a_${run}@test.dev`, username: `alice_${run}`, password: "password123" },
    });
    assert.equal(a.status, 201, JSON.stringify(a.json));
    assert.ok(a.json.token);
    assert.equal(a.json.user.email, `a_${run}@test.dev`);
    assert.match(a.setCookie || "", /scroll_rt=.*HttpOnly/i);
    ctx.a = { token: a.json.token, id: a.json.user.id, cookie: cookieFrom(a.setCookie) };

    const b = await call("POST", "/api/auth/signup", {
      body: { email: `b_${run}@test.dev`, username: `bob_${run}`, password: "password123" },
    });
    assert.equal(b.status, 201);
    ctx.b = { token: b.json.token, id: b.json.user.id };
  });

  await test("duplicate username (case-insensitive) -> 409", async () => {
    const r = await call("POST", "/api/auth/signup", {
      body: { email: `c_${run}@test.dev`, username: `ALICE_${run}`, password: "password123" },
    });
    assert.equal(r.status, 409);
    assert.equal(r.json.code, "USERNAME_TAKEN");
  });

  await test("login + wrong password", async () => {
    assert.equal(
      (await call("POST", "/api/auth/login", { body: { email: `a_${run}@test.dev`, password: "nope" } })).status,
      401
    );
    const ok = await call("POST", "/api/auth/login", { body: { email: `A_${run}@TEST.dev`, password: "password123" } });
    assert.equal(ok.status, 200);
  });

  await test("me requires auth", async () => {
    assert.equal((await call("GET", "/api/auth/me")).status, 401);
    const me = await call("GET", "/api/auth/me", { token: ctx.a.token });
    assert.equal(me.json.user.id, ctx.a.id);
  });

  await test("refresh rotates; replaying an old token later revokes the family", async () => {
    const r1 = await call("POST", "/api/auth/refresh", { cookie: ctx.a.cookie });
    assert.equal(r1.status, 200, JSON.stringify(r1.json));
    const newCookie = cookieFrom(r1.setCookie);
    assert.notEqual(newCookie, ctx.a.cookie);
    // Simulate replay well after the grace window.
    await db.query(
      "UPDATE refresh_tokens SET revoked_at = NOW() - INTERVAL '1 minute' WHERE token_hash = encode(sha256($1::bytea), 'hex')",
      [ctx.a.cookie.split("=")[1]]
    );
    assert.equal((await call("POST", "/api/auth/refresh", { cookie: ctx.a.cookie })).status, 401);
    assert.equal((await call("POST", "/api/auth/refresh", { cookie: newCookie })).status, 401, "family revoked");
  });

  await test("insert videos for bob (direct DB)", async () => {
    const { rows } = await db.query(
      `INSERT INTO videos (user_id, video_url, caption, cloudinary_public_id)
       SELECT $1, 'https://example.com/' || g || '.mp4', 'smoke #smoke' || g, 'smoke/${run}/' || g
       FROM generate_series(1, 3) g RETURNING id`,
      [ctx.b.id]
    );
    ctx.videoIds = rows.map((r) => String(r.id));
    const profile = await call("GET", `/api/users/${ctx.b.id}`);
    assert.equal(profile.json.user.stats.videos, 3);
    assert.equal(profile.json.videos.length, 3);
    assert.equal(profile.json.user.email, undefined, "email must not be public");
  });

  await test("bad ids -> 400, missing -> 404", async () => {
    assert.equal((await call("GET", "/api/videos/abc")).status, 400);
    assert.equal((await call("GET", "/api/videos/999999999")).status, 404);
  });

  await test("like is idempotent and counted once", async () => {
    const v = ctx.videoIds[0];
    const r1 = await call("PUT", `/api/videos/${v}/like`, { token: ctx.a.token });
    const r2 = await call("PUT", `/api/videos/${v}/like`, { token: ctx.a.token });
    assert.equal(r1.json.count, 1);
    assert.equal(r2.json.count, 1);
    const concurrent = await Promise.all(
      Array.from({ length: 8 }, () => call("PUT", `/api/videos/${v}/like`, { token: ctx.b.token }))
    );
    assert.ok(concurrent.every((r) => r.status === 200), "no errors under concurrency");
    const video = await call("GET", `/api/videos/${v}`, { token: ctx.a.token });
    assert.equal(video.json.video.stats.likes, 2);
    assert.equal(video.json.video.viewer.liked, true);
    const un = await call("DELETE", `/api/videos/${v}/like`, { token: ctx.a.token });
    assert.equal(un.json.count, 1);
  });

  await test("save + saved list", async () => {
    const v = ctx.videoIds[1];
    assert.equal((await call("PUT", `/api/videos/${v}/save`, { token: ctx.a.token })).json.saved, true);
    const saved = await call("GET", "/api/users/me/saved", { token: ctx.a.token });
    assert.deepEqual(saved.json.items.map((i) => i.id), [v]);
  });

  await test("comments: create, reply, paginate, delete", async () => {
    const v = ctx.videoIds[0];
    const c1 = await call("POST", `/api/videos/${v}/comments`, { token: ctx.a.token, body: { body: "first" } });
    assert.equal(c1.status, 201);
    const reply = await call("POST", `/api/videos/${v}/comments`, {
      token: ctx.b.token,
      body: { body: "reply", parentId: c1.json.comment.id },
    });
    assert.equal(reply.status, 201);
    await call("POST", `/api/videos/${v}/comments`, { token: ctx.a.token, body: { body: "second" } });
    const page1 = await call("GET", `/api/videos/${v}/comments?limit=1`);
    assert.equal(page1.json.items[0].body, "second");
    const page2 = await call("GET", `/api/videos/${v}/comments?limit=1&cursor=${page1.json.nextCursor}`);
    assert.equal(page2.json.items[0].body, "first");
    assert.equal(page2.json.items[0].replyCount, 1);
    const video = await call("GET", `/api/videos/${v}`);
    assert.equal(video.json.video.stats.comments, 3);
    // Alice is neither the reply's author nor the video owner (Bob owns the video).
    assert.equal((await call("DELETE", `/api/comments/${reply.json.comment.id}`, { token: ctx.a.token })).status, 403);
    assert.equal((await call("DELETE", `/api/comments/${c1.json.comment.id}`, { token: ctx.a.token })).status, 204);
    const after = await call("GET", `/api/videos/${v}`);
    assert.equal(after.json.video.stats.comments, 2);
  });

  await test("follow / following feed / counts", async () => {
    assert.equal((await call("PUT", `/api/users/${ctx.a.id}/follow`, { token: ctx.a.token })).status, 400);
    await call("PUT", `/api/users/${ctx.b.id}/follow`, { token: ctx.a.token });
    await call("PUT", `/api/users/${ctx.b.id}/follow`, { token: ctx.a.token });
    const prof = await call("GET", `/api/users/${ctx.b.id}`, { token: ctx.a.token });
    assert.equal(prof.json.user.stats.followers, 1);
    assert.equal(prof.json.user.viewer.follows, true);
    const feed = await call("GET", "/api/feed/following?limit=2", { token: ctx.a.token });
    assert.equal(feed.json.items.length, 2);
    assert.ok(feed.json.nextCursor);
    assert.equal(feed.json.items[0].viewer.followsAuthor, true);
    const more = await call("GET", `/api/feed/following?limit=2&cursor=${feed.json.nextCursor}`, { token: ctx.a.token });
    assert.equal(more.json.items.length, 1);
    const followers = await call("GET", `/api/users/${ctx.b.id}/followers`);
    assert.equal(followers.json.items[0].id, ctx.a.id);
  });

  await test("for-you feed pages through a snapshot without duplicates", async () => {
    const seen = new Set();
    let cursor = "";
    // Page until a short page marks the end of the snapshot (the next cursor would
    // start a new snapshot, which may legitimately repeat videos).
    for (let i = 0; i < 20; i += 1) {
      const r = await call("GET", `/api/feed/for-you?limit=2${cursor ? `&cursor=${cursor}` : ""}`, { token: ctx.a.token });
      assert.equal(r.status, 200, JSON.stringify(r.json));
      for (const item of r.json.items) {
        assert.ok(!seen.has(item.id), `duplicate ${item.id}`);
        seen.add(item.id);
      }
      if (!r.json.nextCursor || r.json.items.length < 2) break;
      cursor = r.json.nextCursor;
    }
    assert.ok(seen.size > 0);
    assert.equal((await call("GET", "/api/feed/for-you?cursor=garbage")).status, 400);
  });

  await test("views are buffered and accepted", async () => {
    const r = await call("POST", "/api/views", {
      token: ctx.a.token,
      body: { events: [{ videoId: ctx.videoIds[2], watchMs: 4000, completed: true }] },
    });
    assert.equal(r.status, 202);
  });

  await test("search users and hashtags", async () => {
    const r = await call("GET", `/api/search?q=bob_${run}`);
    assert.equal(r.json.users[0].id, ctx.b.id);
  });

  await test("delete video: owner only, soft delete", async () => {
    const v = ctx.videoIds[2];
    assert.equal((await call("DELETE", `/api/videos/${v}`, { token: ctx.a.token })).status, 403);
    // Bob's video has a fake public id, so the background Cloudinary delete just logs.
    assert.equal((await call("DELETE", `/api/videos/${v}`, { token: ctx.b.token })).status, 204);
    assert.equal((await call("GET", `/api/videos/${v}`)).status, 404);
    const prof = await call("GET", `/api/users/${ctx.b.id}`);
    assert.equal(prof.json.user.stats.videos, 2);
  });

  await test("unknown route -> 404 JSON", async () => {
    const r = await call("GET", "/api/nope");
    assert.equal(r.status, 404);
  });

  await db.end();
  console.log(`\n${passed} passed${process.exitCode ? ", some FAILED" : ""}`);
})();
