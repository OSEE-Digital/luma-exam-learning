import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { randomUUID } from "node:crypto";
import { createApp } from "../server/app.js";

const FIXED_MS = Date.parse("2026-12-09T02:00:00.000Z");

async function setup() {
  const c = createApp({ dbPath: ":memory:", now: () => FIXED_MS });
  const { installProfile } = await import("../server/profile.js");
  installProfile({
    app: c.app,
    db: c.db,
    now: c.now,
    requireUser: c.requireUser,
    requireRole: c.requireRole,
  });
  return c;
}

async function register(c, name = "Rani") {
  const agent = request.agent(c.app);
  const r = await agent.post("/api/auth/register").send({
    name,
    email: `${randomUUID()}@example.test`,
    password: "Synthetic-passphrase!",
  });
  assert.equal(r.status, 201);
  return agent;
}

test("GET identity returns the name, null avatar by default, and the fixed avatar set", async () => {
  const c = await setup();
  try {
    const { AVATARS } = await import("../server/profile.js");
    const agent = await register(c, "Rani");
    const r = await agent.get("/api/profile/identity");
    assert.equal(r.status, 200);
    assert.equal(r.body.name, "Rani");
    assert.equal(r.body.avatarId, null);
    assert.deepEqual(r.body.avatars, AVATARS);
  } finally {
    c.close();
  }
});

test("PATCH identity updates name and avatar and persists across requests", async () => {
  const c = await setup();
  try {
    const agent = await register(c, "Rani");
    const r = await agent
      .patch("/api/profile/identity")
      .send({ name: "Rani Baru", avatarId: "fox-explorer" });
    assert.equal(r.status, 200);
    assert.deepEqual(r.body, { name: "Rani Baru", avatarId: "fox-explorer" });

    const g = await agent.get("/api/profile/identity");
    assert.equal(g.status, 200);
    assert.equal(g.body.name, "Rani Baru");
    assert.equal(g.body.avatarId, "fox-explorer");

    const cleared = await agent
      .patch("/api/profile/identity")
      .send({ avatarId: null });
    assert.equal(cleared.status, 200);
    assert.equal(cleared.body.avatarId, null);
    assert.equal(
      (await agent.get("/api/profile/identity")).body.avatarId,
      null,
    );
  } finally {
    c.close();
  }
});

test("PATCH identity rejects an avatar outside the allowed set", async () => {
  const c = await setup();
  try {
    const agent = await register(c, "Rani");
    const r = await agent
      .patch("/api/profile/identity")
      .send({ avatarId: "dragon-purple" });
    assert.equal(r.status, 400);
    assert.equal(
      (await agent.get("/api/profile/identity")).body.avatarId,
      null,
    );
  } finally {
    c.close();
  }
});

test("PATCH identity rejects a name that is too short and unknown keys", async () => {
  const c = await setup();
  try {
    const agent = await register(c, "Rani");
    assert.equal(
      (await agent.patch("/api/profile/identity").send({ name: "X" })).status,
      400,
    );
    assert.equal(
      (
        await agent
          .patch("/api/profile/identity")
          .send({ name: "Rani Baru", email: "x@example.test" })
      ).status,
      400,
    );
    assert.equal((await agent.get("/api/profile/identity")).body.name, "Rani");
  } finally {
    c.close();
  }
});

test("identity endpoints require authentication", async () => {
  const c = await setup();
  try {
    assert.equal(
      (await request(c.app).get("/api/profile/identity")).status,
      401,
    );
    assert.equal(
      (
        await request(c.app)
          .patch("/api/profile/identity")
          .send({ name: "Tanpa Sesi" })
      ).status,
      401,
    );
  } finally {
    c.close();
  }
});

test("a second user's request only updates their own identity", async () => {
  const c = await setup();
  try {
    const first = await register(c, "Murid Satu");
    await first
      .patch("/api/profile/identity")
      .send({ avatarId: "panda-coder" });

    const second = await register(c, "Murid Dua");
    const r = await second
      .patch("/api/profile/identity")
      .send({ name: "Murid Dua Baru", avatarId: "cat-reader" });
    assert.equal(r.status, 200);

    const firstIdentity = await first.get("/api/profile/identity");
    assert.equal(firstIdentity.body.name, "Murid Satu");
    assert.equal(firstIdentity.body.avatarId, "panda-coder");

    const secondIdentity = await second.get("/api/profile/identity");
    assert.equal(secondIdentity.body.name, "Murid Dua Baru");
    assert.equal(secondIdentity.body.avatarId, "cat-reader");
  } finally {
    c.close();
  }
});
