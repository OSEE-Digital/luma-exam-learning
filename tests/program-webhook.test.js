import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { randomUUID } from "node:crypto";
import { createApp } from "../server/app.js";

const WED = Date.parse("2026-12-09T02:00:00.000Z");

async function register(c, name = "Ayu") {
  const agent = request.agent(c.app);
  const r = await agent.post("/api/auth/register").send({
    name,
    email: `${randomUUID()}@example.test`,
    password: "Synthetic-passphrase!",
  });
  assert.equal(r.status, 201);
  return { agent, user: r.body.user };
}

test("CSP allows the video-conference iframe domain while keeping script-src self", async () => {
  const c = createApp({ dbPath: ":memory:", now: () => WED });
  try {
    const h = (await request(c.app).get("/api/health")).headers;
    assert.match(h["content-security-policy"], /script-src 'self'/);
    assert.match(h["content-security-policy"], /frame-src[^;]*meet\.jit\.si/);
  } finally {
    c.close();
  }
});

test("payment webhook is secret-guarded and idempotent", async () => {
  process.env.PAYMENT_WEBHOOK_SECRET = "test-secret";
  const c = createApp({ dbPath: ":memory:", now: () => WED });
  try {
    const s = await register(c, "Bayu");
    const order = (await s.agent.get("/api/orders/me")).body.order;
    assert.equal(order.status, "pending");
    const wrong = await request(c.app)
      .post("/api/payments/webhook")
      .set("x-webhook-secret", "nope")
      .send({ orderId: order.id, status: "paid" });
    assert.equal(wrong.status, 401);
    const ok = await request(c.app)
      .post("/api/payments/webhook")
      .set("x-webhook-secret", "test-secret")
      .send({ orderId: order.id, status: "paid" });
    assert.equal(ok.status, 200);
    const again = await request(c.app)
      .post("/api/payments/webhook")
      .set("x-webhook-secret", "test-secret")
      .send({ orderId: order.id, status: "paid" });
    assert.deepEqual(again.body, { ok: true, idempotent: true });
    assert.equal(
      (await s.agent.get("/api/orders/me")).body.order.status,
      "paid",
    );
  } finally {
    delete process.env.PAYMENT_WEBHOOK_SECRET;
    c.close();
  }
});
