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
  return agent;
}

test("support retention can be disabled with SUPPORT_RETENTION=off", async () => {
  const prev = process.env.SUPPORT_RETENTION;
  process.env.SUPPORT_RETENTION = "off";
  const c = createApp({ dbPath: ":memory:", now: () => FIXED });
  try {
    const a = await register(c, "Chat");
    const r = await a
      .post("/api/support/messages")
      .send({ recipientRole: "admin", body: "Halo admin" });
    assert.equal(r.status, 200);
    assert.equal(r.body.stored, false);
    assert.deepEqual((await a.get("/api/support/messages")).body.messages, []);
  } finally {
    if (prev === undefined) delete process.env.SUPPORT_RETENTION;
    else process.env.SUPPORT_RETENTION = prev;
    c.close();
  }
});

test("support messages persist by default and report stored=true", async () => {
  const prev = process.env.SUPPORT_RETENTION;
  delete process.env.SUPPORT_RETENTION;
  const c = createApp({ dbPath: ":memory:", now: () => FIXED });
  try {
    const a = await register(c, "Chat2");
    const r = await a
      .post("/api/support/messages")
      .send({ recipientRole: "guru", body: "Halo guru" });
    assert.equal(r.status, 200);
    assert.equal(r.body.stored, true);
    assert.equal(
      (await a.get("/api/support/messages")).body.messages.length,
      1,
    );
  } finally {
    if (prev === undefined) delete process.env.SUPPORT_RETENTION;
    else process.env.SUPPORT_RETENTION = prev;
    c.close();
  }
});
