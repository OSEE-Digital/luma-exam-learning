import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { randomUUID } from "node:crypto";
import { createApp } from "../server/app.js";

const FIXED = Date.parse("2026-12-09T02:00:00.000Z");

async function register(c, name) {
  const agent = request.agent(c.app);
  const r = await agent.post("/api/auth/register").send({
    name,
    email: `${randomUUID()}@example.test`,
    password: "Synthetic-passphrase!",
  });
  assert.equal(r.status, 201);
  return { agent, user: r.body.user };
}

test("bank audio route requires auth, validates names, and serves an mp3", async () => {
  const c = createApp({ dbPath: ":memory:", now: () => FIXED });
  try {
    assert.equal(
      (await request(c.app).get("/api/bank/audio/4018.mp3")).status,
      401,
    );
    const admin = await register(c, "Audio Admin");
    c.db.prepare("UPDATE users SET role='admin' WHERE id=?").run(admin.user.id);

    const bad = await admin.agent.get("/api/bank/audio/..%2Fsecret");
    assert.ok([400, 404].includes(bad.status));
    assert.equal(
      (await admin.agent.get("/api/bank/audio/nope.mp3")).status,
      404,
    );

    const ok = await admin.agent.get("/api/bank/audio/4018.mp3");
    assert.equal(ok.status, 200);
    assert.match(ok.headers["content-type"], /audio\/mpeg/);
    assert.ok(ok.body.length > 1000);
  } finally {
    c.close();
  }
});
