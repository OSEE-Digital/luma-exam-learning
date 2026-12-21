import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../server/app.js";
const user = {
  name: "Rani",
  email: "rani@example.test",
  password: "Test-only-passphrase!",
};

test("real registration hashes password, establishes private cookie session and survives login/logout", async () => {
  const c = createApp({ dbPath: ":memory:" });
  try {
    const agent = request.agent(c.app);
    const r = await agent.post("/api/auth/register").send(user);
    assert.equal(r.status, 201);
    assert.match(r.headers["set-cookie"][0], /HttpOnly/);
    assert.match(r.headers["set-cookie"][0], /SameSite=Lax/);
    assert.equal((await agent.get("/api/me")).body.user.name, "Rani");
    const stored = c.db
      .prepare("SELECT password_hash FROM users WHERE email=?")
      .get(user.email);
    assert.notEqual(stored.password_hash, user.password);
    assert.match(stored.password_hash, /^scrypt\$/);
    const duplicate = await agent
      .post("/api/auth/register")
      .send({ ...user, email: "RANI@example.test" });
    assert.equal(duplicate.status, 409);
    assert.equal((await agent.post("/api/auth/logout").send({})).status, 200);
    assert.equal((await agent.get("/api/me")).status, 401);
    assert.equal(
      (
        await request(c.app)
          .get("/api/me")
          .set("Cookie", r.headers["set-cookie"][0].split(";")[0])
      ).status,
      401,
    );
    assert.equal(
      (
        await agent
          .post("/api/auth/login")
          .send({ ...user, password: "incorrect-password" })
      ).status,
      401,
    );
    assert.equal((await agent.post("/api/auth/login").send(user)).status, 200);
    assert.equal((await agent.get("/api/me")).body.user.email, user.email);
  } finally {
    c.close();
  }
});
test("profile changes are validated and only update the authenticated account", async () => {
  const c = createApp({ dbPath: ":memory:" });
  try {
    const a = request.agent(c.app);
    await a.post("/api/auth/register").send(user);
    const r = await a
      .patch("/api/profile")
      .send({ name: "Rani Baru", dailyGoal: 30 });
    assert.equal(r.status, 200);
    assert.equal(r.body.user.name, "Rani Baru");
    assert.equal((await a.get("/api/me")).body.user.dailyGoal, 30);
    assert.equal(
      (await a.patch("/api/profile").send({ name: "X", dailyGoal: 200 }))
        .status,
      400,
    );
    assert.equal(
      (
        await a
          .patch("/api/profile")
          .send({ name: "Hacker", dailyGoal: 20, userId: "other" })
      ).status,
      400,
    );
    assert.equal(
      (
        await request(c.app)
          .patch("/api/profile")
          .send({ name: "Rani", dailyGoal: 20 })
      ).status,
      401,
    );
  } finally {
    c.close();
  }
});

test("API request budget rejects excess requests without changing auth guards", async () => {
  const c = createApp({ dbPath: ":memory:", apiLimit: 2 });
  try {
    assert.equal((await request(c.app).get("/api/health")).status, 200);
    assert.equal((await request(c.app).get("/api/health")).status, 200);
    assert.equal((await request(c.app).get("/api/health")).status, 429);
  } finally {
    c.close();
  }
});
test("validation, hostile origin and login rate limits are enforced", async () => {
  const c = createApp({ dbPath: ":memory:", authLimit: 3 });
  try {
    assert.equal(
      (
        await request(c.app)
          .post("/api/auth/register")
          .send({ ...user, password: "short" })
      ).status,
      400,
    );
    assert.equal(
      (
        await request(c.app)
          .post("/api/auth/register")
          .set("Origin", "https://evil.example")
          .send(user)
      ).status,
      403,
    );
    assert.equal((await request(c.app).get("/api/me")).status, 401);
    const headers = (await request(c.app).get("/api/health")).headers;
    assert.equal(headers["cache-control"], "no-store");
    assert.equal(headers["x-content-type-options"], "nosniff");
    assert.match(headers["content-security-policy"], /script-src 'self'/);
    assert.equal(
      (
        await request(c.app)
          .post("/api/auth/register")
          .send({ padding: "x".repeat(14000) })
      ).status,
      413,
    );
    for (let i = 0; i < 2; i++)
      assert.equal(
        (await request(c.app).post("/api/auth/login").send(user)).status,
        401,
      );
    assert.equal(
      (await request(c.app).post("/api/auth/login").send(user)).status,
      429,
    );
  } finally {
    c.close();
  }
});

test("registration accepts murid or guru roles and never admin", async () => {
  const c = createApp({ dbPath: ":memory:" });
  try {
    const agent = request.agent(c.app);
    const guru = await agent.post("/api/auth/register").send({
      name: "Guru Baru",
      email: "guru-baru@example.test",
      password: "Synthetic-passphrase!",
      role: "guru",
      avatarId: "kucing",
    });
    assert.equal(guru.status, 201);
    assert.equal(guru.body.user.role, "guru");
    assert.equal(guru.body.user.avatarId, "kucing");
    assert.equal((await agent.get("/api/me")).body.user.role, "guru");

    const denied = await request(c.app).post("/api/auth/register").send({
      name: "Bukan Admin",
      email: "admin-palsu@example.test",
      password: "Synthetic-passphrase!",
      role: "admin",
    });
    assert.equal(denied.status, 400);
    assert.equal(
      c.db
        .prepare("SELECT COUNT(*) c FROM users WHERE email=?")
        .get("admin-palsu@example.test").c,
      0,
    );

    const murid = await request(c.app).post("/api/auth/register").send({
      name: "Murid Biasa",
      email: "murid-biasa@example.test",
      password: "Synthetic-passphrase!",
      role: "murid",
    });
    assert.equal(murid.status, 201);
    assert.equal(murid.body.user.role, "murid");
  } finally {
    c.close();
  }
});
